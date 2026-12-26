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

type syncMetaRow struct {
	ClearedAt int64  `gorm:"column:cleared_at"`
	Seq       int64  `gorm:"column:seq"`
	Epoch     string `gorm:"column:epoch"`
}

// Apply validates and upserts all records in payload in a single transaction.
func (r *SyncRepository) Apply(ctx context.Context, payload models.SyncPayload) error {
	_, err := r.ApplyWithResult(ctx, payload)
	return err
}

// ApplyWithResult validates and applies payload, reporting whether the write
// was ignored because the client had not seen a newer global clear marker.
//
// Every accepted write receives a new server revision. When payload.ClearedAt
// advances the global clear marker, all rows already stored on the server are
// physically deleted: they existed on the server when the clear happened, so
// clock skew must not let them survive. A push from a client that has not seen
// that clear marker yet is treated as stale and ignored (the client re-pulls
// the marker and retries) so an offline/clock-ahead device cannot resurrect
// cleared records.
func (r *SyncRepository) ApplyWithResult(
	ctx context.Context,
	payload models.SyncPayload,
) (bool, error) {
	normalizePayload(&payload)
	if err := validatePayload(payload); err != nil {
		return false, err
	}

	stale := false
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		meta, err := readSyncMeta(tx)
		if err != nil {
			return err
		}
		clearedAt := meta.ClearedAt
		seq := meta.Seq

		if payload.ClearedAt > clearedAt {
			clearedAt = payload.ClearedAt
			if err := clearEntities(tx); err != nil {
				return err
			}
		}

		// A client that has not seen the server's current clear marker cannot
		// contribute writes unless it is issuing a newer clear itself.
		stale = payload.KnownClearedAt < meta.ClearedAt && payload.ClearedAt <= meta.ClearedAt
		if !stale {
			if seq, err = upsertPayload(tx, payload, clearedAt, seq); err != nil {
				return err
			}
		}

		if clearedAt != meta.ClearedAt || seq != meta.Seq {
			if err := tx.Table("sync_meta").
				Where("id = ?", 1).
				Updates(map[string]any{
					"cleared_at": clearedAt,
					"seq":        seq,
				}).Error; err != nil {
				return fmt.Errorf("update sync_meta: %w", err)
			}
		}
		return nil
	})
	if err != nil {
		return false, err
	}
	return stale, nil
}

// ListSince returns every record whose server revision is greater than since
// and which is not hidden by the global clear marker, grouped by entity. The
// response carries the latest server cursor, clear marker and database epoch
// so clients can advance their cursor, wipe cleared records and detect a reset
// server database.
func (r *SyncRepository) ListSince(ctx context.Context, since int64) (models.SyncPayload, error) {
	var payload models.SyncPayload

	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		meta, err := readSyncMeta(tx)
		if err != nil {
			return err
		}
		payload.ClearedAt = meta.ClearedAt
		payload.Cursor = meta.Seq
		payload.Epoch = meta.Epoch

		return listPayload(tx, &payload, since, meta.ClearedAt)
	})
	if err != nil {
		return models.SyncPayload{}, err
	}

	return payload, nil
}

func readSyncMeta(tx *gorm.DB) (syncMetaRow, error) {
	var row syncMetaRow
	if err := tx.Table("sync_meta").
		Select("cleared_at, seq, epoch").
		Where("id = ?", 1).
		Take(&row).Error; err != nil {
		return syncMetaRow{}, fmt.Errorf("read sync meta: %w", err)
	}
	return row, nil
}

