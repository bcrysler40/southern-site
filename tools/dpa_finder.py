"""Florida down payment assistance finder: /florida-down-payment-assistance-by-county/

Builds one page from content/dpa_counties.json. All 67 counties are written into the HTML (so search engines and
AI assistants can read and cite every county), and a county picker shows just the one a visitor chooses.
The lead form is the site's usual HubSpot quote form, added by build_site.render_content().

Reg Z: the page states assistance caps only. No rates, payment amounts, repayment terms or down payment percentages.
"""
import os, re, json, html

URL = "/florida-down-payment-assistance-by-county/"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
esc = lambda s: html.escape(s or "", quote=True)


def slug(name):
    return "county-" + re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def _src(url, label="Source"):
    return f'<a class="dpa-src" href="{esc(url)}" target="_blank" rel="noopener nofollow">{esc(label)}</a>' if url else ""


def _statewide(d):
    cards = []
    for s in d["statewide"]:
        cards.append(f"""<div class="dpa-prog" id="{esc(s['id'])}">
<h3>{esc(s['name'])}</h3>
<p class="dpa-by">{esc(s['by'])}</p>
<ul>
<li><strong>Assistance:</strong> {esc(s['amount'])}</li>
<li><strong>How it works:</strong> {esc(s['how'])}</li>
<li><strong>Who qualifies:</strong> {esc(s['who'])}</li>
<li><strong>Status:</strong> {esc(s['status'])}</li>
</ul>
<p class="dpa-more"><a href="{esc(s['link'])}">Learn more</a> {_src(s.get('source'))}</p>
</div>""")
    return (f'<h2 id="statewide">Down payment help available in every Florida county</h2>'
            f'<p>These programs work anywhere in Florida, so they apply in all 67 counties. Southern Home Loans is a participating '
            f'Florida Housing lender and offers Luminate Path, Luminate Bank\'s own program, statewide. You can generally use only one '
            f'Florida Housing assistance program per loan.</p><div class="dpa-grid">{"".join(cards)}</div>')


def _local_item(prog, amount):
    bits = []
    if amount or prog.get("amount"):
        bits.append(f"<li><strong>Assistance:</strong> {esc(amount or prog.get('amount'))}</li>")
    bits.append(f"<li><strong>How it works:</strong> {esc(prog['how'])}</li>")
    bits.append(f"<li><strong>Who qualifies:</strong> {esc(prog['who'])}</li>")
    if prog.get("loans"):
        bits.append(f"<li><strong>Pairs with:</strong> {esc(prog['loans'])} first mortgages</li>")
    if prog.get("status"):
        bits.append(f"<li><strong>Status:</strong> {esc(prog['status'])}</li>")
    more = f'<a href="{esc(prog["link"])}">Learn more</a> ' if prog.get("link") else ""
    tag = '<span class="dpa-tag paused">Paused</span>' if prog.get("closed") else ""
    return (f'<div class="dpa-local"><h4>{esc(prog["name"])} {tag}</h4><p class="dpa-by">{esc(prog["type"])}</p>'
            f'<ul>{"".join(bits)}</ul><p class="dpa-more">{more}{_src(prog.get("source"))}</p></div>')


def _county(c, d):
    name, sid = c["name"], slug(c["name"])
    full = f"{name} County"
    local = [_local_item(d["local_programs"][pid], amt) for pid, amt in c.get("local", [])]
    if not c.get("ship"):
        local.append(f'<div class="dpa-local"><h4>{esc(full)} SHIP purchase assistance</h4><p class="dpa-by">County SHIP program</p>'
                     f'<p>Every Florida county receives State Housing Initiatives Partnership (SHIP) money, and many use it for down payment '
                     f'help. Amounts, income limits, approved lenders and open dates are set locally and change during the year. '
                     f'Call us and we\'ll check what {esc(full)} has open and whether we can work with its program.</p>'
                     f'<p class="dpa-more">{_src(d["ship_directory"], "Florida Housing SHIP office directory")}</p></div>')
    hfa = [pid for pid, _ in c.get("local", []) if not pid.startswith(("mcc-", "ship-"))]
    summary = ("has its own county housing finance authority assistance" if hfa else
               "has no county housing finance authority program listed by eHousingPlus")
    pages = "".join(f'<li><a href="{esc(u)}">{esc(t)}</a></li>' for t, u in c.get("pages", []))
    pages = f'<p class="dpa-by" style="margin-top:14px">More for {esc(full)} buyers:</p><ul>{pages}</ul>' if pages else ""
    return f"""<section class="dpa-county" id="{sid}" data-county="{esc(name)}">
<h3>Down payment assistance in {esc(full)}, Florida</h3>
<p>Buyers in {esc(full)} can use Luminate Path and the Florida Housing programs (Hometown Heroes, FL Assist, HFA PLUS and FL HLP), subject to each program's rules. {esc(full)} {summary}.</p>
{"".join(local)}
<p class="dpa-by" style="margin-top:14px">Also available in {esc(full)}:</p>
<ul class="dpa-also"><li><a href="#luminate-path">Luminate Path</a></li><li><a href="#hometown-heroes">Florida Hometown Heroes</a></li><li><a href="#fl-assist">FL Assist</a></li><li><a href="#hfa-plus">HFA PLUS</a></li><li><a href="#fl-hlp">FL HLP</a></li></ul>
{pages}
<div class="btns"><a class="btn btn-teal" href="#quote" onclick="return dpaQuote('{esc(name)}')">Check my options in {esc(full)}</a><a class="btn btn-line" href="tel:+13526221521">Call 352-622-1521</a></div>
</section>"""


