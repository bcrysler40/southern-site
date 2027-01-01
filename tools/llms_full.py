"""Write site/llms-full.txt: the full text of the site's key pages as plain Markdown, for AI assistants.

It reads the pages build_site.py already built, so the text (and any APR or program disclosure the page
shows) matches the live page word for word. Forms, promos and widgets are left out.
Called at the end of build_site.build(); can also be run on its own after a build.
"""
import os, re, html, datetime
from html.parser import HTMLParser

DOMAIN = "https://southernhl.com"
SKIP_TAGS = {"script", "style", "svg", "form", "iframe", "noscript", "button", "img", "video", "picture"}
SKIP_CLASSES = {"quote-card", "author", "hs-form-frame", "map-cta", "guide-dl", "elfsight", "btns", "post-legal"}
VOID = {"br", "img", "hr", "input", "meta", "link", "source", "wbr", "area", "col", "embed", "param", "track"}

# Order matters: AI tools read top-down, so the core programs come first.
SECTIONS = [
    ("Loan programs", ["/loans/", "/loans/fha-loans/", "/loans/va-loans/", "/loans/usda-loans/", "/loans/30-year-fixed-mortgage/",
                       "/loans/15-year-fixed-mortgage/", "/loans/adjustable-rate-mortgage/", "/loans/jumbo-loans/",
                       "/loans/construction-loans/", "/loans/lot-and-land-loans/", "/loans/203k-loans/",
                       "/loans/manufactured-home-financing/", "/loans/hobby-farm-loans/", "/loans/reverse-mortgage/",
                       "/loans/refinance/", "/portfolio-products/", "/dscr-loan-florida/", "/loans/hard-money-loans/", "/loans/hard-money-loans/miami/", "/loans/hard-money-loans/orlando/", "/loans/hard-money-loans/tampa/",
                       "/loans/attorney-mortgage-loans/", "/loans/pilot-mortgage-loans/", "/loans/builder-advantage-program/"]),
    ("Down payment help", ["/loans/down-payment-assistance/", "/loans/ship/", "/marion-county-down-payment-assistance/", "/florida-down-payment-assistance-by-county/",
                           "/first-time-home-buyer-florida/"]),
    ("Service areas", ["/service-areas/ocala/", "/moving-to-marion-county-fl/", "/service-areas/gainesville/",
                       "/service-areas/crystal-river/", "/service-areas/inverness/", "/service-areas/hernando/",
                       "/service-areas/spring-hill/", "/service-areas/levy-county/", "/service-areas/orlando/",
                       "/service-areas/jacksonville/", "/service-areas/st-augustine/",
                       "/service-areas/mortgages-and-fha-loans-in-florida/"]),
    ("Guides", ["/mortgage-process/", "/purchase-process/", "/how-to-get-an-fha-loan-in-florida/",
                "/what-are-the-different-types-of-mortgages/", "/home-loans-for-first-responders/", "/builders/", "/builders-lender-or-your-own/"]),
    ("Company", ["/about/", "/luminate-bank-florida/", "/licensing/"]),
]


