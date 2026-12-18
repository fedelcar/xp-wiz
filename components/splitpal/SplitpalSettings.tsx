"use client";

import { useState } from "react";
import { CheckCircle2, AlertTriangle, RefreshCw, Unplug, PlugZap, X } from "lucide-react";
import { timeAgo } from "@/lib/splitpal/format";
import type { ClientSettings, SyncResponse } from "./shared";
import { syncSummary } from "./shared";

interface Props {
  settings: ClientSettings;
  syncing: boolean;
  onSyncNow: () => Promise<SyncResponse | null>;
  onChanged: () => Promise<void>;
  onClose: () => void;
}

type Msg = { ok: boolean; text: string } | null;

export function SplitpalSettings({ settings, syncing, onSyncNow, onChanged, onClose }: Props) {
  const connected = !!settings.splitpalConnected;
  const [url, setUrl] = useState(settings.splitpalBaseUrl ?? "");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState<"test" | "save" | "disconnect" | null>(null);
  const [msg, setMsg] = useState<Msg>(null);

  async function test() {
    setBusy("test");
    setMsg(null);
    try {
      const res = await fetch("/api/splitpal/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseUrl: url, token: token || undefined }),
      });
      const r = await res.json();
      if (!r.ok) setMsg({ ok: false, text: r.error ?? "Test failed" });
      else {
        const counts = Object.entries(r.counts ?? {}).map(([k, v]) => `${v} ${k.replace("_", " ")}`).join(", ");
        setMsg({
          ok: true,
          text: `Connected · ${r.events ?? 0} card event${r.events === 1 ? "" : "s"}${counts ? ` (${counts})` : ""}${r.plan ? ` · plan: ${r.plan}` : ""}`,
        });
      }
    } catch {
      setMsg({ ok: false, text: "Couldn't reach XP Wiz's server" });
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    setBusy("save");
    setMsg(null);
    try {
      const res = await fetch("/api/splitpal/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseUrl: url, token: token || undefined }),
      });
      const r = await res.json();
      if (!res.ok) {
        setMsg({ ok: false, text: r.error ?? "Couldn't save" });
        return;
      }
      setToken("");
      await onChanged();
      const sync = await onSyncNow();
      setMsg(sync ? { ok: sync.ok, text: `Saved. ${syncSummary(sync)}` } : { ok: true, text: "Saved." });
    } finally {
      setBusy(null);
    }
  }

  async function syncNow() {
    setMsg(null);
    const sync = await onSyncNow();
    if (sync) setMsg({ ok: sync.ok, text: syncSummary(sync) });
  }

  async function disconnect() {
    if (!confirm("Disconnect Splitpal? Card entries it already synced stay until you delete them.")) return;
    setBusy("disconnect");
    try {
      await fetch("/api/splitpal/settings", { method: "DELETE" });
      setToken("");
      setMsg(null);
      await onChanged();
    } finally {
      setBusy(null);
    }
  }

  const status = settings.splitpalLastSyncStatus;
  const lastSync = settings.splitpalLastSyncAt;

  return (
    <div className="card p-5 border-l-4 border-l-af-sky">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-semibold text-[rgb(var(--text))]">Splitpal card XP</h3>
          <p className="text-xs text-[rgb(var(--muted))] mt-0.5">
            Splitpal computes your credit card XP. XP Wiz imports it daily, and you add flights and SAF here.
          </p>
        </div>
        <button onClick={onClose} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
          <X className="w-4 h-4 text-[rgb(var(--muted))]" />
        </button>
      </div>

      <div className="space-y-4 max-w-md">
        <div>
          <label className="label">Splitpal URL</label>
          <input
            type="url"
            className="input text-xs font-mono"
            placeholder="https://splitpal.example.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </div>
        <div>
          <label className="label">API token</label>
          <input
            type="password"
            autoComplete="off"
            className="input text-xs font-mono"
            placeholder={connected ? "Saved — leave empty to keep it" : "Token from Splitpal"}
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          <p className="text-xs text-[rgb(var(--muted))] mt-1">Stored encrypted and never shown again.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={test} disabled={!!busy || !url} className="btn-secondary flex items-center gap-2 disabled:opacity-50">
            <PlugZap className="w-4 h-4" />
            {busy === "test" ? "Testing…" : "Test"}
          </button>
          <button
            onClick={save}
            disabled={!!busy || !url || (!connected && !token)}
            className="btn-primary flex items-center gap-2 disabled:opacity-50"
          >
            {busy === "save" ? "Saving…" : connected ? "Save" : "Connect"}
          </button>
          {connected && (
            <>
              <button onClick={syncNow} disabled={!!busy || syncing} className="btn-secondary flex items-center gap-2 disabled:opacity-50">
                <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "Syncing…" : "Sync now"}
              </button>
              <button onClick={disconnect} disabled={!!busy} className="btn-secondary flex items-center gap-2 text-red-500 disabled:opacity-50">
                <Unplug className="w-4 h-4" />
                Disconnect
              </button>
            </>
          )}
        </div>

        {msg && (
          <p className={`text-xs flex items-start gap-1.5 ${msg.ok ? "text-green-600 dark:text-green-400" : "text-red-500"}`}>
            {msg.ok ? <CheckCircle2 className="w-3.5 h-3.5 mt-px flex-shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 mt-px flex-shrink-0" />}
            {msg.text}
          </p>
        )}

        {connected && (
          <div className="text-xs text-[rgb(var(--muted))] pt-3 border-t border-[rgb(var(--border))] space-y-1">
            <p>
              Last successful sync:{" "}
              <span className="text-[rgb(var(--text))]">
                {lastSync ? `${timeAgo(lastSync)} (${new Date(lastSync).toLocaleString()})` : "never"}
              </span>
            </p>
            {status && status !== "ok" && (
              <p className="text-red-500">Last attempt failed: {status}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
