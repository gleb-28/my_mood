package repository

import (
	"context"
	"errors"
	"path/filepath"
	"testing"

	"github.com/gleb-28/my_mood/backend/internal/database"
	"github.com/gleb-28/my_mood/backend/internal/models"
)

func newTestRepository(t *testing.T) *SyncRepository {
	t.Helper()

	db, err := database.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatalf("database.Open() error = %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("db.DB() error = %v", err)
	}
	t.Cleanup(func() {
		_ = sqlDB.Close()
	})

	if err := database.Migrate(db); err != nil {
		t.Fatalf("database.Migrate() error = %v", err)
	}

	return NewSyncRepository(db)
}

func TestApplyAndListSince(t *testing.T) {
	repo := newTestRepository(t)
	ctx := context.Background()

	payload := models.SyncPayload{
		Moods: []models.MoodEntry{
			{
				SyncMeta:  models.SyncMeta{ID: "mood-2", UpdatedAt: 200},
				Day:       "2026-12-24",
				Timestamp: 2000,
				LoggedAt:  2100,
				Score:     5,
				Note:      "newer",
				ScaleMetrics: []models.ScaleMetricValue{
					{ScaleMetricID: "preset-stress", Value: 4},
				},
				CheckIns: []string{"check-in-1"},
				Tags:     []string{"tag-1"},
			},
			{
				SyncMeta:  models.SyncMeta{ID: "mood-1", UpdatedAt: 100},
				Timestamp: 1000,
				LoggedAt:  1100,
				Score:     2,
				Note:      "older",
			},
		},
		ScaleMetrics: []models.ScaleMetric{
			{
				SyncMeta: models.SyncMeta{ID: "metric-1", UpdatedAt: 110},
				Label:    "Energy",
				Min:      1,
				Max:      10,
				Icon:     "bolt",
				Color:    "#F2A900",
				IsPreset: true,
			},
		},
		CheckIns: []models.CheckIn{
			{
				SyncMeta: models.SyncMeta{ID: "check-in-1", UpdatedAt: 120},
				Label:    "Exercise",
				Icon:     "fitness",
				Color:    "#4ADD82",
			},
		},
		Tags: []models.Tag{
			{
				SyncMeta: models.SyncMeta{ID: "tag-1", UpdatedAt: 130},
				Label:    "Work",
				GroupID:  "group-1",
			},
		},
		TagGroups: []models.TagGroup{
			{
				SyncMeta: models.SyncMeta{ID: "group-1", UpdatedAt: 140},
				Label:    "Life",
				Order:    1,
				Color:    "#123458",
			},
		},
		AppSettings: []models.AppSettings{
			{
				SyncMeta:     models.SyncMeta{ID: "singleton", UpdatedAt: 150},
				WeekStartDay: 1,
			},
		},
	}

	if err := repo.Apply(ctx, payload); err != nil {
		t.Fatalf("Apply() error = %v", err)
	}

	all, err := repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}

	if len(all.Moods) != 2 {
		t.Fatalf("len(Moods) = %d, want 2", len(all.Moods))
	}
	if all.Moods[0].ID != "mood-1" || all.Moods[1].ID != "mood-2" {
		t.Errorf("Moods order = [%s, %s], want [mood-1, mood-2]", all.Moods[0].ID, all.Moods[1].ID)
	}
	if all.Moods[1].Note != "newer" || all.Moods[1].Score != 5 || all.Moods[1].Timestamp != 2000 || all.Moods[1].Day != "2026-12-24" {
		t.Errorf("Mood field roundtrip mismatch: %+v", all.Moods[1])
	}
	if len(all.Moods[1].ScaleMetrics) != 1 || all.Moods[1].ScaleMetrics[0].Value != 4 {
		t.Errorf("ScaleMetrics roundtrip mismatch: %+v", all.Moods[1].ScaleMetrics)
	}
	if all.Moods[0].ScaleMetrics == nil || all.Moods[0].CheckIns == nil || all.Moods[0].Tags == nil {
		t.Errorf("empty mood arrays should not be nil: %+v", all.Moods[0])
	}
	if len(all.ScaleMetrics) != 1 || all.ScaleMetrics[0].Label != "Energy" || !all.ScaleMetrics[0].IsPreset {
		t.Errorf("ScaleMetrics = %+v", all.ScaleMetrics)
	}
	if len(all.CheckIns) != 1 || all.CheckIns[0].Label != "Exercise" {
		t.Errorf("CheckIns = %+v", all.CheckIns)
	}
	if len(all.Tags) != 1 || all.Tags[0].GroupID != "group-1" {
		t.Errorf("Tags = %+v", all.Tags)
	}
	if len(all.TagGroups) != 1 || all.TagGroups[0].Order != 1 {
		t.Errorf("TagGroups = %+v", all.TagGroups)
	}
	if len(all.AppSettings) != 1 || all.AppSettings[0].WeekStartDay != 1 {
		t.Errorf("AppSettings = %+v", all.AppSettings)
	}

	after100, err := repo.ListSince(ctx, 100)
	if err != nil {
		t.Fatalf("ListSince(100) error = %v", err)
	}
	if len(after100.Moods) != 1 || after100.Moods[0].ID != "mood-2" {
		t.Errorf("ListSince(100).Moods = %+v, want only mood-2", after100.Moods)
	}

	after200, err := repo.ListSince(ctx, 200)
	if err != nil {
		t.Fatalf("ListSince(200) error = %v", err)
	}
	if after200.Moods == nil || after200.ScaleMetrics == nil || after200.CheckIns == nil ||
		after200.Tags == nil || after200.TagGroups == nil || after200.AppSettings == nil {
		t.Errorf("ListSince() returned nil slices, want empty arrays: %+v", after200)
	}
	if len(after200.Moods) != 0 {
		t.Errorf("ListSince(200).Moods = %+v, want empty", after200.Moods)
	}
}

