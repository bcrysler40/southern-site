#!/usr/bin/env python3
"""Build the redesigned southernhl.com into ./site from content/*.json and src/.

Run:  python3 tools/build_site.py
Edit page text in content/pages.json (or ask Claude), the look in src/styles.css,
and the shared pieces (header, footer, homepage) in this file.
"""
import os, re, json, html, shutil, hashlib, glob, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "site")
UPLOADS_SRC = os.path.join(ROOT, "uploads")          # wp-content/uploads kept from WordPress
DOMAIN = "https://southernhl.com"

PHONE, PHONE_TEL = "352-622-1521", "+13526221521"
EMAIL = "bc@southernhl.co"
ADDRESS = ("2050 E Silver Springs Blvd", "Ocala, FL 34470")
APPLY = "https://southernhl.co"
NMLS = "162096"
HS_PORTAL, HS_FORM, HS_REGION = "242109586", "f7c9da26-9530-4f31-92b1-4db11e576281", "na2"
ELFSIGHT = "elfsight-app-f2051ee6-0c7b-461c-9366-2b071b010398"
# Google Business Profile (Southern Home Loans | Luminate Bank, 2050 E Silver Springs Blvd)
GOOGLE_PLACE_ID = "ChIJ9_Vzv7Qs5ogRE5TljgYHvHw"
GOOGLE_REVIEWS = f"https://search.google.com/local/reviews?placeid={GOOGLE_PLACE_ID}"
GOOGLE_MAPS = f"https://www.google.com/maps/place/?q=place_id:{GOOGLE_PLACE_ID}"
GOOGLE_WRITE_REVIEW = f"https://search.google.com/local/writereview?placeid={GOOGLE_PLACE_ID}"
# Builder Advantage advertised rate - the APR must appear wherever the rate does (Reg Z 1026.24(c))
BUILDER_RATE, BUILDER_APR = "4.99%", "5.838%"
MAP_URL = "https://builderratespecial.com/"
MAP_PAGES = {"/loans/builder-advantage-program/", "/builders/", "/service-areas/ocala/", "/service-areas/crystal-river/",
             "/service-areas/inverness/", "/loans/fha-loans/", "/loans/va-loans/", "/moving-to-marion-county-fl/"}

def map_callout():
    return (f'<div class="block map-cta"><span class="eyebrow">Builder Rate Special</span><h3>See every 4.99% home on the map</h3>'
            f'<p>Browse move-in ready new homes in Ocala, Marion County and Citrus County that qualify for the {BUILDER_RATE} builder rate '
            f'({BUILDER_APR} APR)*, with an estimated payment for each home.</p>'
            f'<a class="btn btn-teal" href="{MAP_URL}" target="_blank" rel="noopener">Browse eligible homes</a>'
            f'<p class="rate-note" style="color:#d6dcef;margin:14px 0 0">{BUILDER_NOTE}</p></div>')

BUILDER_NOTE = (f"*Builder Advantage: {BUILDER_RATE} interest rate, {BUILDER_APR} Annual Percentage Rate (APR), "
    "on a fixed-rate FHA purchase loan available only through a builder forward commitment on select new homes, "
    "for qualified buyers who close within the commitment period. Rates, terms and availability are subject to change "
    "without notice. Not all applicants will qualify. "
    '<a href="/loans/builder-advantage-program/">See program terms and a payment example</a>.')
META_PIXEL, GOOGLE_ADS = "1267196966680196", "AW-957845406"
GA4 = "G-57QE4PHWQ2"   # GA4 property 322236734 "Southern Home Loans - GA4" (the stream that collected the site's traffic through Oct 2026)
YOUTUBE = "https://www.youtube.com/@SouthernHL"   # channel "Southern Home Loans, a Division of Luminate Bank"
SOCIAL = [("Facebook", "https://www.facebook.com/TeamSHL"), ("Instagram", "https://www.instagram.com/southernhl/"),
          ("LinkedIn", "https://www.linkedin.com/in/bcrysler/"), ("YouTube", YOUTUBE)]
LOGO = "/wp-content/uploads/2025/07/LOGO-SHL.png"
BRANDON = "/wp-content/uploads/2023/05/Brandon.jpg"
HERO = "/wp-content/uploads/2022/05/Homepage-Hero.jpg"
LUMINATE_NMLS = "1281698"
LEGAL_NAME = "Southern Home Loans, a division of Luminate Bank"
LINKEDIN_COMPANY = "https://www.linkedin.com/company/southern-home-team-luminate-home-loans/"
PERSON_ID = DOMAIN + "/author/brandon/"
ORG_ID = DOMAIN + "/#organization"
ORG_DESC = (f"{LEGAL_NAME} (NMLS #{LUMINATE_NMLS}), is a nationwide mortgage lender based in Ocala, Florida. It serves homebuyers and homeowners "
            "in Ocala, Marion County and all of Florida, and lends in 50 states and D.C., with FHA, VA, USDA, conventional, construction-to-permanent, land, reverse mortgage "
            "and down payment assistance loans. Equal Housing Lender.")
PERSON_DESC = (f"Brandon Crysler (NMLS #162096) is Branch Manager and a loan officer at {LEGAL_NAME} (NMLS #{LUMINATE_NMLS}) in Ocala, Florida.")
PERSON_PAGES = {"/", "/about/", "/author/brandon/"}   # pages that carry a full Person node for Brandon

PAGES = json.load(open(os.path.join(ROOT, "content", "pages.json")))
# Author archive for Brandon (the URL every post's Person schema points to; restored after the WordPress move)
AUTHOR_TITLE = "Brandon Crysler, Branch Manager in Ocala"
PAGES.append({"url": "/author/brandon/", "kind": "author", "title": AUTHOR_TITLE,
    "description": "Brandon Crysler (NMLS #162096) is Branch Manager and a loan officer at Southern Home Loans, a division of Luminate Bank, in Ocala, FL. Read his articles.",
    "h1": "Brandon Crysler", "hero": {}, "sections": [], "meta": [], "image": BRANDON,
    "jsonld": [json.dumps({"@context": "https://schema.org", "@graph": [
        {"@type": "ProfilePage", "@id": DOMAIN + "/author/brandon/#webpage", "url": DOMAIN + "/author/brandon/", "name": AUTHOR_TITLE,
         "inLanguage": "en-US", "isPartOf": {"@id": DOMAIN + "/#website"}, "mainEntity": {"@id": DOMAIN + "/author/brandon/"}},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": DOMAIN + "/"},
            {"@type": "ListItem", "position": 2, "name": "Blog", "item": DOMAIN + "/blog/"},
            {"@type": "ListItem", "position": 3, "name": "Brandon Crysler", "item": DOMAIN + "/author/brandon/"}]}]},
        separators=(",", ":"))]})
PAGES.append(__import__("dpa_finder").page(DOMAIN))   # Florida down payment assistance by county finder (tools/dpa_finder.py)
PAGES.append({
    "url": "/get-a-quote/",
    "kind": "quote",
    "title": "Get Your Free Rate Quote | Southern Home Loans",
    "description": "Request a free mortgage rate quote from Brandon Crysler at Southern Home Loans in Ocala, FL. Optional text-message consent is not required to submit.",
    "canonical": DOMAIN + "/get-a-quote/",
    "robots": "follow, index, max-snippet:-1, max-video-preview:-1, max-image-preview:large",
    "h1": "Get Your Free Rate Quote",
    "hero": {"h1": "Get Your Free Rate Quote", "eyebrow": "Free quote", "lead": "Tell us a little about your plans and a loan officer will reach out with options. No obligation.", "image": "", "buttons": []},
    "modified": "2027-01-01",
    "jsonld": [json.dumps({"@context": "https://schema.org", "@graph": [
        {"@type": "WebPage", "@id": DOMAIN + "/get-a-quote/#webpage", "url": DOMAIN + "/get-a-quote/",
         "name": "Get Your Free Rate Quote", "description": "Request a free mortgage rate quote from Southern Home Loans.",
         "isPartOf": {"@id": DOMAIN + "/#website"}, "inLanguage": "en-US"}]}, separators=(",", ":"))],
})
LOANS = json.load(open(os.path.join(ROOT, "content", "loans.json")))
BY_URL = {p["url"]: p for p in PAGES}
SEO = json.load(open(os.path.join(ROOT, "content", "seo.json")))
REVIEWS = json.load(open(os.path.join(ROOT, "content", "reviews.json")))   # real Google reviews, text exactly as written
AREAS = [("Ocala", "/service-areas/ocala/"), ("Gainesville", "/service-areas/gainesville/"), ("Crystal River", "/service-areas/crystal-river/"),
         ("Inverness", "/service-areas/inverness/"), ("Spring Hill", "/service-areas/spring-hill/"), ("Hernando", "/service-areas/hernando/"),
         ("Levy County", "/service-areas/levy-county/"), ("Orlando", "/service-areas/orlando/"),
         ("Jacksonville", "/service-areas/jacksonville/"), ("St. Augustine", "/service-areas/st-augustine/"), ("All of Florida", "/service-areas/mortgages-and-fha-loans-in-florida/")]

def _meta_set(meta, key, value):
    """Replace the content of an og:/twitter: tag (Yoast/RankMath output) or add it."""
    pat = re.compile(r'<meta content="[^"]*" (?:property|name)="' + re.escape(key) + '"/>')
    tag_attr = "property" if key.startswith(("og:", "article:")) else "name"
    new = f'<meta content="{esc(value)}" {tag_attr}="{key}"/>'
    for i, m in enumerate(meta):
        if pat.fullmatch(m.strip()):
            meta[i] = new; return
    meta.append(new)

POSTAL = {"@type": "PostalAddress", "streetAddress": ADDRESS[0], "addressLocality": "Ocala", "addressRegion": "FL",
          "postalCode": "34470", "addressCountry": "US"}

def org_fields():
    return {"alternateName": [LEGAL_NAME, "Southern Home Loans | Luminate Bank"], "description": ORG_DESC,
            "identifier": {"@type": "PropertyValue", "propertyID": "NMLS", "value": LUMINATE_NMLS},
            "parentOrganization": {"@type": "Organization", "name": "Luminate Bank", "url": "https://www.luminate.bank/"},
            "telephone": "+1-" + PHONE, "openingHours": ["Mo-Fr 08:30-17:30"], "hasMap": GOOGLE_MAPS,
            "areaServed": [{"@type": "City", "name": "Ocala, Florida"}, {"@type": "AdministrativeArea", "name": "Marion County, Florida"},
                           {"@type": "State", "name": "Florida"}, {"@type": "Country", "name": "United States"}],
            "knowsAbout": ["FHA loans", "VA loans", "USDA loans", "Conventional mortgages", "Construction-to-permanent loans",
                           "Lot and land loans", "Reverse mortgages", "Mortgage refinance", "FHA Streamline refinance", "VA IRRRL",
                           "Florida Hometown Heroes", "Luminate Path", "Marion County SHIP", "Down payment assistance",
                           "DSCR loans", "Hard money loans", "Private money loans"],
            "employee": {"@id": PERSON_ID},
            "sameAs": [u for _, u in SOCIAL] + [LINKEDIN_COMPANY, "https://twitter.com/SouthernHL", GOOGLE_MAPS]}

def person_fields():
    return {"name": "Brandon Crysler", "jobTitle": "Branch Manager and Loan Officer", "description": PERSON_DESC,
            "url": PERSON_ID, "image": DOMAIN + BRANDON, "telephone": "+1-" + PHONE, "email": EMAIL,
            "identifier": {"@type": "PropertyValue", "propertyID": "NMLS", "value": NMLS},
            "worksFor": {"@id": ORG_ID}, "sameAs": ["https://www.linkedin.com/in/bcrysler/"]}


