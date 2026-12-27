package database

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"strings"

	"gorm.io/gorm"

	"github.com/gleb-28/my_mood/backend/internal/models"
)

// Migrate creates the current sync schema: one table per syncable entity with
// server-owned revisions and indexes, plus the singleton sync_meta row holding
// the clear marker, global sequence and stable database epoch.
func Migrate(db *gorm.DB) error {
	if err := ensureEntityTables(db); err != nil {
		return err
	}
	if err := ensureSyncMeta(db); err != nil {
		return err
	}

	return db.Transaction(func(tx *gorm.DB) error {
		var epoch string
		if err := tx.Raw(`SELECT epoch FROM "sync_meta" WHERE id = 1`).Row().Scan(&epoch); err != nil {
			return fmt.Errorf("read sync_meta: %w", err)
		}
		if strings.TrimSpace(epoch) != "" {
			return nil
		}

		epoch, err := newEpoch()
		if err != nil {
			return err
		}
		if err := tx.Exec(`UPDATE "sync_meta" SET epoch = ? WHERE id = 1`, epoch).Error; err != nil {
			return fmt.Errorf("initialize sync epoch: %w", err)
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

	if err := db.Exec(`INSERT OR IGNORE INTO "sync_meta" (id, cleared_at, seq, epoch) VALUES (1, 0, 0, '')`).Error; err != nil {
		return fmt.Errorf("initialize sync_meta: %w", err)
	}
	return nil
}

func newEpoch() (string, error) {
	var buf [16]byte
	if _, err := rand.Read(buf[:]); err != nil {
		return "", fmt.Errorf("generate sync epoch: %w", err)
	}
	return hex.EncodeToString(buf[:]), nil
}
