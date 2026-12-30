/**
 * AMP Web Story templates for MANUAL_IMAGE and NEWS stories (IPO_AUTO keeps scripts/web-stories/story.mjs).
 * Same AMP head, publisher, fonts and text CSS as IPO stories, so the official AMP validator and the
 * real-font layout check apply unchanged. Pure functions: no I/O.
 */
import { AMP_BOILERPLATE, escapeHtml, FONT_STYLESHEET, PREVIEW_MARKER, PUBLISHER, SITE_URL, STORY_CSS, titleClass } from "@/scripts/web-stories/story.mjs";
import { blurredBackdropUrl, marketNewsSlug, posterFromImage, slideImageUrl, type ManualContent, type NewsContent, type StoryImage } from "./storyTypes";

export const storyUrl = (slug: string) => `${SITE_URL}/web-stories/${slug}`;
const LOGO = `${SITE_URL}/icon.jpg`;
/** Extra CSS for image slides and readable text over photos (AMP: amp-img object-fit via the inner img). */
const EXTRA_CSS = `.fit-contain img{object-fit:contain}
.shade{background:linear-gradient(180deg,rgba(2,6,23,.55) 0%,rgba(2,6,23,.35) 35%,rgba(2,6,23,.92) 100%)}
.dim{background:rgba(2,6,23,.72)}
.k-news{color:#4ade80}
.note a{color:#4ade80}`;

type Dates = { publishedAt: Date | null; updatedAt: Date };
type RenderOptions = { preview?: boolean };

type Head = { title: string; description: string; slug: string; poster: string; jsonLd: object; preview: boolean };
function document({ title, description, slug, poster, jsonLd, preview }: Head, pages: string) {
  const url = storyUrl(slug);
  const ld = JSON.stringify(jsonLd).replace(/</g, "\\u003c");
  return `<!doctype html>
<html ⚡ lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)} | ${PUBLISHER}</title>
<link rel="canonical" href="${url}">
<meta name="viewport" content="width=device-width">
<meta name="description" content="${escapeHtml(description)}">
${preview ? `${PREVIEW_MARKER}\n<meta name="robots" content="noindex, nofollow">` : `<meta name="robots" content="index, follow, max-image-preview:large">`}
<meta property="og:type" content="article">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${escapeHtml(poster)}">
<meta property="og:site_name" content="${PUBLISHER}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta name="twitter:image" content="${escapeHtml(poster)}">
<script async src="https://cdn.ampproject.org/v0.js"></script>
<script async custom-element="amp-story" src="https://cdn.ampproject.org/v0/amp-story-1.0.js"></script>
<link rel="stylesheet" href="${FONT_STYLESHEET}">
${AMP_BOILERPLATE}
<style amp-custom>${STORY_CSS}
${EXTRA_CSS}</style>
<script type="application/ld+json">${ld}</script>
</head>
<body>
<amp-story standalone title="${escapeHtml(title)}" publisher="${PUBLISHER}" publisher-logo-src="${LOGO}" poster-portrait-src="${escapeHtml(poster)}">
${pages}
</amp-story>
</body>
</html>
`;
}

const publisher = { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: PUBLISHER, logo: { "@type": "ImageObject", url: LOGO, width: 512, height: 512 } };
const outlink = (href: string, label: string) => `<amp-story-page-outlink layout="nodisplay" theme="dark"><a href="${escapeHtml(href)}">${escapeHtml(label)}</a></amp-story-page-outlink>`;
const brandLayer = `<amp-story-grid-layer template="vertical" class="brand-layer"><p class="brand"><span>IPO</span>WEB</p></amp-story-grid-layer>`;
/** Slide image: "cover" fills the frame (smart crop); "contain" shows the whole image over a blurred copy (no distortion, nothing cut). */
function imageLayers(img: StoryImage, alt: string) {
  if (img.fit === "cover") return `<amp-story-grid-layer template="fill"><amp-img src="${escapeHtml(slideImageUrl(img))}" layout="fill" alt="${escapeHtml(alt)}"></amp-img></amp-story-grid-layer>`;
  return `<amp-story-grid-layer template="fill"><amp-img src="${escapeHtml(blurredBackdropUrl(img))}" layout="fill" alt=""></amp-img></amp-story-grid-layer>
<amp-story-grid-layer template="fill"><amp-img class="fit-contain" src="${escapeHtml(slideImageUrl(img))}" layout="fill" alt="${escapeHtml(alt)}"></amp-img></amp-story-grid-layer>`;
}