def post_crumbs(p):
    """Home > Blog > Category > Post trail used for BreadcrumbList on every blog post."""
    url = DOMAIN + p["url"]
    cat_url = next((u for u, n in CATS.items() if n == p.get("category")), None)
    trail = [("Home", DOMAIN + "/"), ("Blog", DOMAIN + "/blog/")]
    if cat_url: trail.append((p.get("category"), DOMAIN + cat_url))
    trail.append((p.get("h1") or p.get("title"), url))
    return {"@type": "BreadcrumbList", "@id": url + "#breadcrumb", "itemListElement": [
        {"@type": "ListItem", "position": i, "name": html.unescape(n), "item": u} for i, (n, u) in enumerate(trail, 1)]}

def post_author_node():
    return {"@type": "Person", "@id": PERSON_ID, "name": "Brandon Crysler", "url": PERSON_ID,
            "jobTitle": "Branch Manager and Loan Officer",
            "identifier": {"@type": "PropertyValue", "propertyID": "NMLS", "value": NMLS},
            "worksFor": {"@id": ORG_ID}}

def post_publisher_node():
    return {"@type": "Organization", "@id": ORG_ID, "name": LEGAL_NAME, "url": DOMAIN,
            "logo": {"@type": "ImageObject", "url": DOMAIN + "/wp-content/uploads/2023/11/SHL-Square.png"}}

def normalize_blogposting(n, p):
    """Every post gets the same author (Person, NMLS 162096), publisher (Organization), dates and mainEntityOfPage."""
    url = DOMAIN + p["url"]
    old_author = n.get("author") if isinstance(n.get("author"), dict) else {}
    author = post_author_node()
    if old_author.get("knowsAbout"): author["knowsAbout"] = old_author["knowsAbout"]
    n["@id"] = n.get("@id") or url + "#article"
    n["author"] = author
    n["publisher"] = post_publisher_node()
    n["mainEntityOfPage"] = {"@type": "WebPage", "@id": url + "#webpage"}
    n["inLanguage"] = "en-US"
    if p.get("category"): n["articleSection"] = p["category"]
    n["datePublished"] = n.get("datePublished") or p.get("date")
    n["dateModified"] = n.get("dateModified") or p.get("modified") or n["datePublished"]
    if n.get("description"): n["description"] = html.unescape(n["description"])
    elif p.get("description"): n["description"] = p["description"]
    if not n.get("image") and p.get("image"): n["image"] = DOMAIN + p["image"]
    n["wordCount"] = len(html.unescape(re.sub(r"<[^>]+>", " ", p.get("body", ""))).split())

# ---------------------------------------------------------------- program / area schema (AI citations)
# Loan and service-area pages that came over from WordPress without their own WebPage, BreadcrumbList and
# Service nodes get them here, so search engines and AI assistants can tell what each page offers, who offers it
# and where. These nodes carry no rates, payments or down payment figures (Reg Z).
PROGRAM_NAMES = {"/loans/15-year-fixed-mortgage/": "15-Year Fixed-Rate Mortgage", "/loans/30-year-fixed-mortgage/": "30-Year Fixed-Rate Mortgage",
                 "/loans/203k-loans/": "FHA 203(k) Renovation Loan", "/loans/adjustable-rate-mortgage/": "Adjustable-Rate Mortgage (ARM)",
                 "/loans/construction-loans/": "Construction-to-Permanent Loan", "/loans/fha-loans/": "FHA Loan", "/loans/va-loans/": "VA Loan",
                 "/loans/usda-loans/": "USDA Rural Development Loan", "/loans/jumbo-loans/": "Jumbo Loan", "/loans/lot-and-land-loans/": "Lot and Land Loan",
                 "/loans/manufactured-home-financing/": "Manufactured Home Financing", "/loans/reverse-mortgage/": "Reverse Mortgage",
                 "/loans/refinance/": "Mortgage Refinance", "/portfolio-products/": "Portfolio Loans",
                 "/loans/ship/": "Marion County SHIP Purchase Assistance", "/loans/builder-advantage-program/": "Builder Advantage Forward Commitment Program"}
NOT_A_LOAN = {"/loans/ship/", "/loans/down-payment-assistance/", "/loans/builder-advantage-program/"}   # programs, not mortgage products
AREA_SERVED = {"/service-areas/crystal-river/": ("City", "Crystal River, Florida"), "/service-areas/gainesville/": ("City", "Gainesville, Florida"),
               "/service-areas/hernando/": ("City", "Hernando, Florida"), "/service-areas/inverness/": ("City", "Inverness, Florida"),
               "/service-areas/levy-county/": ("AdministrativeArea", "Levy County, Florida"), "/service-areas/ocala/": ("City", "Ocala, Florida"),
               "/service-areas/mortgages-and-fha-loans-in-florida/": ("State", "Florida"), "/service-areas/spring-hill/": ("City", "Spring Hill, Florida"),
               "/service-areas/orlando/": ("City", "Orlando, Florida"), "/service-areas/jacksonville/": ("City", "Jacksonville, Florida"),
               "/service-areas/st-augustine/": ("City", "St. Augustine, Florida")}
FL_US = [{"@type": "State", "name": "Florida"}, {"@type": "Country", "name": "United States"}]

def _types_in(lds):
    ts = set()
    for j in lds:
        try: d = json.loads(j)
        except ValueError: continue
        for n in d.get("@graph", [d]):
            t = n.get("@type")
            ts |= set(t if isinstance(t, list) else [t])
    return ts

def program_nodes(p, lds):
    kind, path = p.get("kind"), p["url"]
    if kind not in ("loan", "area"):
        return []
    url = DOMAIN + path
    have = _types_in(lds)
    desc = p.get("description", "")
    if re.search(r"\d\s?%|\$\s?\d", desc):        # never copy a rate, payment or down payment figure into schema
        desc = (p.get("hero") or {}).get("lead", "")
    nodes = []
    if kind == "loan":
        name = PROGRAM_NAMES.get(path) or (p.get("hero") or {}).get("eyebrow") or p.get("h1", "")
        crumbs = [("Home", DOMAIN + "/"), ("Loan options", DOMAIN + "/loans/"), (name, url)]
        if not have & {"Service", "LoanOrCredit", "MortgageLoan"}:
            area = [{"@type": "AdministrativeArea", "name": "Marion County, Florida"}] if path == "/loans/ship/" else FL_US
            svc = {"@type": "Service" if path in NOT_A_LOAN else "MortgageLoan", "@id": url + "#service", "name": name,
                   "description": desc, "url": url, "provider": {"@id": ORG_ID}, "areaServed": area,
                   "category": "Home loans", "availableChannel": {"@type": "ServiceChannel", "serviceUrl": APPLY,
                   "servicePhone": {"@type": "ContactPoint", "telephone": "+1-" + PHONE, "contactType": "sales"}}}
            if svc["@type"] == "MortgageLoan": svc["loanType"] = name
            else: svc["serviceType"] = name
            nodes.append(svc)
    else:
        t, place = AREA_SERVED.get(path, ("State", "Florida"))
        crumbs = [("Home", DOMAIN + "/"), (place.replace(", Florida", ", FL") + " home loans", url)]
        if "Service" not in have:
            nodes.append({"@type": "Service", "@id": url + "#service", "name": "Mortgage loans in " + place,
                          "serviceType": "Mortgage lending", "description": desc, "url": url, "provider": {"@id": ORG_ID},
                          "areaServed": {"@type": t, "name": place}})
    if "WebSite" not in have:
        nodes.append({"@type": "WebSite", "@id": DOMAIN + "/#website", "url": DOMAIN + "/", "name": "Southern Home Loans",
                      "publisher": {"@id": ORG_ID}, "inLanguage": "en-US"})
    if not have & {"WebPage", "Article"}:
        wp = {"@type": "WebPage", "@id": url + "#webpage", "url": url, "name": p.get("title", ""), "description": desc,
              "isPartOf": {"@id": DOMAIN + "/#website"}, "publisher": {"@id": ORG_ID}, "inLanguage": "en-US"}
        if any(n["@type"] in ("Service", "MortgageLoan") for n in nodes): wp["about"] = {"@id": url + "#service"}
        if "BreadcrumbList" not in have: wp["breadcrumb"] = {"@id": url + "#breadcrumb"}
        if p.get("image"): wp["primaryImageOfPage"] = {"@type": "ImageObject", "url": DOMAIN + p["image"]}
        if p.get("modified"): wp["dateModified"] = p["modified"]
        nodes.append(wp)
    if "BreadcrumbList" not in have:
        nodes.append({"@type": "BreadcrumbList", "@id": url + "#breadcrumb", "itemListElement": [
            {"@type": "ListItem", "position": i, "name": html.unescape(n), "item": u} for i, (n, u) in enumerate(crumbs, 1)]})
    return nodes

def apply_seo(p):
    """Layer content/seo.json (titles, descriptions, FAQs) and schema fixes onto a page."""
    o = SEO["pages"].get(p["url"], {})
    if o.get("title"): p["title"] = o["title"]
    if o.get("description"): p["description"] = o["description"]
    if o.get("modified"): p["modified"] = o["modified"]   # date a page was last refreshed (YYYY-MM-DD)
    meta = [m for m in p.get("meta", []) if not re.search(r'name="twitter:(label|data)\d"', m)]   # "Written by cody" leftovers
    meta = [re.sub(r'content="@https://twitter.com/SouthernHL"', 'content="@SouthernHL"', m) for m in meta]
    url = p.get("canonical") or DOMAIN + p["url"]
    for k, v in (("og:title", p.get("title")), ("twitter:title", p.get("title")), ("og:description", p.get("description")),
                 ("twitter:description", p.get("description")), ("og:url", url)):
        if v: _meta_set(meta, k, v)
    if o.get("modified"):
        for k in ("og:updated_time", "article:modified_time"):
            _meta_set(meta, k, o["modified"])
    if not any('og:image"' in m for m in meta):
        _meta_set(meta, "og:image", DOMAIN + (p.get("image") or HERO)); _meta_set(meta, "twitter:card", "summary_large_image")
    p["meta"] = meta
    lds = []
    has_org = has_person = False
    is_post = p.get("kind") == "post"
    need_crumbs = is_post and not any("BreadcrumbList" in j for j in p.get("jsonld", []))
    saw_blogposting = False
    for j in p.get("jsonld", []):
        j = (j.replace('"https://southernhl.com/author/cody/"', '"' + PERSON_ID + '"').replace('"https://southernhl.com/about/#brandon"', '"' + PERSON_ID + '"')
              .replace('"name":"cody"', '"name":"Brandon Crysler"').replace('"caption":"cody"', '"caption":"Brandon Crysler"'))
        j = re.sub(r'"https://southernhl.com/wp-content/litespeed/avatar/[^"]*"', '"' + DOMAIN + BRANDON + '"', j)
        try: d = json.loads(j)
        except ValueError: lds.append(j); continue
        for n in d.get("@graph", [d]):
            if n.get("@id", "").endswith("#organization"):
                n.update(org_fields())
                has_org = True
            if n.get("@type") == "Person" and n.get("@id") == PERSON_ID:
                n.update(person_fields())
                has_person = True
            if n.get("@type") == "WebPage" and o.get("title"):
                n["name"] = p["title"]
                if p.get("description"): n["description"] = p["description"]
            if n.get("@type") == "BlogPosting" and o.get("title"):
                n["headline"] = n["name"] = p.get("h1") or p["title"]
                if p.get("description"): n["description"] = p["description"]
                if o.get("keywords"): n["keywords"] = o["keywords"]
            if n.get("@type") in ("WebPage", "BlogPosting") and o.get("modified"):
                n["dateModified"] = o["modified"]
            if is_post and n.get("@type") == "BlogPosting":
                normalize_blogposting(n, p); saw_blogposting = True
            if need_crumbs and n.get("@type") == "WebPage" and not n.get("breadcrumb"):
                n["breadcrumb"] = {"@id": DOMAIN + p["url"] + "#breadcrumb"}
        lds.append(json.dumps(d, ensure_ascii=False, separators=(",", ":")))
    extra = []
    if not has_org:          # sitewide: every page carries the Organization / FinancialService node
        extra.append(dict({"@type": ["FinancialService", "Organization"], "@id": ORG_ID, "name": "Southern Home Loans",
                           "url": DOMAIN, "logo": DOMAIN + "/wp-content/uploads/2023/11/SHL-Square.png", "email": EMAIL,
                           "address": POSTAL}, **org_fields()))
    if is_post and not saw_blogposting:
        bp = {"@type": "BlogPosting", "headline": p.get("h1") or p["title"], "description": p.get("description", ""),
              "image": DOMAIN + (p.get("image") or HERO)}
        normalize_blogposting(bp, p); extra.append(bp)
    if need_crumbs:
        extra.append(post_crumbs(p))
    if p["url"] in PERSON_PAGES and not has_person:
        extra.append(dict({"@type": "Person", "@id": PERSON_ID}, **person_fields()))
    extra += program_nodes(p, lds)
    if extra:
        lds.append(json.dumps({"@context": "https://schema.org", "@graph": extra}, ensure_ascii=False, separators=(",", ":")))
    faqs = SEO["faqs"].get(p["url"])
    if faqs:
        p["faqs"] = faqs
        lds.append(json.dumps({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs]}, ensure_ascii=False, separators=(",", ":")))
    p["jsonld"] = lds

