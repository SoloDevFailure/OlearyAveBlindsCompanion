import { saveTimerState } from "./storage.js";

export class BlindTimer {
  constructor({ settings, savedState, onTick, onLevelChange, onWarning, onTournamentStart }) {
    this.settings = settings;
    this.onTick = onTick;
    this.onLevelChange = onLevelChange;
    this.onWarning = onWarning;
    this.onTournamentStart = onTournamentStart;
    this.interval = null;
    this.warningFiredFor = null;
    this.state = this.restore(savedState);
  }

  restore(savedState) {
    const durationMs = this.levelDurationMs();
    const state = {
      levelIndex: 0,
      remainingMs: durationMs,
      running: false,
      hasStarted: false,
      lastStartedAt: Date.now()
    };

    if (!savedState) return state;

    const restored = {
      ...state,
      ...savedState,
      hasStarted: Boolean(savedState.hasStarted || savedState.running || savedState.levelIndex > 0 || savedState.remainingMs < durationMs)
    };
    restored.levelIndex = clamp(restored.levelIndex, 0, this.settings.levels.length - 1);
    if (restored.running && restored.lastStartedAt) {
      restored.remainingMs -= Date.now() - restored.lastStartedAt;
    }
    return this.advanceIfNeeded(restored, false);
  }

  levelDurationMs() {
    return Math.max(1, Number(this.settings.levelDurationMinutes) || 20) * 60 * 1000;
  }

  start() {
    this.stop();
    this.interval = window.setInterval(() => this.tick(), 250);
    this.tick();
  }

  stop() {
    if (this.interval) window.clearInterval(this.interval);
    this.interval = null;
  }

  updateSettings(settings) {
    this.settings = settings;
    this.state.levelIndex = clamp(this.state.levelIndex, 0, settings.levels.length - 1);
    this.state.remainingMs = Math.min(this.state.remainingMs, this.levelDurationMs());
    this.persist();
    this.emitTick();
  }

  tick() {
    if (this.state.running) {
      this.state.remainingMs -= 250;
      this.state = this.advanceIfNeeded(this.state, true);
      this.maybeWarn();
    }
    this.persist();
    this.emitTick();
  }

  toggle() {
    const isStarting = !this.state.running;
    const isFirstStart = isStarting && !this.state.hasStarted;
    this.state.running = !this.state.running;
    if (isStarting) this.state.hasStarted = true;
    this.state.lastStartedAt = Date.now();
    this.persist();
    this.emitTick();
    if (isFirstStart) this.onTournamentStart?.(this.snapshot());
  }

  nextLevel() {
    this.goToLevel(this.state.levelIndex + 1, true);
  }

  previousLevel() {
    this.goToLevel(this.state.levelIndex - 1, true);
  }

  reset() {
    this.warningFiredFor = null;
    this.state = {
      levelIndex: 0,
      remainingMs: this.levelDurationMs(),
      running: false,
      hasStarted: false,
      lastStartedAt: Date.now()
    };
    this.persist();
    this.emitTick();
  }

  goToLevel(levelIndex, announce) {
    const nextIndex = clamp(levelIndex, 0, this.settings.levels.length - 1);
    const changed = nextIndex !== this.state.levelIndex;
    this.state.levelIndex = nextIndex;
    this.state.remainingMs = this.levelDurationMs();
    this.state.lastStartedAt = Date.now();
    this.warningFiredFor = null;
    this.persist();
    this.emitTick();
    if (announce && changed) this.onLevelChange?.(this.snapshot());
  }

  advanceIfNeeded(state, announce) {
    const durationMs = this.levelDurationMs();
    while (state.remainingMs <= 0 && state.levelIndex < this.settings.levels.length - 1) {
      state.levelIndex += 1;
      state.remainingMs += durationMs;
      state.lastStartedAt = Date.now();
      this.warningFiredFor = null;
      if (announce) window.setTimeout(() => this.onLevelChange?.(this.snapshot()), 0);
    }
    if (state.remainingMs <= 0) {
      state.remainingMs = 0;
      state.running = false;
    }
    return state;
  }

  maybeWarn() {
    const remainingSeconds = Math.ceil(this.state.remainingMs / 1000);
    const warningSeconds = Math.max(1, Number(this.settings.warningSeconds) || 60);
    const key = `${this.state.levelIndex}:${warningSeconds}`;
    if (remainingSeconds <= warningSeconds && remainingSeconds > warningSeconds - 2 && this.warningFiredFor !== key) {
      this.warningFiredFor = key;
      this.onWarning?.(this.snapshot());
    }
  }

  snapshot() {
    return {
      ...this.state,
      remainingSeconds: Math.max(0, Math.ceil(this.state.remainingMs / 1000)),
      durationSeconds: Math.round(this.levelDurationMs() / 1000)
    };
  }

  persist() {
    saveTimerState({
      ...this.state,
      lastStartedAt: Date.now()
    });
  }

  emitTick() {
    this.onTick?.(this.snapshot());
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number(value) || 0));
}
