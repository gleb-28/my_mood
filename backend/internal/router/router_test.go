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
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Errorf("Cache-Control = %q, want %q", got, "no-store")
	}
	if got := rec.Header().Get("X-Content-Type-Options"); got != "nosniff" {
		t.Errorf("X-Content-Type-Options = %q, want %q", got, "nosniff")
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
	if full.Cursor != 2 {
		t.Errorf("GET full cursor = %d, want 2", full.Cursor)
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

	rec = pull("/api/sync?since=2")
	if rec.Code != http.StatusOK {
		t.Fatalf("GET since=2 status = %d, want %d", rec.Code, http.StatusOK)
	}
	var upToDate models.SyncPayload
	if err := json.Unmarshal(rec.Body.Bytes(), &upToDate); err != nil {
		t.Fatalf("decode GET since response: %v", err)
	}
	if upToDate.Cursor != 2 {
		t.Errorf("GET since=2 cursor = %d, want 2", upToDate.Cursor)
	}
	if len(upToDate.Moods) != 0 {
		t.Errorf("GET since=2 should not return mood-1 revision 1: %+v", upToDate.Moods)
	}
	if len(upToDate.Tags) != 0 {
		t.Errorf("GET since=2 should not return tag-1 revision 2: %+v", upToDate.Tags)
	}

	rec = pull("/api/sync?since=1")
	if rec.Code != http.StatusOK {
		t.Fatalf("GET since=1 status = %d, want %d", rec.Code, http.StatusOK)
	}
	var afterRev1 models.SyncPayload
	if err := json.Unmarshal(rec.Body.Bytes(), &afterRev1); err != nil {
		t.Fatalf("decode GET since=1 response: %v", err)
	}
	if len(afterRev1.Moods) != 0 {
		t.Errorf("GET since=1 moods = %+v, want none (mood-1 is rev 1)", afterRev1.Moods)
	}
	if len(afterRev1.Tags) != 1 || afterRev1.Tags[0].ID != "tag-1" {
		t.Errorf("GET since=1 tags = %+v, want tag-1 at rev 2", afterRev1.Tags)
	}

	// A record with an older client timestamp still gets a newer server
	// revision, so incremental pull returns it.
	if rec := push(`{"moods":[{"id":"mood-skew","updatedAt":50,"note":"old clock"}]}`); rec.Code != http.StatusOK {
		t.Fatalf("POST mood-skew status = %d, want %d; body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	rec = pull("/api/sync?since=2")
	if rec.Code != http.StatusOK {
		t.Fatalf("GET since=2 after skew status = %d, want %d", rec.Code, http.StatusOK)
	}
	var afterSkew models.SyncPayload
	if err := json.Unmarshal(rec.Body.Bytes(), &afterSkew); err != nil {
		t.Fatalf("decode GET after skew response: %v", err)
	}
	if afterSkew.Cursor != 3 {
		t.Errorf("GET after skew cursor = %d, want 3", afterSkew.Cursor)
	}
	if len(afterSkew.Moods) != 1 || afterSkew.Moods[0].ID != "mood-skew" {
		t.Errorf("GET since=2 should include mood-skew: %+v", afterSkew.Moods)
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

	if full.Epoch == "" {
		t.Error("GET full epoch is empty, want stable server database id")
	}

	// A stale client that has not seen the clear marker is told to retry
	// instead of resurrecting records.
	rec = push(`{"moods":[{"id":"mood-stale","updatedAt":900,"note":"stale"}]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("POST mood-stale status = %d, want %d; body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	var staleBody struct {
		Status string `json:"status"`
		Stale  bool   `json:"stale"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &staleBody); err != nil {
		t.Fatalf("decode stale POST response: %v", err)
	}
	if staleBody.Status != "ok" || !staleBody.Stale {
		t.Errorf("stale POST response = %+v, want status ok and stale true", staleBody)
	}

	// Records newer than the clear marker sync normally again once the client
	// has seen the clear marker.
	if rec := push(`{"knownClearedAt":500,"moods":[{"id":"mood-after","updatedAt":600,"note":"after"}]}`); rec.Code != http.StatusOK {
		t.Fatalf("POST mood-after status = %d, want %d; body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	rec = pull("/api/sync?since=3")
	if rec.Code != http.StatusOK {
		t.Fatalf("GET since=3 after clear status = %d, want %d", rec.Code, http.StatusOK)
	}
	var afterClear models.SyncPayload
	if err := json.Unmarshal(rec.Body.Bytes(), &afterClear); err != nil {
		t.Fatalf("decode GET after clear response: %v", err)
	}
	if len(afterClear.Moods) != 1 || afterClear.Moods[0].ID != "mood-after" {
		t.Errorf("GET after clear incremental moods = %+v, want mood-after", afterClear.Moods)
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
	if rec := post(`null`); rec.Code != http.StatusBadRequest {
		t.Errorf("null JSON status = %d, want %d", rec.Code, http.StatusBadRequest)
	}
	if rec := post(`{} {}`); rec.Code != http.StatusBadRequest {
		t.Errorf("multiple JSON documents status = %d, want %d", rec.Code, http.StatusBadRequest)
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
