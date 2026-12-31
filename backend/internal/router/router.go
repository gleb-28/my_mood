package router

import (
	"fmt"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/gleb-28/my_mood/backend/internal/handlers"
	"github.com/gleb-28/my_mood/backend/internal/logging"
	"github.com/gleb-28/my_mood/backend/internal/middleware"
	"github.com/gleb-28/my_mood/backend/internal/repository"
)

// New builds the Gin engine and registers HTTP routes.
func New(db *gorm.DB, apiKey, authToken string) *gin.Engine {
	r := gin.New()
	_ = r.SetTrustedProxies(nil)
	r.Use(requestLogger(), gin.Recovery(), apiHeaders())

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

// requestLogger writes API requests in the same format as frontend Nginx logs.
func requestLogger() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Next()
		request := fmt.Sprintf(
			"%s %s %s", c.Request.Method, c.Request.URL.RequestURI(), c.Request.Proto,
		)
		logging.Info(
			"%s %q %d %d %.6f",
			c.ClientIP(),
			request,
			c.Writer.Status(),
			c.Writer.Size(),
			time.Since(start).Seconds(),
		)
	}
}

// apiHeaders keeps API responses out of browser/proxy caches and prevents
// content-type sniffing on JSON bodies.
func apiHeaders() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("Cache-Control", "no-store")
		c.Header("X-Content-Type-Options", "nosniff")
		c.Next()
	}
}
