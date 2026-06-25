import { SPOTIFY_TICK_MS } from "./constants.js";

const TOKEN_KEY = "olearyAveBlinds.spotifyToken.v1";
const VERIFIER_KEY = "olearyAveBlinds.spotifyVerifier.v1";
const STATE_KEY = "olearyAveBlinds.spotifyState.v1";
const SCOPES = ["user-read-currently-playing", "user-read-playback-state"];
const API_POLL_MS = 5000;

const DEMO_TRACK = {
  status: "Demo",
  title: "Lateralus",
  artist: "TOOL",
  album: "Lateralus",
  art: "assets/album-demo.svg",
  durationMs: 563000,
  progressMs: 202000,
  canConnect: false,
  canDisconnect: false
};

const EMPTY_TRACK = {
  title: "Nothing playing",
  artist: "Spotify",
  album: "Start music on any Spotify device",
  art: "assets/album-demo.svg",
  durationMs: 1,
  progressMs: 0
};

export class SpotifyNowPlaying {
  constructor(settings, onTrack) {
    this.settings = settings;
    this.onTrack = onTrack;
    this.track = { ...DEMO_TRACK };
    this.interval = null;
    this.nextApiPollAt = 0;
    this.authHandled = false;
  }

  updateSettings(settings) {
    this.settings = settings;
    this.nextApiPollAt = 0;
  }

  async start() {
    await this.handleRedirectCallback();
    this.stop();
    this.tick();
    this.interval = window.setInterval(() => this.tick(), SPOTIFY_TICK_MS);
  }

  stop() {
    if (this.interval) window.clearInterval(this.interval);
    this.interval = null;
  }

  async connect() {
    if (!this.settings.spotifyClientId) {
      this.emit({ ...DEMO_TRACK, status: "Add Client ID", canConnect: false });
      return;
    }

    const verifier = randomString(64);
    const challenge = await codeChallenge(verifier);
    const state = randomString(24);
    localStorage.setItem(VERIFIER_KEY, verifier);
    localStorage.setItem(STATE_KEY, state);

    const authUrl = new URL("https://accounts.spotify.com/authorize");
    authUrl.search = new URLSearchParams({
      response_type: "code",
      client_id: this.settings.spotifyClientId,
      scope: SCOPES.join(" "),
      redirect_uri: this.redirectUri(),
      state,
      code_challenge_method: "S256",
      code_challenge: challenge
    }).toString();
    window.location.assign(authUrl.toString());
  }

