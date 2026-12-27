package database

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/gleb-28/my_mood/backend/internal/models"
)

func TestMigrateCreatesCurrentSyncSchema(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "my_mood.db")

	db, err := Open(dbPath)
	if err != nil {
		t.Fatalf("Open() error = %v", err)
	}
	t.Cleanup(func() {
		sqlDB, err := db.DB()
		if err == nil {
			_ = sqlDB.Close()
		}
	})

	if err := Migrate(db); err != nil {
		t.Fatalf("Migrate() error = %v", err)
	}

	for _, table := range models.SyncTables {
		if !db.Migrator().HasTable(table) {
			t.Errorf("table %q was not created", table)
			continue
		}
		for _, column := range []string{"id", "updated_at", "is_deleted", "data", "rev"} {
			if !db.Migrator().HasColumn(table, column) {
				t.Errorf("table %q is missing column %q", table, column)
			}
		}
		for _, index := range []string{"idx_" + table + "_updated_at", "idx_" + table + "_rev"} {
			if !db.Migrator().HasIndex(table, index) {
				t.Errorf("table %q is missing index %q", table, index)
			}
		}
	}

	if !db.Migrator().HasTable("sync_meta") {
		t.Fatal(`table "sync_meta" was not created`)
	}
	for _, column := range []string{"id", "cleared_at", "seq", "epoch"} {
		if !db.Migrator().HasColumn("sync_meta", column) {
			t.Errorf("table sync_meta is missing column %q", column)
		}
	}
}

func TestOpenCreatesDirectoryAndPragmas(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "nested", "my_mood.db")

	db, err := Open(dbPath)
	if err != nil {
		t.Fatalf("Open() error = %v", err)
	}
	t.Cleanup(func() {
		sqlDB, err := db.DB()
		if err == nil {
			_ = sqlDB.Close()
		}
	})

	if _, err := os.Stat(filepath.Dir(dbPath)); err != nil {
		t.Fatalf("database directory was not created: %v", err)
	}

	var journalMode string
	if err := db.Raw("PRAGMA journal_mode;").Scan(&journalMode).Error; err != nil {
		t.Fatalf("read journal_mode: %v", err)
	}
	if journalMode != "wal" {
		t.Errorf("journal_mode = %q, want %q", journalMode, "wal")
	}

	var busyTimeout int
	if err := db.Raw("PRAGMA busy_timeout;").Scan(&busyTimeout).Error; err != nil {
		t.Fatalf("read busy_timeout: %v", err)
	}
	if busyTimeout != 5000 {
		t.Errorf("busy_timeout = %d, want %d", busyTimeout, 5000)
	}

	var foreignKeys int
	if err := db.Raw("PRAGMA foreign_keys;").Scan(&foreignKeys).Error; err != nil {
		t.Fatalf("read foreign_keys: %v", err)
	}
	if foreignKeys != 1 {
		t.Errorf("foreign_keys = %d, want %d", foreignKeys, 1)
	}
}

func TestMigrateInitializesEpochAndPreservesSyncMeta(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "my_mood.db")
	db, err := Open(dbPath)
	if err != nil {
		t.Fatalf("Open() error = %v", err)
	}
	t.Cleanup(func() {
		sqlDB, err := db.DB()
		if err == nil {
			_ = sqlDB.Close()
		}
	})

	if err := Migrate(db); err != nil {
		t.Fatalf("Migrate() error = %v", err)
	}

	var seq int64
	var clearedAt int64
	var epoch string
	if err := db.Raw(`SELECT seq, cleared_at, epoch FROM "sync_meta" WHERE id = 1`).
		Row().Scan(&seq, &clearedAt, &epoch); err != nil {
		t.Fatalf("read sync_meta: %v", err)
	}
	if seq != 0 || clearedAt != 0 {
		t.Errorf("fresh sync_meta = seq %d, cleared_at %d, want 0/0", seq, clearedAt)
	}
	if epoch == "" {
		t.Fatal("epoch is empty, want generated database id")
	}

	if err := db.Exec(`UPDATE "sync_meta" SET seq = 5, cleared_at = 999 WHERE id = 1`).Error; err != nil {
		t.Fatalf("seed sync_meta: %v", err)
	}
	if err := Migrate(db); err != nil {
		t.Fatalf("second Migrate() error = %v", err)
	}

	var seqAfter int64
	var clearedAtAfter int64
	var epochAfter string
	if err := db.Raw(`SELECT seq, cleared_at, epoch FROM "sync_meta" WHERE id = 1`).
		Row().Scan(&seqAfter, &clearedAtAfter, &epochAfter); err != nil {
		t.Fatalf("read sync_meta after second migrate: %v", err)
	}
	if seqAfter != 5 || clearedAtAfter != 999 || epochAfter != epoch {
		t.Errorf(
			"second migrate changed sync_meta: seq/cleared_at/epoch = %d/%d/%q, want 5/999/%q",
			seqAfter,
			clearedAtAfter,
			epochAfter,
			epoch,
		)
	}
}
