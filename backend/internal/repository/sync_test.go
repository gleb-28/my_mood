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

func findMood(t *testing.T, moods []models.MoodEntry, id string) models.MoodEntry {
	t.Helper()
	for _, mood := range moods {
		if mood.ID == id {
			return mood
		}
	}
	t.Fatalf("mood %q not found in %+v", id, moods)
	return models.MoodEntry{}
}

func countStoredRows(t *testing.T, repo *SyncRepository, table string) int64 {
	t.Helper()
	var count int64
	if err := repo.db.Table(table).Count(&count).Error; err != nil {
		t.Fatalf("count %s rows: %v", table, err)
	}
	return count
}

func TestApplyAndListSinceUsesServerRevisions(t *testing.T) {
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
	if all.Cursor != 7 {
		t.Errorf("Cursor = %d, want 7 (one revision per accepted record)", all.Cursor)
	}
	if len(all.Moods) != 2 {
		t.Fatalf("len(Moods) = %d, want 2", len(all.Moods))
	}
	newer := findMood(t, all.Moods, "mood-2")
	if newer.Note != "newer" || newer.Score != 5 || newer.Timestamp != 2000 || newer.Day != "2026-12-24" {
		t.Errorf("Mood field roundtrip mismatch: %+v", newer)
	}
	if len(newer.ScaleMetrics) != 1 || newer.ScaleMetrics[0].Value != 4 {
		t.Errorf("ScaleMetrics roundtrip mismatch: %+v", newer.ScaleMetrics)
	}
	older := findMood(t, all.Moods, "mood-1")
	if older.ScaleMetrics == nil || older.CheckIns == nil || older.Tags == nil {
		t.Errorf("empty mood arrays should not be nil: %+v", older)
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

	afterCursor, err := repo.ListSince(ctx, all.Cursor)
	if err != nil {
		t.Fatalf("ListSince(cursor) error = %v", err)
	}
	if afterCursor.Cursor != all.Cursor {
		t.Errorf("empty ListSince Cursor = %d, want %d", afterCursor.Cursor, all.Cursor)
	}
	if len(afterCursor.Moods) != 0 || len(afterCursor.ScaleMetrics) != 0 || len(afterCursor.CheckIns) != 0 ||
		len(afterCursor.Tags) != 0 || len(afterCursor.TagGroups) != 0 || len(afterCursor.AppSettings) != 0 {
		t.Errorf("ListSince(cursor) should be empty: %+v", afterCursor)
	}
	if afterCursor.Moods == nil || afterCursor.ScaleMetrics == nil || afterCursor.CheckIns == nil ||
		afterCursor.Tags == nil || afterCursor.TagGroups == nil || afterCursor.AppSettings == nil {
		t.Errorf("ListSince() returned nil slices, want empty arrays: %+v", afterCursor)
	}

	// Rev 1 is mood-2, so since=1 returns every later record but not mood-2.
	afterRev1, err := repo.ListSince(ctx, 1)
	if err != nil {
		t.Fatalf("ListSince(1) error = %v", err)
	}
	if len(afterRev1.Moods) != 1 || afterRev1.Moods[0].ID != "mood-1" {
		t.Errorf("ListSince(1).Moods = %+v, want only mood-1", afterRev1.Moods)
	}
	if len(afterRev1.ScaleMetrics) != 1 || len(afterRev1.Tags) != 1 || len(afterRev1.AppSettings) != 1 {
		t.Errorf("ListSince(1) should include later tables: %+v", afterRev1)
	}

	// A new record with an older client timestamp still gets a newer server
	// revision, so incremental pulls cannot miss it because of clock skew.
	if err := repo.Apply(ctx, models.SyncPayload{
		Moods: []models.MoodEntry{
			{SyncMeta: models.SyncMeta{ID: "skewed", UpdatedAt: 50}, Note: "old clock"},
		},
	}); err != nil {
		t.Fatalf("Apply(skewed) error = %v", err)
	}
	afterAll, err := repo.ListSince(ctx, all.Cursor)
	if err != nil {
		t.Fatalf("ListSince(old cursor) error = %v", err)
	}
	if afterAll.Cursor != 8 {
		t.Errorf("Cursor after skewed insert = %d, want 8", afterAll.Cursor)
	}
	if len(afterAll.Moods) != 1 || afterAll.Moods[0].ID != "skewed" {
		t.Errorf("incremental pull missed older-timestamp record: %+v", afterAll.Moods)
	}
}

func TestApplyLastWriteWinsAndSoftDelete(t *testing.T) {
	repo := newTestRepository(t)
	ctx := context.Background()

	applyMood := func(id string, updatedAt int64, note string, deleted bool) {
		t.Helper()
		err := repo.Apply(ctx, models.SyncPayload{
			Moods: []models.MoodEntry{
				{
					SyncMeta: models.SyncMeta{ID: id, UpdatedAt: updatedAt, IsDeleted: deleted},
					Note:     note,
				},
			},
		})
		if err != nil {
			t.Fatalf("Apply(%s updatedAt=%d) error = %v", id, updatedAt, err)
		}
	}

	applyMood("mood-1", 200, "newer", false)
	applyMood("mood-1", 100, "stale", false)

	result, err := repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if len(result.Moods) != 1 || result.Moods[0].Note != "newer" {
		t.Fatalf("after stale write, Moods = %+v, want newer note", result.Moods)
	}

	// Equal active writes replace each other (last writer wins), and must bump
	// the server revision so other devices pull the update.
	cursorBefore := result.Cursor
	applyMood("mood-1", 200, "equal", false)
	result, err = repo.ListSince(ctx, cursorBefore)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if len(result.Moods) != 1 || result.Moods[0].Note != "equal" {
		t.Errorf("equal updatedAt should overwrite and get a new revision, got %+v", result.Moods)
	}

	applyMood("mood-1", 300, "", true)
	result, err = repo.ListSince(ctx, cursorBefore+1)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if len(result.Moods) != 1 || !result.Moods[0].IsDeleted || result.Moods[0].UpdatedAt != 300 {
		t.Errorf("soft-deleted record = %+v, want tombstone at updatedAt 300", result.Moods)
	}

	// Delete wins ties: an active write at the tombstone timestamp cannot
	// resurrect the record, while a newer active write legitimately restores it.
	cursorAfterDelete := result.Cursor
	applyMood("mood-1", 300, "resurrect attempt", false)
	restoredAttempt, err := repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if len(restoredAttempt.Moods) != 1 || !restoredAttempt.Moods[0].IsDeleted {
		t.Errorf("active write tied with tombstone should be rejected: %+v", restoredAttempt.Moods)
	}
	if restoredAttempt.Cursor != cursorAfterDelete {
		t.Errorf("rejected write changed cursor = %d, want %d", restoredAttempt.Cursor, cursorAfterDelete)
	}
	applyMood("mood-1", 301, "restored", false)
	restored, err := repo.ListSince(ctx, cursorAfterDelete)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if len(restored.Moods) != 1 || restored.Moods[0].Note != "restored" || restored.Moods[0].IsDeleted {
		t.Errorf("newer active write should restore record: %+v", restored.Moods)
	}

	// Equal active vs active is allowed; a tombstone at the same timestamp
	// overwrites it.
	applyMood("mood-2", 400, "active", false)
	cursorBeforeTieDelete := restored.Cursor + 1
	applyMood("mood-2", 400, "", true)
	tieDeleted, err := repo.ListSince(ctx, cursorBeforeTieDelete)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if len(tieDeleted.Moods) != 1 || !tieDeleted.Moods[0].IsDeleted {
		t.Errorf("tombstone tied with active should win: %+v", tieDeleted.Moods)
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
	for _, table := range models.SyncTables {
		if count := countStoredRows(t, repo, table); count != 0 {
			t.Errorf("table %s still has %d physical rows after clear, want 0", table, count)
		}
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

	// An edit newer than the clear marker is a legitimate new record once the
	// pushing client has seen the clear marker.
	apply(models.SyncPayload{
		KnownClearedAt: 500,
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

	// A new record sent together with a clear marker is accepted when newer.
	apply(models.SyncPayload{
		ClearedAt:      800,
		KnownClearedAt: 700,
		Moods: []models.MoodEntry{
			{SyncMeta: models.SyncMeta{ID: "same-batch", UpdatedAt: 900}, Note: "new"},
			{SyncMeta: models.SyncMeta{ID: "stale-batch", UpdatedAt: 800}, Note: "stale"},
		},
	})
	all, err = repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if len(all.Moods) != 1 || all.Moods[0].ID != "same-batch" {
		t.Errorf("same-batch clear result = %+v, want only same-batch", all.Moods)
	}
}

func TestClearMarkerDeletesAllRowsAndRejectsStalePushes(t *testing.T) {
	repo := newTestRepository(t)
	ctx := context.Background()

	apply := func(payload models.SyncPayload) {
		t.Helper()
		if err := repo.Apply(ctx, payload); err != nil {
			t.Fatalf("Apply() error = %v", err)
		}
	}

	// A row from a device with a clock ahead of the clearing device is already
	// on the server, so clearing must physically delete it even though its
	// client timestamp is newer than clearedAt.
	apply(models.SyncPayload{
		Moods: []models.MoodEntry{
			{SyncMeta: models.SyncMeta{ID: "future-mood", UpdatedAt: 900}, Note: "future"},
		},
	})
	beforeClear, err := repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}

	apply(models.SyncPayload{ClearedAt: 500})

	all, err := repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if all.ClearedAt != 500 {
		t.Errorf("ClearedAt = %d, want 500", all.ClearedAt)
	}
	if len(all.Moods) != 0 {
		t.Fatalf("clear should physically delete all rows, got %+v", all.Moods)
	}
	for _, table := range models.SyncTables {
		if count := countStoredRows(t, repo, table); count != 0 {
			t.Fatalf("table %s still has %d physical rows after clear, want 0", table, count)
		}
	}
	if all.Cursor != beforeClear.Cursor {
		t.Errorf("clear without new writes changed cursor = %d, want %d", all.Cursor, beforeClear.Cursor)
	}

	incremental, err := repo.ListSince(ctx, beforeClear.Cursor)
	if err != nil {
		t.Fatalf("ListSince(beforeClear) error = %v", err)
	}
	if incremental.ClearedAt != 500 || len(incremental.Moods) != 0 {
		t.Errorf("incremental pull after clear = %+v, want clear marker and no rows", incremental)
	}

	// A device that has not seen the clear marker cannot upload active rows,
	// even with timestamps newer than the marker (e.g. skewed clock).
	stale, err := repo.ApplyWithResult(ctx, models.SyncPayload{
		Moods: []models.MoodEntry{
			{SyncMeta: models.SyncMeta{ID: "future-mood", UpdatedAt: 900}, Note: "resurrect"},
		},
	})
	if err != nil {
		t.Fatalf("ApplyWithResult(stale) error = %v", err)
	}
	if !stale {
		t.Error("ApplyWithResult() stale = false, want true for client with old clear marker")
	}
	afterStale, err := repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if len(afterStale.Moods) != 0 {
		t.Errorf("stale push should not resurrect cleared row: %+v", afterStale.Moods)
	}
	if count := countStoredRows(t, repo, models.TableMoods); count != 0 {
		t.Errorf("stale push wrote %d mood rows, want 0", count)
	}

	// A client that has seen the clear marker can upload a genuinely new
	// post-clear record, even if its local clock is ahead.
	stale, err = repo.ApplyWithResult(ctx, models.SyncPayload{
		KnownClearedAt: 500,
		Moods: []models.MoodEntry{
			{SyncMeta: models.SyncMeta{ID: "future-mood", UpdatedAt: 901}, Note: "newer"},
		},
	})
	if err != nil {
		t.Fatalf("ApplyWithResult(post-clear) error = %v", err)
	}
	if stale {
		t.Error("ApplyWithResult() stale = true for client that saw the clear marker")
	}
	accepted, err := repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if len(accepted.Moods) != 1 || accepted.Moods[0].IsDeleted || accepted.Moods[0].Note != "newer" {
		t.Errorf("newer post-clear edit should be accepted: %+v", accepted.Moods)
	}

	// Advancing the clear marker deletes every stored row, including post-clear
	// edits made before the newer clear.
	apply(models.SyncPayload{ClearedAt: 1000})
	afterSecondClear, err := repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if len(afterSecondClear.Moods) != 0 || afterSecondClear.ClearedAt != 1000 {
		t.Errorf("second clear = %+v, want empty moods and clearedAt 1000", afterSecondClear)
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

	err = repo.Apply(ctx, models.SyncPayload{ClearedAt: -1})
	if !errors.As(err, &validationErr) {
		t.Fatalf("Apply() with negative clearedAt error = %v, want *ValidationError", err)
	}

	err = repo.Apply(ctx, models.SyncPayload{KnownClearedAt: -1})
	if !errors.As(err, &validationErr) {
		t.Fatalf("Apply() with negative knownClearedAt error = %v, want *ValidationError", err)
	}
}

func TestApplyIdenticalReplaysDoNotAdvanceRevisions(t *testing.T) {
	repo := newTestRepository(t)
	ctx := context.Background()

	payload := models.SyncPayload{
		Moods: []models.MoodEntry{
			{
				SyncMeta:  models.SyncMeta{ID: "mood-1", UpdatedAt: 200},
				Timestamp: 1000,
				Score:     4,
				Note:      "same",
			},
		},
	}
	if err := repo.Apply(ctx, payload); err != nil {
		t.Fatalf("Apply(initial) error = %v", err)
	}
	initial, err := repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince() error = %v", err)
	}
	if initial.Cursor == 0 {
		t.Fatal("initial push did not assign a revision")
	}

	// Retrying the exact same active payload is a no-op: no new revision, no
	// change returned to other clients.
	if err := repo.Apply(ctx, payload); err != nil {
		t.Fatalf("Apply(replay) error = %v", err)
	}
	afterReplay, err := repo.ListSince(ctx, initial.Cursor)
	if err != nil {
		t.Fatalf("ListSince(replay) error = %v", err)
	}
	if afterReplay.Cursor != initial.Cursor {
		t.Errorf("Cursor after identical replay = %d, want %d", afterReplay.Cursor, initial.Cursor)
	}
	if len(afterReplay.Moods) != 0 {
		t.Errorf("identical replay re-emitted records: %+v", afterReplay.Moods)
	}

	// Equal active timestamp with changed data is still LWW-accepted and bumps
	// the revision so other clients see the update.
	changed := models.SyncPayload{
		Moods: []models.MoodEntry{
			{
				SyncMeta:  models.SyncMeta{ID: "mood-1", UpdatedAt: 200},
				Timestamp: 1000,
				Score:     4,
				Note:      "changed",
			},
		},
	}
	if err := repo.Apply(ctx, changed); err != nil {
		t.Fatalf("Apply(changed) error = %v", err)
	}
	afterChange, err := repo.ListSince(ctx, initial.Cursor)
	if err != nil {
		t.Fatalf("ListSince(changed) error = %v", err)
	}
	if afterChange.Cursor != initial.Cursor+1 {
		t.Errorf("Cursor after equal-timestamp change = %d, want %d", afterChange.Cursor, initial.Cursor+1)
	}
	if len(afterChange.Moods) != 1 || afterChange.Moods[0].Note != "changed" {
		t.Errorf("equal-timestamp change = %+v, want changed note", afterChange.Moods)
	}

	// Replaying the same tombstone is also a no-op.
	tombstone := models.SyncPayload{
		Moods: []models.MoodEntry{
			{
				SyncMeta:  models.SyncMeta{ID: "mood-1", UpdatedAt: 300, IsDeleted: true},
				Timestamp: 1000,
				Score:     4,
			},
		},
	}
	if err := repo.Apply(ctx, tombstone); err != nil {
		t.Fatalf("Apply(tombstone) error = %v", err)
	}
	afterDelete, err := repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince(tombstone) error = %v", err)
	}
	if err := repo.Apply(ctx, tombstone); err != nil {
		t.Fatalf("Apply(tombstone replay) error = %v", err)
	}
	afterDeleteReplay, err := repo.ListSince(ctx, 0)
	if err != nil {
		t.Fatalf("ListSince(tombstone replay) error = %v", err)
	}
	if afterDeleteReplay.Cursor != afterDelete.Cursor {
		t.Errorf("Cursor after tombstone replay = %d, want %d", afterDeleteReplay.Cursor, afterDelete.Cursor)
	}
}

func TestApplyRejectsDuplicateIDsWithinTable(t *testing.T) {
	repo := newTestRepository(t)
	ctx := context.Background()

	err := repo.Apply(ctx, models.SyncPayload{
		Moods: []models.MoodEntry{
			{SyncMeta: models.SyncMeta{ID: "dup", UpdatedAt: 10}, Note: "first"},
			{SyncMeta: models.SyncMeta{ID: "dup", UpdatedAt: 20}, Note: "second"},
		},
	})
	var validationErr *ValidationError
	if !errors.As(err, &validationErr) {
		t.Fatalf("Apply(duplicate ids) error = %v, want *ValidationError", err)
	}
	result, listErr := repo.ListSince(ctx, 0)
	if listErr != nil {
		t.Fatalf("ListSince() error = %v", listErr)
	}
	if len(result.Moods) != 0 || result.Cursor != 0 {
		t.Errorf("duplicate batch should not write anything: moods=%+v cursor=%d", result.Moods, result.Cursor)
	}
}
