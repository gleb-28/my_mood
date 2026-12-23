package router

import (
	"github.com/gin-gonic/gin"

	"github.com/gleb-28/my_mood/backend/internal/handlers"
)

// New builds the Gin engine and registers HTTP routes.
func New() *gin.Engine {
	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery())

	// Health check stays unversioned so Nginx and Docker can always reach it.
	r.GET("/api/health", handlers.Health)

	// Future feature endpoints belong in an "/api/v1" route group.
	return r
}
