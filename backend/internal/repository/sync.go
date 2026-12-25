// Package repository contains database queries and sync persistence logic.
package repository

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"gorm.io/gorm"

	"github.com/gleb-28/my_mood/backend/internal/models"
)

type syncable interface {
	GetID() string
	GetUpdatedAt() int64
	GetIsDeleted() bool
}

// ValidationError reports a malformed sync payload.
type ValidationError struct {
	Message string
}

func (e *ValidationError) Error() string { return e.Message }

// SyncRepository stores and retrieves LWW sync records.
type SyncRepository struct {
	db *gorm.DB
}

// NewSyncRepository creates a sync repository backed by db.
func NewSyncRepository(db *gorm.DB) *SyncRepository {
	return &SyncRepository{db: db}
}

// Apply validates and upserts all records in payload in a single transaction.
func (r *SyncRepository) Apply(ctx context.Context, payload models.SyncPayload) error {
	normalizePayload(&payload)

	if payload.ClearedAt < 0 {
		return &ValidationError{Message: "clearedAt must not be negative"}
	}
	if err := validateRecords(models.TableMoods, payload.Moods); err != nil {
		return err
	}
	if err := validateRecords(models.TableScaleMetrics, payload.ScaleMetrics); err != nil {
		return err
	}
	if err := validateRecords(models.TableCheckIns, payload.CheckIns); err != nil {
		return err
	}
	if err := validateRecords(models.TableTags, payload.Tags); err != nil {
		return err
	}
	if err := validateRecords(models.TableTagGroups, payload.TagGroups); err != nil {
		return err
	}
	if err := validateRecords(models.TableAppSettings, payload.AppSettings); err != nil {
		return err
	}

	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		clearedAt, err := readClearedAt(tx)
		if err != nil {
			return err
		}
		if payload.ClearedAt > clearedAt {
			if err := tx.Table("sync_meta").
				Where("id = ?", 1).
				Update("cleared_at", payload.ClearedAt).Error; err != nil {
				return fmt.Errorf("update cleared_at: %w", err)
			}
			clearedAt = payload.ClearedAt
		}

		if err := upsertTable(tx, models.TableMoods, payload.Moods, clearedAt); err != nil {
			return err
		}
		if err := upsertTable(tx, models.TableScaleMetrics, payload.ScaleMetrics, clearedAt); err != nil {
			return err
		}
		if err := upsertTable(tx, models.TableCheckIns, payload.CheckIns, clearedAt); err != nil {
			return err
		}
		if err := upsertTable(tx, models.TableTags, payload.Tags, clearedAt); err != nil {
			return err
		}
		if err := upsertTable(tx, models.TableTagGroups, payload.TagGroups, clearedAt); err != nil {
			return err
		}
		if err := upsertTable(tx, models.TableAppSettings, payload.AppSettings, clearedAt); err != nil {
			return err
		}
		return nil
	})
}

// ListSince returns all records with updatedAt > since, grouped by entity.
// Records at or before the global clear marker are omitted (the marker itself
// is returned so clients wipe older local copies, including unknown ids).
func (r *SyncRepository) ListSince(ctx context.Context, since int64) (models.SyncPayload, error) {
	var payload models.SyncPayload

	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		clearedAt, err := readClearedAt(tx)
		if err != nil {
			return err
		}
		payload.ClearedAt = clearedAt
		if clearedAt > since {
			since = clearedAt
		}

		if payload.Moods, err = listTable[models.MoodEntry](tx, models.TableMoods, since); err != nil {
			return err
		}
		if payload.ScaleMetrics, err = listTable[models.ScaleMetric](tx, models.TableScaleMetrics, since); err != nil {
			return err
		}
		if payload.CheckIns, err = listTable[models.CheckIn](tx, models.TableCheckIns, since); err != nil {
			return err
		}
		if payload.Tags, err = listTable[models.Tag](tx, models.TableTags, since); err != nil {
			return err
		}
		if payload.TagGroups, err = listTable[models.TagGroup](tx, models.TableTagGroups, since); err != nil {
			return err
		}
		if payload.AppSettings, err = listTable[models.AppSettings](tx, models.TableAppSettings, since); err != nil {
			return err
		}
		return nil
	})
	if err != nil {
		return models.SyncPayload{}, err
	}

	return payload, nil
}

