"use client";

import { useEffect, useRef, useState } from "react";
import { ENGINE_FIELDS, validateEngineFields, type EngineFields, type FieldEvidence } from "@/lib/ipoEngineValidation";
import { adminFetch } from "@/lib/adminClient";
import { chatSourceLink, linksInMessage, type ChatConflict, type ChatSourceLink } from "@/lib/ipoChat";

type Preview = { draftId: string; fields: EngineFields; evidence: Record<string, FieldEvidence>; missing: string[]; warnings: string[]; message: string; model: string; existingName: string | null; sources: Array<{ id: string; label: string; url?: string }>; sourceLinks?: ChatSourceLink[]; conflicts?: ChatConflict[] };
type Message = { role: "Admin" | "Astra" | "Source"; text: string };
const inputClass = "mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-white";
const buttonClass = "rounded-xl bg-green-400 px-5 py-3 font-black text-slate-950 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryClass = "rounded-xl border border-slate-600 px-4 py-2 text-sm font-bold text-slate-200 hover:border-green-400 disabled:opacity-50";
const basicFields = ["name", "type", "status", "listingExchange", "priceBand", "issueSize", "lotSize", "minimumInvestment", "openDate", "closeDate", "listingDate", "registrar", "leadManager", "freshIssue", "offerForSale"];
const label = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, (letter) => letter.toUpperCase());

