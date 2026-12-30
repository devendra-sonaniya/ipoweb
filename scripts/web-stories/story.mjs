/**
 * IPOWEB IPO Web Story: input validation, AMP HTML, slide/poster SVG art and sitemap-stories.xml.
 * Pure functions (no I/O) so they are testable; generate.mjs does the file writing and image encoding.
 *
 * Text lives in the HTML (readable by Google and screen readers); slide-N.webp files are background art
 * only. The poster carries the IPO name because it is the story's thumbnail in Search and Discover.
 */

import { FONT_STACK } from "./fonts.mjs";

export const SITE_URL = "https://ipoweb.in";
export const PUBLISHER = "IPOWEB";
export const SUPPORT_EMAIL = "ipowebsupport@gmail.com";
export const SLIDE = { width: 1080, height: 1920 };
export const POSTER = { width: 960, height: 1280 }; // 3:4 portrait poster (minimum 640×853)
export const LINKS = {
  home: `${SITE_URL}/`,
  gmp: `${SITE_URL}/ipo-gmp`,
  allotment: `${SITE_URL}/ipo-allotment-status`,
  upcoming: `${SITE_URL}/upcoming-ipo`,
  news: `${SITE_URL}/market-news`,
};
export const DISCLAIMER = "GMP is an unofficial grey-market estimate, not from SEBI, NSE, BSE or the company. IPOs carry market risk: read the RHP and consult a SEBI-registered adviser. Not investment advice.";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Text limits for editable story fields (checked again by the layout check before publishing). */
export const LIMITS = { overview: 420, headline: 90, seoTitle: 110, seoDescription: 300, kicker: 40, heading: 80, slideText: 300, ctaLabel: 40 };
/** CTA links stay inside IPOWEB. */
export const isInternalLink = (v) => typeof v === "string" && /^https:\/\/ipoweb\.in\/[A-Za-z0-9\-/_.?=&%]*$/.test(v) && !v.includes("..");
/** Slide backgrounds: IPOWEB brand files or IPOWEB's own Cloudinary web-stories folder (https only). */
export const isAllowedBackground = (v) => typeof v === "string" && (/^\/web-stories\/_brand\/[a-z0-9-]+\.webp$/.test(v) || /^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/image\/upload\/[A-Za-z0-9_\-/.,]+\/ipoweb\/web-stories\/[A-Za-z0-9_\-/.]+\.(?:webp|jpg|jpeg|png)$/i.test(v) && !v.includes(".."));
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDateTime = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) && Number.isFinite(Date.parse(v));
const isDate = (v) => typeof v === "string" && DATE.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const num = (v) => typeof v === "number" && Number.isFinite(v);

