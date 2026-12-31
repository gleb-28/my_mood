package handlers

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"

	"github.com/gleb-28/my_mood/backend/internal/logging"
	"github.com/gleb-28/my_mood/backend/internal/models"
	"github.com/gleb-28/my_mood/backend/internal/repository"
)

const maxSyncBodyBytes = 10 << 20 // 10 MiB

var errEmptyJSONBody = errors.New("empty JSON body")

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
	payload, err := decodeSyncPayload(c)
	if err != nil {
		respondDecodeError(c, err)
		return
	}

	stale, err := h.repo.ApplyWithResult(c.Request.Context(), payload)
	if err != nil {
		var validationErr *repository.ValidationError
		if errors.As(err, &validationErr) {
			writeError(c, http.StatusBadRequest, validationErr.Message)
			return
		}
		respondInternalError(c, "sync push failed", err)
		return
	}

	response := gin.H{"status": "ok"}
	if stale {
		response["stale"] = true
	}
	c.JSON(http.StatusOK, response)
}

// Pull handles GET /api/sync?since=<revision>.
func (h *SyncHandler) Pull(c *gin.Context) {
	since, ok := parseSince(c)
	if !ok {
		writeError(c, http.StatusBadRequest, "invalid since parameter")
		return
	}

	payload, err := h.repo.ListSince(c.Request.Context(), since)
	if err != nil {
		respondInternalError(c, "sync pull failed", err)
		return
	}

	c.JSON(http.StatusOK, payload)
}

func decodeSyncPayload(c *gin.Context) (models.SyncPayload, error) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxSyncBodyBytes)

	var payload *models.SyncPayload
	decoder := json.NewDecoder(c.Request.Body)
	if err := decoder.Decode(&payload); err != nil {
		return models.SyncPayload{}, err
	}
	if payload == nil {
		return models.SyncPayload{}, errEmptyJSONBody
	}

	var extra any
	if err := decoder.Decode(&extra); !errors.Is(err, io.EOF) {
		if err == nil {
			return models.SyncPayload{}, errors.New("multiple JSON documents")
		}
		return models.SyncPayload{}, err
	}
	return *payload, nil
}

func parseSince(c *gin.Context) (int64, bool) {
	raw, ok := c.GetQuery("since")
	if !ok {
		return 0, true
	}
	parsed, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || parsed < 0 {
		return 0, false
	}
	return parsed, true
}

func respondDecodeError(c *gin.Context, err error) {
	var maxBytesErr *http.MaxBytesError
	if errors.As(err, &maxBytesErr) {
		writeError(c, http.StatusRequestEntityTooLarge, "request body too large")
		return
	}
	writeError(c, http.StatusBadRequest, "invalid request body")
}

func respondInternalError(c *gin.Context, action string, err error) {
	logging.Error("%s: %v", action, err)
	writeError(c, http.StatusInternalServerError, "internal server error")
}

func writeError(c *gin.Context, status int, message string) {
	c.JSON(status, gin.H{"error": message})
}
