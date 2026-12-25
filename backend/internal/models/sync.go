package models

const (
	TableMoods        = "moods"
	TableScaleMetrics = "scale_metrics"
	TableCheckIns     = "check_ins"
	TableTags         = "tags"
	TableTagGroups    = "tag_groups"
	TableAppSettings  = "app_settings"
)

// SyncTables lists the tables that hold syncable records.
var SyncTables = []string{
	TableMoods,
	TableScaleMetrics,
	TableCheckIns,
	TableTags,
	TableTagGroups,
	TableAppSettings,
}

// SyncMeta is the metadata carried by every synced record.
type SyncMeta struct {
	ID        string `json:"id"`
	UpdatedAt int64  `json:"updatedAt"`
	IsDeleted bool   `json:"isDeleted"`
}

// GetID returns the record id (used by the sync repository).
func (m SyncMeta) GetID() string { return m.ID }

// GetUpdatedAt returns the LWW timestamp in Unix milliseconds.
func (m SyncMeta) GetUpdatedAt() int64 { return m.UpdatedAt }

// GetIsDeleted returns whether the record is a soft-deleted tombstone.
func (m SyncMeta) GetIsDeleted() bool { return m.IsDeleted }

// ScaleMetricValue is a metric value embedded in a mood entry.
type ScaleMetricValue struct {
	ScaleMetricID string  `json:"scaleMetricId"`
	Value         float64 `json:"value"`
}

// MoodEntry mirrors the frontend MoodEntry record plus sync metadata.
type MoodEntry struct {
	SyncMeta
	Day          string             `json:"day,omitempty"`
	Timestamp    int64              `json:"timestamp"`
	LoggedAt     int64              `json:"loggedAt"`
	Score        int                `json:"score"`
	Note         string             `json:"note"`
	ScaleMetrics []ScaleMetricValue `json:"scaleMetrics"`
	CheckIns     []string           `json:"checkIns"`
	Tags         []string           `json:"tags"`
	Imported     bool               `json:"imported,omitempty"`
}

// ScaleMetric mirrors the frontend ScaleMetric definition.
type ScaleMetric struct {
	SyncMeta
	Label    string  `json:"label"`
	Min      float64 `json:"min"`
	Max      float64 `json:"max"`
	Icon     string  `json:"icon"`
	Color    string  `json:"color"`
	IsPreset bool    `json:"isPreset"`
	IsEmoji  bool    `json:"isEmoji"`
}

// CheckIn mirrors the frontend CheckIn definition.
type CheckIn struct {
	SyncMeta
	Label   string `json:"label"`
	Icon    string `json:"icon"`
	Color   string `json:"color"`
	IsEmoji bool   `json:"isEmoji"`
}

// Tag mirrors the frontend Tag definition.
type Tag struct {
	SyncMeta
	Label   string `json:"label"`
	GroupID string `json:"groupId"`
}

// TagGroup mirrors the frontend TagGroup definition.
type TagGroup struct {
	SyncMeta
	Label string `json:"label"`
	Order int    `json:"order"`
	Color string `json:"color"`
}

// AppSettings mirrors the frontend singleton AppSettings document.
type AppSettings struct {
	SyncMeta
	WeekStartDay int `json:"weekStartDay"`
}

// SyncPayload is the grouped request/response body for /api/sync.
// Cursor is the server-wide change revision and Epoch identifies the server
// database; both are included in pull responses and ignored on push.
type SyncPayload struct {
	Moods          []MoodEntry   `json:"moods"`
	ScaleMetrics   []ScaleMetric `json:"scaleMetrics"`
	CheckIns       []CheckIn     `json:"checkIns"`
	Tags           []Tag         `json:"tags"`
	TagGroups      []TagGroup    `json:"tagGroups"`
	AppSettings    []AppSettings `json:"appSettings"`
	ClearedAt      int64         `json:"clearedAt,omitempty"`
	KnownClearedAt int64         `json:"knownClearedAt,omitempty"`
	Cursor         int64         `json:"cursor"`
	Epoch          string        `json:"epoch,omitempty"`
}
