package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// VerifyAuth confirms that the request carries a valid app auth token. The
// RequireAPIKey middleware handles rejection, so reaching this handler means
// the token is valid.
func VerifyAuth(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}
