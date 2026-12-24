// Package middleware contains Gin middleware shared by routes.
package middleware

import (
	"crypto/subtle"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

const bearerPrefix = "Bearer "

// RequireAPIKey protects routes with Authorization: Bearer <API_KEY>.
func RequireAPIKey(apiKey string) gin.HandlerFunc {
	expected := []byte(apiKey)

	return func(c *gin.Context) {
		if len(expected) == 0 {
			unauthorized(c)
			return
		}

		header := c.GetHeader("Authorization")
		if len(header) <= len(bearerPrefix) ||
			!strings.EqualFold(header[:len(bearerPrefix)], bearerPrefix) {
			unauthorized(c)
			return
		}

		token := strings.TrimSpace(header[len(bearerPrefix):])
		if subtle.ConstantTimeCompare([]byte(token), expected) != 1 {
			unauthorized(c)
			return
		}

		c.Next()
	}
}

func unauthorized(c *gin.Context) {
	c.Header("WWW-Authenticate", "Bearer")
	c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
}