func validatePayload(payload models.SyncPayload) error {
	if payload.ClearedAt < 0 {
		return &ValidationError{Message: "clearedAt must not be negative"}
	}
	if payload.KnownClearedAt < 0 {
		return &ValidationError{Message: "knownClearedAt must not be negative"}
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
	return validateRecords(models.TableAppSettings, payload.AppSettings)
}

func clearEntities(tx *gorm.DB) error {
	for _, table := range models.SyncTables {
		if err := tx.Exec(fmt.Sprintf(`DELETE FROM %q`, table)).Error; err != nil {
			return fmt.Errorf("clear %s: %w", table, err)
		}
	}
	return nil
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
	seen := make(map[string]struct{}, len(records))
	for i, record := range records {
		if strings.TrimSpace(record.GetID()) == "" {
			return &ValidationError{
				Message: fmt.Sprintf("%s[%d]: id is required", table, i),
			}
		}
		if _, duplicate := seen[record.GetID()]; duplicate {
			return &ValidationError{
				Message: fmt.Sprintf("%s[%d]: duplicate id %q", table, i, record.GetID()),
			}
		}
		seen[record.GetID()] = struct{}{}
		if record.GetUpdatedAt() <= 0 {
			return &ValidationError{
				Message: fmt.Sprintf("%s[%d]: updatedAt must be greater than 0", table, i),
			}
		}
	}
	return nil
}

func upsertPayload(tx *gorm.DB, payload models.SyncPayload, clearedAt, seq int64) (int64, error) {
	var err error
	if seq, err = upsertTable(tx, models.TableMoods, payload.Moods, clearedAt, seq); err != nil {
		return seq, err
	}
	if seq, err = upsertTable(tx, models.TableScaleMetrics, payload.ScaleMetrics, clearedAt, seq); err != nil {
		return seq, err
	}
	if seq, err = upsertTable(tx, models.TableCheckIns, payload.CheckIns, clearedAt, seq); err != nil {
		return seq, err
	}
	if seq, err = upsertTable(tx, models.TableTags, payload.Tags, clearedAt, seq); err != nil {
		return seq, err
	}
	if seq, err = upsertTable(tx, models.TableTagGroups, payload.TagGroups, clearedAt, seq); err != nil {
		return seq, err
	}
	if seq, err = upsertTable(tx, models.TableAppSettings, payload.AppSettings, clearedAt, seq); err != nil {
		return seq, err
	}
	return seq, nil
}

func listPayload(tx *gorm.DB, payload *models.SyncPayload, since, clearedAt int64) error {
	var err error
	if payload.Moods, err = listTable[models.MoodEntry](tx, models.TableMoods, since, clearedAt); err != nil {
		return err
	}
	if payload.ScaleMetrics, err = listTable[models.ScaleMetric](tx, models.TableScaleMetrics, since, clearedAt); err != nil {
		return err
	}
	if payload.CheckIns, err = listTable[models.CheckIn](tx, models.TableCheckIns, since, clearedAt); err != nil {
		return err
	}
	if payload.Tags, err = listTable[models.Tag](tx, models.TableTags, since, clearedAt); err != nil {
		return err
	}
	if payload.TagGroups, err = listTable[models.TagGroup](tx, models.TableTagGroups, since, clearedAt); err != nil {
		return err
	}
	if payload.AppSettings, err = listTable[models.AppSettings](tx, models.TableAppSettings, since, clearedAt); err != nil {
		return err
	}
	return nil
}

// upsertTable applies valid records with last-write-wins semantics and returns
// the next server revision. Deletes win ties against active writes: an incoming
// active record at the same timestamp as a stored tombstone is rejected, while
// an incoming tombstone at the same timestamp replaces an active record.
//
// Replays are idempotent: writing the exact same active record (same timestamp
// and data) or the same tombstone again is a no-op and does not consume a
// revision, so retried pushes and startup reconciliation do not churn cursors.
func upsertTable[T syncable](
	tx *gorm.DB,
	table string,
	records []T,
	clearedAt, seq int64,
) (int64, error) {
	activeQuery := upsertQuery(table, false)
	tombstoneQuery := upsertQuery(table, true)

	for _, record := range records {
		// Records at or before the global clear marker are already covered by
		// the marker on every client and cannot affect visible state.
		if record.GetUpdatedAt() <= clearedAt {
			continue
		}
		data, err := json.Marshal(record)
		if err != nil {
			return seq, fmt.Errorf("encode %s record %q: %w", table, record.GetID(), err)
		}

		nextRev := seq + 1
		query := activeQuery
		if record.GetIsDeleted() {
			query = tombstoneQuery
		}
		result := tx.Exec(
			query,
			record.GetID(),
			record.GetUpdatedAt(),
			record.GetIsDeleted(),
			string(data),
			nextRev,
		)
		if result.Error != nil {
			return seq, fmt.Errorf("upsert %s record %q: %w", table, record.GetID(), result.Error)
		}
		if result.RowsAffected > 0 {
			seq = nextRev
		}
	}
	return seq, nil
}

func upsertQuery(table string, tombstone bool) string {
	// Keep the LWW predicates in SQL so skipped/no-op writes never consume a
	// revision. A newer timestamp always changes updated_at and is stored.
	var condition string
	if tombstone {
		// Deletes win ties against active rows, but replaying an existing
		// tombstone at the same timestamp is a no-op.
		condition = fmt.Sprintf(
			`excluded.updated_at > %q.updated_at
			OR (excluded.updated_at = %q.updated_at AND %q.is_deleted = 0)`,
			table,
			table,
			table,
		)
	} else {
		// Active vs active at an equal timestamp is accepted only when the data
		// actually differs; an identical replay keeps the server revision.
		condition = fmt.Sprintf(
			`excluded.updated_at > %q.updated_at
			OR (
				excluded.updated_at = %q.updated_at
				AND %q.is_deleted = 0
				AND excluded.data != %q.data
			)`,
			table,
			table,
			table,
			table,
		)
	}
	return fmt.Sprintf(`INSERT INTO %q (id, updated_at, is_deleted, data, rev)
		VALUES (?, ?, ?, ?, ?)
		ON CONFLICT(id) DO UPDATE SET
			updated_at = excluded.updated_at,
			is_deleted = excluded.is_deleted,
			data = excluded.data,
			rev = excluded.rev
		WHERE %s`, table, condition)
}

type rawRow struct {
	ID   string `gorm:"column:id"`
	Data string `gorm:"column:data"`
}

func listTable[T any](tx *gorm.DB, table string, since, clearedAt int64) ([]T, error) {
	var rows []rawRow
	if err := tx.Table(table).
		Select("id, data").
		Where("rev > ? AND updated_at > ?", since, clearedAt).
		Order("rev ASC").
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