func TestApplyLastWriteWinsAndSoftDelete(t *testing.T) {
	repo := newTestRepository(t)
	ctx := context.Background()

	applyMood := func(updatedAt int64, note string, deleted bool) {
		t.Helper()
		err := repo.Apply(ctx, models.SyncPayload{
			Moods: []models.MoodEntry{
				{
					SyncMeta: models.SyncMeta{ID: "mood-1", UpdatedAt: updatedAt, IsDeleted: deleted},
					Note:     note,
				},
			},
		})
		if err != nil {
			t.Fatalf("Apply(updatedAt=%d) error = %v", updatedAt, err)
		}
	}

	applyMood(200, "newer", false)
	applyMood(100, "stale", false)

	result, err := repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if len(result.Moods) != 1 || result.Moods[0].Note != "newer" {
		t.Fatalf("after stale write, Moods = %+v, want newer note", result.Moods)
	}

	applyMood(200, "equal", false)
	result, err = repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if result.Moods[0].Note != "equal" {
		t.Errorf("equal updatedAt should overwrite, got note %q", result.Moods[0].Note)
	}

	applyMood(300, "", true)
	result, err = repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if len(result.Moods) != 1 || !result.Moods[0].IsDeleted || result.Moods[0].UpdatedAt != 300 {
		t.Errorf("soft-deleted record = %+v, want tombstone at updatedAt 300", result.Moods)
	}

	tombstones, err := repo.ListSince(ctx, 250)
	if err != nil {
		t.Fatalf("ListSince(250) error = %v", err)
	}
	if len(tombstones.Moods) != 1 || !tombstones.Moods[0].IsDeleted {
		t.Errorf("ListSince(250).Moods = %+v, want the tombstone", tombstones.Moods)
	}
}

