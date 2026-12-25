package router

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/gleb-28/my_mood/backend/internal/database"
	"github.com/gleb-28/my_mood/backend/internal/models"
)

const (
	testAPIKey    = "test-api-key"
	testAuthToken = "test-auth-token"
)

func newTestRouter(t *testing.T) *gin.Engine {
	t.Helper()
	gin.SetMode(gin.TestMode)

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

	return New(db, testAPIKey, testAuthToken)
}

func TestHealth(t *testing.T) {
	r := newTestRouter(t)

	req := httptest.NewRequest(http.MethodGet, "/api/health", nil)
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusOK)
	}

	var body map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if body["status"] != "ok" {
		t.Errorf("status field = %q, want %q", body["status"], "ok")
	}
}

func TestAuthVerify(t *testing.T) {
	r := newTestRouter(t)

	for _, tc := range []struct {
		name       string
		authHeader string
		wantStatus int
	}{
		{name: "missing token", authHeader: "", wantStatus: http.StatusUnauthorized},
		{name: "wrong token", authHeader: "Bearer wrong", wantStatus: http.StatusUnauthorized},
		{name: "sync api key rejected", authHeader: "Bearer " + testAPIKey, wantStatus: http.StatusUnauthorized},
		{name: "valid token", authHeader: "Bearer " + testAuthToken, wantStatus: http.StatusOK},
	} {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/api/auth/verify", nil)
			if tc.authHeader != "" {
				req.Header.Set("Authorization", tc.authHeader)
			}
			rec := httptest.NewRecorder()
			r.ServeHTTP(rec, req)

			if rec.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d; body=%s", rec.Code, tc.wantStatus, rec.Body.String())
			}
			if tc.wantStatus == http.StatusOK {
				var body map[string]string
				if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
					t.Fatalf("decode response: %v", err)
				}
				if body["status"] != "ok" {
					t.Errorf("status field = %q, want %q", body["status"], "ok")
				}
			}
		})
	}
}

func TestSyncRequiresAuth(t *testing.T) {
	r := newTestRouter(t)

	for _, tc := range []struct {
		method string
		path   string
		header string
	}{
		{method: http.MethodGet, path: "/api/sync"},
		{method: http.MethodPost, path: "/api/sync"},
		{method: http.MethodGet, path: "/api/sync", header: "Bearer " + testAuthToken},
		{method: http.MethodPost, path: "/api/sync", header: "Bearer " + testAuthToken},
	} {
		req := httptest.NewRequest(tc.method, tc.path, nil)
		if tc.header != "" {
			req.Header.Set("Authorization", tc.header)
		}
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)

		if rec.Code != http.StatusUnauthorized {
			t.Errorf("%s %s status = %d, want %d", tc.method, tc.path, rec.Code, http.StatusUnauthorized)
		}
	}
}

