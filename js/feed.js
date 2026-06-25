import { formatNumber } from "./blind-structure.js";
import { loadSeenFeedIds, saveSeenFeedIds } from "./storage.js";

export class FeedBuilder {
  constructor({ onNewPayout }) {
    this.seenIds = loadSeenFeedIds();
    this.onNewPayout = onNewPayout;
  }

  build(rows, localMessages = []) {
    const players = indexBy(rows.players, "id");
    const markets = indexBy(rows.markets, "id");
    const outcomes = indexBy(rows.outcomes, "id");
    const events = [];

    rows.payouts.forEach((payout) => {
      const points = formatNumber(payout.amount);
      const marketRow = markets[payout.market_id];
      const market = marketName(marketRow);
      const winningLabel = winningOutcomeName(marketRow, outcomes);
      const name = playerName(players[payout.player_id]);
      const event = {
        id: `payout:${payout.id}`,
        type: "payout",
        name,
        text: `won ${points} points`,
        detail: winningLabel ? `${market} · ${winningLabel}` : market,
        at: payout.created_at,
        highlight: true,
        spoken: `${name} won ${points} points in ${market}.`
      };
      events.push(event);
      if (!this.seenIds.has(event.id)) this.onNewPayout?.(event);
    });

    rows.messages.forEach((message) => events.push(normalizeMessage(message)));
    localMessages.forEach((message) => events.push(message));

    const sorted = events
      .filter((event) => event.at || event.type === "message")
      .sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0))
      .slice(0, 12);

    sorted.forEach((event) => this.seenIds.add(event.id));
    saveSeenFeedIds(this.seenIds);
    return sorted;
  }
}

function indexBy(rows = [], key) {
  return Object.fromEntries(rows.map((row) => [row[key], row]));
}

function playerName(player) {
  return player?.display_name || player?.name || "Player";
}

function marketName(market) {
  return market?.title || market?.name || "Poker Bets";
}

function winningOutcomeName(market, outcomes) {
  if (!market) return "";
  if (market.winning_outcome_id && outcomes[market.winning_outcome_id]) {
    return outcomes[market.winning_outcome_id].label || "";
  }

  const selection = market.winning_selection || {};
  if (Array.isArray(selection.combo_result) && selection.combo_result.length) {
    return selection.combo_result.filter(Boolean).join(", ");
  }
  if (Array.isArray(selection.seeded_outcomes) && selection.seeded_outcomes.length) {
    return selection.seeded_outcomes.map((item) => item.label).filter(Boolean).join(", ");
  }
  return market.status === "voided" ? "Voided / refunded" : "";
}

function normalizeMessage(message) {
  return {
    id: `message:${message.id}`,
    type: "message",
    name: message.player_name || message.sender_name || message.from_name || message.from || "Message",
    text: message.text || message.body || message.message || "",
    detail: "Poker Bets message",
    at: message.created_at || message.sent_at || message.updated_at,
    highlight: false
  };
}
