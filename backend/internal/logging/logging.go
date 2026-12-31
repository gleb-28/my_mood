// Package logging writes unified, line-oriented logs for the backend.
package logging

import (
	"fmt"
	"os"
	"strings"
	"sync"
	"time"
)

// Level controls how much the backend logs.
type Level int

const (
	// LevelInfo logs info, warnings and errors.
	LevelInfo Level = iota
	// LevelDebug also logs debug details.
	LevelDebug
)

const timestampLayout = "2006-01-02T15:04:05-07:00"

var (
	mu       sync.RWMutex
	minLevel = LevelInfo
)

// Configure sets the minimum level. Only "info" and "debug" are supported;
// anything else falls back to info.
func Configure(level string) {
	mu.Lock()
	defer mu.Unlock()
	if strings.EqualFold(strings.TrimSpace(level), "debug") {
		minLevel = LevelDebug
		return
	}
	minLevel = LevelInfo
}

// Info logs an informational message.
func Info(format string, args ...any) {
	write(LevelInfo, "INFO", format, args...)
}

// Debug logs a debug message when the level is debug.
func Debug(format string, args ...any) {
	write(LevelDebug, "DEBUG", format, args...)
}

// Error logs an error message.
func Error(format string, args ...any) {
	write(LevelInfo, "ERROR", format, args...)
}

func write(level Level, label, format string, args ...any) {
	mu.RLock()
	enabled := level <= minLevel
	mu.RUnlock()
	if !enabled {
		return
	}
	fmt.Fprintf(
		os.Stdout,
		"%s %s backend %s\n",
		time.Now().Format(timestampLayout),
		label,
		fmt.Sprintf(format, args...),
	)
}
