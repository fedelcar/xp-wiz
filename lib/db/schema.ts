import {
  pgTable,
  text,
  serial,
  boolean,
  integer,
  date,
  timestamp,
  numeric,
  primaryKey,
  jsonb,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";
import type { SplitpalEntryDetails } from "@/lib/splitpal/types";

// ── Auth.js required tables ────────────────────────────────────────────────

export const users = pgTable("users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("email_verified", { mode: "date" }),
  image: text("image"),
});

export const accounts = pgTable(
  "accounts",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => [primaryKey({ columns: [account.provider, account.providerAccountId] })]
);

export const sessions = pgTable("sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (vt) => [primaryKey({ columns: [vt.identifier, vt.token] })]
);

// ── App tables ─────────────────────────────────────────────────────────────

export type EntryStatus = "completed" | "scheduled" | "planned";
export type EntryType = "flight" | "card" | "bonus";
export type CabinClass = "economy" | "comfort" | "business" | "first";
export type EntrySource = "manual" | "splitpal";
// splitpal_card_migration: what the user chose about manual card entries
// once Splitpal started providing card XP (null = not asked yet).
export type CardMigrationState = "removed" | "kept" | "none";

export const xpEntries = pgTable("xp_entries", {
  id: serial("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  date: date("date").notNull(),
  // For flights: departure airport code (e.g. "CDG"). Optional — not set for manually entered entries.
  origin: text("origin"),
  // For flights: airport code (e.g. "DUB"). For cards/bonuses: source name.
  destination: text("destination").notNull(),
  isReturn: boolean("is_return").default(false),
  status: text("status").$type<EntryStatus>().notNull().default("planned"),
  entryType: text("entry_type").$type<EntryType>().notNull().default("flight"),
  cabinClass: text("cabin_class").$type<CabinClass>(),
  returnCabinClass: text("return_cabin_class").$type<CabinClass>(), // only set when different from outbound
  xp: integer("xp").notNull(),
  // SAF (Sustainable Aviation Fuel) - only relevant for flights
  hasSaf: boolean("has_saf").default(false),
  safXp: integer("saf_xp").default(0),
  safCostEur: numeric("saf_cost_eur", { precision: 10, scale: 2 }),
  // Card / bonus entries
  entryName: text("entry_name"), // display name for non-flight entries
  isRecurring: boolean("is_recurring").default(false),
  createdAt: timestamp("created_at").defaultNow(),
  // Splitpal card XP sync. Synced rows are created, updated and removed by the
  // sync; manual rows are never touched by it.
  source: text("source").$type<EntrySource>().notNull().default("manual"),
  externalId: text("external_id"), // Splitpal event id, unique per user
  postWindowStart: date("post_window_start"),
  postWindowEnd: date("post_window_end"), // also stored in `date`
  atRisk: boolean("at_risk").notNull().default(false),
  details: jsonb("details").$type<SplitpalEntryDetails>(),
  // The user edited a synced row: the sync stops overwriting (or deleting) it.
  locked: boolean("locked").notNull().default(false),
  // Tombstone for a deleted synced row, so the sync doesn't recreate it.
  hidden: boolean("hidden").notNull().default(false),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
}, (t) => [
  uniqueIndex("xp_entries_user_external_id_idx").on(t.userId, t.externalId),
]);

export const userSettings = pgTable("user_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  // Membership year cutoff: month (1-12) and day (1-31)
  cutoffMonth: integer("cutoff_month").default(1),
  cutoffDay: integer("cutoff_day").default(1),
  activeYear: integer("active_year"),
  // Comma-separated tier names to hide, e.g. "Ultimate" or "Gold,Ultimate"
  hiddenTiers: text("hidden_tiers").default(""),
  // Private iCal URL from Google Calendar (Flighty syncs flights here)
  calendarIcsUrl: text("calendar_ics_url"),
  // Splitpal connection for card XP
  splitpalBaseUrl: text("splitpal_base_url"),
  splitpalToken: text("splitpal_token"), // AES-256-GCM encrypted, never sent to the client
  splitpalLastSyncAt: timestamp("splitpal_last_sync_at", { withTimezone: true }), // last successful sync
  splitpalLastSyncStatus: text("splitpal_last_sync_status"), // "ok" or the last error message
  splitpalEtag: text("splitpal_etag"),
  splitpalCardMigration: text("splitpal_card_migration").$type<CardMigrationState>(),
});

export type XpEntry = typeof xpEntries.$inferSelect;
export type NewXpEntry = typeof xpEntries.$inferInsert;
export type UserSettings = typeof userSettings.$inferSelect;