def _hfa_table(d):
    rows = {}
    for c in d["counties"]:
        for pid, amt in c.get("local", []):
            if pid.startswith(("mcc-", "ship-")):
                continue
            rows.setdefault(pid, []).append((c["name"], amt))
    out = []
    for pid, items in rows.items():
        prog = d["local_programs"][pid]
        where = "; ".join(f"{n}: {a}" for n, a in items)
        out.append(f'<tr><td><strong>{esc(prog["name"])}</strong></td><td>{esc(where)}</td><td>{esc(prog["loans"])}</td></tr>')
    mcc = sorted({c["name"] for c in d["counties"] for pid, _ in c.get("local", []) if pid.startswith("mcc-")})
    return (f'<h2 id="county-hfa">County housing finance authority programs at a glance</h2>'
            f'<p>Nine Florida programs are listed by eHousingPlus, the administrator for Florida Housing and the county HFAs: Florida Housing '
            f'itself and the Escambia, Hillsborough, Lee, Manatee, Miami-Dade, Pinellas, Jacksonville and Orange County HFAs. Southern Home '
            f'Loans is an approved eHousingPlus participating lender. Each county HFA program pairs a fixed-rate first mortgage with a '
            f'second mortgage for the down payment and closing costs, and most require a first-time buyer and a homebuyer education course.</p>'
            f'<figure><table><tbody><tr><td><strong>Program</strong></td><td><strong>Counties and assistance</strong></td>'
            f'<td><strong>First mortgage types</strong></td></tr>{"".join(out)}</tbody></table></figure>'
            f'<p><strong>Mortgage Credit Certificates</strong> (a yearly federal tax credit, not down payment money) are listed for '
            f'{esc(", ".join(m + " County" for m in mcc))}. Manatee County had only targeted-area funds when we checked.</p>')


FAQS = [
    ("What down payment assistance is available in every Florida county?",
     "Luminate Path from Luminate Bank and the Florida Housing Finance Corporation programs (Florida Hometown Heroes, FL Assist, HFA Advantage PLUS and HFA Preferred PLUS, and FL HLP) can be used in all 67 Florida counties, subject to each program's income, price, credit and first-time buyer rules. Every county also receives SHIP funds, though local purchase assistance opens and closes during the year."),
    ("Which Florida counties have their own housing finance authority down payment assistance?",
     "eHousingPlus lists county HFA down payment programs covering Escambia, Hillsborough, Brevard, Clay, Duval, Lee, Charlotte, Collier, DeSoto, Sarasota, Palm Beach, Manatee, Miami-Dade, Pinellas, Pasco, Polk, Orange, Osceola, Seminole and Lake counties. The other counties rely on the statewide programs and their local SHIP office."),
    ("Is Florida Hometown Heroes open right now?",
     "Yes. On December 18, 2026, eHousingPlus showed over $10 million in Hometown Heroes funding available. Funding is set each year by the Legislature and can run out quickly, so getting pre-approved early helps you reserve funds."),
    ("Can I get down payment assistance in Florida if I'm not a first-time buyer?",
     "Yes. Luminate Path has no first-time buyer requirement and no income limits, and the Orange County HFA's Central Florida Housing Opportunities program has no first-time buyer requirement in Orange, Osceola, Seminole and Lake counties. Most state and county programs are for first-time buyers."),
    ("Is down payment assistance free money?",
     "Usually not. Most Florida assistance is a second mortgage. Some are forgiven over time if you stay in the home, some are deferred until you sell or refinance, and some are repaid over time. We show you how each option works before you choose."),
    ("How do I apply for down payment assistance in my county?",
     "You apply through a participating lender together with your first mortgage. Southern Home Loans is a participating Florida Housing lender, an approved eHousingPlus lender for county HFA programs and an approved SHIP lender in Marion and St. Johns counties. Get pre-approved online or call 352-622-1521 and we'll check every program you may qualify for at once."),
]

