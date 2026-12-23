package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

// Config holds the runtime configuration for the API server.
type Config struct {
	Port    string
	DBPath  string
	GinMode string
}

// ListenAddr returns the address the HTTP server should listen on.
func (c Config) ListenAddr() string {
	return ":" + c.Port
}

// Load reads configuration from environment variables, loading a local .env
// file first when present. Existing environment variables take precedence.
func Load() (Config, error) {
	_ = godotenv.Load()

	port := strings.TrimSpace(os.Getenv("BACKEND_PORT"))
	if port == "" {
		port = "8080"
	}
	portNum, err := strconv.Atoi(port)
	if err != nil || portNum < 1 || portNum > 65535 {
		return Config{}, fmt.Errorf(
			"BACKEND_PORT must be a number between 1 and 65535 (got %q)",
			port,
		)
	}

	cfg := Config{
		Port:    strconv.Itoa(portNum),
		DBPath:  strings.TrimSpace(os.Getenv("DB_PATH")),
		GinMode: strings.TrimSpace(os.Getenv("GIN_MODE")),
	}

	if cfg.DBPath == "" {
		cfg.DBPath = "./data/my_mood.db"
	}

	if cfg.GinMode == "" {
		cfg.GinMode = "debug"
	}

	switch cfg.GinMode {
	case "debug", "release", "test":
	default:
		return Config{}, fmt.Errorf(
			"GIN_MODE must be one of debug, release, test (got %q)",
			cfg.GinMode,
		)
	}

	return cfg, nil
}