/** Validates an input object against ipo-story.schema.json rules. Returns a list of problems ([] = valid). */
export function validateStoryInput(d) {
  const e = [];
  if (!d || typeof d !== "object" || Array.isArray(d)) return ["Input must be a JSON object."];
  const allowed = new Set(["name", "category", "slug", "ipo_page_slug", "exchange", "price_band", "lot_size", "issue_size_cr", "gmp", "subscription_total", "dates", "allotment_url", "published_at", "updated_at", "overview", "headline", "seo_title", "seo_description", "slides"]);
  for (const k of Object.keys(d)) if (!allowed.has(k)) e.push(`Unknown field "${k}".`);
  for (const k of ["name", "category", "slug", "dates", "updated_at"]) if (!(k in d)) e.push(`Missing required field "${k}".`);
  for (const k of ["price_band", "lot_size", "gmp", "subscription_total", "allotment_url"]) if (!(k in d)) e.push(`Missing required field "${k}" (use null when unknown).`);
  if (typeof d.name !== "string" || d.name.trim().length < 2 || d.name.length > 90) e.push("name: 2–90 characters.");
  if (!["MAINBOARD", "SME"].includes(d.category)) e.push('category: "MAINBOARD" or "SME".');
  if (typeof d.slug !== "string" || !SLUG.test(d.slug) || d.slug.length > 80) e.push("slug: lowercase letters, numbers and single hyphens (max 80).");
  if (d.ipo_page_slug != null && (typeof d.ipo_page_slug !== "string" || !SLUG.test(d.ipo_page_slug))) e.push("ipo_page_slug: a valid slug or null.");
  if (d.exchange != null && (typeof d.exchange !== "string" || d.exchange.length > 30)) e.push("exchange: text (max 30) or null.");
  if (d.price_band !== null && d.price_band !== undefined) {
    const p = d.price_band;
    if (typeof p !== "object" || !num(p.min) || !num(p.max) || p.min <= 0 || p.max < p.min) e.push("price_band: { min > 0, max ≥ min } or null.");
  }
  if (d.lot_size !== null && d.lot_size !== undefined && !(Number.isInteger(d.lot_size) && d.lot_size >= 1)) e.push("lot_size: whole number ≥ 1 or null.");
  if (d.issue_size_cr != null && !(num(d.issue_size_cr) && d.issue_size_cr > 0)) e.push("issue_size_cr: number > 0 or null.");
  if (d.gmp !== null && d.gmp !== undefined && (typeof d.gmp !== "object" || !num(d.gmp.value) || !(isDateTime(d.gmp.as_of) || isDate(d.gmp.as_of)))) e.push("gmp: { value: number, as_of: ISO date-time or YYYY-MM-DD (required: GMP always shows when it was recorded) } or null.");
  if (d.subscription_total !== null && d.subscription_total !== undefined && (typeof d.subscription_total !== "object" || !num(d.subscription_total.times) || d.subscription_total.times < 0 || !(d.subscription_total.as_of === null || isDateTime(d.subscription_total.as_of) || isDate(d.subscription_total.as_of)))) e.push("subscription_total: { times ≥ 0, as_of: ISO date-time, YYYY-MM-DD or null when not recorded } or null.");
  if (!d.dates || typeof d.dates !== "object") e.push("dates: object with open, close, allotment, listing (each YYYY-MM-DD or null).");
  else {
    for (const k of ["open", "close", "allotment", "listing"]) if (!(k in d.dates)) e.push(`dates.${k}: required (YYYY-MM-DD or null).`);
    for (const [k, v] of Object.entries(d.dates)) {
      if (!["open", "close", "allotment", "refund", "listing"].includes(k)) e.push(`dates.${k}: unknown date.`);
      else if (v !== null && !isDate(v)) e.push(`dates.${k}: YYYY-MM-DD or null.`);
    }
    const order = ["open", "close", "allotment", "refund", "listing"].filter((k) => isDate(d.dates[k]));
    for (let i = 1; i < order.length; i++) if (d.dates[order[i]] < d.dates[order[i - 1]]) e.push(`dates.${order[i]} is before dates.${order[i - 1]}.`);
  }
  if (d.allotment_url !== null && d.allotment_url !== undefined && !(typeof d.allotment_url === "string" && /^https:\/\/[^\s]+$/.test(d.allotment_url))) e.push("allotment_url: https URL or null.");
  if (d.published_at != null && !isDateTime(d.published_at)) e.push("published_at: ISO date-time or null.");
  if (!isDateTime(d.updated_at)) e.push("updated_at: ISO date-time (e.g. 2026-12-24T12:30:00+05:30).");
  if (isDateTime(d.published_at) && isDateTime(d.updated_at) && Date.parse(d.updated_at) < Date.parse(d.published_at)) e.push("updated_at is before published_at.");
  const text = (k, v, max) => { if (v != null && (typeof v !== "string" || v.length > max || /[<>]/.test(v))) e.push(`${k}: plain text up to ${max} characters (no < or >), or null.`); };
  text("overview", d.overview, LIMITS.overview);
  text("headline", d.headline, LIMITS.headline);
  text("seo_title", d.seo_title, LIMITS.seoTitle);
  text("seo_description", d.seo_description, LIMITS.seoDescription);
  if (d.slides != null) {
    if (!Array.isArray(d.slides) || d.slides.length !== 6) e.push("slides: exactly 6 slide objects (or omit for defaults).");
    else d.slides.forEach((sl, i) => {
      if (sl == null) return;
      if (typeof sl !== "object" || Array.isArray(sl)) { e.push(`slides[${i}]: object or null.`); return; }
      for (const k of Object.keys(sl)) if (!["kicker", "heading", "text", "cta_label", "cta_href", "background"].includes(k)) e.push(`slides[${i}].${k}: unknown field.`);
      text(`slides[${i}].kicker`, sl.kicker, LIMITS.kicker);
      text(`slides[${i}].heading`, sl.heading, LIMITS.heading);
      text(`slides[${i}].text`, sl.text, LIMITS.slideText);
      text(`slides[${i}].cta_label`, sl.cta_label, LIMITS.ctaLabel);
      if (sl.cta_href != null && !isInternalLink(sl.cta_href)) e.push(`slides[${i}].cta_href: an https://ipoweb.in/... page.`);
      if (sl.background != null && !isAllowedBackground(sl.background)) e.push(`slides[${i}].background: an IPOWEB brand background (/web-stories/_brand/...) or an https://res.cloudinary.com/.../ipoweb/web-stories/... image.`);
    });
  }
  return e;
}

