"use client";

import { Fragment, useState } from "react";
import type { XpEntry } from "@/lib/db/schema";
import { format } from "date-fns";
import {
  ArrowUpDown, Pencil, Trash2, ArrowUp, ArrowDown, Leaf, CheckCircle2, CalendarClock,
  ChevronDown, ChevronRight, RotateCcw, AlertTriangle, BadgeCheck, Plane, CreditCard, Star,
} from "lucide-react";
import { postWindowLabel, shortDate, triggerProgressText } from "@/lib/splitpal/format";
import { STATUS_BADGE, STATUS_DOT, STATUS_LABEL, classText, entryLabel, totalXp } from "@/lib/entry-display";

type SortKey = "date" | "destination" | "xp" | "status";
type SortDir = "asc" | "desc";
type ListSort = "status" | "date" | "xp" | "destination";

interface EntriesTableProps {
  entries: XpEntry[];
  onEdit: (entry: XpEntry) => void;
  onDelete: (id: number) => Promise<void>;
  onStatusChange: (id: number, status: "completed" | "scheduled") => Promise<void>;
  onFieldChange: (id: number, updates: { cabinClass?: string; xp?: number }) => Promise<void>;
  // Splitpal-synced card entries
  onMarkPosted?: (entry: XpEntry) => void;
  onRevert?: (entry: XpEntry) => Promise<void>;
}

const THIS_YEAR = new Date().getFullYear();

type EditingCell = { id: number; field: "class" | "xp"; value: string } | null;

const TYPE_ICON = { flight: Plane, card: CreditCard, bonus: Star } as const;
const TYPE_NAME: Record<string, string> = { flight: "Flight", card: "Card", bonus: "Bonus" };
const CLASS_SHORT: Record<string, string> = { economy: "Eco", comfort: "Cmft", business: "Biz", first: "1st" };
const STATUS_ORDER: Record<string, number> = { completed: 0, scheduled: 1, planned: 2 };

const fmtDate = (d: string) => format(new Date(d + "T00:00:00"), "d MMM yyyy");

