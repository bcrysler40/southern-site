# southernhl.com (Vercel)

The Southern Home Loans website, redesigned and hosted on Vercel. It no longer copies from WordPress.

- `content/pages.json` – the text, SEO tags and structured data for every page (taken from the WordPress site in Nov 2026)
- `content/loans.json` – loan program cards (title, link, description, image)
- `src/styles.css` – the look (navy #0C173D / turquoise #17C7C4)
- `tools/build_site.py` – builds every page into `site/` (header, footer, homepage and page layouts live here)
- `uploads/` – images from WordPress; only the ones used get published
- `site/` – the published website (generated – don't hand-edit)

Build: `pip install pillow && python3 tools/build_site.py`, then commit `site/`.

Forms use HubSpot (portal 242109586, form f7c9da26). `/get-a-quote/` is a native form with an optional SMS checkbox; it posts to `api/quote.js`, which forwards the lead to that HubSpot form and stores the SMS consent record in the private Blob store. HubSpot rejects API submissions while CAPTCHA is enabled on the form. Reviews use the Elfsight widget. Tracking: Google Ads AW-957845406 and Meta Pixel 1267196966680196.
Homes for Heroes content was removed. `tools/wordpress-copy/` holds the old WordPress copy scripts for reference.

## Website chat assistant (AI)
- `static/chat/widget.js` – the chat bubble on every page (added in `SCRIPTS` in `tools/build_site.py`).
- `api/chat.js` – answers questions using only the site's own pages (`api/_kb.json`, rebuilt by `tools/build_chat_kb.py`, which `build_site.py` runs at the end). Uses Vercel AI Gateway with the project's built-in OIDC token, so no API key is stored. Model: `CHAT_MODEL` env var, default `openai/gpt-4.1-mini` (works on the AI Gateway free tier; better models need paid gateway credit). It never quotes rates, APRs, payments or down payment figures (rules plus an output filter).
- `api/callback.js` + `api/callback-connect.js` – "Have Brandon call me": rings Brandon's cell, he presses 1 and is connected to the visitor. Off until `CALLBACK_ENABLED=true` and the Twilio settings listed in the file are added in Vercel. While off, visitors who want a call are sent to the site's HubSpot call-back form.
- `api/_alert.js` + `api/notify.js` – email alerts to Brandon (bc@southernhl.co) through Resend: one email the first time a visitor asks a financing question in a chat, and one when a visitor leaves a name and phone/email for a call back. Off until `RESEND_API_KEY` is added in Vercel (optional `ALERT_TO`, `ALERT_FROM`, `ALERT_DAILY_MAX`). Social Security and card numbers are removed from the emailed chat. To test the chat without emailing Brandon, add `#anne-test` to the page address before opening the chat.
