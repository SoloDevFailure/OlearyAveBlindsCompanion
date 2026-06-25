import { formatBlinds, levelsToText, textToLevels } from "./blind-structure.js";
import { DEFAULT_SETTINGS } from "./config.js";

export class UI {
  constructor() {
    this.els = {
      levelChip: qs("[data-level-chip]"),
      countdown: qs("[data-countdown]"),
      countdownLabel: qs("[data-countdown-label]"),
      prevBlinds: qs("[data-prev-blinds]"),
      currentBlinds: qs("[data-current-blinds]"),
      nextBlinds: qs("[data-next-blinds]"),
      nextPlusBlinds: qs("[data-next-plus-blinds]"),
      syncPill: qs("[data-sync-pill]"),
      syncStatus: qs("[data-sync-status]"),
      sessionCode: qs("[data-session-code]"),
      toggleTimer: qs("[data-toggle-timer]"),
      prevLevel: qs("[data-prev-level]"),
      nextLevel: qs("[data-next-level]"),
      openSettings: qs("[data-open-settings]"),
      closeSettings: qs("[data-close-settings]"),
      settingsDialog: qs("[data-settings-dialog]"),
      settingsForm: qs("[data-settings-form]"),
      resetTournament: qs("[data-reset-tournament]"),
      restoreDefaults: qs("[data-restore-defaults]"),
      feedList: qs("[data-feed-list]"),
      winnerToast: qs("[data-winner-toast]"),
      styleButton: qs("[data-style-button]"),
      spotifyStatus: qs("[data-spotify-status]"),
      spotifyConnect: qs("[data-spotify-connect]"),
      spotifyDisconnect: qs("[data-spotify-disconnect]"),
      albumArt: qs("[data-album-art]"),
      trackTitle: qs("[data-track-title]"),
      trackArtist: qs("[data-track-artist]"),
      trackAlbum: qs("[data-track-album]"),
      trackProgress: qs("[data-track-progress]"),
      trackCurrent: qs("[data-track-current]"),
      trackDuration: qs("[data-track-duration]")
    };
  }

  bind(handlers) {
    this.els.toggleTimer.addEventListener("click", handlers.toggleTimer);
    this.els.prevLevel.addEventListener("click", handlers.previousLevel);
    this.els.nextLevel.addEventListener("click", handlers.nextLevel);
    this.els.openSettings.addEventListener("click", () => handlers.openSettings());
    this.els.closeSettings.addEventListener("click", () => this.els.settingsDialog.close());
    this.els.resetTournament.addEventListener("click", handlers.resetTournament);
    this.els.restoreDefaults.addEventListener("click", () => this.fillSettings(DEFAULT_SETTINGS));
    this.els.styleButton.addEventListener("click", () => document.body.classList.toggle("compact-mode"));
    this.els.spotifyConnect.addEventListener("click", handlers.spotifyConnect);
    this.els.spotifyDisconnect.addEventListener("click", handlers.spotifyDisconnect);
    this.els.settingsForm.addEventListener("submit", (event) => {
      event.preventDefault();
      handlers.saveSettings(this.readSettings());
      this.els.settingsDialog.close();
    });
  }

  renderTimer(snapshot, settings) {
    const levels = settings.levels;
    const level = levels[snapshot.levelIndex];
    this.els.levelChip.textContent = `LEVEL ${snapshot.levelIndex + 1}`;
    this.els.countdown.textContent = formatClock(snapshot.remainingSeconds);
    this.els.countdownLabel.textContent = snapshot.running
      ? "UNTIL NEXT LEVEL"
      : snapshot.hasStarted ? "TOURNAMENT PAUSED" : "READY TO START";
    renderBlindValue(this.els.prevBlinds, formatBlinds(levels[snapshot.levelIndex - 1]));
    renderBlindValue(this.els.currentBlinds, formatBlinds(level));
    renderBlindValue(this.els.nextBlinds, formatBlinds(levels[snapshot.levelIndex + 1]));
    renderBlindValue(this.els.nextPlusBlinds, formatBlinds(levels[snapshot.levelIndex + 2]));
    this.els.toggleTimer.innerHTML = snapshot.running
      ? "Ⅱ <span>Pause Tournament</span>"
      : snapshot.hasStarted ? "▶ <span>Resume Tournament</span>" : "▶ <span>Start Tournament</span>";
  }

