// Express server for Deriv copy-trading system
const express = require("express");
const path = require("path");
require("dotenv").config(); // Load .env file
const sessionManager = require("./sessionManager");
const TradeBroadcaster = require("./tradeBroadcaster");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, "../public")));

// Initialize broadcaster
const broadcaster = new TradeBroadcaster(sessionManager);

// Store broadcaster in app for cleanup
app.broadcaster = broadcaster;

// ==================== API ENDPOINTS ====================

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Get system stats
app.get("/api/stats", (req, res) => {
  const sessionStats = sessionManager.getStats();
  const broadcasterStats = broadcaster.getStatus();

  res.json({
    sessions: sessionStats,
    broadcaster: broadcasterStats,
    timestamp: new Date().toISOString(),
  });
});

// ==================== MASTER ENDPOINTS ====================

// Register master trader
// POST /api/master/register
// Body: { token: "deriv_api_token" }
app.post("/api/master/register", async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({ error: "Token is required" });
    }

    // Generate unique master ID
    const masterId = "MASTER_" + Math.random().toString(36).substr(2, 9);

    // Register in session manager
    const channelId = sessionManager.registerMaster(masterId, token);

    // Initialize broadcaster connection
    try {
      const result = await broadcaster.initializeMaster(masterId, token);
      
      if (!result.success) {
        // Connection failed but don't crash - return error to client
        return res.status(500).json({
          error: result.error || "Failed to connect to Deriv API",
          details: result.message,
          masterId,
          channelId,
        });
      }
      
      res.json({
        success: true,
        masterId,
        channelId,
        message: "Master registered successfully. Share this Channel ID with followers.",
      });
    } catch (error) {
      // Unexpected error
      res.status(500).json({
        error: "Failed to connect to Deriv API",
        details: error.message,
      });
    }
  } catch (error) {
    console.error("[API] Error registering master:", error);
    res.status(500).json({ error: error.message });
  }
});

// Get master status
// GET /api/master/:masterId
app.get("/api/master/:masterId", (req, res) => {
  const { masterId } = req.params;
  const session = sessionManager.getMasterSession(masterId);

  if (!session) {
    return res.status(404).json({ error: "Master not found" });
  }

  res.json({
    masterId,
    channelId: session.channelId,
    isConnected: session.isConnected,
    followersCount: session.followers.size,
    tradesCount: session.trades.length,
    lastTrades: session.trades.slice(-5),
    reconnectAttempts: session.reconnectAttempts,
    lastError: session.lastError,
  });
});

// Get master's recent trades
// GET /api/master/:masterId/trades
app.get("/api/master/:masterId/trades", (req, res) => {
  const { masterId } = req.params;
  const session = sessionManager.getMasterSession(masterId);

  if (!session) {
    return res.status(404).json({ error: "Master not found" });
  }

  res.json({
    masterId,
    tradesCount: session.trades.length,
    trades: session.trades,
  });
});

// Disconnect master
// POST /api/master/:masterId/disconnect
app.post("/api/master/:masterId/disconnect", (req, res) => {
  const { masterId } = req.params;
  const session = sessionManager.getMasterSession(masterId);

  if (!session) {
    return res.status(404).json({ error: "Master not found" });
  }

  broadcaster.handleMasterDisconnect(masterId);
  res.json({ success: true, message: "Master disconnected" });
});

// ==================== FOLLOWER ENDPOINTS ====================