func TestSyncPushPullFlow(t *testing.T) {
	r := newTestRouter(t)

	push := func(body string) *httptest.ResponseRecorder {
		t.Helper()
		req := httptest.NewRequest(http.MethodPost, "/api/sync", bytes.NewBufferString(body))
		req.Header.Set("Authorization", "Bearer "+testAPIKey)
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		return rec
	}

	firstPayload := `{
		"moods": [{
			"id": "mood-1",
			"updatedAt": 100,
			"isDeleted": false,
			"timestamp": 1000,
			"loggedAt": 1100,
			"score": 4,
			"note": "hello",
			"scaleMetrics": [{"scaleMetricId": "preset-energy", "value": 8}],
			"checkIns": ["check-1"],
			"tags": ["tag-1"]
		}],
		"tags": [{"id": "tag-1", "updatedAt": 90, "isDeleted": false, "label": "Work", "groupId": "group-1"}]
	}`

	rec := push(firstPayload)
	if rec.Code != http.StatusOK {
		t.Fatalf("POST /api/sync status = %d, want %d; body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	var postBody map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &postBody); err != nil {
		t.Fatalf("decode POST response: %v", err)
	}
	if postBody["status"] != "ok" {
		t.Errorf("POST response status = %q, want %q", postBody["status"], "ok")
	}

	pull := func(path string) *httptest.ResponseRecorder {
		t.Helper()
		req := httptest.NewRequest(http.MethodGet, path, nil)
		req.Header.Set("Authorization", "Bearer "+testAPIKey)
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		return rec
	}

	rec = pull("/api/sync")
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /api/sync status = %d, want %d; body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	var full models.SyncPayload
	if err := json.Unmarshal(rec.Body.Bytes(), &full); err != nil {
		t.Fatalf("decode GET response: %v", err)
	}
	if len(full.Moods) != 1 || full.Moods[0].ID != "mood-1" || full.Moods[0].Note != "hello" {
		t.Errorf("GET full moods = %+v", full.Moods)
	}
	if len(full.Tags) != 1 || full.Tags[0].Label != "Work" {
		t.Errorf("GET full tags = %+v", full.Tags)
	}
	for _, group := range []struct {
		name string
		null bool
	}{
		{"moods", full.Moods == nil},
		{"scaleMetrics", full.ScaleMetrics == nil},
		{"checkIns", full.CheckIns == nil},
		{"tags", full.Tags == nil},
		{"tagGroups", full.TagGroups == nil},
		{"appSettings", full.AppSettings == nil},
	} {
		if group.null {
			t.Errorf("%s should be an empty array, not null", group.name)
		}
	}

	rec = pull("/api/sync?since=100")
	if rec.Code != http.StatusOK {
		t.Fatalf("GET since=100 status = %d, want %d", rec.Code, http.StatusOK)
	}
	var sincePayload models.SyncPayload
	if err := json.Unmarshal(rec.Body.Bytes(), &sincePayload); err != nil {
		t.Fatalf("decode GET since response: %v", err)
	}
	if len(sincePayload.Moods) != 0 {
		t.Errorf("GET since=100 should not return updatedAt=100 mood: %+v", sincePayload.Moods)
	}
	if len(sincePayload.Tags) != 0 {
		t.Errorf("GET since=100 should not return updatedAt=90 tag: %+v", sincePayload.Tags)
	}

	rec = pull("/api/sync?since=90")
	if rec.Code != http.StatusOK {
		t.Fatalf("GET since=90 status = %d, want %d", rec.Code, http.StatusOK)
	}
	var after90 models.SyncPayload
	if err := json.Unmarshal(rec.Body.Bytes(), &after90); err != nil {
		t.Fatalf("decode GET since=90 response: %v", err)
	}
	if len(after90.Moods) != 1 || after90.Moods[0].ID != "mood-1" {
		t.Errorf("GET since=90 moods = %+v, want mood-1", after90.Moods)
	}
	if len(after90.Tags) != 0 {
		t.Errorf("GET since=90 tags = %+v, want none (strict >)", after90.Tags)
	}

	// Global clear marker round-trips through push and hides older records.
	if rec := push(`{"clearedAt": 500}`); rec.Code != http.StatusOK {
		t.Fatalf("POST clear marker status = %d, want %d; body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	rec = pull("/api/sync")
	if rec.Code != http.StatusOK {
		t.Fatalf("GET after clear status = %d, want %d", rec.Code, http.StatusOK)
	}
	var cleared models.SyncPayload
	if err := json.Unmarshal(rec.Body.Bytes(), &cleared); err != nil {
		t.Fatalf("decode GET after clear: %v", err)
	}
	if cleared.ClearedAt != 500 {
		t.Errorf("GET clearedAt = %d, want 500", cleared.ClearedAt)
	}
	if len(cleared.Moods) != 0 || len(cleared.Tags) != 0 {
		t.Errorf("GET after clear should omit pre-clear records: %+v", cleared)
	}
}

func TestSyncPushValidationErrors(t *testing.T) {
	r := newTestRouter(t)

	post := func(body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/api/sync", bytes.NewBufferString(body))
		req.Header.Set("Authorization", "Bearer "+testAPIKey)
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		return rec
	}

	if rec := post(`{invalid`); rec.Code != http.StatusBadRequest {
		t.Errorf("invalid JSON status = %d, want %d", rec.Code, http.StatusBadRequest)
	}
	if rec := post(`{"moods":[{"id":"","updatedAt":10}]}`); rec.Code != http.StatusBadRequest {
		t.Errorf("missing id status = %d, want %d", rec.Code, http.StatusBadRequest)
	}
	if rec := post(`{"moods":[{"id":"m1","updatedAt":0}]}`); rec.Code != http.StatusBadRequest {
		t.Errorf("missing updatedAt status = %d, want %d", rec.Code, http.StatusBadRequest)
	}
}

func TestSyncPullSinceValidation(t *testing.T) {
	r := newTestRouter(t)

	for _, query := range []string{"?since=abc", "?since=-1", "?since=", "?since=1.5"} {
		req := httptest.NewRequest(http.MethodGet, "/api/sync"+query, nil)
		req.Header.Set("Authorization", "Bearer "+testAPIKey)
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)

		if rec.Code != http.StatusBadRequest {
			t.Errorf("GET /api/sync%s status = %d, want %d", query, rec.Code, http.StatusBadRequest)
		}
	}
}
