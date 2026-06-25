import { POLL_INTERVAL_MS } from "./constants.js";

const SAFE_SELECTS = {
  sessions: "id,title,join_code,is_active,joining_enabled,created_at,updated_at",
  players: "id,session_id,username,display_name,status,points,starting_points,profile_image_url,title,created_at,updated_at",
  markets: "id,client_id,session_id,title,status,market_type,payout_mode,bonus_points,bonus_label,winning_outcome_id,winning_selection,created_at,locked_at,resolved_at,voided_at",
  outcomes: "id,market_id,label,created_at",
  payouts: "id,market_id,player_id,amount,created_at",
  messages: "id,session_id,player_id,player_name,sender_name,from_name,text,body,message,created_at,sent_at,updated_at"
};

export class SupabaseReadonly {
  constructor(settings, onData) {
    this.settings = settings;
    this.onData = onData;
    this.interval = null;
  }

  updateSettings(settings) {
    this.settings = settings;
  }

  start() {
    this.stop();
    this.poll();
    this.interval = window.setInterval(() => this.poll(), POLL_INTERVAL_MS);
  }

  stop() {
    if (this.interval) window.clearInterval(this.interval);
    this.interval = null;
  }

  configured() {
    return Boolean(this.settings.supabaseEnabled && this.settings.supabaseUrl && this.settings.supabaseAnonKey);
  }

  async poll() {
    if (!this.configured()) {
      this.onData?.({ status: "local", message: "Supabase off", rows: emptyRows() });
      return;
    }

    try {
      const session = await this.fetchSession();
      const sessionFilters = session?.id ? { session_id: `eq.${session.id}` } : {};
      const [players, markets, messages] = await Promise.all([
        this.readTable("players", sessionFilters, "created_at.desc", 120),
        this.readTable("markets", sessionFilters, "created_at.desc", 120),
        this.readTable("messages", sessionFilters, "created_at.desc", 80)
      ]);
      const marketIds = markets.map((market) => market.id).filter(Boolean);
      const [outcomes, payouts] = await Promise.all([
        this.readTableIn("outcomes", "market_id", marketIds, "created_at.desc", 200),
        this.readTableIn("payouts", "market_id", marketIds, "created_at.desc", 200)
      ]);

      this.onData?.({
        status: "synced",
        message: session ? `Session ${session.join_code}` : `Session ${this.settings.sessionCode || "OLEARY"} missing`,
        rows: { sessions: session ? [session] : [], players, markets, outcomes, payouts, messages }
      });
    } catch (error) {
      console.warn("Supabase read failed", error);
      this.onData?.({ status: "offline", message: "Supabase unavailable", rows: emptyRows() });
    }
  }

  async fetchSession() {
    const code = encodeURIComponent(String(this.settings.sessionCode || "OLEARY").trim().toUpperCase());
    const url = this.url(`sessions?select=${SAFE_SELECTS.sessions}&join_code=eq.${code}&limit=1`);
    const rows = await this.fetchJson(url);
    return rows[0] || null;
  }

  async readTable(table, filters = {}, order = "created_at.desc", limit = 60) {
    const query = new URLSearchParams({
      select: SAFE_SELECTS[table],
      order,
      limit: String(limit)
    });
    Object.entries(filters).forEach(([key, value]) => query.set(key, value));
    try {
      return await this.fetchJson(this.url(`${table}?${query}`));
    } catch {
      return [];
    }
  }

  async readTableIn(table, column, values, order = "created_at.desc", limit = 100) {
    if (!values.length) return [];
    const query = new URLSearchParams({
      select: SAFE_SELECTS[table],
      order,
      limit: String(limit)
    });
    query.set(column, `in.(${values.join(",")})`);
    try {
      return await this.fetchJson(this.url(`${table}?${query}`));
    } catch {
      return [];
    }
  }

  url(path) {
    return `${this.settings.supabaseUrl.replace(/\/$/, "")}/rest/v1/${path}`;
  }

  async fetchJson(url) {
    const response = await fetch(url, {
      headers: {
        apikey: this.settings.supabaseAnonKey,
        Authorization: `Bearer ${this.settings.supabaseAnonKey}`
      }
    });
    if (!response.ok) throw new Error(`Supabase ${response.status}`);
    return response.json();
  }
}

function emptyRows() {
  return { sessions: [], players: [], markets: [], outcomes: [], payouts: [], messages: [] };
}
