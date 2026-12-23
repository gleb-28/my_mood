package config

import "testing"

func TestLoadDefaults(t *testing.T) {
	t.Setenv("BACKEND_PORT", "")
	t.Setenv("DB_PATH", "")
	t.Setenv("GIN_MODE", "")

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
}

func TestLoadFromEnv(t *testing.T) {
	t.Setenv("BACKEND_PORT", "9090")
	t.Setenv("DB_PATH", "/tmp/custom.db")
	t.Setenv("GIN_MODE", "release")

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
}

func TestLoadRejectsInvalidBackendPort(t *testing.T) {
	for _, port := range []string{"not-a-port", "0", "65536", ":8080"} {
		t.Setenv("BACKEND_PORT", port)

		if _, err := Load(); err == nil {
			t.Errorf("Load() with BACKEND_PORT=%q error = nil, want an error", port)
		}
	}
}

func TestLoadRejectsInvalidGinMode(t *testing.T) {
	t.Setenv("GIN_MODE", "invalid")

	if _, err := Load(); err == nil {
		t.Fatal("Load() error = nil, want an error for invalid GIN_MODE")
	}
}
