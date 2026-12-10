#!/usr/bin/env python3
"""Notify IndexNow-enabled search engines (Bing, Yandex, Seznam, Naver...) that URLs changed.

The key file must already be LIVE at https://southernhl.com/<key>.txt before pinging
(it is built from static/<key>.txt). Google does not use IndexNow; use Search Console + sitemap for Google.

Usage:
  python3 tools/indexnow_ping.py --dry-run                 # show what would be sent (default source: live sitemap)
  python3 tools/indexnow_ping.py                           # ping every URL in https://southernhl.com/sitemap.xml
  python3 tools/indexnow_ping.py --sitemap site/sitemap.xml
  python3 tools/indexnow_ping.py --urls https://southernhl.com/blog/x/ https://southernhl.com/y/
  python3 tools/indexnow_ping.py --urls-file changed.txt   # one URL per line
Limits: IndexNow accepts up to 10,000 URLs per request; this script batches at 10,000.
"""
import argparse, glob, json, os, re, sys, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOST = "southernhl.com"
DOMAIN = "https://" + HOST
ENDPOINT = "https://api.indexnow.org/indexnow"

def find_key():
    """The key is the name of the single 32-hex .txt file in static/ whose content equals its name."""
    for f in glob.glob(os.path.join(ROOT, "static", "*.txt")):
        name = os.path.basename(f)[:-4]
        if re.fullmatch(r"[0-9a-f]{32}", name) and open(f).read().strip() == name:
            return name
    sys.exit("No IndexNow key file found in static/ (expected static/<32-hex>.txt containing the same key).")

def read(src):
    if src.startswith("http"):
        return urllib.request.urlopen(urllib.request.Request(src, headers={"User-Agent": "indexnow-ping"}), timeout=30).read().decode()
    return open(src, encoding="utf-8").read()

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--sitemap", default=DOMAIN + "/sitemap.xml", help="sitemap URL or local path")
    ap.add_argument("--urls", nargs="*", help="explicit URLs (overrides sitemap)")
    ap.add_argument("--urls-file", help="file with one URL per line (overrides sitemap)")
    ap.add_argument("--dry-run", action="store_true", help="print the request instead of sending it")
    ap.add_argument("--skip-key-check", action="store_true", help="do not verify the key file is live first")
    a = ap.parse_args()

    key = find_key()
    if a.urls: urls = a.urls
    elif a.urls_file: urls = [l.strip() for l in open(a.urls_file) if l.strip()]
    else: urls = re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", read(a.sitemap))
    urls = sorted({u for u in urls if u.startswith(DOMAIN + "/") or u == DOMAIN})
    bad = [u for u in urls if not u.startswith(DOMAIN)]
    if not urls or bad: sys.exit("No valid southernhl.com URLs to send.")

    key_url = f"{DOMAIN}/{key}.txt"
    if not a.skip_key_check and not a.dry_run:
        try:
            live = read(key_url).strip()
        except Exception as e:
            sys.exit(f"Key file not reachable at {key_url} ({e}). Deploy first, then ping.")
        if live != key: sys.exit(f"Key file at {key_url} does not match the key; refusing to ping.")

    for i in range(0, len(urls), 10000):
        batch = urls[i:i + 10000]
        body = {"host": HOST, "key": key, "keyLocation": key_url, "urlList": batch}
        if a.dry_run:
            print(f"[dry-run] POST {ENDPOINT} host={HOST} key={key} keyLocation={key_url} urls={len(batch)}")
            print("\n".join("  " + u for u in batch[:5]) + ("\n  ..." if len(batch) > 5 else ""))
            continue
        req = urllib.request.Request(ENDPOINT, data=json.dumps(body).encode(), method="POST",
                                     headers={"Content-Type": "application/json; charset=utf-8"})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                print(f"{r.status} {r.reason}: submitted {len(batch)} URLs")   # 200 = OK, 202 = accepted (key validation pending)
        except urllib.error.HTTPError as e:
            sys.exit(f"IndexNow returned {e.code} {e.reason}: {e.read().decode()[:300]}   (403 = key not found/invalid, 422 = URLs don't match host, 429 = too many requests)")

if __name__ == "__main__":
    main()
