package database

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/gleb-28/my_mood/backend/internal/models"
)

func TestMigrateCreatesSyncTables(t *testing.T) {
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
	for _, table := range append(models.SyncTables, "sync_meta") {
		if !db.Migrator().HasTable(table) {
			t.Errorf("table %q was not created", table)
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

func TestMigrateUpgradesLegacySyncSchemaIdempotently(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "legacy.db")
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

	legacy := []string{
		`CREATE TABLE "moods" (id TEXT PRIMARY KEY, updated_at INTEGER NOT NULL, is_deleted INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL)`,
		`INSERT INTO "moods" (id, updated_at, is_deleted, data) VALUES ('old-mood', 200, 0, '{"id":"old-mood","updatedAt":200}')`,
		`INSERT INTO "moods" (id, updated_at, is_deleted, data) VALUES ('older-mood', 100, 0, '{"id":"older-mood","updatedAt":100}')`,
		`CREATE TABLE "sync_meta" (id INTEGER PRIMARY KEY CHECK (id = 1), cleared_at INTEGER NOT NULL DEFAULT 0)`,
		`INSERT INTO "sync_meta" (id, cleared_at) VALUES (1, 999)`,
	}
	for _, stmt := range legacy {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("legacy setup %q: %v", stmt, err)
		}
	}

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
	if seq < 2 {
		t.Errorf("seq = %d, want at least 2 after assigning legacy revisions", seq)
	}
	if clearedAt != 999 {
		t.Errorf("cleared_at = %d, want existing 999 preserved", clearedAt)
	}
	if epoch == "" {
		t.Error("epoch is empty, want generated database id")
	}

	var revs []int64
	if err := db.Table("moods").Order("updated_at ASC").Pluck("rev", &revs).Error; err != nil {
		t.Fatalf("read moods rev: %v", err)
	}
	if len(revs) != 2 || revs[0] == 0 || revs[1] <= revs[0] {
		t.Errorf("legacy revisions = %v, want strictly increasing positive revisions", revs)
	}

	if err := Migrate(db); err != nil {
		t.Fatalf("second Migrate() error = %v", err)
	}
	var seqAfter int64
	var epochAfter string
	if err := db.Raw(`SELECT seq, epoch FROM "sync_meta" WHERE id = 1`).
		Row().Scan(&seqAfter, &epochAfter); err != nil {
		t.Fatalf("read sync_meta after second migrate: %v", err)
	}
	if seqAfter != seq || epochAfter != epoch {
		t.Errorf("second migrate changed seq/epoch: %d/%q -> %d/%q", seq, epoch, seqAfter, epochAfter)
	}
}
