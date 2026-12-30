# IPOWEB Web Stories (AMP)

> **Publishing happens in Admin → Web Stories** (`/admin/web-stories`). Published stories live in MongoDB
> (`web_stories`), are served by `/web-stories/[slug]` and listed in `/web-stories/sitemap.xml`. The command-line
> tools below are for local previews, validation copies and the default brand backgrounds only; they can no
> longer publish into `public/`. The template (`story.mjs`) is shared by the admin and the CLI.

## Admin workflow (production)
1. **Create:** Admin → Web Stories → search an IPO → *Create story* (verified IPO data is copied; missing values stay blank).
2. **Edit:** the six slides (kicker, heading, text, CTA, background), SEO title/description and the verified figures → *Save draft* (never public).
3. **Preview:** *Preview* (noindex, admin-only, not stored).
4. **Publish:** runs input rules, the layout check on 5 phone sizes and the desktop panel, the font coverage check, poster generation, and the **official AMP validator**. Only a story that passes everything goes live (route, cards, launcher, sitemap). The first publish date is kept on later updates.
5. **Update:** edit → *Save draft* (the live story is unchanged) → *Publish changes*.
6. **Unpublish:** removes it from the public route, cards, launcher and sitemap at once. *Delete draft* works only on unpublished drafts. *Duplicate* creates a new draft.

Default slide backgrounds: `public/web-stories/_brand/{mainboard,sme}-{1..6}.webp` (`node scripts/web-stories/brand-assets.mjs`).

---

## Command-line tools (local only)


Builds one 6-page AMP Web Story per IPO update from a JSON file. The pages:

1. **Cover**
2. **Issue details**
3. **Key dates**
4. **GMP**, labelled unofficial
5. **Subscription**
6. **Allotment**, with the CTA and disclaimer

| File | Purpose |
|---|---|
| `ipo-story.schema.json` | Input format (JSON Schema 2020-12). Unknown values are `null`, never guessed. |
| `examples/example-ipo.json` | Fictional sample input ("Example Tech Limited"). For testing only; don't publish it. |
| `story.mjs` | Reusable template logic: validation, AMP HTML, slide and poster SVG, NewsArticle JSON-LD, `sitemap-stories.xml` update |
| `generate.mjs` | Command-line generator (encodes the images with `sharp`). Refuses input that fails validation, contains characters the fonts can't draw, or wouldn't fit a phone screen |
| `fonts.mjs` + `fonts/` | Bundled Noto Sans and Noto Sans Devanagari (SIL OFL 1.1). Images are rendered with these fonts only, so the output is the same on macOS and Linux |
| `layout-check.mjs` | Measures each page's text with the real fonts on phones from 360 to 430 px wide and the desktop panel |

## Usage

```bash
npm run stories:generate -- path/to/ipo.json            # writes into public/
npm run stories:generate -- path/to/ipo.json --out dist  # any other folder
npm run test:web-stories
./node_modules/.bin/amphtml-validator public/web-stories/<slug>/index.html   # official AMP validator (dev dependency)
```

Output for slug `abc-ltd`:

```
public/web-stories/abc-ltd/index.html        AMP story  → https://ipoweb.in/web-stories/abc-ltd
public/web-stories/abc-ltd/slide-1..6.webp   1080×1920 background art (text is HTML, not baked into images)
public/web-stories/abc-ltd/poster.jpg        960×1280 (3:4) poster / thumbnail
public/sitemap-stories.xml                   entry added or updated (lastmod = updated_at)
```

`next.config.ts` rewrites `/web-stories/<slug>` to the static `index.html`, so the canonical URL has no `/index.html`.

## Publishing workflow

1. Fill the JSON from **verified IPOWEB data** (same slug as `/ipo/<slug>`). Set unknown values to `null`.
   - GMP `as_of` is required: use the recorded date-time, or `YYYY-MM-DD` when only the date is known.
   - Subscription `as_of` may be `null` when no update time was recorded. No time is ever invented.
   - The fictional `examples/` story can't be written to `public/`; the generator refuses it.
2. Keep `published_at` once a story is live: set it to the first publish time and change only `updated_at`.
3. Run the generator, open `public/web-stories/<slug>/index.html` locally, and run the checklist below.
4. Commit the generated files and deploy as usual. A new Vercel deployment serves the new files.
5. `robots.txt` lists `/sitemap-stories.xml` automatically once `public/sitemap-stories.xml` exists at build time, and never before. After that first deployment, submit it in Search Console.

## Validation checklist

### AMP validity
- [ ] Run `./node_modules/.bin/amphtml-validator` on the generated `index.html` (or on the local URL). It must report **PASS** with 0 errors.
- [ ] Open the story with `#development=1` appended to its URL in Chrome. The console must say "AMP validation successful".
- [ ] Or paste the URL into the AMP Validator at https://validator.ampproject.org/.
  - A command-line check is possible with the `amphtml-validator` npm package, but that's a new dependency: approve it before installing.
- [ ] Google's AMP Test at https://search.google.com/test/amp shows "Valid AMP page".
- [ ] Already covered by `test:web-stories`:
  - the boilerplate, required scripts, canonical, viewport and `amp-story` attributes
  - no custom JavaScript and no inline styles
  - CSS under 75 KB
  - 6 pages, each with its link-out as the last child

### Google Search / Discover readiness
- [ ] **Poster:** portrait 3:4, at least 640×853 (this generator makes 960×1280). Publisher logo square, at least 96×96 (`/icon.jpg`, 512×512).
- [ ] **Title:** short and accurate; Google recommends under 70 characters. Long company names make it longer, so check the generated title.
- [ ] **Text:** in HTML, not in images (done). Keep each page brief; the GMP and final pages carry the required disclaimer.
- [ ] **Indexing:** canonical points to itself, `robots: index`, `max-image-preview:large`. The story is listed in `sitemap-stories.xml`, which is submitted.
- [ ] **Structured data:** the Rich Results Test (https://search.google.com/test/rich-results) detects `NewsArticle`, with dates matching the visible "Updated …" time.
- [ ] **Compliance:** GMP is labelled *Unofficial* on the GMP page, the poster and the description. The SEBI/market disclaimer and support email are on the final page.
- [ ] **Internal links:** every page links into IPOWEB:
  - the IPO page (cover and issue details)
  - `/upcoming-ipo`
  - `/ipo-gmp`
  - `/market-news`
  - `/ipo-allotment-status`
  - the homepage
- [ ] **Discoverability:** link stories from relevant IPOWEB pages. Stories that no page links to are discovered more slowly.
- [ ] Appearing in Search or Discover is never guaranteed, even when every item above passes.

### Cache and updates
- **Vercel (current hosting):** static files update with each deployment. The DNS for `ipoweb.in` points to Vercel, and there is no Cloudflare in front today.
- **Google AMP Cache:** valid stories may be served from `cdn.ampproject.org`, which refreshes on its own after the origin changes. For urgent changes, use the AMP Cache update-cache API (needs a signing key) or wait for the refresh.
- **If Cloudflare is added later:** after each regeneration, purge these exact URLs:
  - `/web-stories/<slug>` and `/web-stories/<slug>/index.html`
  - `slide-1…6.webp` and `poster.jpg`
  - `/sitemap-stories.xml`

  Don't cache HTML longer than the IPO data changes (subscription updates during bidding days).