STYLE = """<style>
.dpa-pick{background:#f4f8fb;border:1px solid var(--line);border-radius:14px;padding:22px 24px}
.dpa-pick label{display:block;font-family:var(--f-head);font-weight:700;color:var(--ink);margin-bottom:8px}
.dpa-pick select{width:100%;max-width:420px;font:inherit;padding:12px 14px;border:1px solid #b9c3d6;border-radius:10px;background:#fff}
.dpa-az{display:flex;flex-wrap:wrap;gap:6px 12px;margin-top:16px;font-size:.9rem}
.dpa-grid{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));margin-top:18px}
.dpa-prog,.dpa-local{border:1px solid var(--line);border-radius:12px;padding:18px 20px;background:#fff}
.dpa-local{margin:14px 0}
.dpa-prog h3,.dpa-local h4{margin:0 0 4px}
.dpa-by{font-size:.88rem;opacity:.75;margin:0 0 8px}
.dpa-prog ul,.dpa-local ul{margin:0;padding-left:1.1em}
.dpa-more{margin:10px 0 0;font-size:.9rem}
.dpa-src{margin-left:10px;opacity:.75}
.dpa-tag{display:inline-block;font-size:.72rem;padding:2px 8px;border-radius:999px;vertical-align:middle}
.dpa-tag.paused{background:#FFF7E6;border:1px solid #F0C36D;color:#7a5200}
.dpa-county{padding:26px 0;border-top:1px solid var(--line)}
.dpa-also{columns:2;font-size:.95rem}
.js-dpa .dpa-county{display:none}.js-dpa .dpa-county.on,.js-dpa.dpa-all .dpa-county{display:block}
</style>"""

SCRIPT = """<script>
(function(){var root=document.documentElement;root.classList.add('js-dpa');
var sel=document.getElementById('dpa-county'),all=document.getElementById('dpa-all'),msg=document.getElementById('dpa-msg');
function show(id,scroll){root.classList.remove('dpa-all');document.querySelectorAll('.dpa-county').forEach(function(s){s.classList.toggle('on',s.id===id)});
var el=document.getElementById(id);if(!el)return;sel.value=id;msg.textContent='Showing '+el.getAttribute('data-county')+' County. ';
if(history.replaceState)history.replaceState(null,'','#'+id);if(scroll)el.scrollIntoView({behavior:'smooth',block:'start'});
if(window.gtag)gtag('event','dpa_county_select',{county:el.getAttribute('data-county')});}
sel.addEventListener('change',function(){if(sel.value)show(sel.value,true)});
all.addEventListener('click',function(e){e.preventDefault();root.classList.add('dpa-all');msg.textContent='Showing all 67 counties. ';});
document.querySelectorAll('.dpa-az a').forEach(function(a){a.addEventListener('click',function(e){e.preventDefault();show(a.getAttribute('href').slice(1),true)})});
var h=location.hash.slice(1);if(h.indexOf('county-')===0&&document.getElementById(h))show(h,true);
})();
function dpaQuote(c){if(window.gtag)gtag('event','dpa_quote_click',{county:c});return goQuote();}
</script>"""


