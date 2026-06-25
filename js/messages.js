export class MessagesProvider {
  constructor() {
    this.messages = [];
  }

  list() {
    return [...this.messages];
  }
}

// TODO: Replace this provider with a read-only Supabase messages adapter once
// the Poker Bets message table exists. Keep writes in the betting app only.