  disconnect() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(VERIFIER_KEY);
    localStorage.removeItem(STATE_KEY);
    this.nextApiPollAt = 0;
    this.emit({ ...DEMO_TRACK, status: this.settings.spotifyClientId ? "Connect" : "Demo", canConnect: Boolean(this.settings.spotifyClientId) });
  }

  async tick() {
    if (!this.settings.spotifyEnabled) {
      this.emit({ ...DEMO_TRACK, status: "Off", progressMs: 0 });
      return;
    }

    if (!this.settings.spotifyClientId) {
      this.track.progressMs = (this.track.progressMs + SPOTIFY_TICK_MS) % this.track.durationMs;
      this.emit({ ...this.track, status: "Demo" });
      return;
    }

    const token = readToken();
    if (!token?.access_token) {
      this.emit({ ...EMPTY_TRACK, status: "Connect", canConnect: true });
      return;
    }

    this.track.progressMs = Math.min(this.track.durationMs, this.track.progressMs + SPOTIFY_TICK_MS);
    if (Date.now() < this.nextApiPollAt) {
      this.emit({ ...this.track, status: "Spotify", canDisconnect: true });
      return;
    }

    this.nextApiPollAt = Date.now() + API_POLL_MS;
    try {
      const freshToken = await this.ensureAccessToken(token);
      await this.fetchCurrentTrack(freshToken.access_token);
    } catch (error) {
      console.warn("Spotify update failed", error);
      this.emit({ ...EMPTY_TRACK, status: "Spotify error", canConnect: true, canDisconnect: true });
    }
  }

  async handleRedirectCallback() {
    if (this.authHandled) return;
    this.authHandled = true;

    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    if (!code) return;

    const expectedState = localStorage.getItem(STATE_KEY);
    const verifier = localStorage.getItem(VERIFIER_KEY);
    this.cleanAuthParams();

    if (!this.settings.spotifyClientId || !verifier || state !== expectedState) {
      this.emit({ ...EMPTY_TRACK, status: "Auth failed", canConnect: Boolean(this.settings.spotifyClientId) });
      return;
    }

    try {
      const token = await this.exchangeCode(code, verifier);
      saveToken(token);
      localStorage.removeItem(VERIFIER_KEY);
      localStorage.removeItem(STATE_KEY);
      this.nextApiPollAt = 0;
    } catch (error) {
      console.warn("Spotify auth failed", error);
      this.emit({ ...EMPTY_TRACK, status: "Auth failed", canConnect: true });
    }
  }

  async exchangeCode(code, verifier) {
    return this.tokenRequest({
      grant_type: "authorization_code",
      code,
      redirect_uri: this.redirectUri(),
      client_id: this.settings.spotifyClientId,
      code_verifier: verifier
    });
  }

  async ensureAccessToken(token) {
    if (Date.now() < Number(token.expires_at || 0) - 30000) return token;
    const refreshed = await this.tokenRequest({
      grant_type: "refresh_token",
      refresh_token: token.refresh_token,
      client_id: this.settings.spotifyClientId
    });
    const next = {
      ...refreshed,
      refresh_token: refreshed.refresh_token || token.refresh_token
    };
    saveToken(next);
    return next;
  }

  async tokenRequest(body) {
    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(body)
    });
    if (!response.ok) throw new Error(`Spotify token ${response.status}`);
    const token = await response.json();
    return {
      ...token,
      expires_at: Date.now() + Number(token.expires_in || 3600) * 1000
    };
  }

  async fetchCurrentTrack(accessToken) {
    const response = await fetch("https://api.spotify.com/v1/me/player/currently-playing", {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    if (response.status === 204) {
      this.emit({ ...EMPTY_TRACK, status: "Not playing", canDisconnect: true });
      return;
    }
    if (response.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      throw new Error("Spotify token expired");
    }
    if (!response.ok) throw new Error(`Spotify current ${response.status}`);

    const data = await response.json();
    const item = data.item;
    if (!item) {
      this.emit({ ...EMPTY_TRACK, status: "Not playing", canDisconnect: true });
      return;
    }

    this.track = {
      status: data.is_playing ? "Spotify" : "Paused",
      title: item.name || "Unknown track",
      artist: Array.isArray(item.artists) ? item.artists.map((artist) => artist.name).join(", ") : "Spotify",
      album: item.album?.name || data.currently_playing_type || "Spotify",
      art: item.album?.images?.[0]?.url || "assets/album-demo.svg",
      durationMs: Number(item.duration_ms || 1),
      progressMs: Number(data.progress_ms || 0),
      canConnect: false,
      canDisconnect: true
    };
    this.emit(this.track);
  }

  redirectUri() {
    const configured = String(this.settings.spotifyRedirectUri || "").trim();
    if (configured) return configured;
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    return url.toString();
  }

  cleanAuthParams() {
    const url = new URL(window.location.href);
    url.searchParams.delete("code");
    url.searchParams.delete("state");
    window.history.replaceState({}, "", url.toString());
  }

  emit(track) {
    this.onTrack?.({
      ...track,
      durationMs: Math.max(1, Number(track.durationMs) || 1),
      progressMs: Math.max(0, Number(track.progressMs) || 0),
      canConnect: Boolean(track.canConnect),
      canDisconnect: Boolean(track.canDisconnect)
    });
  }
}

function readToken() {
  try {
    return JSON.parse(localStorage.getItem(TOKEN_KEY) || "null");
  } catch {
    return null;
  }
}

function saveToken(token) {
  localStorage.setItem(TOKEN_KEY, JSON.stringify(token));
}

function randomString(length) {
  const possible = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const values = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(values, (value) => possible[value % possible.length]).join("");
}

async function codeChallenge(verifier) {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}