def page(domain):
    d = json.load(open(os.path.join(ROOT, "content", "dpa_counties.json")))
    url = domain + URL
    counties = d["counties"]
    opts = "".join(f'<option value="{slug(c["name"])}">{esc(c["name"])} County</option>' for c in counties)
    az = "".join(f'<a href="#{slug(c["name"])}">{esc(c["name"])}</a>' for c in counties)
    picker = f"""{STYLE}<div class="dpa-pick" id="finder">
<h2 style="margin-top:0">Find down payment help in your county</h2>
<label for="dpa-county">Where in Florida are you buying?</label>
<select id="dpa-county"><option value="">Choose a county</option>{opts}</select>
<p style="margin:12px 0 0;font-size:.92rem"><span id="dpa-msg" aria-live="polite"></span><a href="#counties" id="dpa-all">Show all counties</a></p>
<div class="dpa-az" aria-label="Florida counties A to Z">{az}</div>
<p style="margin:14px 0 0;font-size:.85rem;opacity:.8">Program details checked {esc(d["checked_label"])} against Florida Housing, eHousingPlus and county websites. Funding opens and closes during the year, so we confirm what's available when you apply.</p>
</div>"""
    county_html = (f'<h2 id="counties">Down payment assistance by Florida county</h2>'
                   f'<p>Pick your county above, or browse all 67 below. Each county lists its local programs first, then the statewide programs.</p>'
                   + "".join(_county(c, d) for c in counties) + SCRIPT)
    how = ("<h2>How to get down payment assistance in Florida</h2><ol>"
           "<li><strong>Get pre-approved.</strong> <a href=\"https://southernhl.co\" target=\"_blank\" rel=\"noopener\">Apply online</a> or call "
           "<a href=\"tel:+13526221521\">352-622-1521</a>. We check the state, county and Luminate Bank programs you may qualify for at the same time.</li>"
           "<li><strong>Compare your options.</strong> We show the cost of each program side by side, including any second mortgage, before you choose.</li>"
           "<li><strong>Take a homebuyer class if required.</strong> Florida Housing, the county HFAs and most SHIP programs require one before closing.</li>"
           "<li><strong>Shop and close.</strong> The assistance is applied at closing, and we handle the program paperwork.</li></ol>"
           "<p><small>Southern Home Loans, a division of Luminate Bank (NMLS# 1281698). Brandon Crysler, Branch Manager (NMLS# 162096). "
           "Program terms, amounts and funding are set by each program, change without notice and may run out. Not all buyers will qualify. "
           "All loans are subject to credit approval and underwriting. This is not a commitment to lend. Equal Housing Lender. "
           f"Program information as of {esc(d['checked_label'])}.</small></p>")
    title = "Florida Down Payment Assistance by County | All 67 Counties"
    desc = ("Find down payment assistance in your Florida county: Hometown Heroes, FL Assist, county HFA and SHIP programs, and Luminate Path. "
            "Checked December 2026.")
    h1 = "Florida Down Payment Assistance by County"
    faqs = FAQS
    graph = [
        {"@type": "WebPage", "@id": url + "#webpage", "url": url, "name": title, "description": desc,
         "isPartOf": {"@id": domain + "/#website"}, "publisher": {"@id": domain + "/#organization"}, "inLanguage": "en-US",
         "dateModified": d["checked"], "breadcrumb": {"@id": url + "#breadcrumb"},
         "about": [{"@type": "Thing", "name": "Down payment assistance"}, {"@type": "State", "name": "Florida"}],
         "mentions": [{"@type": "GovernmentOrganization", "name": "Florida Housing Finance Corporation", "url": "https://www.floridahousing.org/"}],
         "spatialCoverage": [{"@type": "AdministrativeArea", "name": f"{c['name']} County, Florida"} for c in counties]},
        {"@type": "BreadcrumbList", "@id": url + "#breadcrumb", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": domain + "/"},
            {"@type": "ListItem", "position": 2, "name": h1, "item": url}]},
    ]
    jsonld = [json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, separators=(",", ":")),
              json.dumps({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
                  {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs]},
                  ensure_ascii=False, separators=(",", ":"))]
    image = "/wp-content/uploads/2022/05/Down-Payment-Assistance.jpg"
    return {
        "url": URL, "kind": "page", "title": title, "description": desc, "canonical": url,
        "robots": "follow, index, max-snippet:-1, max-video-preview:-1, max-image-preview:large",
        "meta": ['<meta content="en_US" property="og:locale"/>', '<meta content="article" property="og:type"/>',
                 '<meta content="Southern Home Loans | Luminate Bank" property="og:site_name"/>',
                 f'<meta content="{d["checked"]}" property="article:modified_time"/>'],
        "jsonld": jsonld, "image": image, "modified": d["checked"], "h1": h1,
        "hero": {"h1": h1, "eyebrow": "Down Payment Assistance Finder",
                 "lead": "Choose your county to see the state, county and lender programs that can help with your down payment and closing costs, "
                         "then let us check which ones you qualify for.",
                 "image": "/wp-content/uploads/2022/05/Down-Payment-Assistance-768x430.jpg"},
        "sections": [picker, _statewide(d), _hfa_table(d), county_html, how],
        "faqs": faqs,
    }
