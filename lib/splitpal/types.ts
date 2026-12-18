// Contract for Splitpal's card XP API (spec A1/A2), plus what XP Wiz stores
// about a synced event. Type-only module: safe to import anywhere.

export type CardEventStatus = "posted" | "earned_pending" | "projected" | "unreachable";

export interface CardEventTrigger {
  type: string; // "spend_threshold", ...
  currency?: string;
  threshold?: number;
  spent_so_far?: number;
  projected_date?: string | null;
  deadline?: string | null;
}

export interface CardEvent {
  id: string; // stable: card:kind:period_start:tier
  card: string;
  card_label?: string;
  kind: string;
  label: string;
  xp: number;
  status: CardEventStatus;
  trigger?: CardEventTrigger | null;
  expected_post_date: string; // YYYY-MM-DD, latest end of the post window
  posted_date?: string | null; // set once posted
  post_window?: [string, string] | null;
  qualification_year?: string | null; // "2026-11-01/2027-10-31"
  at_risk?: boolean;
  risk_reason?: string | null;
}

export interface CardEventsResponse {
  generated_at?: string;
  engine_version?: string;
  assumptions?: { monthly_spend_eur?: number; plan?: string } | null;
  events: CardEvent[];
}

// Stored in xp_entries.details for synced rows.
export interface SplitpalEntryDetails {
  label?: string;
  card?: string;
  card_label?: string;
  kind?: string;
  trigger?: CardEventTrigger | null;
  risk_reason?: string | null;
  plan?: string | null;
  qualification_year?: string | null;
  // Set when "Mark as posted" was saved locally but Splitpal didn't confirm it.
  post_unconfirmed?: { xp: number; posted_date: string; error: string } | null;
}
