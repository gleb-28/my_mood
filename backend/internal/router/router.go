package router

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/gleb-28/my_mood/backend/internal/handlers"
	"github.com/gleb-28/my_mood/backend/internal/middleware"
	"github.com/gleb-28/my_mood/backend/internal/repository"
)

// New builds the Gin engine and registers HTTP routes.
func New(db *gorm.DB, apiKey, authToken string) *gin.Engine {
	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery())

	// Health check stays unversioned and unauthenticated so Nginx and Docker
	// can always reach it.
	r.GET("/api/health", handlers.Health)

	auth := r.Group("/api/auth", middleware.RequireAPIKey(authToken))
	auth.GET("/verify", handlers.VerifyAuth)

	syncHandler := handlers.NewSyncHandler(repository.NewSyncRepository(db))
	sync := r.Group("/api/sync", middleware.RequireAPIKey(apiKey))
	sync.GET("", syncHandler.Pull)
	sync.POST("", syncHandler.Push)

	// Future feature endpoints belong in an "/api/v1" route group.
	return r
}