/* ------------------------------ MANUAL_IMAGE ------------------------------ */

export const manualTitle = (c: ManualContent) => c.seoTitle || c.title;
export const manualDescription = (c: ManualContent) => c.seoDescription || c.description || `${c.title}: a visual Web Story by ${PUBLISHER}.`;
export const manualCover = (c: ManualContent) => c.slides[c.coverIndex] ?? c.slides[0] ?? null;
export const manualPoster = (c: ManualContent) => { const cover = manualCover(c); return cover ? posterFromImage(cover) : LOGO; };
export const manualAlt = (c: ManualContent, i: number) => c.slides[i]?.alt || `${c.title} (slide ${i + 1} of ${c.slides.length})`;

export function manualJsonLd(c: ManualContent, slug: string, dates: Dates) {
  const url = storyUrl(slug);
  return {
    "@context": "https://schema.org", "@type": "Article", "@id": `${url}#article`,
    mainEntityOfPage: { "@type": "WebPage", "@id": url, url, name: manualTitle(c) },
    headline: manualTitle(c).slice(0, 110).trim(), description: manualDescription(c),
    image: [manualPoster(c)], datePublished: (dates.publishedAt ?? dates.updatedAt).toISOString(), dateModified: dates.updatedAt.toISOString(),
    inLanguage: "en-IN", author: { "@type": "Organization", name: PUBLISHER, url: `${SITE_URL}/` }, publisher, articleSection: c.category,
  };
}

/** Pages: one uploaded image per slide, no slide text. The optional destination link is on the last slide. */
export function renderManualStoryHtml(c: ManualContent, slug: string, dates: Dates, options: RenderOptions = {}) {
  const pages = c.slides.map((img, i) => {
    const last = i === c.slides.length - 1;
    const link = last && c.destinationUrl ? `\n${outlink(c.destinationUrl, c.destinationLabel || "Read more")}` : "";
    return `<amp-story-page id="slide-${i + 1}">\n${imageLayers(img, manualAlt(c, i))}${link}\n</amp-story-page>`;
  }).join("\n");
  return document({ title: manualTitle(c), description: manualDescription(c), slug, poster: manualPoster(c), jsonLd: manualJsonLd(c, slug, dates), preview: Boolean(options.preview) }, pages);
}

/* ------------------------------ NEWS ------------------------------ */

export const newsTitle = (c: NewsContent) => c.seoTitle || c.headline;
export const newsDescription = (c: NewsContent) => c.seoDescription || c.summary;
export const newsPoster = (c: NewsContent) => (c.cover ? posterFromImage(c.cover) : LOGO);
const day = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${iso}T00:00:00Z`));
const paragraphs = (text: string) => text.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).map((t) => `<p>${escapeHtml(t)}</p>`).join("");
const NEWS_DISCLAIMER = "For information only. Not investment advice.";

export function newsJsonLd(c: NewsContent, slug: string, dates: Dates, relatedIpo?: { name: string; slug: string } | null) {
  const url = storyUrl(slug);
  return {
    "@context": "https://schema.org", "@type": "NewsArticle", "@id": `${url}#article`,
    mainEntityOfPage: { "@type": "WebPage", "@id": url, url, name: newsTitle(c) },
    headline: newsTitle(c).slice(0, 110).trim(), description: newsDescription(c),
    image: [newsPoster(c)], datePublished: (dates.publishedAt ?? dates.updatedAt).toISOString(), dateModified: dates.updatedAt.toISOString(),
    inLanguage: "en-IN", author: { "@type": "Organization", name: `${PUBLISHER} News Desk`, url: `${SITE_URL}/` }, publisher, articleSection: c.category,
    isBasedOn: c.sourceUrl, citation: { "@type": "CreativeWork", name: c.sourceName, url: c.sourceUrl },
    ...(relatedIpo ? { about: { "@type": "Thing", name: `${relatedIpo.name} IPO`, url: `${SITE_URL}/ipo/${relatedIpo.slug}` } } : {}),
  };
}

