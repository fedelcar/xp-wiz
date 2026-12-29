import type { XpEntry } from "./db/schema";

export const CLASS_NAME: Record<string, string> = {
  economy: "Economy",
  comfort: "Comfort",
  business: "Business",
  first: "First",
};

/** XP an entry adds, SAF bonus included. */
export const totalXp = (e: Pick<XpEntry, "xp" | "safXp">) => e.xp + (e.safXp ?? 0);

/** "CDG ↔ JFK", a card or bonus name, or just the destination code. */
export function entryLabel(e: Pick<XpEntry, "entryName" | "origin" | "destination" | "isReturn">): string {
  if (e.entryName) return e.entryName;
  if (e.origin) return `${e.origin} ${e.isReturn ? "↔" : "→"} ${e.destination}`;
  return e.destination;
}

/** "Business" or "Business / Economy" when the return leg differs. */
export function classText(e: Pick<XpEntry, "cabinClass" | "returnCabinClass">): string | null {
  if (!e.cabinClass) return null;
  const out = CLASS_NAME[e.cabinClass] ?? e.cabinClass;
  if (e.returnCabinClass && e.returnCabinClass !== e.cabinClass) {
    return `${out} / ${CLASS_NAME[e.returnCabinClass] ?? e.returnCabinClass}`;
  }
  return out;
}

export const STATUS_LABEL: Record<string, string> = {
  completed: "Completed",
  scheduled: "Scheduled",
  planned: "Planned",
};

/** Badge class per status (see .badge-* in globals.css). */
export const STATUS_BADGE: Record<string, string> = {
  completed: "badge-ok",
  scheduled: "badge-sched",
  planned: "badge-plan",
};

/** Solid dot colour per status. */
export const STATUS_DOT: Record<string, string> = {
  completed: "bg-ok",
  scheduled: "bg-sched",
  planned: "bg-plan",
};
