package handlers

import (
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func oversizedJSONBody() io.Reader {
	return strings.NewReader(`{"moods":[{"id":"m1","updatedAt":1,"note":"` +
		strings.Repeat("x", maxSyncBodyBytes) + `"}]}`)
}

func TestDecodeSyncPayload(t *testing.T) {
	gin.SetMode(gin.TestMode)

	readBody := func(body io.Reader) string {
		t.Helper()
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest(http.MethodPost, "/api/sync", body)

		if _, err := decodeSyncPayload(c); err != nil {
			respondDecodeError(c, err)
			return fmt.Sprintf("%d %s", w.Code, w.Body.String())
		}
		return "ok"
	}

	tests := []struct {
		name string
		body io.Reader
		want string
	}{
		{name: "empty object", body: strings.NewReader(`{}`), want: "ok"},
		{name: "trailing whitespace", body: strings.NewReader("{}\n\t "), want: "ok"},
		{name: "empty body", body: strings.NewReader(""), want: "400 {\"error\":\"invalid request body\"}"},
		{name: "malformed json", body: strings.NewReader("{invalid"), want: "400 {\"error\":\"invalid request body\"}"},
		{name: "null document", body: strings.NewReader("null"), want: "400 {\"error\":\"invalid request body\"}"},
		{name: "array document", body: strings.NewReader("[]"), want: "400 {\"error\":\"invalid request body\"}"},
		{name: "multiple documents", body: strings.NewReader("{} {}"), want: "400 {\"error\":\"invalid request body\"}"},
		{
			name: "body too large",
			body: oversizedJSONBody(),
			want: "413 {\"error\":\"request body too large\"}",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := readBody(tt.body); got != tt.want {
				t.Errorf("decode result = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestDecodeSyncPayloadMapsMaxBytesError(t *testing.T) {
	gin.SetMode(gin.TestMode)

	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest(http.MethodPost, "/api/sync", oversizedJSONBody())

	_, err := decodeSyncPayload(c)
	var maxBytesErr *http.MaxBytesError
	if !errors.As(err, &maxBytesErr) {
		t.Fatalf("decodeSyncPayload() error = %v, want *http.MaxBytesError", err)
	}
}
