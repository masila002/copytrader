// In-memory storage for sessions and tokens
// No database - everything stored temporarily in server memory

class SessionManager {
  constructor() {
    this.sessions = new Map(); // channelId -> { masterId, masterToken, followers: Set }
    this.masterSessions = new Map(); // masterId -> { token, channelId, ws, isConnected }
    this.followerSessions = new Map(); // followerId -> { token, channelId, masterId, ws, isConnected }
    this.broadcastChannels = new Map(); // channelId -> Set of master connections
  }

  // Get the active master (for single-master setup)
  getActiveMaster() {
    // Return the first (and only) master if exists
    const masters = Array.from(this.masterSessions.values());
    return masters.length > 0 ? masters[0] : null;
  }

  // Get active master's ID
  getActiveMasterId() {
    const masters = Array.from(this.masterSessions.keys());
    return masters.length > 0 ? masters[0] : null;
  }

  // Get channel ID for active master
  getActiveMasterChannelId() {
    const master = this.getActiveMaster();
    return master ? master.channelId : null;
  }

  // Register a master trader
  registerMaster(masterId, token) {
    const channelId = this.generateChannelId();
    this.masterSessions.set(masterId, {
      token,
      channelId,
      ws: null,
      isConnected: false,
      trades: [],
      followers: new Set(),
      reconnectAttempts: 0,
      maxReconnectAttempts: 10,
      lastError: null,
    });

    this.sessions.set(channelId, {
      masterId,
      masterToken: token,
      followers: new Set(),
    });

    console.log(`[SESSION] Master ${masterId} registered with channel ${channelId}`);
    return channelId;
  }

  // Register a follower
  registerFollower(followerId, followerToken, channelId, masterId) {
    if (!this.sessions.has(channelId)) {
      throw new Error("Invalid channel ID");
    }

    this.followerSessions.set(followerId, {
      token: followerToken,
      channelId,
      masterId,
      ws: null,
      isConnected: false,
      lastExecutedTrade: null,
      reconnectAttempts: 0,
      maxReconnectAttempts: 10,
      lastError: null,
    });

    // Add to channel session followers
    this.sessions.get(channelId).followers.add(followerId);
    
    // Also add to master session followers
    const masterSession = this.masterSessions.get(masterId);
    if (masterSession) {
      masterSession.followers.add(followerId);
    }
    
    console.log(
      `[SESSION] Follower ${followerId} registered to channel ${channelId}`
    );

    return {
      followerId,
      channelId,
      masterId,
    };
  }

  // Get master session
  getMasterSession(masterId) {
    return this.masterSessions.get(masterId);
  }

  // Get follower session
  getFollowerSession(followerId) {
    return this.followerSessions.get(followerId);
  }

  // Get channel session
  getChannelSession(channelId) {
    return this.sessions.get(channelId);
  }

  // Update master WebSocket
  setMasterWebSocket(masterId, ws) {
    const session = this.masterSessions.get(masterId);
    if (session) {
      session.ws = ws;
      session.isConnected = !!ws;
      session.reconnectAttempts = 0;
      session.lastError = null;
    }
  }

  // Update follower WebSocket
  setFollowerWebSocket(followerId, ws) {
    const session = this.followerSessions.get(followerId);
    if (session) {
      session.ws = ws;
      session.isConnected = !!ws;
      session.reconnectAttempts = 0;
      session.lastError = null;
    }
  }

  // Get all followers for a channel
  getFollowersForChannel(channelId) {
    const session = this.sessions.get(channelId);
    if (!session) return [];
    return Array.from(session.followers).map((followerId) =>
      this.followerSessions.get(followerId)
    );
  }

  // Record a trade from master
  recordMasterTrade(masterId, tradeData) {
    const session = this.masterSessions.get(masterId);
    if (session) {
      session.trades.push({
        ...tradeData,
        timestamp: Date.now(),
      });
      // Keep only last 100 trades
      if (session.trades.length > 100) {
        session.trades.shift();
      }
    }
  }

  // Record execution for follower
  recordFollowerExecution(followerId, tradeData) {
    const session = this.followerSessions.get(followerId);
    if (session) {
      session.lastExecutedTrade = {
        ...tradeData,
        timestamp: Date.now(),
      };
    }
  }

  // Remove master
  removeMaster(masterId) {
    const masterSession = this.masterSessions.get(masterId);
    if (masterSession) {
      if (masterSession.ws) {
        try {
          masterSession.ws.close();
        } catch (e) {
          // ignore
        }
      }

      // Remove channel
      this.sessions.delete(masterSession.channelId);

      // Notify followers
      const followers = Array.from(masterSession.followers);
      followers.forEach((followerId) => {
        this.removeFollower(followerId);
      });

      this.masterSessions.delete(masterId);
      console.log(`[SESSION] Master ${masterId} removed`);
    }
  }

  // Remove follower
  removeFollower(followerId) {
    const followerSession = this.followerSessions.get(followerId);
    if (followerSession) {
      if (followerSession.ws) {
        try {
          followerSession.ws.close();
        } catch (e) {
          // ignore
        }
      }

      // Remove from channel
      const channelSession = this.sessions.get(followerSession.channelId);
      if (channelSession) {
        channelSession.followers.delete(followerId);
      }

      // Remove from master session
      const masterSession = this.masterSessions.get(followerSession.masterId);
      if (masterSession) {
        masterSession.followers.delete(followerId);
      }

      this.followerSessions.delete(followerId);
      console.log(`[SESSION] Follower ${followerId} removed`);
    }
  }

  // Generate unique channel ID
  generateChannelId() {
    return "CH_" + Math.random().toString(36).substr(2, 9).toUpperCase();
  }

  // Get stats
  getStats() {
    return {
      totalMasters: this.masterSessions.size,
      totalFollowers: this.followerSessions.size,
      totalChannels: this.sessions.size,
      masters: Array.from(this.masterSessions.entries()).map(
        ([masterId, session]) => ({
          masterId,
          channelId: session.channelId,
          isConnected: session.isConnected,
          followersCount: session.followers.size,
          tradesCount: session.trades.length,
          reconnectAttempts: session.reconnectAttempts,
          lastError: session.lastError,
        })
      ),
      followers: Array.from(this.followerSessions.entries()).map(
        ([followerId, session]) => ({
          followerId,
          channelId: session.channelId,
          masterId: session.masterId,
          isConnected: session.isConnected,
          lastExecutedTrade: session.lastExecutedTrade,
          reconnectAttempts: session.reconnectAttempts,
          lastError: session.lastError,
        })
      ),
    };
  }

  // Update error state
  updateMasterError(masterId, error) {
    const session = this.masterSessions.get(masterId);
    if (session) {
      session.lastError = error;
      session.reconnectAttempts++;
    }
  }

  updateFollowerError(followerId, error) {
    const session = this.followerSessions.get(followerId);
    if (session) {
      session.lastError = error;
      session.reconnectAttempts++;
    }
  }
}

module.exports = new SessionManager();