/* ---------------- formatting ---------------- */
export const escapeHtml = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const escapeXml = escapeHtml;
const inr = (n) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const signedInr = (n) => (n > 0 ? `+${inr(n)}` : n < 0 ? `−${inr(Math.abs(n))}` : inr(0));
const day = (iso) => new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${iso}T00:00:00Z`));
const ist = (iso) => `${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso))} IST`;
/** "24 Dec 2026, 11:00 am IST" for a date-time, "24 Dec 2026" for a date only (no invented time). */
const when = (v) => (DATE.test(v) ? day(v) : ist(v));
const TBA = "To be announced";
const categoryLabel = (c) => (c === "SME" ? "SME IPO" : "Mainboard IPO");
const accentOf = (c) => (c === "SME" ? "#facc15" : "#38bdf8"); // IPOWEB homepage: SME yellow, Mainboard sky

/** Display values derived only from the input (no estimates beyond the labelled GMP percentage). */
export function storyFacts(d) {
  const band = d.price_band ? (d.price_band.min === d.price_band.max ? `${inr(d.price_band.max)}` : `${inr(d.price_band.min)} – ${inr(d.price_band.max)}`) : TBA;
  const minInvestment = d.price_band && d.lot_size ? inr(d.price_band.max * d.lot_size) : null;
  const gmpPercent = d.gmp && d.price_band ? (d.gmp.value / d.price_band.max) * 100 : null;
  return {
    title: `${d.name} IPO`,
    category: categoryLabel(d.category),
    accent: accentOf(d.category),
    ipoUrl: `${SITE_URL}/ipo/${d.ipo_page_slug || d.slug}`,
    storyUrl: `${SITE_URL}/web-stories/${d.slug}`,
    band,
    lot: d.lot_size ? `${d.lot_size.toLocaleString("en-IN")} shares` : TBA,
    minInvestment,
    issueSize: d.issue_size_cr ? `${inr(d.issue_size_cr)} Cr` : null,
    exchange: d.exchange || null,
    dates: [["Opens", d.dates.open], ["Closes", d.dates.close], ["Allotment", d.dates.allotment], ...(d.dates.refund !== undefined ? [["Refunds", d.dates.refund]] : []), ["Listing", d.dates.listing]].map(([k, v]) => [k, v ? day(v) : TBA]),
    gmp: d.gmp ? { value: signedInr(d.gmp.value), percent: gmpPercent === null ? null : `${gmpPercent > 0 ? "+" : gmpPercent < 0 ? "−" : ""}${Math.abs(gmpPercent).toFixed(1)}%`, asOf: when(d.gmp.as_of) } : null,
    subscription: d.subscription_total ? { times: `${d.subscription_total.times.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}x`, asOf: d.subscription_total.as_of ? when(d.subscription_total.as_of) : null } : null,
    allotmentDate: d.dates.allotment ? day(d.dates.allotment) : TBA,
    updated: ist(d.updated_at),
    publishedAt: d.published_at || d.updated_at,
  };
}

/* ---------------- slide and poster art (SVG) ---------------- */
const FONT = FONT_STACK; // bundled Noto Sans + Noto Sans Devanagari (see fonts.mjs)

/**
 * Background art for slide n (1–6): shapes and colour only, no text (the IPOWEB brand line is HTML in the
 * safe area, so it is never cropped on tall phones; no footer art sits behind AMP's link button).
 */
export function slideSvg(n, d) {
  const a = accentOf(d.category);
  const { width: W, height: H } = SLIDE;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><linearGradient id="bg" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#0a1a3a"/><stop offset="1" stop-color="#020617"/></linearGradient>
<radialGradient id="glow" cx="0.85" cy="0.12" r="0.6"><stop offset="0" stop-color="${a}" stop-opacity="0.35"/><stop offset="1" stop-color="${a}" stop-opacity="0"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/><rect width="${W}" height="${H}" fill="url(#glow)"/>
<circle cx="${W - 120}" cy="${H - 520}" r="${260 + n * 18}" fill="none" stroke="${a}" stroke-opacity="0.12" stroke-width="3"/>
<circle cx="140" cy="${560 + n * 70}" r="90" fill="#22c55e" fill-opacity="0.06"/>
</svg>`;
}