/** Text-layer HTML of each News page ([id, html]): measured by the layout check exactly like IPO pages. */
export function newsPages(c: NewsContent, relatedIpo?: { name: string; slug: string } | null): [string, string][] {
  const related = marketNewsSlug(c.relatedNewsUrl) ? c.relatedNewsUrl! : null;
  const links = `<p class="note">Original source: <a href="${escapeHtml(c.sourceUrl)}">${escapeHtml(c.sourceName)}</a>${related ? ` · <a href="${escapeHtml(related)}">IPOWEB article</a>` : ""}${relatedIpo ? ` · <a href="${SITE_URL}/ipo/${escapeHtml(relatedIpo.slug)}">${escapeHtml(relatedIpo.name)} IPO</a>` : ""}</p>`;
  const k = (t: string) => `<p class="kicker k-news">${escapeHtml(t)}</p>`;
  const credit = `Source: ${c.sourceName}${c.publicationDate ? ` · ${day(c.publicationDate)}` : ""}`;
  return [
    ["cover", `${k(c.category)}<h1${titleClass(c.headline)}>${escapeHtml(c.headline)}</h1>${paragraphs(c.summary)}<p class="note">${escapeHtml(credit)}</p>`],
    ...c.slides.map((s, i): [string, string] => [`point-${i + 1}`, `${k(c.category)}<h2>${escapeHtml(s.heading)}</h2>${paragraphs(s.text)}`]),
    ["source", `${k("Source")}<h2>${escapeHtml(c.sourceName)}</h2><p>Reported by ${escapeHtml(c.sourceName)}${c.publicationDate ? ` on ${escapeHtml(day(c.publicationDate))}` : ""}. Read the original source for full details.</p>${links}<p class="note">${escapeHtml(NEWS_DISCLAIMER)} ${escapeHtml(PUBLISHER)} · ipoweb.in</p>`],
  ];
}

/**
 * Cover (cover image + headline), one page per key point (its own image or the brand background, dimmed
 * for contrast), and a source page whose link opens the related IPOWEB article or the original source.
 */
export function renderNewsStoryHtml(c: NewsContent, slug: string, dates: Dates, options: RenderOptions & { brandBackground: (n: number) => string; relatedIpo?: { name: string; slug: string } | null } ) {
  const texts = newsPages(c, options.relatedIpo);
  const related = marketNewsSlug(c.relatedNewsUrl) ? c.relatedNewsUrl! : null;
  const bg = (img: StoryImage | null, n: number, alt: string) => (img ? imageLayers(img, alt) : `<amp-story-grid-layer template="fill"><amp-img src="${escapeHtml(options.brandBackground(n))}" layout="fill" alt=""></amp-img></amp-story-grid-layer>`);
  const pages = texts.map(([id, html], i) => {
    const isCover = i === 0, isSource = i === texts.length - 1;
    const image = isCover ? c.cover : isSource ? null : c.slides[i - 1]?.image ?? null;
    const alt = image?.alt || (isCover ? c.headline : "");
    const link = isCover ? (related ? outlink(related, "Read the full news") : "")
      : isSource ? outlink(related ?? c.sourceUrl, related ? "Read on IPOWEB" : `Open ${c.sourceName}`.slice(0, 40)) : "";
    return `<amp-story-page id="${id}">
${bg(image, (i % 5) + 2, alt)}
<amp-story-grid-layer template="fill" class="${image ? "shade" : "dim"}"></amp-story-grid-layer>
${brandLayer}
<amp-story-grid-layer template="vertical" class="layer">${html}</amp-story-grid-layer>
${link}
</amp-story-page>`;
  }).join("\n");
  return document({ title: newsTitle(c), description: newsDescription(c), slug, poster: newsPoster(c), jsonLd: newsJsonLd(c, slug, dates, options.relatedIpo), preview: Boolean(options.preview) }, pages);
}