POSTS = sorted([p for p in PAGES if p["kind"] == "post"], key=lambda p: p.get("date", ""), reverse=True)
CATS = {}
for p in PAGES:
    if p["kind"] == "category":
        name = re.sub(r"\s*(Archives)?\s*-\s*Southern Home Loans.*$", "", p["title"]).strip()
        CATS[p["url"]] = name

esc = lambda s: html.escape(s or "", quote=True)

for _p in PAGES:
    apply_seo(_p)

def strip(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()

def fmt_date(d):
    try:
        return datetime.date.fromisoformat(d).strftime("%B %-d, %Y")
    except Exception:
        return d or ""

def titlecase(s):
    return s.title() if s.isupper() else s

# ---------------------------------------------------------------- icons
ICON = {
 "phone": '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.5 2.7.6a2 2 0 0 1 1.7 2z"/></svg>',
 "mail": '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 6-10 7L2 6"/></svg>',
 "pin": '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>',
 "doc": '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h6"/></svg>',
 "spark": '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/></svg>',
 "home": '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
 "shield": '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
 "clock": '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
 "down": '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m6 9 6 6 6-6"/></svg>',
 "fb": '<svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M14 8h3V4h-3c-2.8 0-4 1.8-4 4.4V11H7v4h3v9h4v-9h3l1-4h-4V8.6c0-.4.2-.6.6-.6z"/></svg>',
 "ig": '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="#fff"/></svg>',
 "yt": '<svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.7 15.1V8.9l5.8 3.1z"/></svg>',
 "li": '<svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M4 9h4v12H4zM6 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM10 9h4v1.7c.6-1 1.9-2 3.9-2 4 0 4.1 2.7 4.1 6V21h-4v-5.5c0-1.4 0-3.2-2-3.2s-2.2 1.5-2.2 3.1V21h-4z"/></svg>',
}

# ---------------------------------------------------------------- shared pieces
CSS_VER = hashlib.md5(open(os.path.join(ROOT, "src", "styles.css"), "rb").read()).hexdigest()[:8]

def head(p, title=None, desc=None):
    title = title or p.get("title") or "Southern Home Loans"
    desc = desc if desc is not None else p.get("description", "")
    canon = p.get("canonical") or (DOMAIN + p["url"])
    extra = "\n".join(p.get("meta", []))
    jsonld = "\n".join(f'<script type="application/ld+json">{j}</script>' for j in p.get("jsonld", []))
    robots = f'<meta name="robots" content="{esc(p["robots"])}">' if p.get("robots") else ""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{esc(canon)}">
{robots}
{extra}
<meta name="msvalidate.01" content="AE572F7C3B94BFCBC52E02E6D573306B">
<meta name="theme-color" content="#0c173d">
<link rel="icon" href="/wp-content/uploads/2023/09/cropped-Favicon-Compass-32x32.png" sizes="32x32">
<link rel="icon" href="/wp-content/uploads/2023/09/cropped-Favicon-Compass-192x192.png" sizes="192x192">
<link rel="apple-touch-icon" href="/wp-content/uploads/2023/09/cropped-Favicon-Compass-180x180.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Montserrat:wght@600;700;800&display=swap">
<link rel="stylesheet" href="/assets/styles.css?v={CSS_VER}">
<script defer src="/_vercel/insights/script.js"></script>
{jsonld}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>"""

def loan_menu():
    items = "".join(f'<a href="{l["href"]}">{esc(l["title"])}</a>' for l in LOANS)
    items += '<a href="/portfolio-products/">Portfolio Products (Investors)</a>'
    return items + '<a class="all" href="/loans/">View all loan options →</a>'

NO_APPLY = {"/loans/builder-advantage-program/"}   # pages with no Apply Now buttons
# downloadable guides: page url -> (button label, file under uploads/)
DOWNLOADS = {"/loans/construction-loans/": ("Construction Loan Guide (PDF)", "/wp-content/uploads/2026/11/How-Do-Construction-Loans-Work.pdf")}

def download_btn(url, cls="btn btn-line"):
    if url not in DOWNLOADS:
        return ""
    label, href = DOWNLOADS[url]
    return f'<a class="{cls}" href="{href}" target="_blank" rel="noopener">{ICON_DL} {esc(label)}</a>'

ICON_DL = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0l-5-5m5 5l5-5M5 21h14"/></svg>' 

def header(apply=True, quote="#quote"):
    social = "".join(f'<a href="{u}" target="_blank" rel="noopener" aria-label="{n}">{ICON[{"Facebook":"fb","Instagram":"ig","LinkedIn":"li","YouTube":"yt"}[n]]}</a>' for n, u in SOCIAL)
    drawer_loans = "".join(f'<a href="{l["href"]}">{esc(l["title"])}</a>' for l in LOANS)
    return f"""
<div class="topbar"><div class="wrap">
  <a href="tel:{PHONE_TEL}">{ICON['phone']} {PHONE}</a>
  <a href="mailto:{EMAIL}">{ICON['mail']} {EMAIL}</a>
  <span class="sp">Ocala, FL · NMLS# {NMLS}</span>
</div></div>
<header class="site"><div class="wrap">
  <a class="logo" href="/" aria-label="Southern Home Loans home"><img src="{LOGO}" alt="Southern Home Loans, a division of Luminate Bank" width="500" height="211"></a>
  <nav class="main" aria-label="Main">
    <div><button aria-haspopup="true">Loan Options {ICON['down']}</button><div class="mega">{loan_menu()}</div></div>
    <div><button aria-haspopup="true">Buying a Home {ICON['down']}</button><div class="mega sm">
      <a href="/mortgage-process/">The Mortgage Process</a><a href="/purchase-process/">The Purchase Process</a>
      <a href="/mortgage-terms/">Mortgage Terms</a><a href="/moving-to-marion-county-fl/">Moving to Marion County</a>
      <a href="/service-areas/ocala/">Ocala Home Loans</a><a href="{MAP_URL}" target="_blank" rel="noopener">4.99% (5.838% APR)* Homes Map</a><a href="/builders/">New Construction Homes</a></div></div>
    <div><a href="/about/">About</a></div>
    <div><a href="/blog/">Blog</a></div>
    <div><a href="/contact/">Contact</a></div>
  </nav>
  <div class="hdr-cta">
    <a class="hdr-phone" href="tel:{PHONE_TEL}">{ICON['phone']} {PHONE}</a>
    {f'<a class="btn btn-teal btn-sm" href="{APPLY}" target="_blank" rel="noopener">Apply Now</a>' if apply else '<a class="btn btn-teal btn-sm" href="/contact/">Contact Us</a>'}
  </div>
  <button class="burger" aria-label="Open menu" onclick="document.getElementById('drawer').classList.add('open')"><span></span><span></span><span></span></button>
</div></header>
<div class="drawer" id="drawer" onclick="if(event.target===this)this.classList.remove('open')"><div class="panel">
  <button class="x" aria-label="Close menu" onclick="document.getElementById('drawer').classList.remove('open')">×</button>
  <a href="/" style="border:0;padding-top:4px"><img src="{LOGO}" alt="Southern Home Loans" style="height:40px;width:auto"></a>
  <div class="btns" style="margin:22px 0 6px">{f'<a class="btn btn-teal" href="{APPLY}" target="_blank" rel="noopener">Apply Now</a>' if apply else ''}<a class="btn btn-line" href="tel:{PHONE_TEL}">Call</a></div>
  <h4>Loan options</h4>{drawer_loans}<a href="/portfolio-products/">Portfolio Products (Investors)</a><a href="/loans/">All loan options</a>
  <h4>Buying a home</h4><a href="/mortgage-process/">The Mortgage Process</a><a href="/purchase-process/">The Purchase Process</a><a href="/mortgage-terms/">Mortgage Terms</a><a href="/moving-to-marion-county-fl/">Moving to Marion County</a><a href="/service-areas/ocala/">Ocala Home Loans</a><a href="{MAP_URL}" target="_blank" rel="noopener">4.99% (5.838% APR)* Homes Map</a><a href="/builders/">New Construction Homes</a>
  <h4>Company</h4><a href="/about/">About</a><a href="/blog/">Blog</a><a href="/contact/">Contact</a>
</div></div>
<div class="actionbar" aria-label="Quick actions">
  <a href="tel:{PHONE_TEL}">{ICON['phone']}Call</a>
  <a class="pri" href="{quote}" onclick="return goQuote()">{ICON['doc']}Free Quote</a>
  {f'<a class="sec" href="{APPLY}" target="_blank" rel="noopener">{ICON["spark"]}Apply</a>' if apply else ''}
</div>"""

def footer(apply=True):
    loans = "".join(f'<li><a href="{l["href"]}">{esc(l["title"])}</a></li>' for l in LOANS[:10])
    social = "".join(f'<a href="{u}" target="_blank" rel="noopener" aria-label="{n}">{ICON[{"Facebook":"fb","Instagram":"ig","LinkedIn":"li","YouTube":"yt"}[n]]}</a>' for n, u in SOCIAL)
    year = datetime.date.today().year
    return f"""
<footer class="site"><div class="wrap">
  <div class="f-grid">
    <div>
      <a class="f-logo" href="/"><img src="{LOGO}" alt="Southern Home Loans" width="500" height="211"></a>
      <p>Local mortgage guidance from Ocala, Florida. Southern Home Loans is a division of <a href="/luminate-bank-florida/">Luminate Bank</a>.</p>
      <div class="social">{social}</div>
    </div>
    <div><h4>Loans</h4><ul>{loans}<li><a href="/loans/">All loan options →</a></li></ul></div>
    <div><h4>Company</h4><ul>
      <li><a href="/about/">About</a></li><li><a href="/mortgage-process/">Mortgage Process</a></li><li><a href="/purchase-process/">Purchase Process</a></li>
      <li><a href="/mortgage-terms/">Mortgage Terms</a></li><li><a href="/blog/">Blog</a></li><li><a href="/get-a-quote/">Get a Quote</a></li><li><a href="/contact/">Contact</a></li><li><a href="/builders/">New Construction Homes</a></li><li><a href="/realtors/">For Realtors</a></li></ul></div>
    <div><h4>Areas we serve</h4><ul>{"".join(f'<li><a href="{u}">{esc(n)}</a></li>' for n, u in AREAS)}</ul></div>
    <div><h4>Contact</h4><ul>
      <li><a href="tel:{PHONE_TEL}">{PHONE}</a></li><li><a href="mailto:{EMAIL}">{EMAIL}</a></li>
      <li>{ADDRESS[0]}<br>{ADDRESS[1]}</li>
      <li style="margin-top:8px"><b style="color:#fff">Brandon Crysler</b><br>Branch Manager · NMLS# {NMLS}</li></ul>
      {f'<a class="btn btn-teal btn-sm" style="margin-top:18px" href="{APPLY}" target="_blank" rel="noopener">Get Pre-Approved</a>' if apply else ''}</div>
  </div>
  <div class="legal">
    <img src="/wp-content/uploads/2022/05/equalhousing_bw_lg.svg" alt="Equal Housing Opportunity" width="34" height="34">
    <img class="fdic" src="/wp-content/uploads/2026/11/member-fdic.svg" alt="Member FDIC" width="80" height="29">
    <span>© {year} Southern Home Loans, a division of Luminate Bank · Luminate Bank NMLS# 1281698 · Member FDIC</span>
    <a href="https://www.nmlsconsumeraccess.org/" target="_blank" rel="noopener">NMLS Consumer Access</a>
    <a href="/licensing/">Licensing</a><a href="/cip-disclosure/">CIP Disclosure</a><a href="/privacy-policy/">Privacy Policy</a><a href="/sms-terms/">SMS Terms</a><a href="/get-a-quote/">Get a Quote</a><a href="/disclaimer/">Disclaimer</a>
  </div>
  <p class="disclaim">Equal Housing Opportunity. This is not a commitment to lend. All loans are subject to credit approval, underwriting guidelines and program availability. Rates, terms and programs are subject to change without notice. Not all applicants will qualify.</p>
</div></footer>"""

SCRIPTS = f"""
<script>
window.dataLayer=window.dataLayer||[];
window.gtag=window.gtag||function(){{dataLayer.push(arguments)}};
document.addEventListener('click',function(e){{
  var a=e.target&&e.target.closest?e.target.closest('a'):null;
  if(!a)return;
  var href=a.getAttribute('href')||'';
  var label=(a.textContent||'').replace(/\\s+/g,' ').trim().toLowerCase();
  var quote=/quote|request a call|contact/.test(label);
  var apply=/apply now|get pre-approved|start my pre-approval|apply online/.test(label);
  if(!quote && apply && /southernhl\\.co/i.test(href))gtag('event','preapproval_click',{{link_url:href}});
  else if(/^tel:/i.test(href))gtag('event','phone_click',{{link_url:href}});
}});
(function(){{
  var sent=0;
  function lead(id){{var now=Date.now();if(now-sent<1500)return;sent=now;gtag('event','generate_lead',{{form_id:id||'hubspot'}})}}
  document.addEventListener('submit',function(e){{if(e.target&&e.target.id==='quote-form')return;lead((e.target&&e.target.id)||'site_form')}},true);
  window.addEventListener('hs-form-event:on-submission:success',function(e){{lead(e.detail&&e.detail.formId)}});
  window.addEventListener('message',function(e){{
    var d=e.data;if(!d||typeof d!=='object')return;
    if(d.type==='hsFormCallback'&&d.eventName==='onFormSubmitted')lead(d.id);
  }});
}})();
function goQuote(){{var q=document.getElementById('quote');if(q){{q.scrollIntoView({{behavior:'smooth',block:'start'}});return false}}location.href='/contact/#quote';return false}}
(function(){{
  var loaded=false;
  function hs(){{if(loaded||!document.querySelector('.hs-form-frame'))return;loaded=true;var s=document.createElement('script');s.src='https://js-{HS_REGION}.hsforms.net/forms/embed/{HS_PORTAL}.js';s.defer=true;document.body.appendChild(s)}}
  function el(){{if(!document.querySelector('.{ELFSIGHT}'))return;var s=document.createElement('script');s.src='https://static.elfsight.com/platform/platform.js';s.defer=true;document.body.appendChild(s)}}
  function track(){{
    window.dataLayer=window.dataLayer||[];window.gtag=function(){{dataLayer.push(arguments)}};gtag('js',new Date());gtag('config','{GOOGLE_ADS}');gtag('config','{GA4}');
    var g=document.createElement('script');g.async=true;g.src='https://www.googletagmanager.com/gtag/js?id={GOOGLE_ADS}';document.head.appendChild(g);
    !function(f,b,e,v,n,t,s){{if(f.fbq)return;n=f.fbq=function(){{n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)}};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    fbq('init','{META_PIXEL}');fbq('track','PageView');
  }}
  var go=function(){{hs();el();track();['scroll','mousemove','touchstart','keydown'].forEach(function(e){{removeEventListener(e,go)}})}};
  ['scroll','mousemove','touchstart','keydown'].forEach(function(e){{addEventListener(e,go,{{passive:true,once:true}})}});
  setTimeout(go,3500);
}})();
</script>
<script defer src="/chat/widget.js"></script>
</body></html>"""

# per-page quote form heading: url -> (title, subtitle)
QUOTE_TEXT = {"/realtors/": ("Refer a client or request a flyer", "Send us your buyer's contact details, price range and timeline (with their permission), or the listing address for a flyer. Include your name and brokerage so we can keep you updated."),
              **{f"/loans/hard-money-loans/{c}/": ("Get a hard money loan quote", "Share the property, the price, your plan and your closing date, and we'll come back with terms for your deal. No obligation.") for c in ("miami", "orlando", "tampa")},
              "/loans/hard-money-loans/": ("Get a hard money loan quote", "Share the property, the price, your plan and your closing date, and we'll come back with terms for your deal. No obligation.")}

QUOTE_NO_HEADING = {"/marion-county-down-payment-assistance/", "/blog/marion-county-ship-paused-down-payment-help-ocala/"}

def quote_form(title="Get your free quote", sub="Tell us a little about your plans and a loan officer will reach out with options and rates. No obligation.", anchor=True, apply=True, heading=True):
    aid = ' id="quote"' if anchor else ""
    head = f'<h2>{esc(title)}</h2><p class="sub">{esc(sub)}</p>' if heading else ""
    return f"""<div class="quote-card"{aid}>
  {head}
  <div class="hs-form-frame" data-region="{HS_REGION}" data-form-id="{HS_FORM}" data-portal-id="{HS_PORTAL}"></div>
  <p class="form-fallback">Prefer to talk? Call <a href="tel:{PHONE_TEL}">{PHONE}</a>{f' or <a href="{APPLY}" target="_blank" rel="noopener">apply online</a>' if apply else ''}.</p>
</div>"""

# Live HubSpot form f7c9da26 options and property names (portal 242109586).
QUOTE_REASONS = ["Builder Rate Special", "Down Payment Assistance", "Homes for Heroes", "Purchase", "Refinance", "Reverse Mortgage"]
SMS_CONSENT_LABEL = ("I agree to receive text messages from Brandon Crysler at Southern Home Loans (NMLS 162096) at the mobile number I provided about my mortgage inquiry. Consent is not a condition of any purchase or service. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help. See our SMS Terms and Privacy Policy.")

def native_quote_form(title="Get Your Free Rate Quote", sub="Tell us a little about your plans and a loan officer will reach out with options and rates. No obligation.", anchor=True, heading=True):
    """Server-rendered quote form with an optional, unchecked SMS consent box."""
    aid = ' id="quote"' if anchor else ""
    head = f'<h2>{esc(title)}</h2><p class="sub">{esc(sub)}</p>' if heading else ""
    reasons = "".join(f'<option value="{esc(r)}">{esc(r)}</option>' for r in QUOTE_REASONS)
    sms = esc(SMS_CONSENT_LABEL).replace("SMS Terms", '<a href="/sms-terms/">SMS Terms</a>').replace("Privacy Policy.", '<a href="/privacy-policy/">Privacy Policy</a>.')
    return f"""<div class="quote-card"{aid}>
  {head}
  <form class="quote-form" id="quote-form" novalidate>
    <div class="qf-hp" aria-hidden="true"><label>Website <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
    <div class="qf-row">
      <div><label for="qf-firstname">First Name*</label><input id="qf-firstname" name="firstname" autocomplete="given-name" required></div>
      <div><label for="qf-lastname">Last Name*</label><input id="qf-lastname" name="lastname" autocomplete="family-name" required></div>
    </div>
    <div><label for="qf-email">Email*</label><input id="qf-email" name="email" type="email" autocomplete="email" required></div>
    <div><label for="qf-mobilephone">Mobile Phone Number</label><input id="qf-mobilephone" name="mobilephone" type="tel" autocomplete="tel" inputmode="tel"></div>
    <div><label for="qf-reason">Reason for Inquiry*</label><select id="qf-reason" name="reason_for_inquiry" required><option value="">Please select</option>{reasons}</select></div>
    <div><label for="qf-value">Estimated Home Value*</label><input id="qf-value" name="estimated_home_value" required></div>
    <div data-reverse hidden><label for="qf-balance">Current Mortgage Balance*</label><input id="qf-balance" name="current_loan_balance"></div>
    <div data-reverse hidden><label for="qf-address">Address*</label><input id="qf-address" name="address" autocomplete="street-address"></div>
    <div data-reverse hidden><label for="qf-city">City and State*</label><input id="qf-city" name="city_and_state"></div>
    <div data-reverse hidden><label for="qf-zip">Postal Code*</label><input id="qf-zip" name="zip" autocomplete="postal-code"></div>
    <p class="qf-help">To process your request, we need your permission to store and process your personal data. Please check the box below to confirm your consent:</p>
    <label class="qf-check"><input type="checkbox" name="process_consent" required> <span>I agree to allow Luminate Bank to store and process my personal data.</span></label>
    <p class="qf-help">By checking the boxes below, you agree to receive communications from Luminate Bank. You can unsubscribe anytime.</p>
    <label class="qf-check"><input type="checkbox" name="communications_consent"> <span>I agree to receive other communications from Luminate Bank.</span></label>
    <p class="qf-privacy">We care about your privacy. Learn how we handle your data in our <a href="/privacy-policy/">Privacy Policy</a>.</p>
    <label class="qf-check qf-sms"><input type="checkbox" name="sms_consent"> <span>{sms}</span></label>
    <p class="qf-error" hidden></p>
    <button class="btn btn-teal" type="submit">Submit</button>
  </form>
  <div class="qf-thanks" hidden><h3>Form submitted</h3><p>Thank you, I'll be in touch soon.</p></div>
  <p class="form-fallback">Prefer to talk? Call <a href="tel:{PHONE_TEL}">{PHONE}</a> or <a href="{APPLY}" target="_blank" rel="noopener">apply online</a>.</p>
  <script defer src="/quote-form.js"></script>
</div>"""

def loan_cards(items=None, limit=None):
    items = items or LOANS
    if limit: items = items[:limit]
    out = []
    for l in items:
        tag = f'<span class="tag">{BUILDER_RATE} ({BUILDER_APR} APR)*</span>' if "builder-advantage" in l["href"] else ""
        out.append(f"""<a class="card" href="{l['href']}"><div class="ph">{tag}<img src="{l['img']}" alt="{esc(l['title'])}" loading="lazy"></div>
<div class="bd"><h3>{esc(l['title'])}</h3><p>{esc(l['desc'])}</p><span class="more">Learn more →</span></div></a>""")
    note = f'<p class="rate-note">{BUILDER_NOTE}</p>' if any("builder-advantage" in l["href"] for l in items) else ""
    return '<div class="cards">' + "".join(out) + "</div>" + note

def post_cards(posts):
    out = []
    for p in posts:
        img = p.get("image") or HERO
        out.append(f"""<a class="card" href="{p['url']}"><div class="ph"><img src="{img}" alt="{esc(p['h1'])}" loading="lazy"></div>
<div class="bd"><div class="meta">{esc(p.get('category',''))} · {fmt_date(p.get('date'))}</div><h3>{esc(p['h1'])}</h3><p>{esc(p.get('description',''))}</p><span class="more">Read article →</span></div></a>""")
    return '<div class="cards">' + "".join(out) + "</div>"

def cta_band(title="Ready to see what you qualify for?", text="Get pre-approved online in minutes, or talk with Brandon and the Southern Home Loans team today.", apply=True):
    return f"""<section class="s tight"><div class="wrap"><div class="cta-band">
  <div><h2>{esc(title)}</h2><p>{esc(text)}</p></div>
  <div class="btns">{f'<a class="btn btn-teal" href="{APPLY}" target="_blank" rel="noopener">Get Pre-Approved</a>' if apply else ''}<a class="btn btn-ghost" href="tel:{PHONE_TEL}">{ICON['phone']} {PHONE}</a></div>
</div></div></section>"""

def review_cards(url="", n=3):
    """Static, crawlable Google review cards. Real reviews from content/reviews.json, shown exactly as written.
    No Review/AggregateRating schema on purpose: Google ignores self-serving review markup on a business's own site."""
    rv, items = REVIEWS, REVIEWS["reviews"]
    start = int(hashlib.md5((url or "/").encode()).hexdigest(), 16) % len(items)   # different reviews on different pages
    picked = [items[(start + i) % len(items)] for i in range(min(n, len(items)))]
    def when(d):
        return datetime.date.fromisoformat(d).strftime("%B %Y")
    cards = "".join(f"""<figure class="rv-card"><div class="rv-stars" role="img" aria-label="{r['rating']} out of 5 stars">{'★' * r['rating']}{'☆' * (5 - r['rating'])}</div>
<blockquote class="rv-text"><p>{esc(r['text']).replace(chr(10), '<br>')}</p></blockquote>
<figcaption><b>{esc(r['name'])}</b><span>Google review · <time datetime="{r['date']}">{when(r['date'])}</time></span></figcaption></figure>""" for r in picked)
    asof = datetime.date.fromisoformat(rv["as_of"]).strftime("%B %-d, %Y")
    summary = f"""<p class="rv-sum"><span class="rv-stars" aria-hidden="true">★★★★★</span> <b>{rv['rating']:.1f} out of 5</b> from <a href="{GOOGLE_REVIEWS}" target="_blank" rel="noopener">{rv['count']} Google reviews</a> <span class="rv-asof">(as of {asof})</span></p>"""
    note = '<p class="rv-note">A selection of recent 5-star reviews from our Google Business Profile, shown as written. Read every review on Google.</p>'
    return summary + f'<div class="rv-grid">{cards}</div>' + note

def reviews(url=""):
    return f"""<section class="s alt"><div class="wrap"><div class="s-head"><span class="eyebrow">Reviews</span><h2>What our borrowers say</h2></div>
<div class="reviews">{review_cards(url)}</div>
<div class="btns review-links"><a class="btn btn-navy" href="{GOOGLE_REVIEWS}" target="_blank" rel="noopener">Read all our Google reviews</a><a class="btn btn-line" href="{GOOGLE_WRITE_REVIEW}" target="_blank" rel="noopener">Leave us a review</a></div></div></section>"""

def sidebar(current="", apply=True):
    links = "".join(f'<a href="{l["href"]}">{esc(l["title"])}</a>' for l in LOANS if l["href"] != current)
    return f"""<aside class="side">
  <div class="side-card">
    <div class="lo"><img src="{BRANDON}" alt="Brandon Crysler" width="64" height="64"><div><b>Brandon Crysler</b><span>Branch Manager · NMLS# {NMLS}</span></div></div>
    {'<h3 style="margin-top:20px">Get pre-approved today</h3>' if apply else '<h3 style="margin-top:20px">Contact today to learn more.</h3>'}
    <a class="ph-line" href="tel:{PHONE_TEL}">{ICON['phone']} {PHONE}</a>
  </div>
  <div class="side-links"><h4>Loan options</h4>{links}</div>
</aside>"""

def page_hero(p, eyebrow=None, lead=None, image=None, buttons=True, crumbs=None, extra="", apply=True):
    h = p.get("hero", {})
    eyebrow = eyebrow if eyebrow is not None else titlecase(h.get("eyebrow", ""))
    lead = lead if lead is not None else h.get("lead", "")
    image = image if image is not None else h.get("image", "")
    img_html = f'<div class="hero-img"><img src="{image}" alt="{esc(p.get('image_alt') or strip(p.get('h1','')))}" fetchpriority="high"></div>' if image else ""
    apply_btn = f'<a class="btn btn-teal" href="{APPLY}" target="_blank" rel="noopener">Apply Now</a>' if apply else ''
    btns = f"""<div class="btns" style="margin-top:26px">{apply_btn}
<a class="btn btn-ghost" href="#quote" onclick="return goQuote()">Get a Free Quote</a>{download_btn(p.get("url"), "btn btn-ghost")}</div>""" if buttons else ""
    cr = ""
    if crumbs:
        cr = '<div class="crumbs">' + " / ".join(f'<a href="{u}">{esc(t)}</a>' if u else esc(t) for t, u in crumbs) + "</div>"
    return f"""<section class="hero page-hero{'' if image else ' noimg'} on-dark" style="--hero-img:url('{image or HERO}')"><div class="wrap">
  <div>{cr}{f'<span class="eyebrow">{esc(eyebrow)}</span>' if eyebrow else ''}<h1>{esc(titlecase(p['h1']))}</h1>{f'<p class="lead">{esc(lead)}</p>' if lead else ''}{extra}{btns}</div>
  {img_html}
</div></section>"""

def is_loan_grid(sec):
    return sec.count('href="/loans/') >= 5 and "<img" in sec   # WordPress loan-card grid, not written copy with links

def is_form_stub(sec):
    t = strip(sec)
    return len(t) < 400 and re.search(r"fill out the form|enter your information", t, re.I)

def render_sections(secs):
    blocks, grid = [], False
    for s in secs:
        if is_loan_grid(s):
            grid = True; continue
        if is_form_stub(s):
            continue
        s = re.sub(r">\s*Explore\s*<", "><", s)
        # "fill out the form below" prompts: the page already ends with a quote form
        s = re.sub(r"<h[2-4]>[^<]*</h[2-4]>\s*<p>[^<]*(?:fill out the form|enter your information)[^<]*</p>", "", s, flags=re.I)
        s = re.sub(r"<p>[^<]*(?:fill out the form below|enter your information below)[^<]*</p>", "", s, flags=re.I)
        s = re.sub(r"<h[2-4]>(?:(?!</h[2-4]>).)*</h[2-4]>\s*(?:<p>)?[^<]*(?:fill out the form|enter your information)[^<]*(?:<br/>|</p>)?", "", s, flags=re.I | re.S)
        if not strip(s):
            continue
        blocks.append(f'<div class="block">{s}</div>')
    return "".join(blocks), grid

OLD_LINKS = {"/loans/hometown-heroes/": "/loans/down-payment-assistance/", "/loans/hometown-heros/": "/loans/down-payment-assistance/",
             "/loans/hometownheroes/": "/loans/down-payment-assistance/",
             "/loans/mobile-home-financing/": "/loans/manufactured-home-financing/", "/apply-online/": APPLY}

def write(url, doc):
    path = os.path.join(OUT, url.strip("/"), "index.html") if url != "/" else os.path.join(OUT, "index.html")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    doc = doc.replace("%C2%A0\"", "\"")   # stray non-breaking spaces at the end of links
    for old, new in OLD_LINKS.items():   # point old WordPress links straight at their redirect targets
        doc = doc.replace(f'href="{old}"', f'href="{new}"')
    with open(path, "w", encoding="utf-8") as f:
        f.write(doc)

# Cloudflare swaps every email address in the HTML for a link to /cdn-cgi/l/email-protection, which answers 404 to
# crawlers (Ahrefs counted a broken link on every page). These comments tell it to leave the address alone:
# https://developers.cloudflare.com/waf/tools/scrape-shield/email-address-obfuscation/
EMAIL_TOKENS = re.compile(r'(?P<skip><script\b.*?</script>|<style\b.*?</style>|<!--.*?-->)'
                          r'|(?P<mail><a\b[^>]*\bhref="mailto:[^>]*>.*?</a>)|(?P<tag><[^>]+>)'
                          r'|(?P<bare>[\w.+-]+@[\w-]+(?:\.[\w-]+)+)', re.S | re.I)

def plain_emails(html):
    return EMAIL_TOKENS.sub(lambda m: f"<!--email_off-->{m.group(0)}<!--/email_off-->" if m.group("mail") or m.group("bare") else m.group(0), html)

def doc(p, main, has_quote=True, **kw):
    quote = "#quote" if has_quote else "/contact/#quote"
    return plain_emails(head(p, **kw) + header(p.get("url") not in NO_APPLY, quote) + f'<main id="main">{main}</main>' + footer(p.get("url") not in NO_APPLY) + SCRIPTS)

# ---------------------------------------------------------------- page types
HOME_PHOTO = "/wp-content/uploads/2026/12/florida-home-ocala-pexels-20708166.jpg"
HOME_PHOTO_SM = "/wp-content/uploads/2026/12/florida-home-ocala-pexels-20708166-800.jpg"
POWER_BUYER = "/why-the-luminate-power-buyer-program-is-a-game-changer-for-homebuyers/"

def render_home(p):
    faq = ""
    if p.get("faqs"):
        faq = '<div class="faq">' + "".join(
            f"<details{' open' if i==0 else ''}><summary>{esc(q)}</summary><p>{esc(a)}</p></details>"
            for i, (q, a) in enumerate(p["faqs"])) + "</div>"
    return doc(p, f"""
<section class="hp-hero"><div class="wrap">
  <span class="eyebrow">Southern Home Loans · A Division of Luminate Bank · Ocala, FL</span>
  <h1>Ocala Mortgage Lender &amp; Home Loans for Every Stage</h1>
  <p class="lead">Buying your first home, refinancing, retiring, or building? Choose your path and we'll match you with the right program, with local guidance from your <a href="/service-areas/ocala/" style="color:inherit;text-decoration:underline">Ocala mortgage lender</a> and lending in 50 states and D.C.</p>
  <div class="btns"><a class="btn btn-teal" href="{APPLY}" target="_blank" rel="noopener">Get Pre-Approved</a><a class="btn btn-ghost" href="tel:{PHONE_TEL}">{ICON['phone']} Call {PHONE}</a></div>
</div></section>
<div class="hp-paths"><div class="wrap hp-pathgrid">
  <div class="hp-path" style="--c:#0b6f74;--cb:#e4f7f6"><div class="hp-ic" aria-hidden="true">🔑</div><h2>Buying</h2><p>Find the right purchase loan, including help for first-time buyers.</p><ul><li><a href="/first-time-home-buyer-florida/">First-time home buyers</a></li><li><a href="/loans/down-payment-assistance/">Down payment assistance</a></li><li><a href="/loans/fha-loans/">FHA, VA and USDA loans</a></li></ul><a class="hp-go" href="/purchase-process/">Start buying →</a></div>
  <div class="hp-path" style="--c:#2f5f9e;--cb:#e8eef7"><div class="hp-ic" aria-hidden="true">🔄</div><h2>Refinancing</h2><p>Review your current mortgage and your options to refinance.</p><ul><li><a href="/loans/refinance/">Refinance options</a></li><li><a href="/loans/15-year-fixed-mortgage/">15-year fixed</a></li><li><a href="/loans/30-year-fixed-mortgage/">30-year fixed</a></li></ul><a class="hp-go" href="/loans/refinance/">Explore refinancing →</a></div>
  <div class="hp-path" style="--c:#7d5e12;--cb:#f7f0dc"><div class="hp-ic" aria-hidden="true">🪑</div><h2>Retiring</h2><p>Retirement lending options for eligible homeowners. An FHA reverse mortgage starts at 62, and our non-FHA reverse mortgage starts at 55.</p><ul><li><a href="/loans/reverse-mortgage/">Reverse mortgage</a></li><li><a href="/how-a-reverse-mortgage-can-enhance-retirees-lifestyles/">How a reverse mortgage works</a></li><li><a href="/contact/">Talk with our team</a></li></ul><a class="hp-go" href="/loans/reverse-mortgage/">Explore retirement →</a></div>
  <div class="hp-path" style="--c:#a8482a;--cb:#f9eae4"><div class="hp-ic" aria-hidden="true">🏗️</div><h2>Building</h2><p>Finance land and construction for the home you want to build.</p><ul><li><a href="/loans/construction-loans/">Construction loans</a></li><li><a href="/loans/lot-and-land-loans/">Lot and land loans</a></li><li><a href="/loans/builder-advantage-program/">Builder Advantage Program</a></li></ul><a class="hp-go" href="/loans/construction-loans/">Start building →</a></div>
</div></div>
<section class="hp-sec"><div class="wrap">
  <div class="hp-head"><span class="eyebrow">Buyer programs</span><h2>Programs that help you buy, build and retire</h2><p>Explore the programs Southern Home Loans offers, then get pre-approved to see which ones fit you.</p></div>
  <div class="hp-pgrid">
    <a class="hp-prog feature" href="/first-time-home-buyer-florida/"><div class="ph" aria-hidden="true"><span class="hp-ic" style="margin:0">🔑</span></div><div class="bd"><span class="hp-lbl">First-time buyers</span><h3>First-Time Home Buyer in Florida</h3><p>Programs, requirements and steps for first-time buyers, plus down payment help options.</p><span class="hp-more">Read the guide →</span></div></a>
    <a class="hp-prog feature" href="/loans/down-payment-assistance/"><div class="ph" style="--g1:#e4f7f6;--g2:#c9eeec" aria-hidden="true"><span class="hp-ic" style="margin:0">🤝</span></div><div class="bd"><span class="hp-lbl">Down payment assistance</span><h3>Florida Hometown Heroes &amp; SHIP</h3><p>Down payment assistance for eligible buyers, including Florida Hometown Heroes and the SHIP Purchase Assistance Program. Marion County SHIP is paused.</p><span class="hp-more">See assistance programs →</span></div></a>
    <a class="hp-prog" href="{POWER_BUYER}"><div class="ph" style="--g1:#1f2328;--g2:#3a4149" aria-hidden="true"><span>⚡</span></div><div class="bd"><span class="hp-lbl">Luminate Power Buyer</span><h3>Power Buyer</h3><p>Turns a financing pre-approval into a cash offer, subject to program terms and eligibility.</p><span class="hp-more">Read about Power Buyer →</span></div></a>
    <a class="hp-prog" href="/loans/reverse-mortgage/"><div class="ph" style="--g1:#f7f0dc;--g2:#ecdfb8" aria-hidden="true"><span>🪑</span></div><div class="bd"><span class="hp-lbl">Retirement lending</span><h3>Reverse mortgage</h3><p>An FHA reverse mortgage (HECM) is for homeowners 62 and older. Our non-FHA reverse mortgage starts at 55.</p><span class="hp-more">Reverse mortgages →</span></div></a>
    <a class="hp-prog" href="/loans/construction-loans/"><div class="ph" style="--g1:#f9eae4;--g2:#f1d2c6" aria-hidden="true"><span>🏗️</span></div><div class="bd"><span class="hp-lbl">Build and land</span><h3>Construction and land loans</h3><p>Construction-to-permanent loans and lot and land financing for a home you plan to build.</p><span class="hp-more">Construction loans →</span></div></a>
  </div>
</div></section>
<section class="hp-sec hp-lum"><div class="wrap">
  <div class="hp-head"><span class="eyebrow">Luminate programs</span><h2>Luminate Path and Luminate Power Buyer</h2></div>
  <div class="hp-lumgrid">
    <div class="hp-lc path"><span class="hp-lbl">Luminate Path</span><h3>Luminate Path</h3><p>Luminate Path is Luminate Bank's down payment assistance, offered in Florida through Southern Home Loans. It can go toward the down payment or closing costs. There is no first-time buyer requirement and no income limits, and it does not depend on state funding.</p><a class="btn btn-teal" href="/loans/down-payment-assistance/#luminate-path">See Luminate Path</a></div>
    <div class="hp-lc power"><span class="hp-lbl">Luminate Power Buyer</span><h3>Luminate Power Buyer</h3><p>Luminate Power Buyer turns a financing pre-approval into a cash offer, subject to program terms and eligibility, so your offer can be viewed with similar strength as a cash offer.</p><a class="btn btn-navy" href="{POWER_BUYER}" style="background:#fff;color:#0b5f63">See the Power Buyer program</a></div>
  </div>
</div></section>
<section class="hp-sec"><div class="wrap">
  <div class="hp-head center"><span class="eyebrow">All loan options</span><h2>More ways we can help</h2></div>
  <div class="hp-loans">
    <a href="/loans/fha-loans/">FHA Loans</a><a href="/loans/va-loans/">VA Loans</a><a href="/loans/usda-loans/">USDA Loans</a><a href="/portfolio-products/">DSCR and investor loans</a><a href="/loans/jumbo-loans/">Jumbo Loans</a><a href="/loans/203k-loans/">203(k) renovation</a><a href="/loans/refinance/">Refinance</a><a href="/loans/hard-money-loans/">Hard money loans</a><a href="/loans/">View all loan options →</a>
  </div>
</div></section>
<section class="hp-sec hp-local"><div class="wrap hp-localgrid">
  <div>
    <span class="eyebrow">Local to Ocala</span>
    <h2>Your Ocala mortgage lender</h2>
    <p>Southern Home Loans is based at 2050 E Silver Springs Blvd in Ocala, the county seat of Marion County. We help buyers and homeowners downtown, in southwest Ocala, in 55+ communities such as On Top of the World, near the World Equestrian Center, and in Belleview, Dunnellon, Silver Springs, and on acreage toward the Ocala National Forest. We also lend in 50 states and D.C.</p>
    <div class="hp-areas"><a class="pri" href="/service-areas/ocala/">Ocala mortgage lender</a><a href="/service-areas/gainesville/">Gainesville</a><a href="/service-areas/crystal-river/">Crystal River</a><a href="/service-areas/inverness/">Inverness</a><a href="/service-areas/orlando/">Orlando</a><a href="/service-areas/jacksonville/">Jacksonville</a><a href="/service-areas/mortgages-and-fha-loans-in-florida/">Florida home loans</a></div>
    <a class="btn btn-ghost" href="/moving-to-marion-county-fl/">Moving to Marion County?</a>
  </div>
  <img src="{HOME_PHOTO_SM}" srcset="{HOME_PHOTO_SM} 800w, {HOME_PHOTO} 1400w" sizes="(max-width: 900px) 100vw, 46vw" alt="Modern single-family Florida home with a palm tree, stone accents and a blue sky" width="1400" height="933" loading="lazy" decoding="async">
</div></section>
<section class="hp-sec"><div class="wrap">
  <div class="hp-head center"><span class="eyebrow">How it works</span><h2>From pre-approval to keys in hand</h2></div>
  <ol class="hp-steps">
    <li><h3>Get pre-approved</h3><p>Apply online in minutes or call us. We'll review your options and give you a clear pre-approval to shop with.</p></li>
    <li><h3>Choose your program</h3><p>We walk you through the programs you qualify for, side by side, so you can pick the one that fits.</p></li>
    <li><h3>Close with confidence</h3><p>We stay in touch from contract to closing and coordinate with your agent, builder and title company.</p></li>
  </ol>
</div></section>
<section class="hp-sec hp-lum"><div class="wrap">
  <div class="hp-head"><span class="eyebrow">Reviews</span><h2>What our borrowers say</h2></div>
  <div class="reviews">{review_cards("/", 6)}</div>
  <div class="btns" style="margin-top:22px"><a class="btn btn-navy" href="{GOOGLE_REVIEWS}" target="_blank" rel="noopener">Read all our Google reviews</a><a class="btn btn-line" href="{GOOGLE_WRITE_REVIEW}" target="_blank" rel="noopener">Leave us a review</a></div>
</div></section>
<section class="hp-sec"><div class="wrap hp-faq">
  <div><span class="eyebrow">FAQ</span><h2>Mortgage questions, answered</h2><p>Have another question? Call <a href="tel:{PHONE_TEL}">{PHONE}</a>.</p></div>
  {faq}
</div></section>
<section class="hp-sec" style="padding-top:0"><div class="wrap"><div class="hp-final">
  <div><h2>Ready to see what you qualify for?</h2><p>Get pre-approved online in minutes, or call the Southern Home Loans team in Ocala.</p></div>
  <div class="btns"><a class="btn btn-navy" href="{APPLY}" target="_blank" rel="noopener">Get Pre-Approved</a><a class="btn btn-line" href="tel:{PHONE_TEL}">{ICON['phone']} {PHONE}</a></div>
</div></div></section>""", has_quote=False)

LEASEREO_PAGES = {
    '/portfolio-products/',
    '/dscr-loan-florida/',
    '/loans/construction-loans/',
    '/loans/hard-money-loans/',
    '/loans/hard-money-loans/tampa/',
    '/loans/hard-money-loans/orlando/',
    '/loans/hard-money-loans/miami/',
    '/fix-and-flip-loans-a-powerful-tool-for-real-estate-investors/',
    '/service-areas/orlando/',
    '/service-areas/st-augustine/',
    '/service-areas/mortgages-and-fha-loans-in-florida/',
    '/strategies-to-buy-your-dream-home-prior-to-selling-your-current-home-4-strategies-to-make-it-happen/',
    '/owning-a-home-in-sunshine-state-your-guide-to-florida-property-tax-exemptions/',
}

def leasereo_card(url):
    """Callout for investors and landlords; LeaseREO is a separate, optional self-service tool."""
    if url not in LEASEREO_PAGES:
        return ""
    slug = url.strip("/").replace("/", "-")
    href = esc(f"https://leasereo.com/?utm_source=southernhl&utm_medium=referral&utm_campaign={slug}")
    return f"""<div class="block leasereo-card"><span class="eyebrow">For rental property owners</span>
<h2>Renting out a property?</h2>
<p>Post your rental, receive applications and keep leases, rent records and maintenance requests in one place. Listing is free on LeaseREO, a separate self-service platform, and using it is optional.</p>
<a class="btn" href="{href}" rel="noopener">Own a rental? Manage it free with LeaseREO</a>
<p class="leasereo-more"><a href="/first-time-landlord-checklist-florida/">Read the First-Time Landlord Checklist (Florida) →</a></p></div>"""

def leasereo_in_post(p):
    card = leasereo_card(p["url"])
    body = p["body"]
    if not card:
        return body
    # Place the card before the second main heading, after the reader has seen the introduction.
    # Only split at a top-level heading so existing containers stay intact.
    tops = []
    depth = 0
    for m in re.finditer(r"<(/?)(div|section|table|details|ul|ol|h2)\b[^>]*>", body):
        closing, tag = m.group(1), m.group(2)
        if tag == "h2":
            if not closing and depth == 0:
                tops.append(m.start())
        else:
            depth += -1 if closing else 1
    if len(tops) >= 2:
        return body[:tops[1]] + card + body[tops[1]:]
    return body + card

def render_content(p, crumbs=None, side_current="", show_grid_title="Explore loan options"):
    body, grid = render_sections(p.get("sections", []))
    lr = leasereo_card(p.get("url"))
    if lr:
        # Insert after the first content block. Each top-level block is one rendered section.
        depth, cut = 0, None
        for m in re.finditer(r"<(/?)div\b[^>]*>", body):
            depth += -1 if m.group(1) else 1
            if depth == 0:
                cut = m.end()
                break
        body = body[:cut] + lr + body[cut:] if cut is not None else body + lr
    grid_html = f"""<section class="s alt"><div class="wrap"><div class="s-head"><h2>{esc(show_grid_title)}</h2></div>{loan_cards()}</div></section>""" if grid else ""
    ap = p.get("url") not in NO_APPLY
    band = cta_band() if ap else cta_band("Ready to run the numbers?", "Talk with Brandon and the Southern Home Loans team today.", apply=False)
    faq = ""
    if p.get("faqs"):
        faq = '<div class="block faq"><h2>Frequently asked questions</h2>' + "".join(
            f"<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>" for q, a in p["faqs"]) + "</div>"
    guide = ""
    if p.get("url") in DOWNLOADS:
        guide = f'<div class="block guide-dl"><h3>Free guide: How do construction loans work?</h3><p>From the first draw to your finished home — see how draws, interest-only payments and construction-to-permanent financing work.</p>{download_btn(p["url"], "btn btn-navy")}</div>'
    main = page_hero(p, crumbs=crumbs, apply=ap) + f"""<section class="s"><div class="wrap content-grid">
  <div class="prose content">{guide}{map_callout() if p.get("url") in MAP_PAGES else ""}{body}{faq}<div style="margin-top:44px">{quote_form(*QUOTE_TEXT.get(p.get("url"), ()), apply=ap, heading=p.get("url") not in QUOTE_NO_HEADING)}</div></div>
  {sidebar(side_current, apply=ap)}
</div></section>""" + grid_html + reviews(p.get("url")) + band
    return doc(p, main)

def post_faq(p):
    if not p.get("faqs"):
        return ""
    return '<div class="block faq"><h2>Frequently asked questions</h2>' + "".join(
        f"<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>" for q, a in p["faqs"]) + "</div>"

def render_post(p):
    cat_url = next((u for u, n in CATS.items() if n == p.get("category")), "/blog/")
    shown = fmt_date(p.get("date"))
    if SEO["pages"].get(p["url"], {}).get("modified"):
        shown = "Updated " + fmt_date(p["modified"][:10])
    meta = f'<div class="post-meta"><span>{esc(p.get("category",""))}</span><span>{shown}</span><span>By <a href="/author/brandon/" rel="author">Brandon Crysler</a></span></div>'
    hero = f"""<section class="hero page-hero noimg on-dark" style="--hero-img:url('{p.get('image') or HERO}')"><div class="wrap" style="padding-bottom:90px">
  <div><div class="crumbs"><a href="/">Home</a> / <a href="/blog/">Blog</a> / <a href="{cat_url}">{esc(p.get('category',''))}</a></div>
  <h1>{esc(p['h1'])}</h1>{meta}</div></div></section>"""
    feat = f'<div class="post-feature"><img src="{p["image"]}" alt="{esc(p.get("image_alt") or p["h1"])}" fetchpriority="high"></div>' if p.get("image") else ""
    related = [x for x in POSTS if x["url"] != p["url"] and x.get("category") == p.get("category")][:3] or [x for x in POSTS if x["url"] != p["url"]][:3]
    main = hero + feat + f"""<section class="s" style="padding-top:56px"><div class="wrap content-grid">
  <article class="prose content">{leasereo_in_post(p)}{post_faq(p)}
    <div class="author"><img src="{BRANDON}" alt="Brandon Crysler" width="76" height="76"><div><b><a href="/author/brandon/" rel="author">Brandon Crysler</a></b><br>Branch Manager and Loan Officer, {LEGAL_NAME} · NMLS# {NMLS}. Questions about this article? <a href="tel:{PHONE_TEL}">Call {PHONE}</a>.</div></div>
    <p class="post-legal" style="font-size:.85rem;opacity:.8;margin-top:18px">{LEGAL_NAME} (NMLS# {LUMINATE_NMLS}), {ADDRESS[0]}, {ADDRESS[1]}, serving Ocala, Marion County and across Florida. Equal Housing Lender. This article is for general education and is not a commitment to lend or a rate quote; loan approval, rates and terms depend on credit, income, property and underwriting.</p>
    <div style="margin-top:44px">{quote_form("Talk to a loan officer", heading=p.get("url") not in QUOTE_NO_HEADING)}</div>
  </article>
  {sidebar()}
</div></section>
<section class="s alt"><div class="wrap"><div class="s-head"><h2>Keep reading</h2></div>{post_cards(related)}</div></section>""" + cta_band()
    return doc(p, main)

def blog_index(p, posts, active_url="/blog/", heading="The Southern Home Loans Blog"):
    chips = f'<a class="chip{" on" if active_url=="/blog/" else ""}" href="/blog/">All</a>' + "".join(
        f'<a class="chip{" on" if u==active_url else ""}" href="{u}">{esc(n)}</a>' for u, n in CATS.items() if any(x.get("category") == n for x in POSTS))
    hero = f"""<section class="hero page-hero noimg on-dark" style="--hero-img:url('{HERO}')"><div class="wrap">
  <div><span class="eyebrow">Blog</span><h1>{esc(heading)}</h1><p class="lead">Home buying tips, loan program guides and Central Florida market updates from the Southern Home Loans team.</p></div></div></section>"""
    main = hero + f'<section class="s"><div class="wrap"><div class="chips">{chips}</div>{post_cards(posts)}</div></section>' + cta_band()
    return doc(p, main, has_quote=False)

COMPARE_TYPES = [   # (loan type, link, who it fits, what stands out) – Reg Z-safe: no down payment, payment or term figures
    ("FHA loans", "/loans/fha-loans/", "First-time buyers and buyers rebuilding credit", "Flexible credit guidelines and low down payment options, insured by the Federal Housing Administration"),
    ("VA loans", "/loans/va-loans/", "Eligible veterans, service members and surviving spouses", "Backed by the Department of Veterans Affairs, with no monthly mortgage insurance"),
    ("USDA loans", "/loans/usda-loans/", "Buyers in eligible rural and suburban areas who meet income limits", "Backed by USDA Rural Development for homes in eligible areas"),
    ("Conventional fixed-rate loans", "/loans/30-year-fixed-mortgage/", "Buyers with steady credit who want a rate that never changes", "The rate stays the same for the life of the loan, and mortgage insurance can be removed later"),
    ("Refinance", "/loans/refinance/", "Homeowners who already have a mortgage", "Rate-and-term, cash-out, FHA streamline and VA IRRRL options. Whether it helps depends on your rate, timeline and closing costs"),
    ("Adjustable-rate mortgages (ARMs)", "/loans/adjustable-rate-mortgage/", "Buyers who expect to move or refinance in a few years", "Lower starting rate that can change after the fixed period ends"),
    ("Jumbo loans", "/loans/jumbo-loans/", "Higher-priced homes", "Loan amounts above the conforming loan limit"),
    ("Construction loans", "/loans/construction-loans/", "Buyers building a new home", "Construction-to-permanent financing with one closing"),
    ("Lot and land loans", "/loans/lot-and-land-loans/", "Buyers buying land now to build later", "Financing for vacant lots and acreage"),
    ("203(k) renovation loans", "/loans/203k-loans/", "Buyers taking on a home that needs work", "Buy or refinance and finance the repairs in one FHA loan"),
    ("Manufactured home loans", "/loans/manufactured-home-financing/", "Manufactured and mobile home buyers", "Financing for manufactured and mobile homes that meet program guidelines"),
    ("Down payment assistance", "/loans/down-payment-assistance/", "Buyers who need help with upfront costs", "Florida Hometown Heroes, Luminate Path and county programs, paired with FHA, VA, USDA or conventional loans"),
    ("Reverse mortgages", "/loans/reverse-mortgage/", "Homeowners 62 and older for an FHA HECM; 55 and older for our non-FHA reverse mortgage", "Turn home equity into cash with no required monthly mortgage payment; you still pay taxes, insurance and upkeep"),
    ("Hard money and private money loans", "/loans/hard-money-loans/", "Real estate investors who need to close fast", "Short-term, business-purpose loans based on the property, with no minimum credit score"),
    ("Portfolio and non-QM loans", "/portfolio-products/", "Self-employed borrowers and real estate investors", "Bank-statement, DSCR and other alternative-income programs"),
    ("Hard money and private money loans", "/loans/hard-money-loans/", "Investors who need a short-term, business-purpose loan", "Based on the property and the deal, for investment property only"),
]

def compare_types():
    rows = "".join(f'<tr><td><a href="{u}"><b>{esc(t)}</b></a></td><td>{esc(w)}</td><td>{d}</td></tr>' for t, u, w, d in COMPARE_TYPES)
    return f"""<section class="s alt" id="compare"><div class="wrap prose" style="max-width:1000px">
<h2>Types of mortgages compared</h2>
<p>The right type of home loan depends on your credit, how much you have saved, where you're buying and how long you plan to stay. Here's how the main mortgage types we offer in Florida compare. Brandon and the Southern Home Loans team will price more than one for you side by side.</p>
<table><thead><tr><th>Loan type</th><th>Who it fits</th><th>What stands out</th></tr></thead><tbody>{rows}</tbody></table>
<p>Not sure which one fits? <a href="#quote" onclick="return goQuote()">Get a free quote</a> or call <a href="tel:{PHONE_TEL}">{PHONE}</a>, and we'll compare your options for you.</p>
</div></section>"""

def render_loans(p):
    faq = ""
    if p.get("faqs"):
        faq = '<section class="s"><div class="wrap prose" style="max-width:1000px"><div class="block faq"><h2>Frequently asked questions</h2>' + "".join(
            f"<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>" for q, a in p["faqs"]) + "</div></div></section>"
    main = page_hero(p, eyebrow="Loan options", lead="Compare FHA, VA, USDA, conventional, construction and the other types of home loans we offer across Florida, then get a free quote on the one that fits.", image="") + \
        f'<section class="s"><div class="wrap">{loan_cards()}</div></section>' + compare_types() + faq + \
        f"""<section class="s alt"><div class="wrap split"><div><span class="eyebrow">Investors &amp; self-employed</span><h2>Portfolio products</h2>
<p>Bank-statement, investor cash-flow and ATR-in-full programs with simplified qualifications.</p><a class="btn btn-navy" href="/portfolio-products/">Explore portfolio products</a></div>
<div>{quote_form()}</div></div></section>""" + reviews() + cta_band()
    return doc(p, main)

def render_author(p):
    hero = f"""<section class="hero page-hero noimg on-dark" style="--hero-img:url('{HERO}')"><div class="wrap">
  <div><div class="crumbs"><a href="/">Home</a> / <a href="/blog/">Blog</a> / Brandon Crysler</div><span class="eyebrow">Author</span>
  <h1>Brandon Crysler</h1><p class="lead">Branch Manager and loan officer · NMLS# {NMLS}</p></div></div></section>"""
    bio = f"""<section class="s"><div class="wrap prose" style="max-width:1000px">
  <div class="author"><img src="{BRANDON}" alt="Brandon Crysler" width="76" height="76"><div>
  <p>Brandon Crysler is Branch Manager and a loan officer at {LEGAL_NAME} (NMLS# {LUMINATE_NMLS}), based at {ADDRESS[0]}, {ADDRESS[1]}. His individual NMLS number is {NMLS}.</p>
  <p>Brandon helps homebuyers and homeowners in Ocala, Marion County and across Florida with FHA, VA, USDA, conventional, construction, land, reverse mortgage and down payment assistance loans. Below are the articles he has written for the Southern Home Loans blog.</p>
  <p>Questions? Call <a href="tel:{PHONE_TEL}">{PHONE}</a>, email <a href="mailto:{EMAIL}">{EMAIL}</a> or <a href="{APPLY}" target="_blank" rel="noopener">start a pre-approval</a>. Equal Housing Lender.</p>
  </div></div></div></section>"""
    posts = f'<section class="s alt"><div class="wrap"><div class="s-head"><h2>Articles by Brandon Crysler</h2></div>{post_cards(POSTS)}</div></section>'
    return doc(p, hero + bio + posts + cta_band(), has_quote=False)

def render_quote(p):
    main = page_hero(p, buttons=False, crumbs=[("Home", "/"), ("Get a Quote", "")]) + f"""<section class="s"><div class="wrap" style="max-width:720px">
  {native_quote_form(heading=False)}
</div></section>""" + reviews()
    return doc(p, main)

def render_contact(p):
    main = f"""<section class="hero page-hero noimg on-dark" style="--hero-img:url('{HERO}')"><div class="wrap"><div>
  <span class="eyebrow">Contact</span><h1>Let's talk about your home loan</h1><p class="lead">We always respond quickly. Our friendly team is here to help.</p></div></div></section>
<section class="s"><div class="wrap contact-grid">
  <div><h2>Reach us directly</h2><p>Call, email or stop by our Ocala office. Prefer to get started on your own? Apply online any time.</p>
    <ul class="info-list">
      <li><span class="badge">{ICON['phone']}</span><div><b>Phone</b><a href="tel:{PHONE_TEL}">{PHONE}</a></div></li>
      <li><span class="badge">{ICON['mail']}</span><div><b>Email</b><a href="mailto:{EMAIL}">{EMAIL}</a></div></li>
      <li><span class="badge">{ICON['pin']}</span><div><b>Office</b><a href="https://maps.google.com/?q=2050+E+Silver+Springs+Blvd,+Ocala,+FL+34470" target="_blank" rel="noopener">{ADDRESS[0]}<br>{ADDRESS[1]}</a></div></li>
    </ul>
    <div class="side-card" style="margin-top:10px"><div class="lo"><img src="{BRANDON}" alt="Brandon Crysler" width="64" height="64"><div><b>Brandon Crysler</b><span>Branch Manager · NMLS# {NMLS}</span></div></div>
    <a class="btn btn-teal" style="margin-top:20px" href="{APPLY}" target="_blank" rel="noopener">Apply Now</a></div>
  </div>
  {quote_form("Send us a message")}
</div></section>""" + reviews()
    return doc(p, main)

# ---------------------------------------------------------------- robots.txt
# Search and AI answer engines are allowed explicitly. Nothing is blocked.
AI_BOTS = ["OAI-SearchBot", "ChatGPT-User", "GPTBot", "PerplexityBot", "Perplexity-User", "ClaudeBot", "Claude-SearchBot",
           "Claude-User", "Google-Extended", "Applebot", "Applebot-Extended", "Bingbot"]
ROBOTS = "User-agent: *\nAllow: /\n\n# Search and AI answer engines (explicitly allowed)\n" + "".join(
    f"User-agent: {b}\nAllow: /\n\n" for b in AI_BOTS) + f"Sitemap: {DOMAIN}/sitemap.xml\n"

# ---------------------------------------------------------------- build
def build():
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(os.path.join(OUT, "assets"))
    shutil.copy(os.path.join(ROOT, "src", "styles.css"), os.path.join(OUT, "assets", "styles.css"))
    for p in PAGES:
        k = p["kind"]
        if k == "home":
            d = render_home(p)
        elif k == "post":
            d = render_post(p)
        elif k == "blog":
            d = blog_index(p, POSTS)
        elif k == "category":
            name = CATS[p["url"]]
            d = blog_index(p, [x for x in POSTS if x.get("category") == name], p["url"], name)
        elif k == "loans":
            d = render_loans(p)
        elif k == "contact":
            d = render_contact(p)
        elif k == "quote":
            d = render_quote(p)
        elif k == "author":
            d = render_author(p)
        elif k == "loan":
            d = render_content(p, crumbs=[("Home", "/"), ("Loan options", "/loans/"), (titlecase(p["hero"].get("eyebrow") or p["h1"]), "")], side_current=p["url"])
        elif k == "area":
            d = render_content(p, crumbs=[("Home", "/"), ("Service areas", ""), (titlecase(p["hero"].get("eyebrow") or p["h1"]), "")])
        else:
            d = render_content(p, crumbs=[("Home", "/"), (titlecase(p["h1"]), "")])
        write(p["url"], d)
    # 404
    nf = {"url": "/404/", "title": "Page not found | Southern Home Loans", "description": "", "canonical": DOMAIN + "/", "robots": "noindex", "h1": "Page not found"}
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, "404.html"), "w").write(doc(nf, f"""<section class="s"><div class="wrap center"><span class="eyebrow">404</span><h1>We couldn't find that page</h1>
<p class="lead">It may have moved. Try one of these instead.</p><div class="btns" style="justify-content:center;margin:24px 0 40px"><a class="btn btn-navy" href="/">Home</a><a class="btn btn-line" href="/loans/">Loan options</a><a class="btn btn-line" href="/blog/">Blog</a></div>{loan_cards(limit=3)}</div></section>""", has_quote=False))
    # uploads actually used + sitemaps/robots
    used = set()
    for f in glob.glob(os.path.join(OUT, "**", "*.html"), recursive=True):
        used |= set(re.findall(r"/wp-content/uploads/[^\"'\s)?,]+", open(f).read()))
    used |= {LOGO, BRANDON, HERO}
    used |= {f"/wp-content/uploads/2023/09/cropped-Favicon-Compass-{s}.png" for s in ("32x32", "192x192", "180x180")}
    missing = 0
    for u in used:
        src = os.path.join(UPLOADS_SRC, u.replace("/wp-content/uploads/", "", 1))
        dst = os.path.join(OUT, u.lstrip("/"))
        if os.path.exists(src):
            os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy(src, dst)
        else:
            missing += 1; print("  missing image", u)
    optimize_images(used)
    urls = ["/"] + [p["url"] for p in PAGES if p["url"] != "/" and "noindex" not in p.get("robots", "")]
    today = datetime.date.today().isoformat()
    sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(
        f"<url><loc>{DOMAIN}{u}</loc><lastmod>{BY_URL.get(u,{}).get('modified') or today}</lastmod></url>\n" for u in urls) + "</urlset>\n"
    open(os.path.join(OUT, "sitemap.xml"), "w").write(sm)
    # IndexNow key file lives in static/ (copied below with llms.txt); tools/indexnow_ping.py reads it from there
    open(os.path.join(OUT, "robots.txt"), "w").write(ROBOTS)
    shutil.copy(os.path.join(UPLOADS_SRC, "2023/09/cropped-Favicon-Compass-32x32.png"), os.path.join(OUT, "favicon.ico"))
    # Extra static files (guides and other downloads not stored under wp-content/uploads)
    extra_dir = os.path.join(ROOT, "static")
    if os.path.isdir(extra_dir):
        for dirpath, _, files in os.walk(extra_dir):
            for fn in files:
                src = os.path.join(dirpath, fn)
                rel = os.path.relpath(src, extra_dir)
                dst = os.path.join(OUT, rel)
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copy(src, dst)
                print("  copied static", rel)
    # Full text of the key pages for AI assistants (llms-full.txt); the short index llms.txt lives in static/
    import llms_full
    llms_full.write_llms_full(OUT, LEGAL_NAME, LUMINATE_NMLS, NMLS, PHONE, ", ".join(ADDRESS), APPLY)
    print(f"built {len(PAGES)} pages, {len(used)} images ({missing} missing)")
    # Website chat assistant: refresh its knowledge (api/_kb.json) from the pages just built
    import importlib.util
    spec = importlib.util.spec_from_file_location("build_chat_kb", os.path.join(ROOT, "tools", "build_chat_kb.py"))
    kb = importlib.util.module_from_spec(spec); spec.loader.exec_module(kb); kb.main()

