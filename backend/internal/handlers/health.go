package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// Health returns whether the API process is up and serving requests.
func Health(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}
