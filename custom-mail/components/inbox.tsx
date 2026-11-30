"use client";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type Mail = { id: string; from: string; email: string; subject: string; date: string; snippet: string; unread: boolean; decision: "keep" | "marketing"; category: string };
type Status = { signedIn: boolean; connected?: boolean; email?: string; automationEnabled?: boolean; autoReplyEnabled?: boolean; canAutoReply?: boolean; lastRun?: { at: string; filed: number; replied: number; skipped: number } | null };
const api = (path: string) => `/mail/api/${path}`;

function shortDate(value: string) { const d = new Date(value); return Number.isNaN(+d) ? "" : d.toLocaleDateString("en", { month: "short", day: "numeric" }); }

export default function Inbox() {
  const [status, setStatus] = useState<Status>({ signedIn: false });
  const [rows, setRows] = useState<Mail[]>([]);
  const [trusted, setTrusted] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"all" | "review" | "kept">("all");

  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const s = await fetch(api("auth/status")).then(r => r.json());
      setStatus(s); if (!s.signedIn || !s.connected) { setRows([]); setTrusted([]); return; }
      const [inbox, senders] = await Promise.all([fetch(api("inbox")).then(r => r.json()), fetch(api("trusted")).then(r => r.json())]);
      if (inbox.error) throw new Error(inbox.error);
      setRows(inbox.messages ?? []); setTrusted(senders.senders ?? []); setSelected([]);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load inbox."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void (async () => { const s = await fetch(api("auth/status")).then(r=>r.json()).catch(()=>({signedIn:false})); setStatus(s); if (s.signedIn) void refresh(); })(); }, [refresh]);

  const filtered = useMemo(() => rows.filter(m => {
    const matchesTab = tab === "all" || (tab === "review" ? m.decision === "marketing" : m.decision === "keep");
    const q = query.toLowerCase(); return matchesTab && (!q || `${m.from} ${m.subject} ${m.snippet}`.toLowerCase().includes(q));
  }), [rows, tab, query]);
  const candidates = rows.filter(m => m.decision === "marketing").length;
  const choose = (id: string) => setSelected(v => v.includes(id) ? v.filter(x => x !== id) : [...v,id]);

  async function login(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const password = new FormData(e.currentTarget).get("password"); setBusy(true); setError(""); try { const r = await fetch(api("auth/login"), { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({password}) }); const data=await r.json(); if(!r.ok) throw new Error(data.error); await refresh(); } catch(e) { setError(e instanceof Error ? e.message : "Sign-in failed."); } finally {setBusy(false);} }
  async function apply() { if (!selected.length || !window.confirm(`Archive ${selected.length} selected messages that still pass the marketing safety check?`)) return; setBusy(true); setError(""); try { const r=await fetch(api("triage"),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({mode:"apply",ids:selected})}); const data=await r.json(); if(!r.ok) throw new Error(data.error); const done=data.results.filter((x:{archived:boolean})=>x.archived).length; setNotice(`${done} archived. ${data.results.length-done} kept by the safety check.`); await refresh(); } catch(e) {setError(e instanceof Error?e.message:"Apply failed.");} finally {setBusy(false);} }
  async function draftReply(id: string) { setBusy(true); setError(""); try { const r=await fetch(api("replies/draft"),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id})}); const data=await r.json(); if(!r.ok) throw new Error(data.error); setNotice(`${data.category} reply saved in Gmail Drafts. Please review before sending.`); } catch(e) {setError(e instanceof Error?e.message:"Could not create reply draft.");} finally {setBusy(false);} }
  async function trust(email: string) { const r=await fetch(api("trusted"),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email})}); const data=await r.json(); if(!r.ok) setError(data.error); else {setNotice(`${email} is now protected as a trusted sender.`); await refresh();} }
  async function logout() { await fetch(api("auth/logout"),{method:"POST"}); setStatus({signedIn:false}); setRows([]); }
  async function toggleAutomation() {
    const next = !status.automationEnabled;
    const message = next ? "Turn on daily automatic filing? Only likely marketing messages will be filed, and trusted senders or messages with business terms remain in Inbox." : "Pause daily automatic filing?";
    if (!window.confirm(message)) return;
    const r = await fetch(api("settings"),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({automationEnabled:next})});
    const data=await r.json(); if(!r.ok){setError(data.error);return;} setStatus(s=>({...s,automationEnabled:data.automationEnabled}));
  }
  async function toggleAutoReply() {
    const next = !status.autoReplyEnabled;
    if (next && !window.confirm("Enable automatic replies only for clear gallery location/visit questions, artwork price or availability inquiries, and artist exhibition submissions? The app will not reply to promotions, operational/security mail, trusted senders, or vague client conversations.")) return;
    if (!next && !window.confirm("Pause automatic replies?")) return;
    setBusy(true); setError("");
    try { const r=await fetch(api("settings"),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({autoReplyEnabled:next})}); const data=await r.json(); if(!r.ok) throw new Error(data.error); setStatus(s=>({...s,autoReplyEnabled:data.autoReplyEnabled})); }
    catch(e) { setError(e instanceof Error?e.message:"Could not update auto-reply setting."); }
    finally { setBusy(false); }
  }

  if (!status.signedIn) return <main className="login-shell"><div className="login-card"><div className="mark">S</div><p className="eyebrow">STUDIO SERAAI · PRIVATE MAIL</p><h1>A calmer inbox<br/>for your gallery.</h1><p className="muted">Client conversations stay in view. Marketing mail is reviewed before it gets filed.</p><form onSubmit={login}><label htmlFor="password">Workspace password</label><input id="password" name="password" type="password" autoComplete="current-password" required placeholder="Enter your private access password"/><button className="primary full" disabled={busy}>{busy?"Signing in…":"Open Seraai Mail"}</button></form>{error&&<p className="error">{error}</p>}<p className="privacy">Private Studio Seraai workspace · Opt-in replies cover selected gallery inquiries; unusual and operational emails stay with the team</p></div></main>;

  return <main className="app-shell"><aside className="sidebar"><div className="brand"><div className="mark small">S</div><div><strong>SERAAI</strong><span>MAIL STUDIO</span></div></div><div className="nav-label">WORKSPACE</div><button className={`nav-item ${tab==="all"?"active":""}`} onClick={()=>setTab("all")}><span>▦</span> Inbox <b>{rows.length}</b></button><button className={`nav-item ${tab==="review"?"active":""}`} onClick={()=>setTab("review")}><span>✳</span> Review to file <b className="gold-count">{candidates}</b></button><button className={`nav-item ${tab==="kept"?"active":""}`} onClick={()=>setTab("kept")}><span>♡</span> People & clients</button><div className="sidebar-bottom"><div className="shield">✓</div><div><strong>Safety is on</strong><p>{status.autoReplyEnabled?"Only approved FAQ rules can send.":"Automatic replies are off."}</p></div></div></aside>
    <section className="main-area"><header className="topbar"><div><p className="eyebrow">YOUR GALLERY, AT A GLANCE</p><h1>Good afternoon.</h1></div><div className="top-actions"><span className="account-pill"><i/> {status.email}</span><a className="text-button" href="/mail/api/auth/google">Update Gmail access</a><button className="text-button" onClick={logout}>Sign out</button></div></header>
      {!status.connected ? <div className="connect-panel"><div className="connect-icon">✉</div><div><h2>Connect the Studio Seraai inbox</h2><p>Secure Google sign-in enables inbox organization and reply drafts. Automatic sending stays off until you enable it and grant Gmail send access.</p></div><a className="primary" href="/mail/api/auth/google">Connect Gmail <span>↗</span></a></div> : <>
      <section className="welcome-strip"><div><span className="welcome-icon">✦</span><div><strong>Your inbox, with room to think.</strong><p>{candidates ? `${candidates} likely marketing messages are ready for your review.` : "Client and company mail stays front and center."}</p></div></div><div className="strip-right"><button className={`automation-pill ${status.automationEnabled?"on":""}`} onClick={toggleAutomation}><i/>{status.automationEnabled?"Automatic filing on":"Automatic filing off"}</button>{selected.length>0&&<button className="primary" onClick={apply} disabled={busy}>{busy?"Applying…":`File ${selected.length} selected`}</button>}<button className="icon-button" onClick={()=>void refresh()} title="Refresh inbox">↻</button></div></section>
      <section className="reply-automation"><div><span className="eyebrow">REPLY AUTOMATION</span><strong>Gallery inquiries, handled in Seraai OS.</strong><p>Only clear questions about visiting, artwork availability or price, and artist submissions qualify. Everything else stays in the inbox for your team.</p>{status.lastRun&&<small>Last run: {new Date(status.lastRun.at).toLocaleString()} · {status.lastRun.filed} filed · {status.lastRun.replied} replied</small>}</div><div>{!status.canAutoReply?<a className="permission-button" href="/mail/api/auth/google">Approve Gmail send access</a>:<button className={`automation-pill ${status.autoReplyEnabled?"on":""}`} onClick={()=>void toggleAutoReply()} disabled={busy}><i/>{status.autoReplyEnabled?"Auto replies on":"Auto replies off"}</button>}</div></section>
      <div className="metrics"><div><span>INBOX SCANNED</span><strong>{rows.length}<small> recent</small></strong></div><div><span>READY TO REVIEW</span><strong>{candidates}<small> suggested</small></strong></div><div><span>PROTECTED PEOPLE</span><strong>{trusted.length}<small> trusted</small></strong></div></div>
      <div className="mail-panel"><div className="mail-toolbar"><div className="tabs"><button className={tab==="all"?"selected":""} onClick={()=>setTab("all")}>All mail</button><button className={tab==="review"?"selected":""} onClick={()=>setTab("review")}>To review <span>{candidates}</span></button><button className={tab==="kept"?"selected":""} onClick={()=>setTab("kept")}>People</button></div><div className="search"><span>⌕</span><input placeholder="Search sender or subject" value={query} onChange={e=>setQuery(e.target.value)}/></div></div>
      {error&&<div className="alert">{error}</div>}{notice&&<div className="notice">{notice}<button onClick={()=>setNotice("")}>×</button></div>}
      {loading?<div className="empty">Opening your inbox…</div>:filtered.length===0?<div className="empty"><span>✧</span><h3>All clear for now</h3><p>When new messages arrive, your people and marketing suggestions will show here.</p></div>:<div className="mail-list">{filtered.map(m=><article className={`mail-row ${m.unread?"unread":""}`} key={m.id}><input className="check" type="checkbox" checked={selected.includes(m.id)} onChange={()=>choose(m.id)} aria-label={`Select ${m.subject}`}/><div className="avatar">{(m.from.match(/^[^<]+/)?.[0].trim()[0]??"?").toUpperCase()}</div><div className="mail-content"><div className="mail-meta"><strong>{m.from}</strong><time>{shortDate(m.date)}</time></div><div className="subject-line"><span>{m.subject}</span><span className={`badge ${m.decision}`}>{m.category}</span><span className={`badge ${m.decision}`}>{m.decision==="marketing"?"Review to file":"Keep in inbox"}</span></div><p>{m.snippet}</p></div>{m.decision==="keep"&&m.category!=="Operations"&&<button className="draft-action" disabled={busy} onClick={()=>void draftReply(m.id)}>Draft reply</button>}<button className="row-action" title="Protect this sender" onClick={()=>void trust(m.email)}>♡</button></article>)}</div>}
      <footer className="list-footer">Showing the latest {rows.length} messages from the last 30 days <span>Gmail secure connection</span></footer></div>
      <div className="footnote"><span>✳</span> Filing only affects confidently identified marketing mail. Customer conversations are protected; automatic replies are limited to the categories above.</div></>}
    </section></main>;
}
