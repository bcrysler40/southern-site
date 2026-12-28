#!/usr/bin/env python3
"""Build api/_kb.json, the chat assistant's knowledge, from the published pages in site/.

Run after tools/build_site.py:  python3 tools/build_chat_kb.py
The assistant only knows what these pages say, so the site's wording stays the source of truth.
"""
import os, re, json, html, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, "site")
OUT = os.path.join(ROOT, "api", "_kb.json")
DOMAIN = "https://southernhl.com"
SKIP = re.compile(r"^/(404|author|category|blog/?$|privacy-policy|cip-disclosure|wp-content|downloads|assets|anne)")
MAX = 1400

def text_of(fragment):
    # drop page furniture: rate banner, quote form, sidebar, reviews and call-to-action bands
    fragment = re.sub(r'<div class="block map-cta">.*?</div>', " ", fragment, flags=re.S)
    fragment = re.sub(r'<div class="quote-card".*?</aside>', " ", fragment, flags=re.S)
    fragment = re.sub(r'<aside.*?</aside>', " ", fragment, flags=re.S)
    fragment = re.sub(r'<section class="s (alt|tight)".*?</section>', " ", fragment, flags=re.S)
    fragment = re.sub(r'<p class="rate-note".*?</p>', " ", fragment, flags=re.S)
    s = re.sub(r"<(script|style|noscript)[^>]*>.*?</\1>", " ", fragment, flags=re.S | re.I)
    s = re.sub(r'<div class="crumbs">.*?</div>', " ", s, flags=re.S)
    s = re.sub(r"<form.*?</form>", " ", s, flags=re.S | re.I)
    s = re.sub(r'<div class="hs-form-frame".*?</div>', " ", s, flags=re.S)
    s = re.sub(r"<(h[1-4])[^>]*>", lambda m: "\n## ", s)
    s = re.sub(r"</h[1-4]>", "\n", s)
    s = re.sub(r"<li[^>]*>", "\n- ", s)
    s = re.sub(r"</(p|div|section|li|tr|ul|ol|table)>|<br\s*/?>", "\n", s)
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    s = re.sub(r"[ \t ]+", " ", s)
    s = re.sub(r"\n\s*\n+", "\n", s)
    return "\n".join(l.strip() for l in s.splitlines() if l.strip())

def chunks(text):
    parts, cur = [], ""
    for sec in re.split(r"\n(?=## )", text):
        if len(cur) + len(sec) > MAX and cur:
            parts.append(cur); cur = ""
        while len(sec) > MAX:
            cut = sec.rfind("\n", 0, MAX)
            cut = cut if cut > MAX // 2 else MAX
            parts.append((cur + "\n" + sec[:cut]).strip()); cur = ""; sec = sec[cut:]
        cur = (cur + "\n" + sec).strip()
    if cur: parts.append(cur)
    return parts

def main():
    docs = []
    for f in sorted(glob.glob(os.path.join(SITE, "**", "index.html"), recursive=True)):
        url = "/" + os.path.relpath(os.path.dirname(f), SITE).replace(os.sep, "/") + "/"
        url = "/" if url == "/./" else url
        if SKIP.match(url):
            continue
        t = open(f, encoding="utf-8").read()
        title = html.unescape(re.search(r"<title>(.*?)</title>", t, re.S).group(1)).split(" | ")[0].split(" - Southern Home Loans")[0].strip()
        m = re.search(r'<main id="main">(.*?)</main>', t, re.S)
        if not m:
            continue
        for i, c in enumerate(chunks(text_of(m.group(1)))):
            if len(c) > 80:
                docs.append({"url": DOMAIN + url, "title": title, "text": c})
    core = open(os.path.join(SITE, "llms.txt"), encoding="utf-8").read()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump({"core": core, "docs": docs}, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"chat knowledge: {len(docs)} passages from site/ -> api/_kb.json ({os.path.getsize(OUT)//1024} KB)")

if __name__ == "__main__":
    main()