func TestClearMarkerWipesOldRecordsAndRejectsStaleWrites(t *testing.T) {
	repo := newTestRepository(t)
	ctx := context.Background()

	apply := func(payload models.SyncPayload) {
		t.Helper()
		if err := repo.Apply(ctx, payload); err != nil {
			t.Fatalf("Apply() error = %v", err)
		}
	}

	apply(models.SyncPayload{
		Moods: []models.MoodEntry{
			{
				SyncMeta: models.SyncMeta{ID: "old-mood", UpdatedAt: 100},
				Note:     "old",
			},
		},
		ScaleMetrics: []models.ScaleMetric{
			{
				SyncMeta: models.SyncMeta{ID: "old-metric", UpdatedAt: 120},
				Label:    "Old",
			},
		},
	})

	apply(models.SyncPayload{ClearedAt: 500})

	all, err := repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if all.ClearedAt != 500 {
		t.Errorf("ClearedAt = %d, want 500", all.ClearedAt)
	}
	if len(all.Moods) != 0 || len(all.ScaleMetrics) != 0 {
		t.Errorf("records at/before clear marker should be hidden: %+v", all)
	}

	// A device that has not pulled the clear yet must not resurrect old rows.
	apply(models.SyncPayload{
		Moods: []models.MoodEntry{
			{SyncMeta: models.SyncMeta{ID: "old-mood", UpdatedAt: 400}, Note: "stale"},
			{SyncMeta: models.SyncMeta{ID: "at-marker", UpdatedAt: 500}, Note: "stale"},
		},
	})
	all, err = repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if len(all.Moods) != 0 {
		t.Errorf("stale active writes after clear should be ignored: %+v", all.Moods)
	}

	// An edit newer than the clear marker is a legitimate new record.
	apply(models.SyncPayload{
		Moods: []models.MoodEntry{
			{SyncMeta: models.SyncMeta{ID: "new-mood", UpdatedAt: 600}, Note: "after"},
		},
	})
	all, err = repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if len(all.Moods) != 1 || all.Moods[0].ID != "new-mood" || all.Moods[0].Note != "after" {
		t.Fatalf("post-clear mood = %+v, want new-mood", all.Moods)
	}

	// Clear markers only move forward.
	apply(models.SyncPayload{ClearedAt: 300})
	all, err = repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if all.ClearedAt != 500 {
		t.Errorf("ClearedAt after older marker = %d, want 500", all.ClearedAt)
	}

	apply(models.SyncPayload{ClearedAt: 700})
	all, err = repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if all.ClearedAt != 700 || len(all.Moods) != 0 {
		t.Errorf("after newer clear, ClearedAt=%d moods=%+v, want 700 and empty", all.ClearedAt, all.Moods)
	}
}

func TestApplyRejectsInvalidPayloadAtomically(t *testing.T) {
	repo := newTestRepository(t)
	ctx := context.Background()

	err := repo.Apply(ctx, models.SyncPayload{
		Moods: []models.MoodEntry{
			{SyncMeta: models.SyncMeta{ID: "valid-mood", UpdatedAt: 10}},
		},
		Tags: []models.Tag{
			{SyncMeta: models.SyncMeta{ID: "", UpdatedAt: 20}},
		},
	})

	var validationErr *ValidationError
	if !errors.As(err, &validationErr) {
		t.Fatalf("Apply() error = %v, want *ValidationError", err)
	}

	result, listErr := repo.ListSince(ctx, 0)
	if listErr != nil {
		t.Fatalf("ListSince() error = %v", listErr)
	}
	if len(result.Moods) != 0 || len(result.Tags) != 0 {
		t.Errorf("invalid batch should not write any records: %+v", result)
	}

	err = repo.Apply(ctx, models.SyncPayload{
		Moods: []models.MoodEntry{
			{SyncMeta: models.SyncMeta{ID: "missing-timestamp", UpdatedAt: 0}},
		},
	})
	if !errors.As(err, &validationErr) {
		t.Fatalf("Apply() with updatedAt=0 error = %v, want *ValidationError", err)
	}
}