export function EntriesTable({ entries, onEdit, onDelete, onStatusChange, onFieldChange, onMarkPosted, onRevert }: EntriesTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [listSort, setListSort] = useState<ListSort>("status");
  const [deleting, setDeleting] = useState<number | null>(null);
  const [editing, setEditing] = useState<EditingCell>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [reverting, setReverting] = useState<number | null>(null);

  function toggleExpanded(key: string) {
    setExpanded((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function handleRevert(entry: XpEntry) {
    if (!onRevert) return;
    if (!confirm("Drop your changes and use Splitpal's values for this entry?")) return;
    setReverting(entry.id);
    try {
      await onRevert(entry);
    } finally {
      setReverting(null);
    }
  }

  async function commitEdit() {
    if (!editing) return;
    const updates = editing.field === "class"
      ? { cabinClass: editing.value }
      : { xp: parseInt(editing.value) || 0 };
    setEditing(null);
    await onFieldChange(editing.id, updates);
  }

  function handleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  async function handleDelete(entry: XpEntry) {
    const id = entry.id;
    const msg = entry.source === "splitpal"
      ? "Remove this Splitpal entry? It stays removed on later syncs."
      : "Delete this entry?";
    if (!confirm(msg)) return;
    setDeleting(id);
    await onDelete(id);
    setDeleting(null);
  }

  if (entries.length === 0) {
    return (
      <div className="card p-10 text-center">
        <p className="text-muted">No entries yet. Add your first flight, card or bonus with &ldquo;Add entry&rdquo;.</p>
      </div>
    );
  }

  // ── Desktop table order ──
  const sorted = [...entries].sort((a, b) => {
    let av: string | number = "";
    let bv: string | number = "";
    if (sortKey === "date") { av = a.date; bv = b.date; }
    else if (sortKey === "destination") { av = entryLabel(a); bv = entryLabel(b); }
    else if (sortKey === "xp") { av = totalXp(a); bv = totalXp(b); }
    else if (sortKey === "status") {
      av = STATUS_ORDER[a.status] ?? 3;
      bv = STATUS_ORDER[b.status] ?? 3;
    }
    const cmp = av < bv ? -1 : av > bv ? 1 : a.date.localeCompare(b.date);
    return sortDir === "asc" ? cmp : -cmp;
  });

  // ── Phone list: grouped by status, or one flat sorted list ──
  const byDate = (a: XpEntry, b: XpEntry) => a.date.localeCompare(b.date);
  const groups: { key: string; title: string | null; items: XpEntry[] }[] = listSort === "status"
    ? (["completed", "scheduled", "planned"] as const)
        .map((s) => ({ key: s, title: STATUS_LABEL[s], items: entries.filter((e) => e.status === s).sort(byDate) }))
        .filter((g) => g.items.length > 0)
    : [{
        key: "all",
        title: null,
        items: [...entries].sort((a, b) =>
          listSort === "xp" ? totalXp(b) - totalXp(a) || byDate(a, b)
          : listSort === "destination" ? entryLabel(a).localeCompare(entryLabel(b)) || byDate(a, b)
          : byDate(a, b)),
      }];
  const grandTotal = entries.reduce((s, e) => s + totalXp(e), 0);

  return (
    <>
      {/* ───────────── Phone: list ───────────── */}
      <div className="md:hidden flex flex-col gap-4">
        <div className="flex items-center justify-end gap-2">
          <label htmlFor="entries-sort" className="text-sm text-muted">Sort</label>
          <select
            id="entries-sort"
            value={listSort}
            onChange={(e) => setListSort(e.target.value as ListSort)}
            className="input h-10 w-auto py-0 pr-8 text-sm"
          >
            <option value="status">By status</option>
            <option value="date">By date</option>
            <option value="xp">Most XP</option>
            <option value="destination">A–Z</option>
          </select>
        </div>

        {groups.map((g) => (
          <section key={g.key} aria-label={g.title ?? "Entries"}>
            {g.title && (
              <div className="flex items-center justify-between text-sm font-semibold text-muted pb-2 border-b border-line">
                <span>{g.title}</span>
                <span className="tabular-nums">{g.items.reduce((s, e) => s + totalXp(e), 0)} XP</span>
              </div>
            )}
            <ul>
              {g.items.map((entry) => {
                const rowKey = `${entry.id}-${entry.date}`;
                const synced = entry.source === "splitpal";
                const unconfirmed = synced ? entry.details?.post_unconfirmed : null;
                const atRisk = synced && entry.atRisk && entry.status !== "completed";
                const open = expanded.has(rowKey);
                const postWindow = synced && entry.status !== "completed"
                  ? postWindowLabel(entry.postWindowStart, entry.postWindowEnd)
                  : null;
                const Icon = TYPE_ICON[(entry.entryType ?? "flight") as keyof typeof TYPE_ICON] ?? Plane;
                const isFlight = (entry.entryType ?? "flight") === "flight";
                const sub = [
                  fmtDate(entry.date),
                  ...(isFlight
                    ? [classText(entry), entry.origin ? null : entry.isReturn ? "Return" : "One way"]
                    : [TYPE_NAME[entry.entryType ?? "card"], entry.isRecurring ? "Yearly" : null]),
                  listSort === "status" ? null : STATUS_LABEL[entry.status],
                ].filter(Boolean).join(" · ");

                return (
                  <li key={rowKey} className={`border-b border-line last:border-0 ${atRisk ? "bg-warn-bg/60 -mx-2 px-2 rounded-xl" : ""}`}>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => toggleExpanded(rowKey)}
                      className="w-full flex items-center gap-3 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl"
                    >
                      <span className="relative w-11 h-11 rounded-full bg-surface flex items-center justify-center flex-shrink-0">
                        <Icon className="w-5 h-5" aria-hidden="true" />
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-page ${STATUS_DOT[entry.status]}`}
                          title={STATUS_LABEL[entry.status]}
                        />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block font-semibold leading-snug truncate">{entryLabel(entry)}</span>
                        <span className="block text-sm text-muted leading-snug">{sub}</span>
                        {entry.hasSaf && !!entry.safXp && (
                          <span className="flex items-center gap-1 text-[13px] text-muted mt-0.5">
                            <Leaf className="w-3.5 h-3.5 text-ok" aria-hidden="true" /> incl. {entry.safXp} XP from SAF
                          </span>
                        )}
                        {synced && (
                          <span className="flex flex-wrap items-center gap-1 mt-1">
                            <span className="badge badge-info">From Splitpal</span>
                            {atRisk && <span className="badge badge-plan"><AlertTriangle className="w-3 h-3" /> At risk</span>}
                            {unconfirmed ? (
                              <span className="badge badge-bad">Not confirmed in Splitpal</span>
                            ) : entry.locked ? (
                              <span className="badge badge-neutral">Edited by you</span>
                            ) : null}
                            {postWindow && <span className="text-xs text-muted">{postWindow}</span>}
                          </span>
                        )}
                      </span>
                      <span className="font-semibold tabular-nums whitespace-nowrap">+{totalXp(entry)} XP</span>
                      <ChevronDown className={`w-4 h-4 text-muted flex-shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
                    </button>

                    {open && (
                      <div className="pb-4 pl-14 flex flex-col gap-3">
                        {synced ? (
                          <SyncedDetails entry={entry} />
                        ) : entry.hasSaf ? (
                          <p className="text-sm text-muted">
                            SAF: +{entry.safXp ?? 0} XP{entry.safCostEur ? ` · €${entry.safCostEur}` : ""}
                          </p>
                        ) : null}
                        <div className="flex flex-wrap gap-2">
                          {synced ? (
                            (entry.status !== "completed" || unconfirmed) && onMarkPosted && (
                              <button type="button" className="btn-soft btn-sm" onClick={() => onMarkPosted(entry)}>
                                <BadgeCheck className="w-4 h-4 text-ok" /> {unconfirmed ? "Retry posting" : "Mark as posted"}
                              </button>
                            )
                          ) : entry.status === "planned" ? (
                            <button type="button" className="btn-soft btn-sm" onClick={() => onStatusChange(entry.id, "scheduled")}>
                              <CalendarClock className="w-4 h-4 text-sched" /> Mark scheduled
                            </button>
                          ) : entry.status === "scheduled" ? (
                            <button type="button" className="btn-soft btn-sm" onClick={() => onStatusChange(entry.id, "completed")}>
                              <CheckCircle2 className="w-4 h-4 text-ok" /> Mark completed
                            </button>
                          ) : null}
                          <button type="button" className="btn-soft btn-sm" onClick={() => onEdit(entry)}>
                            <Pencil className="w-4 h-4" /> Edit
                          </button>
                          {synced && entry.locked && onRevert && (
                            <button type="button" className="btn-soft btn-sm" disabled={reverting === entry.id} onClick={() => handleRevert(entry)}>
                              <RotateCcw className={`w-4 h-4 ${reverting === entry.id ? "animate-spin" : ""}`} /> Revert to Splitpal
                            </button>
                          )}
                          <button type="button" className="btn-danger btn-sm" disabled={deleting === entry.id} onClick={() => handleDelete(entry)}>
                            <Trash2 className="w-4 h-4" /> {synced ? "Remove" : "Delete"}
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        <p className="text-sm text-muted flex justify-between border-t border-line pt-3">
          <span>{entries.length} entries</span>
          <span className="font-semibold text-ink tabular-nums">{grandTotal} XP</span>
        </p>
      </div>

      {/* ───────────── Tablet and desktop: table ───────────── */}
      <div className="hidden md:block card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-muted">
                <Th onClick={() => handleSort("date")} icon={<SortIcon col="date" sortKey={sortKey} sortDir={sortDir} />}>Date</Th>
                <Th onClick={() => handleSort("destination")} icon={<SortIcon col="destination" sortKey={sortKey} sortDir={sortDir} />}>Entry</Th>
                <th className="px-4 py-3 text-left text-xs font-semibold">Type</th>
                <th className="px-4 py-3 text-left text-xs font-semibold">Return</th>
                <th className="px-4 py-3 text-left text-xs font-semibold">Class</th>
                <Th onClick={() => handleSort("status")} icon={<SortIcon col="status" sortKey={sortKey} sortDir={sortDir} />}>Status</Th>
                <Th onClick={() => handleSort("xp")} icon={<SortIcon col="xp" sortKey={sortKey} sortDir={sortDir} />} right>XP</Th>
                <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sorted.map((entry) => {
                const rowKey = `${entry.id}-${entry.date}`;
                const synced = entry.source === "splitpal";
                const unconfirmed = synced ? entry.details?.post_unconfirmed : null;
                const atRisk = synced && entry.atRisk && entry.status !== "completed";
                const open = expanded.has(rowKey);
                const postWindow = synced && entry.status !== "completed"
                  ? postWindowLabel(entry.postWindowStart, entry.postWindowEnd)
                  : null;
                const Icon = TYPE_ICON[(entry.entryType ?? "flight") as keyof typeof TYPE_ICON] ?? Plane;
                return (
                  <Fragment key={rowKey}>
                    <tr className={`group transition-colors ${atRisk ? "bg-warn-bg/70" : "hover:bg-surface-2/60"}`}>
                      <td className="px-4 py-3 text-muted whitespace-nowrap tabular-nums">{fmtDate(entry.date)}</td>
                      <td className="px-4 py-3 font-semibold">
                        {synced ? (
                          <div className="min-w-[13rem]">
                            <button
                              type="button"
                              onClick={() => toggleExpanded(rowKey)}
                              aria-expanded={open}
                              className="flex items-center gap-1 text-left hover:underline"
                              title="Show details"
                            >
                              {open ? <ChevronDown className="w-3.5 h-3.5 flex-shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />}
                              {entryLabel(entry)}
                            </button>
                            <div className="flex flex-wrap items-center gap-1 mt-1 font-normal">
                              <span className="badge badge-info" title="Card XP computed by Splitpal">From Splitpal</span>
                              {atRisk && (
                                <span className="badge badge-plan" title={entry.details?.risk_reason ?? "May post after the cutoff"}>
                                  <AlertTriangle className="w-3 h-3" /> At risk
                                </span>
                              )}
                              {unconfirmed ? (
                                <span className="badge badge-bad" title={unconfirmed.error}>Not confirmed in Splitpal</span>
                              ) : entry.locked ? (
                                <span className="badge badge-neutral" title="You edited this entry, so the sync leaves it alone">Edited by you</span>
                              ) : null}
                              {postWindow && <span className="text-xs text-muted">{postWindow}</span>}
                            </div>
                          </div>
                        ) : (
                          <span className="flex items-center gap-1.5">
                            {entryLabel(entry)}
                            {entry.hasSaf && (
                              <span title={`SAF: +${entry.safXp} XP${entry.safCostEur ? `, €${entry.safCostEur}` : ""}`}>
                                <Leaf className="w-3.5 h-3.5 text-ok" />
                              </span>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        <Icon className="w-4 h-4" aria-label={TYPE_NAME[entry.entryType ?? "flight"]} />
                      </td>
                      <td className="px-4 py-3">
                        {entry.isReturn ? <span className="text-accent font-semibold" title="Return">↔</span> : <span className="text-muted" title="One way">→</span>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {entry.entryType === "card" && !entry.cabinClass ? (
                          <span className="text-muted">—</span>
                        ) : editing?.id === entry.id && editing.field === "class" ? (
                          <select
                            autoFocus
                            value={editing.value}
                            onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                            onBlur={commitEdit}
                            onKeyDown={(e) => e.key === "Enter" && commitEdit()}
                            className="bg-raised border border-primary rounded-lg px-2 py-1 text-sm focus:outline-none"
                          >
                            <option value="economy">Economy</option>
                            <option value="comfort">Comfort</option>
                            <option value="business">Business</option>
                            <option value="first">First</option>
                          </select>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditing({ id: entry.id, field: "class", value: entry.cabinClass ?? "economy" })}
                            className="text-muted hover:text-ink hover:underline text-left"
                            title={entry.returnCabinClass && entry.returnCabinClass !== entry.cabinClass
                              ? `Outbound: ${entry.cabinClass} / Return: ${entry.returnCabinClass}` : "Change class"}
                          >
                            {entry.cabinClass
                              ? entry.returnCabinClass && entry.returnCabinClass !== entry.cabinClass
                                ? `${CLASS_SHORT[entry.cabinClass]} / ${CLASS_SHORT[entry.returnCabinClass]}`
                                : CLASS_SHORT[entry.cabinClass]
                              : "—"}
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <span className={`badge ${STATUS_BADGE[entry.status ?? "planned"]}`}>{STATUS_LABEL[entry.status ?? "planned"]}</span>
                          {synced ? (
                            (entry.status !== "completed" || unconfirmed) && onMarkPosted && (
                              <RowIconButton onClick={() => onMarkPosted(entry)} title={unconfirmed ? "Retry telling Splitpal it posted" : "Mark as posted"}>
                                <BadgeCheck className="w-4 h-4 text-ok" />
                              </RowIconButton>
                            )
                          ) : entry.status === "planned" ? (
                            <RowIconButton onClick={() => onStatusChange(entry.id, "scheduled")} title="Mark as scheduled">
                              <CalendarClock className="w-4 h-4 text-sched" />
                            </RowIconButton>
                          ) : entry.status === "scheduled" ? (
                            <RowIconButton onClick={() => onStatusChange(entry.id, "completed")} title="Mark as completed">
                              <CheckCircle2 className="w-4 h-4 text-ok" />
                            </RowIconButton>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {editing?.id === entry.id && editing.field === "xp" ? (
                          <input
                            autoFocus
                            type="number"
                            value={editing.value}
                            onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                            onBlur={commitEdit}
                            onKeyDown={(e) => { if (e.key === "Enter") commitEdit(); if (e.key === "Escape") setEditing(null); }}
                            className="w-20 bg-raised border border-primary rounded-lg px-2 py-1 text-sm text-right focus:outline-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditing({ id: entry.id, field: "xp", value: String(entry.xp) })}
                            className="hover:underline tabular-nums"
                            title="Change XP"
                          >
                            {totalXp(entry)}
                            {entry.hasSaf && entry.safXp ? <span className="text-ok font-normal text-xs ml-1">+{entry.safXp}</span> : null}
                          </button>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-end gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          {synced && entry.locked && onRevert && (
                            <RowIconButton onClick={() => handleRevert(entry)} disabled={reverting === entry.id} title="Revert to Splitpal">
                              <RotateCcw className={`w-4 h-4 text-accent ${reverting === entry.id ? "animate-spin" : ""}`} />
                            </RowIconButton>
                          )}
                          <RowIconButton onClick={() => onEdit(entry)} title="Edit">
                            <Pencil className="w-4 h-4 text-muted" />
                          </RowIconButton>
                          <RowIconButton onClick={() => handleDelete(entry)} disabled={deleting === entry.id} title="Delete">
                            <Trash2 className="w-4 h-4 text-bad" />
                          </RowIconButton>
                        </div>
                      </td>
                    </tr>
                    {synced && open && (
                      <tr className={atRisk ? "bg-warn-bg/70" : ""}>
                        <td colSpan={8} className="px-4 pb-3 pt-0">
                          <div className="pl-5"><SyncedDetails entry={entry} /></div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-line">
                <td colSpan={6} className="px-4 py-3 text-sm text-muted">{entries.length} entries</td>
                <td className="px-4 py-3 text-right font-black tabular-nums text-accent whitespace-nowrap">{grandTotal} XP</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </>
  );
}

function SortIcon({ col, sortKey, sortDir }: { col: SortKey; sortKey: SortKey; sortDir: SortDir }) {
  if (col !== sortKey) return <ArrowUpDown className="w-3 h-3 opacity-40" />;
  return sortDir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />;
}

function Th({ children, onClick, icon, right }: { children: React.ReactNode; onClick: () => void; icon: React.ReactNode; right?: boolean }) {
  return (
    <th className={`px-4 py-3 text-xs font-semibold ${right ? "text-right" : "text-left"}`}>
      <button type="button" onClick={onClick} className="inline-flex items-center gap-1 hover:text-ink transition-colors">
        {children}
        {icon}
      </button>
    </th>
  );
}

function RowIconButton({ children, onClick, title, disabled }: { children: React.ReactNode; onClick: () => void; title: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      disabled={disabled}
      className="w-8 h-8 inline-flex items-center justify-center rounded-full hover:bg-surface-2 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {children}
    </button>
  );
}

// Expanded view of a synced card entry (spec B7).
function SyncedDetails({ entry }: { entry: XpEntry }) {
  const d = entry.details ?? {};
  const progress = triggerProgressText(d.trigger, THIS_YEAR);
  const rows: [string, string][] = [];
  if (d.card_label || d.card) rows.push(["Card", d.card_label ?? d.card ?? ""]);
  if (progress) rows.push(["Progress", progress]);
  if (entry.status !== "completed" && entry.postWindowEnd) {
    rows.push(["Posts", postWindowLabel(entry.postWindowStart, entry.postWindowEnd)!.replace(/^posts /, "")]);
  }
  if (d.qualification_year) {
    const [a, b] = d.qualification_year.split("/");
    if (a && b) rows.push(["Qualification year", `${shortDate(a)} – ${shortDate(b)}`]);
  }
  if (d.plan) rows.push(["Assumes", d.plan]);
  if (d.risk_reason) rows.push(["Risk", d.risk_reason]);
  if (d.post_unconfirmed) {
    rows.push(["Not confirmed", `${d.post_unconfirmed.xp} XP on ${shortDate(d.post_unconfirmed.posted_date)} — ${d.post_unconfirmed.error}`]);
  }
  if (entry.locked && !d.post_unconfirmed) rows.push(["Override", "You edited this entry; syncs leave it alone until you revert it."]);
  if (entry.lastSyncedAt) rows.push(["Synced", new Date(entry.lastSyncedAt).toLocaleString()]);

  if (rows.length === 0) return null;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
      {rows.map(([k, v]) => (
        <Fragment key={k}>
          <dt className="text-muted">{k}</dt>
          <dd className={k === "Risk" ? "text-plan-fg" : k === "Not confirmed" ? "text-bad-fg" : "text-ink"}>{v}</dd>
        </Fragment>
      ))}
    </dl>
  );
}
