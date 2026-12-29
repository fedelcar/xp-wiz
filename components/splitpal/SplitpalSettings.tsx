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
    <section aria-labelledby="splitpal-title" className="card p-5 sm:p-6 flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="splitpal-title" className="font-black text-3xl leading-tight">Splitpal card XP</h2>
          <p className="hint mt-1">
            Splitpal works out your credit card XP. XP Wiz imports it daily; you add flights and SAF here.
          </p>
        </div>
        <button type="button" onClick={onClose} className="icon-btn bg-raised" aria-label="Close Splitpal settings">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div>
        <label htmlFor="splitpal-url" className="label">Splitpal URL</label>
        <input
          id="splitpal-url"
          type="url"
          className="input text-sm font-mono"
          placeholder="https://splitpal.example.com"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="splitpal-token" className="label">API token</label>
        <input
          id="splitpal-token"
          type="password"
          autoComplete="off"
          className="input text-sm font-mono"
          placeholder={connected ? "Saved — leave empty to keep it" : "Token from Splitpal"}
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
        <p className="hint mt-1.5">Stored encrypted and never shown again.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={save}
          disabled={!!busy || !url || (!connected && !token)}
          className="btn-primary h-11 text-sm"
        >
          {busy === "save" ? "Saving…" : connected ? "Save" : "Connect"}
        </button>
        <button type="button" onClick={test} disabled={!!busy || !url} className="btn-secondary">
          <PlugZap className="w-4 h-4" />
          {busy === "test" ? "Testing…" : "Test"}
        </button>
        {connected && (
          <>
            <button type="button" onClick={syncNow} disabled={!!busy || syncing} className="btn-secondary">
              <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing…" : "Sync now"}
            </button>
            <button type="button" onClick={disconnect} disabled={!!busy} className="btn-danger">
              <Unplug className="w-4 h-4" />
              Disconnect
            </button>
          </>
        )}
      </div>

      {msg && (
        <p className={`text-sm flex items-start gap-1.5 ${msg.ok ? "text-ok-fg" : "text-bad-fg"}`}>
          {msg.ok ? <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />}
          {msg.text}
        </p>
      )}

      {connected && (
        <div className="text-sm text-muted pt-4 border-t border-line flex flex-col gap-1">
          <p>
            Last successful sync:{" "}
            <span className="text-ink">
              {lastSync ? `${timeAgo(lastSync)} (${new Date(lastSync).toLocaleString()})` : "never"}
            </span>
          </p>
          {status && status !== "ok" && (
            <p className="text-bad-fg">Last attempt failed: {status}</p>
          )}
        </div>
      )}
    </section>
  );
}
