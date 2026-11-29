"use client";
import { useCallback, useEffect, useMemo, useState } from "react";

type Mail = { id: string; from: string; email: string; subject: string; date: string; snippet: string; unread: boolean; decision: "keep" | "marketing" };
type Status = { signedIn: boolean; connected?: boolean; email?: string; automationEnabled?: boolean };

function shortDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(+date) ? "" : date.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

export default function Inbox() {
  const [status, setStatus] = useState<Status>({ signedIn: false });
  const [rows, setRows] = useState<Mail[]>([]);
  const [trusted, setTrusted] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"all" | "review" | "kept">("all");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const statusResponse = await fetch("/mail/api/auth/status", { cache: "no-store" });
      if (!statusResponse.ok) throw new Error("Could not check the secure mail connection.");
      const nextStatus = await statusResponse.json() as Status;
      setStatus(nextStatus);
      if (!nextStatus.signedIn || !nextStatus.connected) {
        setRows([]);
        setTrusted([]);
        return;
      }
      const [inboxResponse, sendersResponse] = await Promise.all([
        fetch("/mail/api/inbox", { cache: "no-store" }),
        fetch("/mail/api/trusted", { cache: "no-store" }),
      ]);
      const [inbox, senders] = await Promise.all([inboxResponse.json(), sendersResponse.json()]);
      if (!inboxResponse.ok || inbox.error) throw new Error(inbox.error || "Could not load the inbox.");
      if (!sendersResponse.ok || senders.error) throw new Error(senders.error || "Could not load protected senders.");
      setRows(inbox.messages ?? []);
      setTrusted(senders.senders ?? []);
      setSelected([]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the inbox.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const filtered = useMemo(() => rows.filter((message) => {
    const matchesTab = tab === "all" || (tab === "review" ? message.decision === "marketing" : message.decision === "keep");
    const q = query.trim().toLowerCase();
    return matchesTab && (!q || `${message.from} ${message.subject} ${message.snippet}`.toLowerCase().includes(q));
  }), [rows, tab, query]);

  const candidates = rows.filter((message) => message.decision === "marketing").length;
  const choose = (id: string) => setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);

  async function apply() {
    if (!selected.length || !window.confirm(`Archive ${selected.length} selected messages that still pass the marketing safety check?`)) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/mail/api/triage", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: "apply", ids: selected }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not file selected messages.");
      const archived = data.results.filter((item: { archived: boolean }) => item.archived).length;
      setNotice(`${archived} archived. ${data.results.length - archived} kept by the safety check.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Filing failed.");
    } finally {
      setBusy(false);
    }
  }

  async function trust(email: string) {
    setError("");
    try {
      const response = await fetch("/mail/api/trusted", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not protect this sender.");
      setNotice(`${email} is now protected as a trusted sender.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not protect sender.");
    }
  }

  async function toggleAutomation() {
    const next = !status.automationEnabled;
    const message = next
      ? "Turn on daily automatic filing? Only likely marketing messages are filed; trusted senders and business mail stay in the inbox."
      : "Pause daily automatic filing?";
    if (!window.confirm(message)) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/mail/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ automationEnabled: next }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update filing settings.");
      setStatus((current) => ({ ...current, automationEnabled: data.automationEnabled }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update filing settings.");
    } finally {
      setBusy(false);
    }
  }

  if (!status.signedIn) return <main className="mail-login">
    <div className="mail-login-card"><div className="seal">S</div><p className="eyebrow">SERAAI OS · EMAIL AUTOMATION</p>
      <h2>Open this module from your workspace.</h2>
      <p>Your SERAAI OS owner session is required to protect the mailbox connection.</p>
      <a className="button-secondary" href="https://seraai-os.vercel.app/login?next=%2F%3Fview%3DEmail%2520Automation" target="_top">Sign in to SERAAI OS <span aria-hidden="true">↗</span></a>
      {error && <p className="inline-error">{error}</p>}
    </div>
  </main>;

  if (!status.connected) return <section className="mail-workspace">
    <header className="mail-topbar"><div><p className="eyebrow">PRIVATE GALLERY WORKSPACE</p><h2>Connect the Studio Seraai inbox</h2></div><span className="account-pill"><i/>SERAAI OS owner session</span></header>
    {error && <div className="alert" role="alert">{error}</div>}
    <div className="connect-panel"><div className="connect-icon" aria-hidden="true">✉</div><div className="connect-copy"><h3>Keep client conversations in view.</h3><p>Connect the official Gmail account to review recent inbox messages and safely file likely marketing mail. Messages are never sent by this app.</p></div>
      <a className="button-primary" href="/mail/api/auth/google" target="_top" rel="noreferrer">Connect Gmail <span aria-hidden="true">↗</span></a></div>
    <p className="footnote"><span>✓</span> Your Gmail token is stored encrypted. Filing remains paused until you turn it on.</p>
  </section>;

  return <section className="mail-workspace">
    <header className="mail-topbar"><div><p className="eyebrow">PRIVATE GALLERY WORKSPACE</p><h2>Email automation</h2></div>
      <div className="top-actions"><span className="account-pill"><i/>{status.email}</span>
        <button className={`automation-pill ${status.automationEnabled ? "on" : ""}`} onClick={toggleAutomation} disabled={busy}><i/>{status.automationEnabled ? "Daily filing on" : "Daily filing off"}</button>
        <button className="icon-button" onClick={() => void refresh()} disabled={loading || busy} aria-label="Refresh inbox" title="Refresh inbox">↻</button>
      </div>
    </header>
    {error && <div className="alert" role="alert">{error}</div>}
    {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notice">×</button></div>}
    <section className="welcome-strip"><div><span className="welcome-icon" aria-hidden="true">✦</span><div><strong>Your inbox, with room to think.</strong><p>{candidates ? `${candidates} likely marketing messages are ready for review.` : "Client and company mail stays front and center."}</p></div></div>
      {selected.length > 0 && <button className="button-primary" onClick={apply} disabled={busy}>{busy ? "Applying…" : `File ${selected.length} selected`}</button>}</section>
    <div className="metrics"><div><span>INBOX SCANNED</span><strong>{rows.length}<small> recent</small></strong></div><div><span>READY TO REVIEW</span><strong>{candidates}<small> suggested</small></strong></div><div><span>PROTECTED PEOPLE</span><strong>{trusted.length}<small> trusted</small></strong></div></div>
    <div className="mail-panel"><div className="mail-toolbar"><div className="tabs" role="tablist" aria-label="Inbox categories">
      <button role="tab" aria-selected={tab === "all"} className={tab === "all" ? "selected" : ""} onClick={() => setTab("all")}>All mail</button>
      <button role="tab" aria-selected={tab === "review"} className={tab === "review" ? "selected" : ""} onClick={() => setTab("review")}>To review <span>{candidates}</span></button>
      <button role="tab" aria-selected={tab === "kept"} className={tab === "kept" ? "selected" : ""} onClick={() => setTab("kept")}>People & clients</button>
      </div><label className="search"><span aria-hidden="true">⌕</span><input aria-label="Search inbox" placeholder="Search sender or subject" value={query} onChange={(event) => setQuery(event.target.value)}/></label></div>
      {loading ? <div className="empty">Opening your inbox…</div> : filtered.length === 0 ? <div className="empty"><span aria-hidden="true">✧</span><h3>All clear for now</h3><p>New messages and filing suggestions will appear here.</p></div> :
        <div className="mail-list">{filtered.map((message) => <article className={`mail-row ${message.unread ? "unread" : ""}`} key={message.id}>
          {message.decision === "marketing" && <input className="check" type="checkbox" checked={selected.includes(message.id)} onChange={() => choose(message.id)} aria-label={`Select ${message.subject}`}/>}
          {message.decision !== "marketing" && <span className="check-placeholder" aria-hidden="true"/>}
          <div className="avatar" aria-hidden="true">{(message.from.match(/^[^<]+/)?.[0].trim()[0] ?? "?").toUpperCase()}</div>
          <div className="mail-content"><div className="mail-meta"><strong>{message.from}</strong><time>{shortDate(message.date)}</time></div>
            <div className="subject-line"><span>{message.subject}</span><span className={`badge ${message.decision}`}>{message.decision === "marketing" ? "Review to file" : "Keep in inbox"}</span></div><p>{message.snippet}</p></div>
          <button className={`protect-button ${trusted.includes(message.email) ? "protected" : ""}`} title={trusted.includes(message.email) ? "Trusted sender" : "Protect this sender"} aria-label={trusted.includes(message.email) ? `Protected ${message.email}` : `Protect ${message.email}`} disabled={trusted.includes(message.email)} onClick={() => void trust(message.email)}>{trusted.includes(message.email) ? "✓" : "♡"}</button>
        </article>)}</div>}
      <footer className="list-footer"><span>Showing latest {rows.length} inbox messages from the last 30 days</span><span>Secure Gmail connection</span></footer>
    </div>
    <p className="footnote"><span>✓</span> Only messages marked for review can be filed. People and likely business mail stay protected by default.</p>
  </section>;
}
