"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { PublicReply, PublicSuggestion } from "@/lib/suggestions";

type SubmissionState =
  | { status: "idle"; message: "" }
  | { status: "success" | "error"; message: string };

const initialForm = {
  name: "",
  city: "",
  email: "",
  comment: "",
  website: "",
};

function SuggestionForm({ parentId, onPosted }: {
  parentId?: string;
  onPosted: (data: { suggestion?: PublicSuggestion; reply?: PublicReply }) => void;
}) {
  const prefix = parentId ? `reply-${parentId}` : "suggestion";
  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [submission, setSubmission] = useState<SubmissionState>({
    status: "idle",
    message: "",
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const formElement = event.currentTarget;
    if (!formElement.checkValidity()) {
      formElement.reportValidity();
      return;
    }

    setSubmitting(true);
    setSubmission({ status: "idle", message: "" });

    try {
      const response = await fetch("/api/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          city: form.city.trim(),
          email: form.email.trim(),
          comment: form.comment.trim(),
          website: form.website,
          ...(parentId ? { parentId } : {}),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string; suggestion?: PublicSuggestion; reply?: PublicReply };

      if (!response.ok) {
        throw new Error(data.message || "Unable to submit your suggestion.");
      }

      setForm(initialForm);
      onPosted(data);
      setSubmission({
        status: "success",
        message: parentId ? "Your reply has been posted." : "Thank you! Your suggestion has been submitted.",
      });
    } catch (error) {
      setSubmission({
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "Unable to submit your suggestion. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  function updateField(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    if (submission.status !== "idle") {
      setSubmission({ status: "idle", message: "" });
    }
  }

  const inputClassName =
    "min-h-12 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-green-400 focus:ring-2 focus:ring-green-400/20";

  return (
          <form onSubmit={handleSubmit} className="space-y-4" aria-label={parentId ? "Post a reply" : "Post a suggestion"}>
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label htmlFor={`${prefix}-name`} className="mb-2 block text-sm font-bold text-slate-200">
                  Name
                </label>
                <input
                  id={`${prefix}-name`}
                  name="name"
                  type="text"
                  required
                  maxLength={100}
                  autoComplete="name"
                  value={form.name}
                  onChange={(event) => updateField("name", event.target.value)}
                  className={inputClassName}
                />
              </div>

              <div>
                <label htmlFor={`${prefix}-city`} className="mb-2 block text-sm font-bold text-slate-200">
                  City
                </label>
                <input
                  id={`${prefix}-city`}
                  name="city"
                  type="text"
                  required
                  maxLength={100}
                  autoComplete="address-level2"
                  value={form.city}
                  onChange={(event) => updateField("city", event.target.value)}
                  className={inputClassName}
                />
              </div>

              <div>
                <label htmlFor={`${prefix}-email`} className="mb-2 block text-sm font-bold text-slate-200">
                  Gmail
                </label>
                <input
                  id={`${prefix}-email`}
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  value={form.email}
                  onChange={(event) => updateField("email", event.target.value)}
                  className={inputClassName}
                />
              </div>
            </div>

            <div>
              <label htmlFor={`${prefix}-comment`} className="mb-2 block text-sm font-bold text-slate-200">
                Comment
              </label>
              <textarea
                id={`${prefix}-comment`}
                name="comment"
                required
                maxLength={2000}
                rows={4}
                value={form.comment}
                onChange={(event) => updateField("comment", event.target.value)}
                className={`${inputClassName} resize-y`}
              />
            </div>

            <div className="absolute left-[-10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
              <label htmlFor={`${prefix}-website`}>Website</label>
              <input
                id={`${prefix}-website`}
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={form.website}
                onChange={(event) => updateField("website", event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="submit"
                disabled={submitting}
                className="min-h-12 rounded-xl bg-green-500 px-7 py-3 font-black text-slate-950 transition hover:bg-green-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Posting..." : parentId ? "Post Reply" : "Post"}
              </button>

              {submission.status !== "idle" && (
                <p
                  role={submission.status === "error" ? "alert" : "status"}
                  aria-live="polite"
                  className={`text-sm font-semibold ${
                    submission.status === "success" ? "text-green-400" : "text-red-400"
                  }`}
                >
                  {submission.message}
                </p>
              )}
            </div>
          </form>
  );
}

function PostedMessage({ message }: { message: PublicReply }) {
  return <>
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
      <span className="font-bold text-white">{message.name}</span>
      <span className="text-slate-400">{message.city}</span>
      {message.createdAt && <time dateTime={message.createdAt} className="text-xs text-slate-500">
        {new Date(message.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
      </time>}
    </div>
    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-300">{message.comment}</p>
  </>;
}

export function SuggestionBox() {
  const [suggestions, setSuggestions] = useState<PublicSuggestion[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/suggestions", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Unable to load suggestions.");
        if (!controller.signal.aborted) {
          // Preserve a new post if it completed while the initial list loaded.
          setSuggestions(current => [...current, ...data.suggestions.filter((item: PublicSuggestion) => !current.some(existing => existing.id === item.id))]);
          setNextCursor(data.nextCursor);
          setLoadError("");
        }
      })
      .catch(error => { if (!controller.signal.aborted) setLoadError(error.message || "Unable to load suggestions."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [reload]);

  async function loadMore() {
    if (loading || !nextCursor) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/suggestions?cursor=${encodeURIComponent(nextCursor)}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to load suggestions.");
      setSuggestions(current => [...current, ...data.suggestions.filter((item: PublicSuggestion) => !current.some(existing => existing.id === item.id))]);
      setNextCursor(data.nextCursor);
      setLoadError("");
    } catch (error) { setLoadError(error instanceof Error ? error.message : "Unable to load suggestions."); }
    finally { setLoading(false); }
  }

  return <section aria-labelledby="suggestion-heading" className="border-t border-slate-800 bg-slate-900/50">
    <div className="mx-auto max-w-[1500px] px-5 py-8 max-sm:px-4 max-sm:py-6">
      <div className="mx-auto mb-4 max-w-6xl">
        <h2 id="suggestion-heading" className="text-2xl font-black text-white">Suggestions</h2>
        <p className="mt-1 text-sm leading-6 text-slate-400">Share your suggestion or feedback to help us improve IPOWEB.</p>
        <p className="mt-1 text-xs text-slate-400">Your name, city and comment will be public. Your email stays private.</p>
      </div>
      <div className="mx-auto max-w-6xl rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-xl shadow-black/20 max-sm:p-4">
        <SuggestionForm onPosted={({ suggestion }) => { if (suggestion) setSuggestions(current => [suggestion, ...current.filter(item => item.id !== suggestion.id)]); }} />
      </div>
      <div className="mx-auto mt-5 max-w-6xl space-y-4" aria-label="Posted suggestions">
        {suggestions.map(suggestion => <article key={suggestion.id} data-suggestion-id={suggestion.id} className="min-w-0 rounded-xl border border-slate-700 bg-slate-900 p-4 sm:p-5">
          <PostedMessage message={suggestion} />
          <button type="button" aria-expanded={replyTo === suggestion.id} aria-controls={`reply-form-${suggestion.id}`}
            onClick={() => setReplyTo(current => current === suggestion.id ? null : suggestion.id)}
            className="mt-2 rounded-lg px-2 py-1 text-sm font-bold text-green-400 hover:bg-slate-800">
            {replyTo === suggestion.id ? "Cancel reply" : "Reply"}
          </button>
          {suggestion.replies.length > 0 && <ol aria-label={`Replies to ${suggestion.name}`} className="mt-3 ml-2 space-y-4 border-l-2 border-slate-700 pl-3 sm:ml-4 sm:pl-4">
            {suggestion.replies.map(reply => <li key={reply.id} className="min-w-0"><PostedMessage message={reply} /></li>)}
          </ol>}
          {replyTo === suggestion.id && <div id={`reply-form-${suggestion.id}`} className="mt-4 border-t border-slate-700 pt-4">
            <h3 className="mb-3 text-sm font-bold text-white">Reply to {suggestion.name}</h3>
            <SuggestionForm parentId={suggestion.id} onPosted={({ reply }) => {
              if (reply) setSuggestions(current => current.map(item => item.id === suggestion.id ? { ...item, replies: [...item.replies, reply] } : item));
            }} />
          </div>}
        </article>)}
        {loading && <p role="status" className="text-sm text-slate-400">Loading suggestions...</p>}
        {loadError && <div role="alert" className="text-sm text-red-400">{loadError} <button type="button" onClick={() => { setLoading(true); setReload(current => current + 1); }} className="ml-2 font-bold underline">Try again</button></div>}
        {!loading && !loadError && suggestions.length === 0 && <p className="text-sm text-slate-400">No suggestions yet. Be the first to share one.</p>}
        {nextCursor && <button type="button" disabled={loading} onClick={loadMore} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-bold text-green-400 disabled:opacity-60">Load more suggestions</button>}
      </div>
    </div>
  </section>;
}