/** Word-wrap for the poster title (max lines; the last line is shortened with "…"). */
export function wrapWords(text, maxChars, maxLines) {
  const lines = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && `${last} ${word}`.length <= maxChars) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, maxChars - 1).trimEnd()}…`; }
  return lines;
}

/** Poster (story thumbnail): IPO name, category and one key fact. */
export function posterSvg(d) {
  const f = storyFacts(d);
  const { width: W, height: H } = POSTER;
  const lines = wrapWords(d.name, 16, 3);
  const key = f.gmp ? `GMP ${f.gmp.value} (unofficial)` : f.subscription ? `Subscribed ${f.subscription.times}` : `Price band ${f.band}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><linearGradient id="bg" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#0a1a3a"/><stop offset="1" stop-color="#020617"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<circle cx="${W - 60}" cy="140" r="320" fill="${f.accent}" fill-opacity="0.14"/>
<text x="64" y="130" font-family="${FONT}" font-size="58" font-weight="800" fill="#22c55e">IPO<tspan fill="#ffffff">WEB</tspan></text>
<rect x="64" y="300" width="${f.category.length * 26 + 56}" height="72" rx="36" fill="${f.accent}"/>
<text x="92" y="348" font-family="${FONT}" font-size="38" font-weight="800" fill="#0a1a3a">${escapeXml(f.category.toUpperCase())}</text>
${lines.map((l, i) => `<text x="64" y="${500 + i * 104}" font-family="${FONT}" font-size="92" font-weight="800" fill="#ffffff">${escapeXml(l)}</text>`).join("\n")}
<text x="64" y="${500 + lines.length * 104 + 10}" font-family="${FONT}" font-size="92" font-weight="800" fill="${f.accent}">IPO</text>
<text x="64" y="${H - 200}" font-family="${FONT}" font-size="48" font-weight="700" fill="#e2e8f0">${escapeXml(key)}</text>
<text x="64" y="${H - 120}" font-family="${FONT}" font-size="34" font-weight="600" fill="#94a3b8">Dates · GMP · Subscription · Allotment</text>
</svg>`;
}

/* ---------------- AMP HTML ---------------- */
export const AMP_BOILERPLATE = `<style amp-boilerplate>body{-webkit-animation:-amp-start 8s steps(1,end) 0s 1 normal both;-moz-animation:-amp-start 8s steps(1,end) 0s 1 normal both;-ms-animation:-amp-start 8s steps(1,end) 0s 1 normal both;animation:-amp-start 8s steps(1,end) 0s 1 normal both}@-webkit-keyframes -amp-start{from{visibility:hidden}to{visibility:visible}}@-moz-keyframes -amp-start{from{visibility:hidden}to{visibility:visible}}@-ms-keyframes -amp-start{from{visibility:hidden}to{visibility:visible}}@-o-keyframes -amp-start{from{visibility:hidden}to{visibility:visible}}@keyframes -amp-start{from{visibility:hidden}to{visibility:visible}}</style><noscript><style amp-boilerplate>body{-webkit-animation:none;-moz-animation:none;-ms-animation:none;animation:none}</style></noscript>`;

/** Noto Sans (Latin incl. ₹) + Noto Sans Devanagari (Hindi) for the HTML text; AMP allows fonts.googleapis.com. */
export const FONT_STYLESHEET = "https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;600;700;800&family=Noto+Sans+Devanagari:wght@400;600;700;800&display=swap";
export const STORY_CSS = `amp-story{font-family:"Noto Sans","Noto Sans Devanagari",sans-serif;color:#fff}
.layer{padding:20vh 7vw 18vh;align-content:start;gap:2.2vh}
.kicker{font-size:2.4vh;font-weight:800;letter-spacing:.08em;text-transform:uppercase;margin:0}
.k-main{color:#38bdf8}.k-sme{color:#facc15}
h1{font-size:5.6vh;line-height:1.08;font-weight:800;margin:0}
.h1-m{font-size:4.6vh}.h1-s{font-size:3.3vh}
h1,h2,p,dt{overflow-wrap:anywhere}
h2{font-size:4.2vh;line-height:1.12;font-weight:800;margin:0}
p{margin:0;font-size:2.5vh;line-height:1.4;color:#cbd5e1}
.big{font-size:7vh;line-height:1;font-weight:800;color:#fff}
.rows{display:grid;gap:1.4vh;margin:0}
.row{display:flex;justify-content:space-between;gap:4vw;border-bottom:1px solid rgba(255,255,255,.14);padding-bottom:1.2vh}
.row dt{font-size:2.4vh;color:#94a3b8;min-width:0}.row dd{margin:0;font-size:2.6vh;font-weight:800;text-align:right;white-space:nowrap;flex-shrink:0}
.brand-layer{padding:9vh 7vw 0;align-content:start}
.brand{margin:0;font-size:2.6vh;font-weight:800;color:#fff}.brand span{color:#22c55e}
.note{font-size:1.9vh;line-height:1.45;color:#94a3b8}
.badge{display:inline-block;padding:.5vh 2.4vw;border-radius:999px;font-size:1.9vh;font-weight:800;color:#0a1a3a;background:#facc15}
a{color:#4ade80}`;

const rows = (pairs) => `<dl class="rows">${pairs.map(([k, v]) => `<div class="row"><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join("")}</dl>`;
const outlink = (href, label) => `<amp-story-page-outlink layout="nodisplay" theme="dark"><a href="${escapeHtml(href)}">${escapeHtml(label)}</a></amp-story-page-outlink>`;

/** Cover headline size by length, so long company names still fit a small phone (checked by layout-check.mjs). */
export const titleClass = (title) => (title.length > 60 ? ' class="h1-s"' : title.length > 32 ? ' class="h1-m"' : "");

/** The six slides, in order (ids are stable; used for #page=<id> links and admin editing). */
export const SLIDE_IDS = ["intro", "business", "issue", "gmp-subscription", "dates", "summary"];

const paragraphs = (text) => text.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).map((t) => `<p>${escapeHtml(t)}</p>`).join("");

/** Default text of each slide from verified data only (admins may replace kicker/heading/text/CTA per slide). */
export function defaultSlides(d) {
  const f = storyFacts(d);
  const summary = [f.band !== TBA ? `Price band ${f.band}` : null, f.lot !== TBA ? `lot of ${f.lot}` : null, f.subscription ? `subscribed ${f.subscription.times}` : null].filter(Boolean).join(", ");
  return [
    { kicker: f.category, heading: d.headline || f.title, text: "Price band, dates, GMP (unofficial), subscription and allotment in one place.", cta_label: "Full IPO details", cta_href: f.ipoUrl },
    { kicker: "About the company", heading: "Business overview", text: d.overview || "Company details, financials and the full prospectus summary are on the IPOWEB IPO page.", cta_label: "Company & IPO details", cta_href: f.ipoUrl },
    { kicker: "Issue details", heading: "Price band & lot size", text: "", cta_label: `${d.name} IPO details`.slice(0, LIMITS.ctaLabel), cta_href: f.ipoUrl },
    { kicker: "GMP & subscription", heading: "GMP", text: "", cta_label: "Live IPO GMP", cta_href: LINKS.gmp },
    { kicker: "Key dates & allotment", heading: "IPO timeline", text: "", cta_label: "IPO allotment status", cta_href: LINKS.allotment },
    { kicker: "Summary", heading: d.name.length <= 30 ? `${d.name} IPO at a glance` : "IPO at a glance", text: summary ? `${summary}.` : "Key figures will be added as they are announced.", cta_label: "Upcoming IPOs", cta_href: LINKS.upcoming },
  ];
}

/** Effective slides: defaults with any non-empty admin overrides applied (text fields and CTA). */
export function resolvedSlides(d) {
  const base = defaultSlides(d);
  return base.map((b, i) => {
    const o = (Array.isArray(d.slides) && d.slides[i]) || {};
    const pick = (k) => (typeof o[k] === "string" && o[k].trim() ? o[k].trim() : b[k]);
    return { kicker: pick("kicker"), heading: pick("heading"), text: pick("text"), cta_label: pick("cta_label"), cta_href: pick("cta_href"), background: typeof o.background === "string" && o.background ? o.background : null };
  });
}

/** The 6 story pages: [id, html inside the text layer, outlink]. Facts (figures, dates) always come from the data. */
export function storyPages(d) {
  const f = storyFacts(d);
  const sl = resolvedSlides(d);
  const k = (t) => `<p class="kicker ${d.category === "SME" ? "k-sme" : "k-main"}">${escapeHtml(t)}</p>`;
  const link = (i) => outlink(sl[i].cta_href, sl[i].cta_label);
  const gmp = f.gmp
    ? `<p class="big">${escapeHtml(f.gmp.value)}</p>${f.gmp.percent === null ? "" : d.gmp.value === 0 ? `<p>No premium over the upper price band (estimated, unofficial)</p>` : `<p>About ${escapeHtml(f.gmp.percent)} ${d.gmp.value > 0 ? "over" : "below"} the upper price band (estimated, unofficial)</p>`}<p class="note">GMP as of ${escapeHtml(f.gmp.asOf)}</p>`
    : `<p class="big">—</p><p>No GMP recorded on IPOWEB.</p>`;
  const subscription = rows([["Total subscription", f.subscription ? f.subscription.times : "—"]]) + (f.subscription ? `<p class="note">${f.subscription.asOf ? `As of ${escapeHtml(f.subscription.asOf)}` : "Update time not recorded"}</p>` : `<p class="note">No subscription figure recorded on IPOWEB.</p>`);
  return [
    [SLIDE_IDS[0], `${k(sl[0].kicker)}<h1${titleClass(sl[0].heading)}>${escapeHtml(sl[0].heading)}</h1>${paragraphs(sl[0].text)}<p class="note">Updated ${escapeHtml(f.updated)}</p>`, link(0)],
    [SLIDE_IDS[1], `${k(sl[1].kicker)}<h2>${escapeHtml(sl[1].heading)}</h2>${paragraphs(sl[1].text)}`, link(1)],
    [SLIDE_IDS[2], `${k(sl[2].kicker)}<h2>${escapeHtml(sl[2].heading)}</h2>${rows([["Price band (per share)", f.band], ["Lot size", f.lot], ...(f.minInvestment ? [["Min. investment", f.minInvestment]] : []), ...(f.issueSize ? [["Issue size", f.issueSize]] : []), ...(f.exchange ? [["Listing on", f.exchange]] : [])])}${f.minInvestment ? `<p class="note">Minimum investment at the upper price band.</p>` : ""}${paragraphs(sl[2].text)}`, link(2)],
    [SLIDE_IDS[3], `${k(sl[3].kicker)}<h2>${escapeHtml(sl[3].heading)} <span class="badge">Unofficial</span></h2>${gmp}${subscription}<p class="note">GMP is unofficial and unregulated; not from SEBI, NSE, BSE or the company.</p>${paragraphs(sl[3].text)}`, link(3)],
    [SLIDE_IDS[4], `${k(sl[4].kicker)}<h2>${escapeHtml(sl[4].heading)}</h2>${rows(f.dates)}${d.allotment_url ? `<p>Official registrar: <a href="${escapeHtml(d.allotment_url)}">check allotment</a></p>` : `<p>Find the registrar link on the IPOWEB allotment status page.</p>`}${paragraphs(sl[4].text)}`, link(4)],
    [SLIDE_IDS[5], `${k(sl[5].kicker)}<h2>${escapeHtml(sl[5].heading)}</h2>${paragraphs(sl[5].text)}<p class="note">${escapeHtml(DISCLAIMER)} ${escapeHtml(PUBLISHER)} · <a href="${LINKS.home}">ipoweb.in</a> · <a href="${LINKS.news}">IPO news</a> · ${escapeHtml(SUPPORT_EMAIL)}</p>`, link(5)],
  ];
}

/** NewsArticle JSON-LD matching the visible story (dates exactly as given). */
export function storyJsonLd(d, posterUrl = `${storyFacts(d).storyUrl}/poster.jpg`) {
  const f = storyFacts(d);
  const description = storyDescription(d);
  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    "@id": `${f.storyUrl}#article`,
    mainEntityOfPage: { "@type": "WebPage", "@id": f.storyUrl, url: f.storyUrl, name: storyTitle(d) },
    headline: storyTitle(d).slice(0, 110).trim(),
    description,
    image: [posterUrl],
    datePublished: f.publishedAt,
    dateModified: d.updated_at,
    inLanguage: "en-IN",
    author: { "@type": "Organization", name: `${PUBLISHER} News Desk`, url: LINKS.home },
    publisher: { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: PUBLISHER, logo: { "@type": "ImageObject", url: `${SITE_URL}/icon.jpg`, width: 512, height: 512 } },
    about: { "@type": "Thing", name: f.title, url: f.ipoUrl },
  };
}

export const storyTitle = (d) => d.seo_title || `${d.name} IPO: Price Band, Dates, GMP & Subscription`;
export function storyDescription(d) {
  if (d.seo_description) return d.seo_description;
  const f = storyFacts(d);
  return `${d.name} ${f.category}: price band ${f.band}, lot ${f.lot}${f.subscription ? `, subscribed ${f.subscription.times}` : ""}${f.gmp ? `, GMP ${f.gmp.value} (unofficial)` : ""}. Key dates and allotment status on IPOWEB.`.slice(0, 300);
}

/** Marker written only into --preview output (lets checks refuse to publish a preview build). */
export const PREVIEW_MARKER = '<meta name="ipoweb-story-mode" content="preview">';

/**
 * Complete AMP Web Story document. Image URLs are absolute so the story works from any cache.
 * options.preview (local testing only): the 6 slide backgrounds and the poster use root-relative paths
 * (/web-stories/<slug>/…) so they load from a local server, and the page is marked noindex + preview.
 * options.assets ({ slide(n), poster, posterAbsolute }) sets image locations for database-backed stories
 * (Cloudinary/brand files). A slide's own background (admin upload) always wins.
 * Canonical, og:image, JSON-LD, text, links, fonts and layout are identical in both modes.
 */
export function renderStoryHtml(d, options = {}) {
  const f = storyFacts(d);
  const title = storyTitle(d);
  const preview = Boolean(options.preview);
  const fileAsset = (name) => (preview ? `/web-stories/${d.slug}/${name}` : `${f.storyUrl}/${name}`);
  const slideSrc = (n) => options.assets?.slide?.(n) ?? fileAsset(`slide-${n}.webp`);
  const posterSrc = options.assets?.poster ?? fileAsset("poster.jpg");
  const posterAbsolute = options.assets?.posterAbsolute ?? `${f.storyUrl}/poster.jpg`;
  const slides = resolvedSlides(d);
  const pages = storyPages(d).map(([id, text, link], i) => `<amp-story-page id="${id}">
<amp-story-grid-layer template="fill"><amp-img src="${escapeHtml(slides[i].background ?? slideSrc(i + 1))}" layout="fill" alt=""></amp-img></amp-story-grid-layer>
<amp-story-grid-layer template="vertical" class="brand-layer"><p class="brand"><span>IPO</span>WEB</p></amp-story-grid-layer>
<amp-story-grid-layer template="vertical" class="layer">${text}</amp-story-grid-layer>
${link}
</amp-story-page>`).join("\n");
  const jsonLd = JSON.stringify(storyJsonLd(d, posterAbsolute)).replace(/</g, "\\u003c");
  return `<!doctype html>
<html ⚡ lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)} | ${PUBLISHER}</title>
<link rel="canonical" href="${f.storyUrl}">
<meta name="viewport" content="width=device-width">
<meta name="description" content="${escapeHtml(storyDescription(d))}">
${preview ? `${PREVIEW_MARKER}\n<meta name="robots" content="noindex, nofollow">` : `<meta name="robots" content="index, follow, max-image-preview:large">`}
<meta property="og:type" content="article">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(storyDescription(d))}">
<meta property="og:url" content="${f.storyUrl}">
<meta property="og:image" content="${escapeHtml(posterAbsolute)}">
<meta property="og:site_name" content="${PUBLISHER}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(storyDescription(d))}">
<meta name="twitter:image" content="${escapeHtml(posterAbsolute)}">
<script async src="https://cdn.ampproject.org/v0.js"></script>
<script async custom-element="amp-story" src="https://cdn.ampproject.org/v0/amp-story-1.0.js"></script>
<link rel="stylesheet" href="${FONT_STYLESHEET}">
${AMP_BOILERPLATE}
<style amp-custom>${STORY_CSS}</style>
<script type="application/ld+json">${jsonLd}</script>
</head>
<body>
<amp-story standalone title="${escapeHtml(title)}" publisher="${PUBLISHER}" publisher-logo-src="${SITE_URL}/icon.jpg" poster-portrait-src="${escapeHtml(posterSrc)}">
${pages}
</amp-story>
</body>
</html>
`;
}

/** Visible text of an SVG or HTML string (tags removed, entities decoded); used for the font coverage check. */
export function visibleText(markup) {
  return markup.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<noscript[\s\S]*?<\/noscript>/g, " ").replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

/* ---------------- sitemap-stories.xml ---------------- */
/** Adds or updates one story in sitemap-stories.xml (sorted by URL, one entry per story). */
export function upsertStoriesSitemap(existingXml, entry) {
  const urls = new Map();
  for (const block of (existingXml || "").match(/<url>[\s\S]*?<\/url>/g) ?? []) {
    const loc = block.match(/<loc>([^<]+)<\/loc>/)?.[1];
    const lastmod = block.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1];
    if (loc) urls.set(loc, lastmod ?? null);
  }
  urls.set(escapeXml(entry.loc), escapeXml(new Date(entry.lastmod).toISOString()));
  const body = [...urls.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([loc, lastmod]) => `<url><loc>${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}