// Register follower
// POST /api/follower/register
// Body: { token: "follower_deriv_token" }
// Auto-joins the active master (single-master setup)
app.post("/api/follower/register", async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        error: "Token is required",
      });
    }

    // Get the active master (single-master setup)
    const activeMasterId = sessionManager.getActiveMasterId();
    if (!activeMasterId) {
      return res.status(503).json({
        error: "No master trader is currently online",
        message: "Please wait for the master to connect first"
      });
    }

    const activeMaster = sessionManager.getActiveMaster();
    const channelId = activeMaster.channelId;
    const masterId = activeMasterId;

    console.log(`[API] Follower registration attempt - auto-joining master ${masterId}`);

    // Generate unique follower ID
    const followerId = "FOLLOWER_" + Math.random().toString(36).substr(2, 9);

    // Register in session manager
    const followerData = sessionManager.registerFollower(
      followerId,
      token,
      channelId,
      masterId
    );

    // Initialize broadcaster connection
    try {
      const result = await broadcaster.initializeFollower(followerId, token);
      
      if (!result.success) {
        // Connection failed but don't crash - return error to client
        return res.status(500).json({
          error: result.error || "Failed to connect to Deriv API",
          details: result.message,
          followerId,
          channelId,
          masterId,
        });
      }
      
      res.json({
        success: true,
        followerId,
        channelId,
        masterId,
        message: "✅ Connected! Now copying trades from master",
      });
    } catch (error) {
      // Unexpected error
      res.status(500).json({
        error: "Failed to connect to Deriv API",
        details: error.message,
      });
    }
  } catch (error) {
    console.error("[API] Error registering follower:", error);
    res.status(500).json({ error: error.message });
  }
});

// Get follower status
// GET /api/follower/:followerId
app.get("/api/follower/:followerId", (req, res) => {
  const { followerId } = req.params;
  const session = sessionManager.getFollowerSession(followerId);

  if (!session) {
    return res.status(404).json({ error: "Follower not found" });
  }

  res.json({
    followerId,
    channelId: session.channelId,
    masterId: session.masterId,
    isConnected: session.isConnected,
    lastExecutedTrade: session.lastExecutedTrade,
    reconnectAttempts: session.reconnectAttempts,
    lastError: session.lastError,
  });
});

// Disconnect follower
// POST /api/follower/:followerId/disconnect
app.post("/api/follower/:followerId/disconnect", (req, res) => {
  const { followerId } = req.params;
  const session = sessionManager.getFollowerSession(followerId);

  if (!session) {
    return res.status(404).json({ error: "Follower not found" });
  }

  broadcaster.handleFollowerDisconnect(followerId);
  res.json({ success: true, message: "Follower disconnected" });
});

// ==================== SERVE STATIC FILES ====================

// Serve index/home page
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../public/index.html"));
});

// Serve master UI
app.get("/master", (req, res) => {
  res.sendFile(path.join(__dirname, "../public/master.html"));
});

// Serve follower UI
app.get("/follower", (req, res) => {
  res.sendFile(path.join(__dirname, "../public/follower.html"));
});

// ==================== ERROR HANDLING ====================

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// Get list of available channels (for debugging/verification)
// GET /api/channels
app.get("/api/channels", (req, res) => {
  const channels = Array.from(sessionManager.sessions.entries()).map(
    ([channelId, session]) => ({
      channelId,
      masterId: session.masterId,
      followerCount: session.followers.size,
    })
  );

  res.json({
    channels,
    totalChannels: channels.length,
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error("[SERVER] Error:", err);
  res.status(500).json({
    error: "Internal server error",
    message: err.message,
  });
});

// ==================== SERVER STARTUP ====================

const server = app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════╗
║  Deriv Copy-Trading System Started         ║
║  Server running on http://localhost:${PORT}    ║
║                                            ║
║  Master UI: http://localhost:${PORT}/master    ║
║  Follower UI: http://localhost:${PORT}/follower ║
╚════════════════════════════════════════════╝
  `);
});

// Graceful shutdown
process.on("SIGINT", () => {
  console.log("\n[SERVER] Shutting down gracefully...");
  broadcaster.cleanup();
  server.close(() => {
    console.log("[SERVER] Server stopped");
    process.exit(0);
  });
});

process.on("SIGTERM", () => {
  console.log("\n[SERVER] Shutting down gracefully...");
  broadcaster.cleanup();
  server.close(() => {
    console.log("[SERVER] Server stopped");
    process.exit(0);
  });
});

module.exports = app;