func readClearedAt(tx *gorm.DB) (int64, error) {
	var row struct {
		ClearedAt int64 `gorm:"column:cleared_at"`
	}
	if err := tx.Table("sync_meta").
		Select("cleared_at").
		Where("id = ?", 1).
		Take(&row).Error; err != nil {
		return 0, fmt.Errorf("read clear marker: %w", err)
	}
	return row.ClearedAt, nil
}

func normalizePayload(payload *models.SyncPayload) {
	for i := range payload.Moods {
		if payload.Moods[i].ScaleMetrics == nil {
			payload.Moods[i].ScaleMetrics = []models.ScaleMetricValue{}
		}
		if payload.Moods[i].CheckIns == nil {
			payload.Moods[i].CheckIns = []string{}
		}
		if payload.Moods[i].Tags == nil {
			payload.Moods[i].Tags = []string{}
		}
	}
	if payload.Moods == nil {
		payload.Moods = []models.MoodEntry{}
	}
	if payload.ScaleMetrics == nil {
		payload.ScaleMetrics = []models.ScaleMetric{}
	}
	if payload.CheckIns == nil {
		payload.CheckIns = []models.CheckIn{}
	}
	if payload.Tags == nil {
		payload.Tags = []models.Tag{}
	}
	if payload.TagGroups == nil {
		payload.TagGroups = []models.TagGroup{}
	}
	if payload.AppSettings == nil {
		payload.AppSettings = []models.AppSettings{}
	}
}

func validateRecords[T syncable](table string, records []T) error {
	for i, record := range records {
		if strings.TrimSpace(record.GetID()) == "" {
			return &ValidationError{
				Message: fmt.Sprintf("%s[%d]: id is required", table, i),
			}
		}
		if record.GetUpdatedAt() <= 0 {
			return &ValidationError{
				Message: fmt.Sprintf("%s[%d]: updatedAt must be greater than 0", table, i),
			}
		}
	}
	return nil
}

func upsertTable[T syncable](tx *gorm.DB, table string, records []T, clearedAt int64) error {
	if len(records) == 0 {
		return nil
	}

	query := fmt.Sprintf(`INSERT INTO %q (id, updated_at, is_deleted, data)
		VALUES (?, ?, ?, ?)
		ON CONFLICT(id) DO UPDATE SET
			updated_at = excluded.updated_at,
			is_deleted = excluded.is_deleted,
			data = excluded.data
		WHERE excluded.updated_at >= %q.updated_at`, table, table)

	for _, record := range records {
		// A stale active write from a device that has not seen the latest clear
		// marker must not resurrect a cleared record.
		if !record.GetIsDeleted() && record.GetUpdatedAt() <= clearedAt {
			continue
		}
		data, err := json.Marshal(record)
		if err != nil {
			return fmt.Errorf("encode %s record %q: %w", table, record.GetID(), err)
		}
		if err := tx.Exec(
			query,
			record.GetID(),
			record.GetUpdatedAt(),
			record.GetIsDeleted(),
			string(data),
		).Error; err != nil {
			return fmt.Errorf("upsert %s record %q: %w", table, record.GetID(), err)
		}
	}
	return nil
}

type rawRow struct {
	ID        string `gorm:"column:id"`
	UpdatedAt int64  `gorm:"column:updated_at"`
	IsDeleted bool   `gorm:"column:is_deleted"`
	Data      string `gorm:"column:data"`
}

func listTable[T any](tx *gorm.DB, table string, since int64) ([]T, error) {
	var rows []rawRow
	if err := tx.Table(table).
		Select("id, updated_at, is_deleted, data").
		Where("updated_at > ?", since).
		Order("updated_at ASC").
		Scan(&rows).Error; err != nil {
		return nil, fmt.Errorf("query %s: %w", table, err)
	}

	records := make([]T, 0, len(rows))
	for _, row := range rows {
		var record T
		if err := json.Unmarshal([]byte(row.Data), &record); err != nil {
			return nil, fmt.Errorf("decode %s record %q: %w", table, row.ID, err)
		}
		records = append(records, record)
	}
	return records, nil
}
