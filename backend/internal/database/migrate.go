package database

import (
	"fmt"

	"gorm.io/gorm"

	"github.com/gleb-28/my_mood/backend/internal/models"
)

// Migrate creates the sync tables and their updated_at indexes if missing.
func Migrate(db *gorm.DB) error {
	for _, table := range models.SyncTables {
		createTable := fmt.Sprintf(`CREATE TABLE IF NOT EXISTS %q (
			id TEXT PRIMARY KEY,
			updated_at INTEGER NOT NULL,
			is_deleted INTEGER NOT NULL DEFAULT 0,
			data TEXT NOT NULL
		)`, table)
		if err := db.Exec(createTable).Error; err != nil {
			return fmt.Errorf("create table %s: %w", table, err)
		}

		indexName := "idx_" + table + "_updated_at"
		createIndex := fmt.Sprintf(
			`CREATE INDEX IF NOT EXISTS %q ON %q (updated_at)`,
			indexName,
			table,
		)
		if err := db.Exec(createIndex).Error; err != nil {
			return fmt.Errorf("create index %s: %w", indexName, err)
		}
	}

	createMeta := `CREATE TABLE IF NOT EXISTS "sync_meta" (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		cleared_at INTEGER NOT NULL DEFAULT 0
	)`
	if err := db.Exec(createMeta).Error; err != nil {
		return fmt.Errorf("create table sync_meta: %w", err)
	}
	if err := db.Exec(`INSERT OR IGNORE INTO "sync_meta" (id, cleared_at) VALUES (1, 0)`).Error; err != nil {
		return fmt.Errorf("initialize sync_meta: %w", err)
	}
	return nil
}