  renderSession(settings) {
    this.els.sessionCode.textContent = `Session ${settings.sessionCode || "OLEARY"}`;
  }

  renderSync(status, message) {
    this.els.syncStatus.textContent = message;
    this.els.syncPill.classList.toggle("offline", status === "offline");
  }

  renderFeed(events) {
    this.els.feedList.innerHTML = "";
    if (!events.length) {
      this.els.feedList.append(emptyFeedItem());
      return;
    }

    events.forEach((event) => {
      const item = document.createElement("article");
      item.className = `feed-item ${event.highlight ? "highlight" : ""}`;
      item.innerHTML = `
        <span class="feed-name"></span>
        <strong class="feed-text"></strong>
        <small class="feed-time"></small>
      `;
      item.querySelector(".feed-name").textContent = event.name;
      item.querySelector(".feed-text").textContent = event.text;
      item.querySelector(".feed-time").textContent = `${event.detail || ""} ${relativeTime(event.at)}`.trim();
      this.els.feedList.append(item);
    });
  }

  showPayout(event) {
    this.els.winnerToast.textContent = `TROPHY ${event.name} ${event.text} in ${event.detail}`;
    this.els.winnerToast.hidden = false;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.els.winnerToast.hidden = true;
    }, 8000);
  }

  renderTrack(track) {
    this.els.spotifyStatus.textContent = track.status;
    this.els.spotifyConnect.hidden = !track.canConnect;
    this.els.spotifyDisconnect.hidden = !track.canDisconnect;
    this.els.albumArt.src = track.art;
    this.els.trackTitle.textContent = track.title;
    this.els.trackArtist.textContent = track.artist;
    this.els.trackAlbum.textContent = track.album;
    this.els.trackProgress.style.width = `${Math.min(100, (track.progressMs / track.durationMs) * 100)}%`;
    this.els.trackCurrent.textContent = formatTrackTime(track.progressMs);
    this.els.trackDuration.textContent = formatTrackTime(track.durationMs);
  }

  openSettings(settings) {
    this.fillSettings(settings);
    this.els.settingsDialog.showModal();
  }

  fillSettings(settings) {
    const form = this.els.settingsForm;
    Object.entries(settings).forEach(([key, value]) => {
      if (key === "levels") return;
      const field = form.elements[key];
      if (!field) return;
      if (field.type === "checkbox") field.checked = Boolean(value);
      else field.value = value ?? "";
    });
    form.elements.levels.value = levelsToText(settings.levels);
  }

  readSettings() {
    const form = this.els.settingsForm;
    const data = new FormData(form);
    return {
      title: clean(data.get("title")),
      sessionCode: clean(data.get("sessionCode")) || "OLEARY",
      levelDurationMinutes: Number(data.get("levelDurationMinutes")) || 20,
      warningSeconds: Number(data.get("warningSeconds")) || 60,
      supabaseUrl: clean(data.get("supabaseUrl")),
      supabaseAnonKey: clean(data.get("supabaseAnonKey")),
      spotifyClientId: clean(data.get("spotifyClientId")),
      spotifyRedirectUri: clean(data.get("spotifyRedirectUri")),
      speechEnabled: form.elements.speechEnabled.checked,
      soundEnabled: form.elements.soundEnabled.checked,
      spotifyEnabled: form.elements.spotifyEnabled.checked,
      supabaseEnabled: form.elements.supabaseEnabled.checked,
      levels: textToLevels(data.get("levels"))
    };
  }
}

function qs(selector) {
  return document.querySelector(selector);
}

function formatClock(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatTrackTime(ms) {
  return formatClock(Math.floor(ms / 1000));
}

function renderBlindValue(element, value) {
  const [small, big] = String(value).split("/").map((part) => part.trim());
  element.replaceChildren();
  if (!small || !big) {
    element.textContent = value;
    return;
  }

  element.append(
    document.createTextNode(small),
    Object.assign(document.createElement("span"), { className: "blind-slash", textContent: " / " }),
    document.createTextNode(big)
  );
}

function clean(value) {
  return String(value || "").trim();
}

function relativeTime(value) {
  if (!value) return "";
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.round(minutes / 60)}h ago`;
}

function emptyFeedItem() {
  const item = document.createElement("article");
  item.className = "feed-item";
  item.innerHTML = '<span class="feed-name">Poker Bets</span><strong class="feed-text">Feed ready</strong><small class="feed-time">Waiting for winners and messages</small>';
  return item;
}