class _Extract(HTMLParser):
    """Collect Markdown from the page's main content block (class "prose content")."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth = 0          # depth inside the content block (0 = outside)
        self.skip = 0           # depth inside a skipped subtree
        self.out, self.buf, self.href, self.list_depth = [], [], None, 0

    def _flush(self, prefix=""):
        t = re.sub(r"\s+", " ", "".join(self.buf)).strip()
        self.buf = []
        if t:
            self.out.append(prefix + t)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = set((a.get("class") or "").split())
        if not self.depth:
            if {"prose", "content"} <= cls:
                self.depth = 1
            return
        if tag not in VOID:
            self.depth += 1
        if self.skip:
            if tag not in VOID: self.skip += 1
            return
        if tag in SKIP_TAGS or cls & SKIP_CLASSES:
            if tag not in VOID: self.skip = 1
            return
        if tag in ("h2", "h3", "h4", "p", "li", "summary", "tr", "blockquote"):
            self._flush(self._pending_prefix() if self.buf else "")
        if tag in ("ul", "ol"):
            self.list_depth += 1
        elif tag in ("br", "span"):
            self.buf.append(" ")
        elif tag == "a":
            h = a.get("href") or ""
            if h.startswith("/"): h = DOMAIN + h
            self.href = h if h.startswith("http") else None
            if self.href: self.buf.append("[")
        elif tag in ("td", "th"):
            self.buf.append("| ")
        self._tag = tag

    def _pending_prefix(self):
        return ""

    def handle_endtag(self, tag):
        if not self.depth:
            return
        if tag not in VOID:
            self.depth -= 1
        if self.skip:
            if tag not in VOID: self.skip -= 1
            return
        if self.depth == 0:
            self._flush(); return
        if tag == "a" and self.href:
            self.buf.append(f"]({self.href})"); self.href = None
        elif tag in ("h2", "summary"):
            self._flush("## " if tag == "h2" else "### ")
        elif tag in ("h3", "h4"):
            self._flush("### ")
        elif tag == "li":
            self._flush("  " * max(self.list_depth - 1, 0) + "- ")
        elif tag in ("p", "tr", "blockquote", "div", "details", "table"):
            self._flush()
        elif tag in ("span", "td", "th"):
            self.buf.append(" ")
        elif tag in ("ul", "ol"):
            self._flush(); self.list_depth = max(self.list_depth - 1, 0)

    def handle_data(self, data):
        if self.depth and not self.skip:
            self.buf.append(data)


def page_markdown(site_dir, url):
    path = os.path.join(site_dir, url.strip("/"), "index.html")
    if not os.path.exists(path):
        return None
    s = open(path, encoding="utf-8").read()
    title = html.unescape(re.search(r"<title>(.*?)</title>", s, re.S).group(1)).strip()
    m = re.search(r'<meta name="description" content="([^"]*)"', s)
    desc = html.unescape(m.group(1)) if m else ""
    h1 = re.search(r"<h1[^>]*>(.*?)</h1>", s, re.S)
    h1 = html.unescape(re.sub(r"<[^>]+>", "", h1.group(1))).strip() if h1 else title
    lead = re.search(r'<p class="lead">(.*?)</p>', s, re.S)
    lead = html.unescape(re.sub(r"<[^>]+>", "", lead.group(1))).strip() if lead else ""
    ex = _Extract(); ex.feed(s); ex.close()
    body = "\n\n".join(("| " + x.strip(" |") + " |") if x.startswith("|") else x for x in ex.out)
    body = re.sub(r"\[\s*\]\([^)]*\)", "", body)              # empty links (icons)
    body = re.sub(r"\[\s*([^\]]*?)\s*\]\(", r"[\1](", body)
    if not body.strip():
        return None
    head = [f"# {h1}", f"URL: {DOMAIN}{url}"]
    if desc: head.append(f"Summary: {desc}")
    if lead and lead not in body: head.append(lead)
    return "\n".join(head) + "\n\n" + body.strip()


def write_llms_full(site_dir, legal_name, nmls_company, nmls_lo, phone, address, apply_url):
    today = datetime.date.today().isoformat()
    parts = [f"# {legal_name}: full site text for AI assistants",
             "",
             f"> {legal_name} (NMLS #{nmls_company}) is a mortgage lender at {address}. Branch Manager Brandon Crysler "
             f"(NMLS #{nmls_lo}) serves homebuyers and homeowners across Florida and funds loans nationwide. Phone {phone}. "
             f"Pre-approval: {apply_url}. Equal Housing Lender. Member FDIC (through Luminate Bank).",
             "",
             "This file holds the main text of the key pages on https://southernhl.com, so assistants can answer and cite "
             "from the source. A shorter index is at https://southernhl.com/llms.txt. Loan approval, rates and terms depend "
             "on credit, income, property and underwriting; nothing here is a commitment to lend or a rate quote. "
             "Please cite the page URL listed under each heading.",
             f"Generated: {today}", ""]
    n = 0
    for section, urls in SECTIONS:
        parts += ["", f"=== {section} ===", ""]
        for u in urls:
            md = page_markdown(site_dir, u)
            if md:
                parts += [md, "", "---", ""]; n += 1
    txt = "\n".join(parts).rstrip() + "\n"
    open(os.path.join(site_dir, "llms-full.txt"), "w", encoding="utf-8").write(txt)
    print(f"  wrote llms-full.txt ({n} pages, {len(txt)//1024} KB)")


if __name__ == "__main__":
    import sys
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    write_llms_full(os.path.join(root, "site"), "Southern Home Loans, a division of Luminate Bank", "1281698", "162096",
                    "352-622-1521", "2050 E Silver Springs Blvd, Ocala, FL 34470", "https://southernhl.co")
