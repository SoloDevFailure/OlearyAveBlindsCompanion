import { STORAGE_KEYS } from "./constants.js";
import { DEFAULT_SETTINGS } from "./config.js";
import { normalizeLevels } from "./blind-structure.js";

function readJson(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function loadSettings() {
  const stored = readJson(STORAGE_KEYS.settings, {});
  const hasStoredSupabaseConfig = Boolean(stored.supabaseUrl && stored.supabaseAnonKey);
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    supabaseEnabled: hasStoredSupabaseConfig ? stored.supabaseEnabled : DEFAULT_SETTINGS.supabaseEnabled,
    supabaseUrl: stored.supabaseUrl || DEFAULT_SETTINGS.supabaseUrl,
    supabaseAnonKey: stored.supabaseAnonKey || DEFAULT_SETTINGS.supabaseAnonKey,
    levels: normalizeLevels(stored.levels || DEFAULT_SETTINGS.levels)
  };
}

export function saveSettings(settings) {
  const next = {
    ...DEFAULT_SETTINGS,
    ...settings,
    levels: normalizeLevels(settings.levels)
  };
  writeJson(STORAGE_KEYS.settings, next);
  return next;
}

export function loadTimerState() {
  return readJson(STORAGE_KEYS.timer, null);
}

export function saveTimerState(state) {
  writeJson(STORAGE_KEYS.timer, state);
}

export function clearTimerState() {
  localStorage.removeItem(STORAGE_KEYS.timer);
}

export function loadSeenFeedIds() {
  return new Set(readJson(STORAGE_KEYS.feedSeen, []));
}

export function saveSeenFeedIds(ids) {
  writeJson(STORAGE_KEYS.feedSeen, [...ids].slice(-80));
}
