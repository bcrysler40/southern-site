# AGENTS.md

Guidance for agents working on [southernhl.com](https://southernhl.com).

## Project

Southern Home Loans, a division of Luminate Bank, is a mortgage lender based in Ocala, Florida. This repo is the public site: static HTML generated into `site/` and hosted on Vercel. It is no longer a WordPress site. `tools/wordpress-copy/` is old copy tooling, kept for reference only.

## Layout

| Path | Role |
| --- | --- |
| `content/pages.json` | Page copy, heroes, meta, and JSON-LD. Kinds: `home`, `page`, `loan`, `loans`, `area`, `post`, `blog`, `category`, `contact` |
| `content/seo.json` | Titles, descriptions, and FAQs layered on by the builder. These win over the same fields in `pages.json` |
| `content/loans.json` | Loan-program cards (title, link, description, image) |
| `src/styles.css` | Site CSS. Navy `#0C173D`, turquoise `#17C7C4`. Published as `/assets/styles.css` |
| `tools/build_site.py` | Generator: header, footer, layouts, schema, sitemap, `robots.txt` |
| `uploads/` | Source images. The build publishes only files the HTML references |
| `static/` | `llms.txt`, the IndexNow key file, and extra downloads. Copied into `site/` as-is |
| `site/` | Build output. Generated. Hand-edits are wiped on the next build |
| `vercel.json` | `outputDirectory` `site`, `trailingSlash` true, redirects, and the `/wp-content` rewrite |

The builder also writes `/author/brandon/` and `site/404.html`. Current build: 101 pages.

## Build

From the repo root. Verified with Python 3.12 and Pillow 13: 101 pages, 92 images, 0 missing.

```bash
pip install pillow && python3 tools/build_site.py
```

The script deletes `site/` and writes it again. Pages with no `modified` date get today's date as sitemap `lastmod`, so `site/sitemap.xml` changes on every rebuild. Commit `site/` when content, styles, or the generator changed. There is no separate test suite. A clean build with no `missing image` lines is the check. Run it before a PR that changes those files.

IndexNow, after a deploy and only for URLs that changed: `python3 tools/indexnow_ping.py --dry-run`, then `python3 tools/indexnow_ping.py`. Google does not use IndexNow; the sitemap covers Google.

## SEO integrity

- Keep every redirect in `vercel.json`, including hometown-heroes, old sitemap names, `/feed/`, `/apply-online/`, the hobby-farm URL, and blog pagination.
- Keep the rewrite `/wp-content/:path*` to the legacy host. The build only copies images current pages use; that rewrite is what still resolves older media URLs. Keep the long-cache headers on `/wp-content/(.*)` and `/assets/(.*)`.
- `noindex` belongs only on `site/404.html` (`<meta name="robots" content="noindex">`). The sitemap omits any page whose `robots` value contains `noindex`. Leave real pages indexable.
- JSON-LD must stay valid JSON in `<script type="application/ld+json">`. Blocks live in `pages.json`. `apply_seo()` parses them and adds Organization / FinancialService, Person, BlogPosting, breadcrumbs, and FAQPage nodes from `content/seo.json`. A block that fails to parse is emitted unchanged, so invalid JSON ships as broken schema.
- Edit `static/llms.txt`. The build copies it to `site/llms.txt`.
- `robots.txt` is generated. It allows all crawlers, including the AI bots named in `tools/build_site.py`, and points at `https://southernhl.com/sitemap.xml`.
- In `seo.json`, keep titles under ~60 characters and descriptions under ~155.
- Rebuild from source. Leave `site/` as the output of that command.

## Mortgage compliance and brand

- Legal name: **Southern Home Loans, a division of Luminate Bank**. Company NMLS #1281698. Brandon Crysler, Branch Manager and loan officer, NMLS #162096. Equal Housing Lender. Member FDIC. Office: 2050 E Silver Springs Blvd, Ocala, FL 34470. Phone: 352-622-1521.
- Licensed in all 50 states. Never write "except New York", "but New York", or any state exclusion. When you edit a page that still has the old exception, replace it with "licensed in all 50 states".
- Never mention Goldwater Bank or NMLS 452955 anywhere: pages, schema, `llms.txt`, image alt text, or redirects.
- Never invent mortgage rates, APRs, or loan-program terms. A rate or program claim has to come from a verified source already in this repo or supplied for the task. The only advertised rate in the generator is Builder Advantage (`BUILDER_RATE` / `BUILDER_APR` in `tools/build_site.py`). The APR and `BUILDER_NOTE` disclosure go everywhere that rate appears (Reg Z 1026.24(c)).
- Skip Reg Z trigger terms (a down-payment amount or percent, a payment amount, a number of payments, a finance charge) unless the full disclosure sits next to them. See the note at the top of `content/seo.json`.
- Educational copy is not a commitment to lend and not a rate quote. Keep the legal lines the generator already prints.

## Agent guardrails

- Run `pip install pillow && python3 tools/build_site.py` before a PR that changes content, styles, or the generator, and commit the new `site/`.
- Never hardcode secrets, API keys, or credentials. The HubSpot form, Elfsight widget, GA4, Google Ads, and Meta Pixel IDs already in `tools/build_site.py` are public site config. Do not add tokens.
- Keep each change tightly scoped. A docs-only edit does not need a rebuild.
- The apply link is `https://southernhl.co`. Change it only when the task says so.
