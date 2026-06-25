import { DEFAULT_SETTINGS } from "./config.js";
import { formatBlinds } from "./blind-structure.js";
import { loadSettings, saveSettings, loadTimerState } from "./storage.js";
import { BlindTimer } from "./timer.js";
import { SpeechAnnouncer } from "./speech.js";
import { SupabaseReadonly } from "./supabase-readonly.js";
import { FeedBuilder } from "./feed.js";
import { MessagesProvider } from "./messages.js";
import { SpotifyNowPlaying } from "./spotify.js";
import { UI } from "./ui.js";

let settings = loadSettings();
let latestRows = emptyRows();

const ui = new UI();
const speech = new SpeechAnnouncer(settings);
const messages = new MessagesProvider();
const feed = new FeedBuilder({
  onNewPayout: (event) => {
    ui.showPayout(event);
    speech.payout(event.spoken);
  }
});

const timer = new BlindTimer({
  settings,
  savedState: loadTimerState(),
  onTick: (snapshot) => {
    ui.renderTimer(snapshot, settings);
  },
  onWarning: () => speech.warning(),
  onTournamentStart: (snapshot) => {
    const level = settings.levels[snapshot.levelIndex];
    speech.tournamentStart(formatBlinds(level), settings.levelDurationMinutes);
  },
  onLevelChange: (snapshot) => {
    const level = settings.levels[snapshot.levelIndex];
    speech.levelChanged(snapshot.levelIndex + 1, formatBlinds(level));
  }
});

const supabase = new SupabaseReadonly(settings, (payload) => {
  latestRows = payload.rows;
  ui.renderSync(payload.status, payload.message);
  renderFeed();
  ui.renderSession(settings);
});

const spotify = new SpotifyNowPlaying(settings, (track) => ui.renderTrack(track));

ui.bind({
  toggleTimer: () => timer.toggle(),
  previousLevel: () => timer.previousLevel(),
  nextLevel: () => timer.nextLevel(),
  resetTournament: () => timer.reset(),
  openSettings: () => ui.openSettings(settings),
  spotifyConnect: () => spotify.connect(),
  spotifyDisconnect: () => spotify.disconnect(),
  saveSettings: (nextSettings) => {
    settings = saveSettings(nextSettings);
    speech.updateSettings(settings);
    timer.updateSettings(settings);
    supabase.updateSettings(settings);
    spotify.updateSettings(settings);
    ui.renderSession(settings);
    supabase.poll();
  }
});

ui.renderSession(settings);
ui.renderSync(settings.supabaseEnabled ? "local" : "local", settings.supabaseEnabled ? "Connecting..." : "Local timer ready");
renderFeed();
timer.start();
supabase.start();
spotify.start();
registerServiceWorker();

window.addEventListener("online", () => supabase.poll());
window.addEventListener("beforeunload", () => timer.persist());

function renderFeed() {
  ui.renderFeed(feed.build(latestRows, messages.list()));
}

function emptyRows() {
  return { sessions: [], players: [], markets: [], outcomes: [], payouts: [], messages: [] };
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

window.blindsCompanion = {
  resetSettings() {
    settings = saveSettings(DEFAULT_SETTINGS);
    timer.updateSettings(settings);
    speech.updateSettings(settings);
    supabase.updateSettings(settings);
    spotify.updateSettings(settings);
  }
};
