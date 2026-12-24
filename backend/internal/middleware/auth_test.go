package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestRequireAPIKey(t *testing.T) {
	gin.SetMode(gin.TestMode)

	r := gin.New()
	r.GET("/protected", RequireAPIKey("secret-key"), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})

	tests := []struct {
		name          string
		authorization string
		wantStatus    int
		wantChallenge string
	}{
		{name: "missing header", authorization: "", wantStatus: http.StatusUnauthorized, wantChallenge: "Bearer"},
		{name: "wrong scheme", authorization: "Basic secret-key", wantStatus: http.StatusUnauthorized, wantChallenge: "Bearer"},
		{name: "wrong token", authorization: "Bearer wrong-key", wantStatus: http.StatusUnauthorized, wantChallenge: "Bearer"},
		{name: "empty token", authorization: "Bearer ", wantStatus: http.StatusUnauthorized, wantChallenge: "Bearer"},
		{name: "valid token", authorization: "Bearer secret-key", wantStatus: http.StatusOK},
		{name: "case-insensitive scheme", authorization: "bearer secret-key", wantStatus: http.StatusOK},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/protected", nil)
			if tt.authorization != "" {
				req.Header.Set("Authorization", tt.authorization)
			}
			rec := httptest.NewRecorder()
			r.ServeHTTP(rec, req)

			if rec.Code != tt.wantStatus {
				t.Fatalf("status = %d, want %d; body=%s", rec.Code, tt.wantStatus, rec.Body.String())
			}
			if tt.wantChallenge != "" && rec.Header().Get("WWW-Authenticate") != tt.wantChallenge {
				t.Errorf("WWW-Authenticate = %q, want %q", rec.Header().Get("WWW-Authenticate"), tt.wantChallenge)
			}
		})
	}
}

func TestRequireAPIKeyRejectsWhenKeyEmpty(t *testing.T) {
	gin.SetMode(gin.TestMode)

	r := gin.New()
	r.GET("/protected", RequireAPIKey(""), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})

	req := httptest.NewRequest(http.MethodGet, "/protected", nil)
	req.Header.Set("Authorization", "Bearer anything")
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusUnauthorized)
	}
}
