package handlers

import (
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"

	"github.com/gleb-28/my_mood/backend/internal/models"
	"github.com/gleb-28/my_mood/backend/internal/repository"
)

const maxSyncBodyBytes = 10 << 20 // 10 MiB

// SyncHandler handles push and pull sync requests.
type SyncHandler struct {
	repo *repository.SyncRepository
}

// NewSyncHandler creates a sync handler backed by repo.
func NewSyncHandler(repo *repository.SyncRepository) *SyncHandler {
	return &SyncHandler{repo: repo}
}

// Push handles POST /api/sync.
func (h *SyncHandler) Push(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxSyncBodyBytes)

	var payload models.SyncPayload
	decoder := json.NewDecoder(c.Request.Body)
	if err := decoder.Decode(&payload); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}
	var extra any
	if err := decoder.Decode(&extra); !errors.Is(err, io.EOF) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}

	stale, err := h.repo.ApplyWithResult(c.Request.Context(), payload)
	if err != nil {
		var validationErr *repository.ValidationError
		if errors.As(err, &validationErr) {
			c.JSON(http.StatusBadRequest, gin.H{"error": validationErr.Message})
			return
		}
		log.Printf("sync push failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}

	if stale {
		c.JSON(http.StatusOK, gin.H{"status": "ok", "stale": true})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

// Pull handles GET /api/sync?since=<revision>.
func (h *SyncHandler) Pull(c *gin.Context) {
	since := int64(0)
	if raw, ok := c.GetQuery("since"); ok {
		parsed, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || parsed < 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid since parameter"})
			return
		}
		since = parsed
	}

	payload, err := h.repo.ListSince(c.Request.Context(), since)
	if err != nil {
		log.Printf("sync pull failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}

	c.JSON(http.StatusOK, payload)
}