def optimize_images(used, max_w=1600, max_bytes=300_000):
    """Make web-sized copies of heavy photos and point <img src> / backgrounds at them.
    Originals stay in place so social-share (og:image) links keep working."""
    try:
        from PIL import Image
    except ImportError:
        print("  Pillow not installed; skipping image optimization"); return
    mapping = {}
    for u in used:
        path = os.path.join(OUT, u.lstrip("/"))
        if not os.path.exists(path) or not re.search(r"\.(jpe?g|png)$", u, re.I):
            continue
        if os.path.getsize(path) <= max_bytes:
            continue
        im = Image.open(path)
        if im.mode in ("RGBA", "LA", "P") and u.lower().endswith(".png"):
            if im.mode == "P": im = im.convert("RGBA")
            if im.getextrema()[-1][0] < 255:   # has real transparency: leave it
                continue
        im = im.convert("RGB")
        if im.width > max_w:
            im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
        new_u = re.sub(r"\.(jpe?g|png)$", "-web.jpg", u, flags=re.I)
        im.save(os.path.join(OUT, new_u.lstrip("/")), "JPEG", quality=80, optimize=True, progressive=True)
        mapping[u] = new_u
    if not mapping:
        return
    pat = re.compile(r'(src="|url\(\')(' + "|".join(re.escape(k) for k in mapping) + r')(["\'])')
    for f in glob.glob(os.path.join(OUT, "**", "*.html"), recursive=True):
        t = open(f, encoding="utf-8").read()
        t2 = pat.sub(lambda m: m.group(1) + mapping[m.group(2)] + m.group(3), t)
        if t2 != t:
            open(f, "w", encoding="utf-8").write(t2)
    print(f"  optimized {len(mapping)} heavy images")

if __name__ == "__main__":
    build()
