package config

import "testing"

func TestLoadDefaults(t *testing.T) {
	t.Setenv("BACKEND_PORT", "")
	t.Setenv("DB_PATH", "")
	t.Setenv("GIN_MODE", "")
	t.Setenv("LOG_LEVEL", "")
	t.Setenv("API_KEY", "test-api-key")
	t.Setenv("AUTH_TOKEN", "test-auth-token")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}

	if cfg.Port != "8080" {
		t.Errorf("Port = %q, want %q", cfg.Port, "8080")
	}
	if cfg.ListenAddr() != ":8080" {
		t.Errorf("ListenAddr() = %q, want %q", cfg.ListenAddr(), ":8080")
	}
	if cfg.DBPath != "./data/my_mood.db" {
		t.Errorf("DBPath = %q, want %q", cfg.DBPath, "./data/my_mood.db")
	}
	if cfg.GinMode != "debug" {
		t.Errorf("GinMode = %q, want %q", cfg.GinMode, "debug")
	}
	if cfg.LogLevel != "info" {
		t.Errorf("LogLevel = %q, want %q", cfg.LogLevel, "info")
	}
	if cfg.APIKey != "test-api-key" {
		t.Errorf("APIKey = %q, want %q", cfg.APIKey, "test-api-key")
	}
	if cfg.AuthToken != "test-auth-token" {
		t.Errorf("AuthToken = %q, want %q", cfg.AuthToken, "test-auth-token")
	}
}

func TestLoadFromEnv(t *testing.T) {
	t.Setenv("BACKEND_PORT", "9090")
	t.Setenv("DB_PATH", "/tmp/custom.db")
	t.Setenv("GIN_MODE", "release")
	t.Setenv("LOG_LEVEL", "debug")
	t.Setenv("API_KEY", "secret-key")
	t.Setenv("AUTH_TOKEN", "secret-auth-token")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}

	if cfg.Port != "9090" {
		t.Errorf("Port = %q, want %q", cfg.Port, "9090")
	}
	if cfg.ListenAddr() != ":9090" {
		t.Errorf("ListenAddr() = %q, want %q", cfg.ListenAddr(), ":9090")
	}
	if cfg.DBPath != "/tmp/custom.db" {
		t.Errorf("DBPath = %q, want %q", cfg.DBPath, "/tmp/custom.db")
	}
	if cfg.GinMode != "release" {
		t.Errorf("GinMode = %q, want %q", cfg.GinMode, "release")
	}
	if cfg.LogLevel != "debug" {
		t.Errorf("LogLevel = %q, want %q", cfg.LogLevel, "debug")
	}
	if cfg.APIKey != "secret-key" {
		t.Errorf("APIKey = %q, want %q", cfg.APIKey, "secret-key")
	}
	if cfg.AuthToken != "secret-auth-token" {
		t.Errorf("AuthToken = %q, want %q", cfg.AuthToken, "secret-auth-token")
	}
}

func TestLoadRejectsInvalidLogLevel(t *testing.T) {
	t.Setenv("LOG_LEVEL", "trace")
	t.Setenv("API_KEY", "test-api-key")
	t.Setenv("AUTH_TOKEN", "test-auth-token")

	if _, err := Load(); err == nil {
		t.Fatal("Load() error = nil, want an error for invalid LOG_LEVEL")
	}
}

func TestLoadRequiresAPIKey(t *testing.T) {
	t.Setenv("API_KEY", "")
	t.Setenv("AUTH_TOKEN", "test-auth-token")

	if _, err := Load(); err == nil {
		t.Fatal("Load() error = nil, want an error for missing API_KEY")
	}
}

func TestLoadRequiresAuthToken(t *testing.T) {
	t.Setenv("API_KEY", "test-api-key")
	t.Setenv("AUTH_TOKEN", "")

	if _, err := Load(); err == nil {
		t.Fatal("Load() error = nil, want an error for missing AUTH_TOKEN")
	}
}

func TestLoadRejectsSharedToken(t *testing.T) {
	t.Setenv("API_KEY", "same-token")
	t.Setenv("AUTH_TOKEN", "same-token")

	if _, err := Load(); err == nil {
		t.Fatal("Load() error = nil, want an error when AUTH_TOKEN equals API_KEY")
	}
}

func TestLoadRejectsInvalidBackendPort(t *testing.T) {
	t.Setenv("API_KEY", "test-api-key")
	t.Setenv("AUTH_TOKEN", "test-auth-token")
	for _, port := range []string{"not-a-port", "0", "65536", ":8080"} {
		t.Setenv("BACKEND_PORT", port)

		if _, err := Load(); err == nil {
			t.Errorf("Load() with BACKEND_PORT=%q error = nil, want an error", port)
		}
	}
}

func TestLoadRejectsInvalidGinMode(t *testing.T) {
	t.Setenv("API_KEY", "test-api-key")
	t.Setenv("AUTH_TOKEN", "test-auth-token")
	t.Setenv("GIN_MODE", "invalid")

	if _, err := Load(); err == nil {
		t.Fatal("Load() error = nil, want an error for invalid GIN_MODE")
	}
}