export default function IPOAIImporter() {
  const [instruction, setInstruction] = useState("");
  const [links, setLinks] = useState<ChatSourceLink[]>([]);
  const [addingLink, setAddingLink] = useState(false);
  const [sourceURL, setSourceURL] = useState("");
  const [sourceKind, setSourceKind] = useState<ChatSourceLink["kind"]>("RHP");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [fields, setFields] = useState<EngineFields>({});
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState<"chat" | "save" | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [saved, setSaved] = useState(false);
  const [resolved, setResolved] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resetPending, setResetPending] = useState(false);
  const conversation = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const inFlight = useRef(false);
  const validation = preview ? validateEngineFields(fields).errors : [];
  const conflicts = (preview?.conflicts || []).filter((conflict) => !resolved.includes(conflict.field));
  const missing = ENGINE_FIELDS.filter((key) => !fields[key]);

  useEffect(() => {
    const log = conversation.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages.length, busy, preview?.draftId]);

  async function api(path: string, body: unknown) {
    const response = await adminFetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(290_000) });
    const data = await response.json().catch(() => { throw new Error("The server returned an unreadable response. Your draft is still available; try again."); });
    if (!response.ok) throw new Error([data.message || "Unable to complete the request.", ...(Array.isArray(data.errors) ? data.errors : [])].join("\n"));
    return data;
  }

  function addLink() {
    try {
      const source = chatSourceLink(sourceURL, sourceKind);
      if (links.some((link) => link.url === source.url)) throw new Error("This source link is already in the conversation.");
      if (links.length >= 8) throw new Error("Use up to eight source links per conversation.");
      setLinks((current) => [...current, source]);
      setMessages((current) => [...current, { role: "Source", text: `${source.kind === "OTHER" ? "Explicitly approved" : source.kind} source added: ${source.url}` }]);
      setSourceURL(""); setAddingLink(false); setError(""); composer.current?.focus();
    } catch (e) { setError(e instanceof Error ? e.message : "Enter a valid HTTPS source link."); }
  }

  async function send() {
    if (inFlight.current || !instruction.trim()) return;
    const message = instruction.trim();
    let sourceLinks: ChatSourceLink[];
    try {
      sourceLinks = [...new Map([...links, ...linksInMessage(message)].map((link) => [link.url, link])).values()];
      if (sourceLinks.length > 8) throw new Error("Use up to eight source links per conversation.");
    } catch (e) { setError(e instanceof Error ? e.message : "Invalid source link."); return; }
    inFlight.current = true;
    setLinks(sourceLinks); setError(""); setNotice(""); setBusy("chat"); setReviewed(false);
    setMessages((current) => [...current, { role: "Admin", text: message }]);
    setInstruction("");
    try {
      const data = await api("/api/admin/ai-ipo", { instruction: message, sourceLinks, draftId: preview?.draftId, currentFields: fields, resolvedConflicts: resolved, history: messages.slice(-12).map((entry) => `${entry.role}: ${entry.text}`).join("\n") });
      if (data.draftId && data.fields) {
        setPreview(data); setFields(data.fields); setLinks(data.sourceLinks || sourceLinks); setResolved(data.draftId === preview?.draftId ? resolved : []); setSaved(data.draftId === preview?.draftId && saved);
      }
      setMessages((current) => [...current, { role: "Astra", text: data.message || "Review the IPO preview below." }]);
    } catch (e) {
      const messageText = e instanceof Error ? e.message : "Astra is temporarily unavailable. Try again.";
      setError(messageText); setInstruction(message);
      setMessages((current) => [...current, { role: "Astra", text: `Request failed: ${messageText}` }]);
    } finally { inFlight.current = false; setBusy(null); composer.current?.focus(); }
  }

  async function save() {
    if (inFlight.current || !preview || !reviewed || validation.length || conflicts.length || saved) return;
    inFlight.current = true; setError(""); setBusy("save");
    try {
      await api("/api/admin/ai-ipo/validate", { fields });
      const data = await api("/api/admin/ai-ipo/save", { draftId: preview.draftId, fields, reviewed, resolvedConflicts: resolved });
      setSaved(true); setNotice(data.message);
      setMessages((current) => [...current, { role: "Astra", text: data.message }]);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save IPO data. Your preview is unchanged."); }
    finally { inFlight.current = false; setBusy(null); }
  }

  function reset() {
    setInstruction(""); setLinks([]); setPreview(null); setFields({}); setMessages([]); setResolved([]); setReviewed(false); setSaved(false); setError(""); setNotice(""); setResetPending(false); setAddingLink(false); setSourceURL(""); composer.current?.focus();
  }
  function edit(key: string, value: string) {
    setFields((current) => ({ ...current, [key]: value })); setReviewed(false);
  }
  function renderField(key: string) {
    const evidence = preview?.evidence[key];
    const edited = fields[key] !== (preview?.fields[key] || "");
    return <label className="min-w-0 text-sm font-bold" key={key}>{label(key)}
      <span className="ml-2 text-xs font-normal text-yellow-200">{edited || evidence?.kind === "ADMIN_EDIT" ? "ADMIN EDIT" : evidence?.kind === "AI_ANALYSIS" ? "AI ANALYSIS" : evidence?.source.startsWith("Admin-provided") ? "ADMIN-PROVIDED DATA" : evidence ? "FACTUAL SOURCE DATA" : "Unverified"}</span>
      <textarea className={inputClass} rows={(fields[key]?.length || 0) > 150 ? 4 : 2} disabled={saved || Boolean(busy)} value={fields[key] || ""} onChange={(e) => edit(key, e.target.value)} />
      {evidence && !edited && <span className="mt-1 block break-words text-xs font-normal text-slate-400">{evidence.source}<br />{evidence.quote}</span>}
    </label>;
  }

  return <section aria-labelledby="ipo-ai-heading" className="mt-8 overflow-hidden rounded-3xl border border-slate-700 bg-slate-900">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 p-5 sm:p-6">
      <div><h2 id="ipo-ai-heading" className="text-2xl font-black text-green-400">IPOWEB AI</h2><p className="mt-1 text-sm font-bold text-slate-300">GPT-6 Astra</p></div>
      <button type="button" className={secondaryClass} disabled={Boolean(busy)} onClick={() => messages.length && !saved ? setResetPending(true) : reset()}>New chat</button>
      <p className="w-full text-sm text-slate-400">NSE · BSE · DRHP · RHP. Research, fill and verify in one conversation. Only VERIFY & SAVE publishes an IPO.</p>
      {resetPending && <div className="flex w-full flex-wrap items-center gap-3 text-sm text-yellow-200"><span>Start a new conversation? Unsaved edits in this chat will be cleared.</span><button type="button" className={secondaryClass} onClick={reset}>Start new chat</button><button type="button" className={secondaryClass} onClick={() => setResetPending(false)}>Keep this chat</button></div>}
    </div>
    <div ref={conversation} className="max-h-[70vh] min-h-80 overflow-y-auto p-4 sm:p-6">
      <div role="log" aria-label="Astra conversation" aria-live="polite" aria-busy={busy === "chat"} className="space-y-4">
        {messages.length === 0 && <div className="py-12 text-center"><h3 className="text-xl font-black">What IPO are we working on?</h3><p className="mx-auto mt-3 max-w-lg text-sm text-slate-400">Send an IPO name, paste complete IPO data, or add an NSE/BSE/DRHP/RHP source link. I’ll prepare an editable preview for your review.</p></div>}
        {messages.map((message, index) => <div key={index} className={`max-w-full rounded-2xl p-4 ${message.role === "Admin" ? "ml-6 bg-slate-800 sm:ml-16" : message.role === "Source" ? "border border-slate-700 text-slate-300" : "mr-4 bg-slate-950 sm:mr-10"}`}><p className="text-xs font-black text-green-400">{message.role === "Admin" ? "You" : message.role === "Source" ? "Source link" : "Astra"}</p><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{message.text}</p></div>)}
        {busy && <p role="status" className="animate-pulse py-3 text-sm text-green-300">{busy === "save" ? "Validating and saving your reviewed IPO…" : "Astra is processing your message…"}</p>}
      </div>
      {preview && <details open className="mt-6 rounded-2xl border border-slate-700 bg-slate-950 p-4 sm:p-5">
        <summary className="cursor-pointer text-lg font-black text-green-400">IPO PREVIEW {fields.name ? `· ${fields.name}` : ""}</summary>
        <p className="mt-3 text-sm text-slate-300">{preview.existingName ? `Editing existing IPO: ${preview.existingName}.` : "Temporary draft — not published."} Edit any field below. Draft expires after 24 hours.</p>
        <p className="mt-2 text-xs text-slate-400">AI analysis is an interpretation, not exchange-provided fact. Source data still requires admin review. Status is calculated from valid IPO dates when saved.</p>
        {preview.warnings.length > 0 && <ul className="mt-3 list-inside list-disc text-sm text-yellow-200">{preview.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
        {conflicts.map((conflict) => <div key={conflict.field} className="mt-4 rounded-xl border border-yellow-400/40 p-4 text-sm"><p className="font-bold text-yellow-200">Conflict detected: {label(conflict.field)}</p><p className="mt-2 break-words">Your current value: {fields[conflict.field] || "(blank)"}</p><p className="mt-1 break-words">Proposed source value: {conflict.proposed}</p><p className="mt-2 break-words text-xs text-slate-400">{conflict.evidence?.source}<br />{conflict.evidence?.quote}</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={Boolean(busy) || saved} className={secondaryClass} onClick={() => { setResolved((current) => [...current, conflict.field]); setReviewed(false); }}>Keep my value</button><button type="button" disabled={Boolean(busy) || saved} className={secondaryClass} onClick={() => { edit(conflict.field, conflict.proposed); setResolved((current) => [...current, conflict.field]); }}>Use source value</button></div></div>)}
        <details className="mt-4 text-sm"><summary className="cursor-pointer font-bold">Missing fields ({missing.length})</summary><p className="mt-2 text-slate-400">{missing.map(label).join(", ") || "None"}</p></details>
        <details className="mt-4 text-sm"><summary className="cursor-pointer font-bold">Source references</summary><ul className="mt-2 space-y-2">{preview.sources.map((source) => <li key={source.id}>{source.url ? <a className="break-all text-green-400 underline" href={source.url} target="_blank" rel="noreferrer">{source.label}</a> : source.label}</li>)}</ul></details>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">{ENGINE_FIELDS.filter((key) => preview.fields[key] || basicFields.includes(key)).map(renderField)}</div>
        <details className="mt-5"><summary className="cursor-pointer font-bold">Add a missing field</summary><div className="mt-3 grid gap-4 sm:grid-cols-2">{ENGINE_FIELDS.filter((key) => !preview.fields[key] && !basicFields.includes(key)).map(renderField)}</div></details>
        {validation.length > 0 && <ul className="mt-4 list-inside list-disc text-sm text-red-300">{validation.map((item) => <li key={item}>{item}</li>)}</ul>}
        <label className="my-5 flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={reviewed} disabled={saved || Boolean(busy) || conflicts.length > 0} onChange={(e) => setReviewed(e.target.checked)} />I reviewed the values, source evidence, missing fields and AI analysis. Publish these values.</label>
        <button type="button" className={buttonClass} disabled={Boolean(busy) || saved || !reviewed || validation.length > 0 || conflicts.length > 0} onClick={save}>{saved ? "Saved" : "VERIFY & SAVE"}</button>
      </details>}
    </div>
    <div className="border-t border-slate-700 bg-slate-900 p-4 sm:p-6">
      {links.length > 0 && <ul aria-label="Conversation source links" className="mb-3 flex flex-wrap gap-2">{links.map((link) => <li key={link.url} className="min-w-0 max-w-full rounded-lg border border-slate-600 px-3 py-2 text-xs"><a href={link.url} title={link.url} target="_blank" rel="noreferrer" className="break-all text-green-300">{link.kind} · {new URL(link.url).hostname}</a></li>)}</ul>}
      <div className="mb-3 flex flex-wrap gap-2">{["NSE IPO ka data fill karo", "RHP se verify karo", "Missing fields batao"].map((prompt) => <button key={prompt} type="button" disabled={Boolean(busy)} onClick={() => { setInstruction(prompt); composer.current?.focus(); }} className={secondaryClass}>{prompt}</button>)}</div>
      <button type="button" disabled={Boolean(busy)} className={secondaryClass} aria-expanded={addingLink} onClick={() => setAddingLink(!addingLink)}>+ Add Source Link</button>
      {addingLink && <div className="mt-3 grid gap-3 rounded-xl border border-slate-700 p-3 sm:grid-cols-[1fr_auto]">
        <label className="text-sm font-bold">Source Link<input type="url" className={inputClass} placeholder="https://…" value={sourceURL} disabled={Boolean(busy)} onChange={(e) => setSourceURL(e.target.value)} /></label>
        <label className="text-sm font-bold">Source type<select className={inputClass} value={sourceKind} disabled={Boolean(busy)} onChange={(e) => setSourceKind(e.target.value as ChatSourceLink["kind"])}><option value="NSE">NSE</option><option value="BSE">BSE</option><option value="DRHP">DRHP</option><option value="RHP">RHP</option><option value="OTHER">Other — explicitly approve this link</option></select></label>
        <p className="text-xs text-slate-400 sm:col-span-2">Adding a link authorizes Astra to read that source for this conversation. Other websites are never searched automatically.</p>
        <button type="button" className={secondaryClass} disabled={Boolean(busy) || !sourceURL.trim()} onClick={addLink}>Add Link</button>
      </div>}
      <label className="mt-4 block text-sm font-bold">Message Astra<textarea ref={composer} className={`${inputClass} min-h-32 resize-y`} rows={4} maxLength={250000} readOnly={Boolean(busy)} value={instruction} onChange={(e) => setInstruction(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} placeholder="Ask about an IPO, paste a source link, or paste the IPO data to fill…" /></label>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-400">Enter to send · Shift+Enter for a new line</p><button type="button" className={buttonClass} disabled={Boolean(busy) || !instruction.trim()} onClick={send}>{busy === "chat" ? "Processing…" : "Send to Astra"}</button></div>
      {error && <p role="alert" className="mt-4 whitespace-pre-wrap text-sm text-red-300">{error}</p>}
      {notice && <p role="status" className="mt-4 text-sm text-green-300">{notice}</p>}
    </div>
  </section>;
}
