package config

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

// Config holds the runtime configuration for the API server.
type Config struct {
	Port      string
	DBPath    string
	GinMode   string
	LogLevel  string
	APIKey    string
	AuthToken string
}

// ListenAddr returns the address the HTTP server should listen on.
func (c Config) ListenAddr() string {
	return ":" + c.Port
}

// Load reads configuration from environment variables, loading the nearest
// .env file (searching upward from the working directory) when present.
// Existing environment variables take precedence.
func Load() (Config, error) {
	loadDotEnv()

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

	apiKey := strings.TrimSpace(os.Getenv("API_KEY"))
	if apiKey == "" {
		return Config{}, fmt.Errorf("API_KEY is required")
	}

	authToken := strings.TrimSpace(os.Getenv("AUTH_TOKEN"))
	if authToken == "" {
		return Config{}, fmt.Errorf("AUTH_TOKEN is required")
	}
	if authToken == apiKey {
		return Config{}, fmt.Errorf("AUTH_TOKEN and API_KEY must be different")
	}

	logLevel := strings.ToLower(strings.TrimSpace(os.Getenv("LOG_LEVEL")))
	if logLevel == "" {
		logLevel = "info"
	}
	if logLevel != "info" && logLevel != "debug" {
		return Config{}, fmt.Errorf(
			"LOG_LEVEL must be one of info, debug (got %q)",
			logLevel,
		)
	}

	cfg := Config{
		Port:      strconv.Itoa(portNum),
		DBPath:    strings.TrimSpace(os.Getenv("DB_PATH")),
		GinMode:   strings.TrimSpace(os.Getenv("GIN_MODE")),
		LogLevel:  logLevel,
		APIKey:    apiKey,
		AuthToken: authToken,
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

// loadDotEnv finds and loads the nearest .env file. Running from backend/
// therefore loads the repository root .env file shared with Docker Compose.
func loadDotEnv() {
	dir, err := os.Getwd()
	if err != nil {
		return
	}
	for {
		path := filepath.Join(dir, ".env")
		if info, err := os.Stat(path); err == nil && !info.IsDir() {
			_ = godotenv.Load(path)
			return
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return
		}
		dir = parent
	}
}
