import { DEFAULT_SESSION_CODE } from "./constants.js";
import { DEFAULT_LEVELS } from "./blind-structure.js";

export const DEFAULT_SETTINGS = {
  title: "OLEARY AVE",
  sessionCode: DEFAULT_SESSION_CODE,
  levelDurationMinutes: 20,
  warningSeconds: 60,
  speechEnabled: true,
  soundEnabled: true,
  spotifyEnabled: true,
  supabaseEnabled: true,
  supabaseUrl: "https://sbjrlqcmzdbogpelfrqp.supabase.co",
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNianJscWNtemRib2dwZWxmcnFwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODExNTM1NTEsImV4cCI6MjA5NjcyOTU1MX0.Pj7DUU9FYrXGaImEYp5J3iq_yWde1pB8no5BpnxlLMA",
  spotifyClientId: "",
  spotifyRedirectUri: "",
  levels: DEFAULT_LEVELS
};
