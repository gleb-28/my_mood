package database

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"strings"

	"gorm.io/gorm"

	"github.com/gleb-28/my_mood/backend/internal/models"
)

// Migrate creates or upgrades the sync tables, their indexes, and the singleton
// sync_meta row. Every entity table keeps a server-owned "rev" change revision;
// existing rows are assigned revisions on upgrade so incremental pulls work for
// data created before the revision cursor existed. sync_meta also stores the
// clear marker, global sequence and a stable database epoch used by clients to
// detect a reset/replaced server database.
func Migrate(db *gorm.DB) error {
	if err := ensureEntityTables(db); err != nil {
		return err
	}
	if err := ensureSyncMeta(db); err != nil {
		return err
	}

	return db.Transaction(func(tx *gorm.DB) error {
		meta, err := readMeta(tx)
		if err != nil {
			return err
		}
		seq := meta.Seq
		epoch := meta.Epoch

		if strings.TrimSpace(epoch) == "" {
			epoch, err = newEpoch()
			if err != nil {
				return err
			}
			if err := tx.Exec(`UPDATE "sync_meta" SET epoch = ? WHERE id = 1`, epoch).Error; err != nil {
				return fmt.Errorf("initialize sync epoch: %w", err)
			}
		}

		seq, err = assignMissingRevisions(tx, seq)
		if err != nil {
			return err
		}

		if err := tx.Exec(`UPDATE "sync_meta" SET seq = ? WHERE id = 1`, seq).Error; err != nil {
			return fmt.Errorf("update sync_meta seq: %w", err)
		}
		return nil
	})
}

func ensureEntityTables(db *gorm.DB) error {
	for _, table := range models.SyncTables {
		createTable := fmt.Sprintf(`CREATE TABLE IF NOT EXISTS %q (
			id TEXT PRIMARY KEY,
			updated_at INTEGER NOT NULL,
			is_deleted INTEGER NOT NULL DEFAULT 0,
			data TEXT NOT NULL,
			rev INTEGER NOT NULL DEFAULT 0
		)`, table)
		if err := db.Exec(createTable).Error; err != nil {
			return fmt.Errorf("create table %s: %w", table, err)
		}

		if !db.Migrator().HasColumn(table, "rev") {
			addRev := fmt.Sprintf(`ALTER TABLE %q ADD COLUMN rev INTEGER NOT NULL DEFAULT 0`, table)
			if err := db.Exec(addRev).Error; err != nil {
				return fmt.Errorf("add rev to %s: %w", table, err)
			}
		}

		indexes := []struct {
			name   string
			column string
		}{
			{name: "idx_" + table + "_updated_at", column: "updated_at"},
			{name: "idx_" + table + "_rev", column: "rev"},
		}
		for _, index := range indexes {
			createIndex := fmt.Sprintf(
				`CREATE INDEX IF NOT EXISTS %q ON %q (%s)`,
				index.name,
				table,
				index.column,
			)
			if err := db.Exec(createIndex).Error; err != nil {
				return fmt.Errorf("create index %s: %w", index.name, err)
			}
		}
	}
	return nil
}

func ensureSyncMeta(db *gorm.DB) error {
	createMeta := `CREATE TABLE IF NOT EXISTS "sync_meta" (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		cleared_at INTEGER NOT NULL DEFAULT 0,
		seq INTEGER NOT NULL DEFAULT 0,
		epoch TEXT NOT NULL DEFAULT ''
	)`
	if err := db.Exec(createMeta).Error; err != nil {
		return fmt.Errorf("create table sync_meta: %w", err)
	}

	columns := []struct {
		name string
		ddl  string
	}{
		{name: "seq", ddl: `ALTER TABLE "sync_meta" ADD COLUMN seq INTEGER NOT NULL DEFAULT 0`},
		{name: "epoch", ddl: `ALTER TABLE "sync_meta" ADD COLUMN epoch TEXT NOT NULL DEFAULT ''`},
	}
	for _, column := range columns {
		if !db.Migrator().HasColumn("sync_meta", column.name) {
			if err := db.Exec(column.ddl).Error; err != nil {
				return fmt.Errorf("add %s to sync_meta: %w", column.name, err)
			}
		}
	}

	if err := db.Exec(`INSERT OR IGNORE INTO "sync_meta" (id, cleared_at, seq, epoch) VALUES (1, 0, 0, '')`).Error; err != nil {
		return fmt.Errorf("initialize sync_meta: %w", err)
	}
	return nil
}

type metaRow struct {
	Seq   int64  `gorm:"column:seq"`
	Epoch string `gorm:"column:epoch"`
}

func readMeta(tx *gorm.DB) (metaRow, error) {
	var meta metaRow
	if err := tx.Raw(`SELECT seq, epoch FROM "sync_meta" WHERE id = 1`).Row().Scan(&meta.Seq, &meta.Epoch); err != nil {
		return metaRow{}, fmt.Errorf("read sync_meta: %w", err)
	}
	return meta, nil
}

// assignMissingRevisions keeps the existing sequence at least as high as every
// stored revision, then assigns increasing revisions to unversioned rows
// ordered by updated_at so upgrades from pre-revision databases are
// deterministic.
func assignMissingRevisions(tx *gorm.DB, seq int64) (int64, error) {
	for _, table := range models.SyncTables {
		var maxRev int64
		query := fmt.Sprintf(`SELECT COALESCE(MAX(rev), 0) FROM %q`, table)
		if err := tx.Raw(query).Row().Scan(&maxRev); err != nil {
			return 0, fmt.Errorf("read max rev for %s: %w", table, err)
		}
		if maxRev > seq {
			seq = maxRev
		}
	}

	for _, table := range models.SyncTables {
		var ids []string
		if err := tx.Table(table).
			Where("rev = ?", 0).
			Order("updated_at ASC, id ASC").
			Pluck("id", &ids).Error; err != nil {
			return 0, fmt.Errorf("list unversioned %s rows: %w", table, err)
		}
		for _, id := range ids {
			seq++
			update := fmt.Sprintf(`UPDATE %q SET rev = ? WHERE id = ?`, table)
			if err := tx.Exec(update, seq, id).Error; err != nil {
				return 0, fmt.Errorf("assign rev to %s row %q: %w", table, id, err)
			}
		}
	}
	return seq, nil
}

func newEpoch() (string, error) {
	var buf [16]byte
	if _, err := rand.Read(buf[:]); err != nil {
		return "", fmt.Errorf("generate sync epoch: %w", err)
	}
	return hex.EncodeToString(buf[:]), nil
}
