import hashlib
import os
import datetime, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from gen_chrome import (head, header, FOOTER, SAFETY_BANNER, breadcrumb,
                        PERSON_NODE, PERSON_ID, SITE, BASE)

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = pathlib.Path(os.environ.get("ICE_OUT", str(ROOT / "public" / "michigan-ice")))
(OUT / "regions").mkdir(parents=True, exist_ok=True)
# Moved forward 2026-10-06: root and regional pages gained publisher references to the
# existing canonical Person entity. This identity metadata changed on those seven pages.
ICE_ROOT_DATE_MODIFIED = "2026-11-23" # Region descriptions revised for current-season search intents.
# Sub-pages (ice safety, freezing degree days, ice cover history) gained their
# dateModified on 2026-08-25. Keep this separate from the root/region date: the stamper
# only corrects stamps FORWARD, so an overstated date would never be walked back.
ICE_SUBPAGE_DATE_MODIFIED = "2026-10-24"
ICE_HISTORY_DATE_MODIFIED = "2026-11-25"  # Only the history page changes this date.
ICE_HUB_DATE_MODIFIED = "2026-12-15"  # Local chooser on the hub. Region content is unchanged.
ICE_HUB_SEARCH_PREVIEW = {
    "url": "https://chrisizworski.com/assets/visual-discovery/michigan-ice-social.jpg",
    "type": "image/jpeg",
    "width": 1200,
    "height": 630,
    "alt": "Ice-covered Tawas Bay, Lake Huron, Michigan, January 2024. Historical NOAA photograph; not current conditions.",
}
ICE_HUB_DISCOVER_IMAGE = "https://chrisizworski.com/assets/visual-discovery/michigan-ice-discover.jpg"
ICE_HUB_PHOTO_SOURCE_PAGE = "https://commons.wikimedia.org/wiki/File:Ice_cover_on_Tawas_Bay.jpg"
ICE_HUB_PHOTO_CREDIT = "Gabrielle Farina / NOAA Great Lakes Environmental Research Laboratory"
ICE_HUB_PHOTO_RIGHTS = "Public domain: U.S. federal government work; NOAA employee official-duty photograph."

REGIONS = [
    dict(
        slug="saginaw-bay", name="Saginaw Bay", short="Saginaw Bay",
        acis="KMBS", acisName="Saginaw MBS International Airport",
        nws="KMBS", lake="huron", lakeName="Lake Huron",
        access="Linwood, Pinconning, Quanicassee, Sebewaing, Bay Port, Caseville",
        cameras=["windy-bay-city-yacht-club", "windy-caseville"],
        blurb=("The largest and most heavily fished ice sheet in Michigan, and the one that puts the most people in "
               "the water. Saginaw Bay is shallow, wide open to wind, and it freezes and breaks up faster than almost "
               "anything else in the state. That combination is exactly what makes it productive and exactly what "
               "makes it dangerous."),
        detail=("Because the bay is shallow it gives up heat quickly, so it can lock up hard in a short cold stretch "
                "well before deeper water does. The same shallowness and the open fetch mean a single day of strong "
                "wind can shear the sheet, open leads a mile offshore, and push pressure ridges up overnight. People "
                "who were on good ice in the morning have been cut off from shore by afternoon. The Coast Guard flies "
                "rescues off this bay most winters, and the pattern is almost always the same: solid ice near shore, a "
                "working crack that opened with an offshore wind, and a group of anglers on the wrong side of it."),
        notes=[
            ("Offshore wind is the specific hazard", "A west or southwest wind on Saginaw Bay pushes ice away from the "
             "west shore. That is the setup that opens leads behind people. Check wind direction before you walk out, "
             "not just temperature."),
            ("Shallow means fast both ways", "The bay makes ice quickly in a cold snap and loses it just as quickly in "
             "a thaw. Cold accumulation from two weeks ago tells you very little about today if it has been above "
             "freezing since."),
            ("The DNR singles out Great Lakes bays", "Michigan DNR states plainly that ice covering the bays of the "
             "Great Lakes will always be more fragile than inland lake ice at the same thickness. This is that ice."),
        ],
    ),
    dict(
        slug="houghton-lake", name="Houghton Lake", short="Houghton Lake",
        acis="KHTL", acisName="Houghton Lake, Roscommon County",
        nws="KHTL", lake=None, lakeName=None,
        access="Houghton Lake town accesses, Prudenville, North Shore",
        cameras=["windy-houghton-lake"],
        blurb=("The largest inland lake in Michigan and the center of the state's ice fishing culture. Shallow, "
               "wind exposed for an inland lake, and surrounded by more shanties in February than anywhere else "
               "in Michigan."),
        detail=("Houghton Lake averages only around twenty feet deep, which is why it freezes early relative to the "
                "deep northern lakes and why the ice fishing tradition here is so entrenched. There is no satellite "
                "ice product for inland lakes at this scale, so the only signal this page can honestly offer is "
                "accumulated cold from the Houghton Lake climate station, which sits essentially on the water. That "
                "is a real signal for whether ice should be forming, and it is not a measurement of the ice."),
        notes=[
            ("No satellite coverage here", "The NOAA ice cover product covers the Great Lakes, not inland lakes. For "
             "Houghton Lake this page shows accumulated cold only, and says so rather than implying more."),
            ("Shallow and early", "At roughly twenty feet average depth this lake gives up heat fast and typically "
             "locks up ahead of the deeper northern lakes."),
            ("Crowds are their own hazard", "Heavy shanty and vehicle traffic concentrates load and cuts holes across "
             "the sheet. Popular does not mean safe."),
        ],
    ),
    dict(
        slug="lake-st-clair", name="Lake St. Clair", short="Lake St. Clair",
        acis="KDET", acisName="Detroit City Airport",
        lake="stclair", lakeName="Lake St. Clair", nws="KDET",
        access="Metro Beach, Selfridge, Anchor Bay, Fair Haven, Algonac",
        blurb=("Shallow, current driven, and the closest hard water to several million people. Lake St. Clair produces "
               "excellent perch and pike ice fishing and it has some of the least forgiving ice in the state because "
               "of the flow moving through it."),
        detail=("St. Clair is essentially a wide spot in a river system. Water moves through it constantly on its way "
                "from Lake Huron to the Detroit River, and moving water undermines ice from below where you cannot see "
                "it. The DNR specifically warns that ice formed over current is often dangerous, and this entire lake "
                "is over current. Anchor Bay in the northeast is the traditional ice fishing water because flow there "
                "is weakest, and even that varies year to year."),
        notes=[
            ("The whole lake is over current", "Flow undermines ice from underneath and leaves thickness that looks "
             "fine from the top. This is the single most important fact about ice on St. Clair."),
            ("Anchor Bay is the traditional water", "It sits away from the main flow path, which is why the ice "
             "fishing concentrates there. That is a relative statement, not an assurance."),
            ("Freighter tracks reopen", "Shipping keeps channels open and moving. Stay far off any track and any lead "
             "that lines up with one."),
        ],
    ),
    dict(
        slug="little-bay-de-noc", name="Little Bay de Noc", short="Little Bay de Noc",
        acis="KESC", acisName="Escanaba, Delta County Airport",
        lake="michigan", lakeName="Lake Michigan", nws="KESC",
        access="Escanaba, Gladstone, Kipling, Ford River",
        blurb=("The Upper Peninsula walleye destination, and the coldest of the regions on this page. Little Bay de "
               "Noc is a long protected arm off northern Lake Michigan that reliably makes better ice than anything "
               "in the Lower Peninsula, for the simple reason that it is much colder for much longer."),
        detail=("The protected shape and the northern latitude mean this bay accumulates cold earlier and holds it "
                "later than any of the southern waters. It also draws destination anglers from several states, which "
                "means a lot of people on the ice who do not know the local hazards. The Escanaba River and Ford "
                "River mouths carry current and are the usual soft spots, and the outer bay opens to Green Bay "
                "proper where wind driven ice movement is a real factor."),
        notes=[
            ("Colder and longer", "This is the most reliable ice season of the regions here, which is why it draws "
             "destination traffic. Reliable is not the same as uniform."),
            ("River mouths are the soft spots", "The Escanaba and Ford river mouths carry current under the ice. "
             "Treat any river influence as suspect regardless of the surrounding sheet."),
            ("The outer bay moves", "Where Little Bay de Noc opens toward Green Bay, wind can move ice. The protected "
             "inner bay behaves very differently from the outer end."),
        ],
    ),
    dict(
        slug="grand-traverse-bay", name="Grand Traverse Bay", short="Grand Traverse Bay",
        acis="KTVC", acisName="Traverse City Cherry Capital Airport",
        lake="michigan", lakeName="Lake Michigan", nws="KTVC",
        access="Suttons Bay, Bowers Harbor, Elk Rapids, Northport",
        blurb=("Deep, cold, and the least likely of these waters to lock up. Grand Traverse Bay only makes broad ice "
               "in genuinely hard winters, and when it does the whitefish and lake trout fishing is worth the wait."),
        detail=("The bay runs several hundred feet deep in places, and deep water holds an enormous amount of heat. "
                "That thermal mass means Grand Traverse Bay resists freezing long after shallower water has locked up, "
                "and in mild winters the main basin never freezes at all. What does freeze, and freezes first, is the "
                "shallow protected water: Suttons Bay, Bowers Harbor, the far south end of the west arm. Those are the "
                "traditional ice destinations and they are the only parts worth watching in most years."),
        notes=[
            ("Depth resists ice", "Several hundred feet of water holds heat. In a mild winter the main basin simply "
             "does not freeze, and no amount of cold in December changes that quickly."),
            ("The protected pockets go first", "Suttons Bay, Bowers Harbor, and the south end of the west arm are "
             "where ice forms and where the fishing happens."),
            ("Lake wide numbers mislead here", "A Lake Michigan cover percentage is dominated by the far north and "
             "the shallows elsewhere. It says very little about this specific bay."),
        ],
    ),
    dict(
        slug="burt-mullett", name="Burt and Mullett Lakes", short="Burt and Mullett",
        acis="KAPN", acisName="Alpena County Regional Airport",
        lake=None, lakeName=None, nws="KAPN",
        access="Indian River, Topinabee, Alanson, Mullett Lake Village",
        blurb=("Two large deep northern inland lakes connected by the Inland Waterway, known for walleye, perch, and "
               "a genuine big fish reputation. Deeper than Houghton, later to freeze, and complicated by the current "
               "moving between them."),
        detail=("Burt and Mullett are part of a connected chain, and chain of lakes systems are called out by the DNR "
                "as specifically unpredictable because water moves between the basins. The Indian River stretch "
                "between them carries current all winter and is never trustworthy. Both lakes are deep enough that "
                "they take real cold to lock up, and both have spring holes and inlet influence that keep local "
                "thickness inconsistent even in a hard winter."),
        notes=[
            ("Chain of lakes means moving water", "The DNR flags chain systems as unpredictable for exactly this "
             "reason. The connecting water between Burt and Mullett is the hazard, not the open basins."),
            ("No satellite coverage", "These are inland lakes with no NOAA ice product. Accumulated cold is the only "
             "signal here, and this page will not pretend otherwise."),
            ("Deep water, later ice", "Both lakes are deep enough to resist early freeze up. Expect them to trail "
             "the shallow waters by weeks."),
        ],
    ),
]

REGION_DECISIONS = {
    "saginaw-bay": {
        "behavior": "Shallow, wind-exposed Great Lakes bay that can respond quickly to both cold and thaw.",
        "watch": "Wind direction, working cracks, and rapid nearshore-to-offshore differences.",
        "remote": "Accumulated cold + Lake Huron satellite context + surface cameras.",
        "questions": [
            ("Why can Saginaw Bay ice conditions change so quickly?", "The bay is shallow enough to lose heat quickly, but its wide open fetch also lets wind move and fracture a sheet. A cold total can describe the season while today's wind changes the trip decision in hours."),
            ("What does the Lake Huron ice percentage tell me about Saginaw Bay?", "It is parent-lake context only. NOAA's lake-wide Lake Huron number does not measure the bay, a shoreline access, a crack, or the ice where an angler plans to stand."),
            ("What should I check after the cold number?", "Check current wind direction and the available surface cameras, then verify conditions locally. On the west shore, offshore wind is a specific concern even after a long cold stretch."),
        ],
    },
    "houghton-lake": {
        "behavior": "Large but relatively shallow inland lake that generally responds to sustained cold earlier than deeper northern basins.",
        "watch": "Thaw cycles, local variation, and concentrated shanty or vehicle traffic.",
        "remote": "Accumulated cold + nearby weather + surface camera; no satellite lake-ice product.",
        "questions": [
            ("Why does Houghton Lake often freeze before deeper northern lakes?", "Its relatively shallow water gives up stored heat faster than a deep basin. That makes accumulated cold especially useful for screening the season, but it still does not measure local ice."),
            ("Is there satellite ice coverage for Houghton Lake?", "No comparable NOAA lake-ice product exists for this inland lake. This report intentionally uses accumulated cold, nearby weather, and a surface view without pretending they are a thickness measurement."),
            ("What can change Houghton Lake conditions fastest?", "Warm spells and heavy use matter. A prior cold total remains historical context after a thaw, and concentrated traffic can stress one part of a sheet differently from another."),
        ],
    },
    "lake-st-clair": {
        "behavior": "Shallow lake inside a flowing river system, so current is part of the ice problem everywhere.",
        "watch": "Current, channels, river influence, and shipping-related open water.",
        "remote": "Accumulated cold + Lake St. Clair satellite context + current weather.",
        "questions": [
            ("Why is Lake St. Clair ice different from a normal inland lake?", "Water is continually moving through the lake from Lake Huron toward the Detroit River. Current can undermine ice from below, so a cold winter does not remove the local flow hazard."),
            ("Why do anglers watch Anchor Bay first?", "Anchor Bay is away from the strongest main flow and is the traditional hard-water area. That is a relative geographic pattern, not a statement that the ice there is safe."),
            ("What should I distrust most on Lake St. Clair?", "Uniform-looking surface conditions. Current, channels, river influence, and freighter tracks can make nearby areas behave differently even when the air temperature is the same."),
        ],
    },
    "little-bay-de-noc": {
        "behavior": "Protected northern Lake Michigan bay with a long cold season and important river-mouth and outer-bay differences.",
        "watch": "Escanaba and Ford river mouths plus wind-driven movement toward the outer bay.",
        "remote": "Accumulated cold + Lake Michigan satellite context + current weather.",
        "questions": [
            ("Why does Little Bay de Noc usually build winter ice earlier than southern Michigan waters?", "Northern latitude and the protected bay shape allow it to accumulate cold earlier and hold it longer. The inner and outer bay still behave differently."),
            ("Where are the obvious remote-data blind spots?", "River mouths and local current. A Lake Michigan cover percentage and an Escanaba weather station cannot describe the ice beside the Escanaba or Ford river mouths."),
            ("What can change the outer bay quickly?", "Wind. Where Little Bay de Noc opens toward Green Bay, the sheet is more exposed to movement than the protected inner bay."),
        ],
    },
    "grand-traverse-bay": {
        "behavior": "Deep Great Lakes bay with large thermal mass; protected shallow pockets can behave very differently from the main basin.",
        "watch": "Depth and the difference between protected pockets and the open main basin.",
        "remote": "Accumulated cold + Lake Michigan satellite context + current weather.",
        "questions": [
            ("Why is Grand Traverse Bay slow to freeze?", "The main basin is very deep and stores far more heat than a shallow inland lake or bay. Sustained cold has to overcome that thermal mass before broad ice can develop."),
            ("Which parts are worth watching first in a hard winter?", "The traditional early-watch areas are protected, shallower water such as Suttons Bay, Bowers Harbor, and the far south end of the west arm. That is a freeze pattern, not a safety rating."),
            ("Why can the Lake Michigan ice percentage mislead here?", "The lake-wide number includes far-northern and shallow areas elsewhere. It is useful regional context but cannot tell you whether a specific Grand Traverse Bay pocket has ice."),
        ],
    },
    "burt-mullett": {
        "behavior": "Two deep inland lakes in a connected waterway, so depth delays freeze-up and connecting flow creates local uncertainty.",
        "watch": "Indian River and other current or inlet influence between the basins.",
        "remote": "Accumulated cold + nearby weather; no satellite lake-ice product.",
        "questions": [
            ("Why do Burt and Mullett Lakes freeze later than Houghton Lake?", "They are deeper and hold more heat, so they need a longer cold run before broad freeze-up. The connected waterway adds moving-water complications on top of the depth."),
            ("Is there satellite ice coverage for Burt or Mullett Lake?", "No comparable NOAA lake-ice product exists for these inland lakes. The remote screen is accumulated cold and nearby weather, not observed local ice."),
            ("What is the clearest local hazard in this chain?", "Moving water between the lakes. The Indian River connection and other inlet or spring influence can create conditions that do not match the open basin."),
        ],
    },
}

(pathlib.Path(__file__).resolve().parent / "regions.json").write_text(json.dumps(REGIONS, indent=1))


# Typical freeze-up and ice-out dates for inland lakes, from a USGS modeled data
# release (public domain). Static: the table works without JavaScript; a small
# inline script only compares today's calendar date with each lake's usual window.
LAKE_FREEZE = json.loads(
    (pathlib.Path(__file__).resolve().parent / "data" / "lake-freeze-typical.json").read_text())


def _day_label(n):
    """Fixed non-leap calendar day number (above 365 = following January) to 'Dec 3'."""
    n = n - 365 if n > 365 else n
    d = datetime.date(2001, 1, 1) + datetime.timedelta(days=n - 1)
    return d.strftime("%b ") + str(d.day)


def _lake_by_name(name):
    return next(l for l in LAKE_FREEZE["lakes"] if l["name"] == name)


def typical_freeze_section():
    lakes = LAKE_FREEZE["lakes"]
    rows = "".join(
        f'<tr data-freeze-early="{l["freezeDay"]["early"]}" data-freeze-late="{l["freezeDay"]["late"]}" '
        f'data-out-early="{l["iceOutDay"]["early"]}" data-out-late="{l["iceOutDay"]["late"]}">'
        f'<td>{l["name"]}<div style="font-size:11px;color:#5c7280">{l["county"]} '
        f'{"counties" if " and " in l["county"] else "County"}'
        f'{"; pre-2020 model" if l["name"] == "Sanford Lake" else ""}</div></td>'
        f'<td class="num">{_day_label(l["freezeDay"]["typical"])}</td>'
        f'<td class="num">{_day_label(l["freezeDay"]["early"])} to {_day_label(l["freezeDay"]["late"])}</td>'
        f'<td class="num">{_day_label(l["iceOutDay"]["typical"])}</td>'
        f'<td data-f="typical-now">&mdash;</td></tr>'
        for l in lakes)
    src = LAKE_FREEZE["source"]
    return (
        '<section id="typical-freeze-section" aria-labelledby="typical-freeze"><h2 id="typical-freeze">When do Michigan inland lakes usually freeze?</h2>'
        f'<p>Historical model estimates for {len(lakes)} Michigan inland lakes, based on observed weather from 1980 to 2015. '
        '<strong>Not current ice conditions, a forecast, or a safety assessment.</strong> The final column compares the calendar date '
        'with historical modeled windows, not with ice observed today. For this season, see the accumulated cold and available observations above.</p>'
        '<p class="note" id="sanford-climatology-note"><strong>Sanford Lake:</strong> These estimates predate the 2020 dam failures and reconstruction. The lake reached its maximum legal level on May 8, 2026, according to the <a href="https://www.four-lakes-taskforce-mi.com/sanford-dam.html">Four Lakes Task Force</a>. Historical modeled dates may not represent the restored lake.</p>'
        '<p class="note">On a narrow screen, scroll the table sideways to see all columns.</p>'
        '<div class="tbl-wrap" role="region" aria-label="Historical modeled inland lake ice dates" tabindex="0"><table id="typical-freeze-table" aria-describedby="typical-freeze-note"><thead><tr>'
        '<th>Lake</th><th>Median freeze-up</th><th>Middle half of winters</th><th>Median ice-out</th>'
        '<th>Calendar vs history</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        '<p class="note" id="typical-freeze-note">Freeze date is the first ice-covered day; ice-out is the first '
        'open-water day. "Middle half" means half of the modeled winters froze between those dates. '
        'These are modeled, not observed. In the <a href="https://doi.org/10.1038/sdata.2017.53">Wisconsin validation</a>, freeze onset had a root mean square error (RMSE) of 12.3 days and a mean absolute error of 8.0 days; ice breakup had an RMSE of 7.85 days and a mean absolute error of 5.7 days. This is not Michigan-specific validation. The modeled period ends in 2015. Burt, Mullett, Torch, Charlevoix '
        'and other big, deep lakes are not in this dataset, and the Great Lakes bays are not either. A usual '
        'freeze date never means the ice is safe. Source: '
        f'<a href="{src["url"]}">USGS data release {src["doi"]}</a> ({src["authors"].split(",")[0]} and others), '
        'public domain.</p>'
        # No '<' inside this inline script: the creator-attribution HTML scanner reads '<x' as a tag.
        '<script>(function(){var t=document.getElementById("typical-freeze-table");if(!t)return;'
        'var p={};new Intl.DateTimeFormat("en-US",{timeZone:"America/Detroit",month:"numeric",day:"numeric"})'
        '.formatToParts(new Date()).forEach(function(x){p[x.type]=Number(x.value);});'
        'var m=p.month,d=Math.min(p.day,m===2?28:31);'
        'var n=Math.round((Date.UTC(2001,m-1,d)-Date.UTC(2001,0,1))/864e5)+1;'
        'var day=6>=m?n+365:n;'
        't.querySelectorAll("tbody tr").forEach(function(r){var c=r.querySelector("[data-f=typical-now]");'
        'var fe=+r.dataset.freezeEarly,fl=+r.dataset.freezeLate,oe=+r.dataset.outEarly+365,ol=+r.dataset.outLate+365;'
        'var txt,cls="";'
        'if(fe>day){var k=fe-day;txt=k>45?"Historical freeze window is "+k+" days off":"Historical window opens in "+k+(k===1?" day":" days");}'
        'else if(fl>=day){txt="Within historical freeze window";}'
        'else if(oe>day){txt="Between historical freeze and ice-out windows";}'
        'else if(ol>=day){txt="Within historical ice-out window";}'
        'else{txt="After historical ice-out window";}'
        'c.innerHTML="";var b=document.createElement("span");b.className="badge"+(cls?" "+cls:"");'
        'b.textContent=txt;c.appendChild(b);});'
        'var note=document.getElementById("typical-freeze-note");'
        'if(note)note.insertAdjacentText("afterbegin","Calendar comparison only, not an ice observation. ");'
        '})();</script></section>'
    )


def typical_freeze_faq():
    h = _lake_by_name("Houghton Lake")
    g = _lake_by_name("Higgins Lake")
    return (
        '<h3>When does Houghton Lake usually freeze?</h3>'
        '<p>In the U.S. Geological Survey lake model for 1980 to 2015, Houghton Lake usually iced over around '
        f'{_day_label(h["freezeDay"]["typical"])}, and in half of those winters it froze between '
        f'{_day_label(h["freezeDay"]["early"])} and {_day_label(h["freezeDay"]["late"])}. Ice-out usually came '
        f'around {_day_label(h["iceOutDay"]["typical"])}. Deep lakes hold heat longer: nearby Higgins Lake '
        f'usually froze around {_day_label(g["freezeDay"]["typical"])}. These are modeled typical dates, not an '
        'observation of this winter, and the model can miss by a week or two. Check this season\'s accumulated '
        'cold above, and test the ice yourself every trip.</p>'
    )


def top_stats():
    return (
        '<div class="stat-row">'
        '<div class="stat"><div class="lbl">Season stage</div><div class="val mono" id="s-stage">...</div>'
        '<div class="sub">freeze progression</div></div>'
        '<div class="stat"><div class="lbl">Statewide cold</div><div class="val mono" id="s-afdd">...</div>'
        '<div class="sub">accumulated F days</div></div>'
        '<div class="stat"><div class="lbl">Great Lakes ice</div><div class="val mono" id="s-cover">...</div>'
        '<div class="sub" id="s-cover-sub">satellite cover</div></div>'
        '<div class="stat"><div class="lbl">Huron vs 54 year normal</div><div class="val mono" id="s-vsnorm">...</div>'
        '<div class="sub">for today</div></div>'
        '</div>'
    )


FISHING_TRIP = '''<link rel="stylesheet" href="/assets/winter-trip.css">
<details id="winter-trip" data-mode="fish" data-no-ads>
<summary><span><small>Michigan winter · My trip</small><strong>Ice fishing · What changed on my water?</strong></span></summary>
<div class="wt-body"><p>Ice thickness and strength are unknown. <a href="https://www.michigan.gov/dnr/education/safety-info/ice-safety">Michigan DNR ice guidance</a> · <a href="https://www.michigan.gov/dnr/things-to-do/fishing/weekly">Fishing reports when available</a> <a href="/michigan-ice/ice-safety.html">Open the full guide →</a></p></div>
</details>
<script type="module" src="/assets/winter-trip.js"></script>'''

def build_index():
    url = SITE + "/"
    image_id = url + "#primaryimage"
    image_alt = ICE_HUB_SEARCH_PREVIEW["alt"]
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "WebSite", "@id": SITE + "/#website", "name": "Michigan Ice Report", "url": SITE,
         "description": "Michigan ice conditions using freezing degree days, ten-year station normals, NOAA "
                        "lake-wide ice cover, and a 54-year Great Lakes ice climatology.",
         "author": {"@id": PERSON_ID}, "publisher": {"@id": PERSON_ID}},
        {"@type": "WebPage", "@id": url + "#webpage", "url": url,
         "isPartOf": {"@id": SITE + "/#website"},
         "name": "Michigan Ice Report: Accumulated Cold and Great Lakes Ice Cover",
         "description": "Live Michigan ice conditions across six waters using accumulated freezing degree days, "
                        "ten-year station normals, and a 54-year Great Lakes ice climatology.",
         "dateModified": ICE_HUB_DATE_MODIFIED,
         "inLanguage": "en-US", "author": {"@id": PERSON_ID}, "publisher": {"@id": PERSON_ID},
         "breadcrumb": {"@id": url + "#breadcrumb"},
         "primaryImageOfPage": {"@id": image_id}},
        {"@type": "ImageObject", "@id": image_id,
         "url": ICE_HUB_DISCOVER_IMAGE, "contentUrl": ICE_HUB_DISCOVER_IMAGE,
         "width": 1200, "height": 675, "encodingFormat": "image/jpeg",
         "caption": image_alt, "description": image_alt, "dateCreated": "2024-01",
         "creator": {"@type": "Person", "name": "Gabrielle Farina"},
         "copyrightHolder": {"@type": "Organization", "name": "United States Government"},
         "creditText": ICE_HUB_PHOTO_CREDIT, "copyrightNotice": ICE_HUB_PHOTO_RIGHTS,
         "acquireLicensePage": ICE_HUB_PHOTO_SOURCE_PAGE, "representativeOfPage": True},
        breadcrumb([("Michigan Ice Report", url)]),
        {"@type": "ItemList", "@id": url + "#waters", "name": "Michigan ice fishing waters tracked",
         "numberOfItems": len(REGIONS),
         "itemListElement": [
             {"@type": "ListItem", "position": i + 1, "name": r["name"],
              "url": f"{SITE}/regions/{r['slug']}.html"}
             for i, r in enumerate(REGIONS)]},
        PERSON_NODE,
    ]}

    rows = "".join(
        f'<tr id="row-{r["slug"]}">'
        f'<td><a href="/michigan-ice/regions/{r["slug"]}.html">{r["short"]}</a>'
        f'<div style="font-size:11px;color:#5c7280">{r["acisName"][:30]}</div></td>'
        f'<td class="num" data-f="afdd">...</td>'
        f'<td class="num" data-f="temp">...</td>'
        f'<td class="num" data-f="wind">...</td>'
        f'<td class="num" data-f="cover">...</td>'
        f'<td data-f="stage">...</td>'
        f'</tr>' for r in REGIONS)

    accs = "".join(
        f'<div class="tile"><h3><a href="/michigan-ice/regions/{r["slug"]}.html">{r["short"]}</a></h3>'
        f'<div class="acc" id="acc-{r["slug"]}">'
        f'<div class="acc-track"><div class="acc-fill" style="width:0%"></div>'
        f'<div class="acc-normal" style="left:0%"></div></div>'
        f'<div class="acc-legend"><span data-f="accnow">0</span><span data-f="accnorm">normal</span></div>'
        f'</div></div>' for r in REGIONS)

    tiles = "".join(
        f'<div class="tile"><h3><a href="/michigan-ice/regions/{r["slug"]}.html">{r["name"]}</a></h3>'
        f'<p>{r["blurb"][:210]}...</p></div>' for r in REGIONS)

    water_picker = "".join(
        f'<a href="/michigan-ice/regions/{r["slug"]}.html" data-water="{r["slug"]}" data-seasonal-action="open-water" '
        f'data-seasonal-persona="water-specific-angler" data-seasonal-placement="water-picker">'
        f'<span>{r["short"]}</span><small>{"Regional chart" if r["lake"] else "Weather only"}</small></a>' for r in REGIONS)

    comparison_rows = "".join(
        f'<tr><td><a href="/michigan-ice/regions/{r["slug"]}.html">{r["short"]}</a></td>'
        f'<td>{REGION_DECISIONS[r["slug"]]["behavior"]}</td>'
        f'<td>{REGION_DECISIONS[r["slug"]]["watch"]}</td>'
        f'<td>{REGION_DECISIONS[r["slug"]]["remote"]}</td></tr>'
        for r in REGIONS)

    index_footer = FOOTER.replace(
        'Built and maintained by <a href="https://chrisizworski.com/chris-izworski/">Chris Izworski</a>.',
        'Built by <a href="https://chrisizworski.com/chris-izworski/">Chris Izworski</a>.'
    ).replace(
        "</footer>",
        ' <span class="note">Photo: <a href="https://commons.wikimedia.org/wiki/File:Ice_cover_on_Tawas_Bay.jpg">'
        'Gabrielle Farina / NOAA Great Lakes Environmental Research Laboratory</a>, Tawas Bay, January 2024 '
        '(public domain). Historical image; not current conditions.</span></footer>'
    )

    body = (
        header("/", "Nov–Mar") +
        '<h1 class="page-title">Michigan ice conditions today</h1>'
        '<section class="seasonal-water-picker" id="water-picker" data-seasonal-module="ice-water-picker" '
        'aria-labelledby="water-picker-title" data-no-ads>'
        '<div class="water-prompt"><h2 id="water-picker-title">Choose your water</h2>'
        '<a href="https://chrisizworski.com/chris-izworski/" rel="author">By Chris Izworski</a></div>'
        '<div class="water-options">' + water_picker + '</div>'
        '<div class="water-detail" id="water-detail" hidden>'
        '<div role="status" aria-live="polite" aria-atomic="true" id="water-reading"></div>'
        '<div class="water-actions"><a id="water-full">Full report →</a>'
        '<button id="water-map" type="button" hidden>Show on map</button>'
        '<button id="water-save" type="button">Save here</button></div>'
        '<div id="water-feedback" role="status"></div></div>'
        '<p class="water-limit"><strong>No ice is safe ice.</strong> Charts show surface cover. '
        'Air temperatures and the cold index cannot tell you ice thickness or strength.</p></section>'
        + FISHING_TRIP +
        '<p class="lede" id="ice-current-answer"><strong>Michigan\'s ice-tracking season runs November through '
        'March.</strong> During that window, this report updates accumulated freezing degree days, nearby weather, '
        'and NOAA Great Lakes ice cover across six waters. From April through October, it reports off season rather '
        'than implying that ice exists.</p>'
        + SAFETY_BANNER
        + '<section class="seasonal-desk" data-seasonal-module="ice-trip-decisions" '
        'aria-labelledby="ice-trip-title">'
        '<div class="seasonal-desk__head"><div><span class="seasonal-desk__kicker">Screen the trip</span>'
        '<h2 class="seasonal-desk__title" id="ice-trip-title">What do you need to know first?</h2></div>'
        '<p class="seasonal-desk__note">Weather and satellite context only. Never a safety rating.</p></div>'
        '<div class="seasonal-desk__choices">'
        '<a class="seasonal-choice seasonal-choice--primary" href="#water-picker" '
        'data-seasonal-action="choose-water" data-seasonal-persona="water-specific-angler" '
        'data-seasonal-placement="hero"><span class="seasonal-choice__persona">Water already picked</span>'
        '<strong>Check one water</strong><span class="seasonal-choice__detail">Open its cold, wind, and data limits.</span></a>'
        '<a class="seasonal-choice" href="#the-read-card" data-seasonal-action="read-statewide-signal" '
        'data-seasonal-persona="trip-screener" data-seasonal-placement="hero">'
        '<span class="seasonal-choice__persona">Still deciding / statewide</span><strong>Read today\'s signal</strong>'
        '<span class="seasonal-choice__detail">See whether the season is ahead, behind, or off.</span></a>'
        '<a class="seasonal-choice" href="/michigan-ice/ice-safety.html" '
        'data-seasonal-action="open-safety-boundary" data-seasonal-persona="cautious-newcomer" '
        'data-seasonal-placement="hero"><span class="seasonal-choice__persona">New here / cautious</span>'
        '<strong>Read the safety boundary</strong><span class="seasonal-choice__detail">What the Michigan DNR actually says.</span></a>'
        '</div></section>'
        '<div class="card read" id="the-read-card"><div class="kicker">The read</div>'
        '<p style="margin:0;font-size:16px" id="the-read">Loading current conditions.</p>'
        '<p class="note" style="margin-top:10px" id="read-stamp"></p></div>'

        '<div id="ice-map-slot"></div>'

        + '<p class="note"><a href="/michigan-ice-caves/">Michigan ice caves &amp; frozen waterfalls: are they formed yet?</a> Compare Eben, mainland Grand Island views and winter waterfalls; weather is separate from confirmed formation.</p>'
        + top_stats() +
        '<p class="lede">Ice is not weather, it is history. A cold morning tells you almost nothing. What matters is '
        'how much cold has accumulated since freeze up, and whether this winter is running ahead of or behind normal. '
        'This compares accumulated cold across six Michigan waters with a ten year station normal, while Great '
        'Lakes ice cover is compared with a 54 year climatology.</p>'

        '<h2 id="season-cold">Season cold accumulation</h2>'
        '<p>The bar shows accumulated freezing degree days so far this season for each water. The marker is where a '
        'normal season sits on this calendar date. Ice growth follows the square root of accumulated cold, so this is '
        'the single most useful number for whether ice should be forming at all.</p>'
        '<div class="grid three">' + accs + '</div>'
        '<p class="note" id="acc-stamp">Loading daily temperature records.</p>'

        + typical_freeze_section() +
        '<h2 id="water-behavior">Which Michigan ice water behaves like what?</h2>'
        '<p>Before comparing numbers, compare the water. Depth, current, exposure, and the kind of remote data available determine what the same cold spell can mean in six different places.</p>'
        '<div class="tbl-wrap"><table><thead><tr><th>Water</th><th>Why it behaves differently</th><th>What can change the trip</th><th>Remote screen available</th></tr></thead><tbody>' + comparison_rows + '</tbody></table></div>'
        '<p class="note">This matrix is a decision shortcut, not a ranking and never a safety rating. Open the water page for its current readings, camera availability, and data limits.</p>'

        '<h2>Conditions by water</h2>'
        '<div class="tbl-wrap"><table><thead><tr>'
        '<th>Water</th><th>Season cold</th><th>Air temp</th><th>Wind</th><th>Lake ice</th><th>Stage</th>'
        '</tr></thead><tbody id="board">' + rows + '</tbody></table></div>'
        '<p class="note" id="board-stamp">Loading.</p>'

        '<p><em>Heading north? <a href="/up-north-michigan/">Check the rest of the trip before you drive</a>.</em></p>'
        '<div class="card"><div class="kicker">Winter companion</div><p style="margin:0"><strong>Snow instead of ice?</strong> <a href="https://chrisizworski.com/michigan-cross-country-skiing/">Compare Michigan XC ski trails</a> or open <a href="https://xcski.chrisizworski.com/">live XC conditions</a>. The ski system treats snow as a regional signal and operator grooming reports as trail truth.</p></div>'
        '<h2>What this site does and does not tell you</h2>'
        '<p>There are three separate things people mean when they ask about ice conditions, and only two of them can '
        'be answered with data from a distance.</p>'
        '<ul class="tight">'
        '<li><strong>Has it been cold enough for ice to form?</strong> This is answerable, and it is what the '
        'accumulated cold number is for. It comes from real daily temperature records at a station near each water.</li>'
        '<li><strong>Is there ice out there right now?</strong> Partly answerable on the Great Lakes, where NOAA '
        'publishes satellite derived ice cover. Not answerable on inland lakes, which have no comparable product, and '
        'the inland pages here say so.</li>'
        '<li><strong>Is the ice safe where I want to stand?</strong> Not answerable. Not by this site, not by any '
        'site, not by a forum post from yesterday. Michigan DNR rejects the inch thickness rule entirely because ice '
        'does not form uniformly, and thickness can change by feet within a few yards.</li>'
        '</ul>'
        '<p>The third question is the one that matters most and the only honest answer is a spud bar in your hands. '
        'Everything here is context for the drive, not permission to walk out.</p>'

        '<h2>The waters</h2>'
        '<p>Six waters, chosen because they carry most of Michigan ice fishing traffic and because they behave very '
        'differently from each other. A shallow wind exposed bay, a deep northern basin, a lake sitting on top of a '
        'river, and inland lakes with no satellite coverage at all.</p>'
        '<div class="grid two">' + tiles + '</div>'

        # The only tool on the network with no question surface at all. Every fact here is already
        # stated elsewhere on this page: the accumulated cold method, the ten year station normal,
        # the 54 year Great Lakes ice climatology, the six waters, and the DNR position on thickness rules. The
        # safety framing is kept exactly as the page already words it, because a confident answer
        # on this page could put someone on bad ice.
        '<h2>Common questions about Michigan ice</h2>'
        '<h3>Is the ice safe in Michigan right now?</h3>'
        '<p>Nothing on this page can tell you that, and no site can. Everything here is accumulated weather data '
        'and satellite observation, and none of it measures the ice under your feet. The Michigan DNR does not '
        'recognize a reliable inch thickness rule and states that ice on the bays of the Great Lakes will always be '
        'more fragile than ice on inland lakes. What accumulated cold can tell you is whether it has been cold '
        'enough, for long enough, for ice to have formed at all, and whether this winter is running ahead of or '
        'behind its ten year accumulated-cold normal. Separately, the parent Great Lake can be compared with its '
        '54 year ice-cover climatology. Those are useful screens before you drive north and useless substitutes for '
        'testing. Test with a spud bar or auger every few steps, on every trip, including water you fished last '
        'week and found solid.</p>'
        '<h3>How much cold does it take to make ice?</h3>'
        '<p>Ice formation tracks accumulated cold rather than any single cold morning, which is why one hard '
        'overnight freeze in December means much less than people expect. The measure used here is accumulated '
        'freezing degree days: every day below freezing adds to a running total from freeze up, and that total is '
        'compared against a ten year station average for the same date. A shallow, sheltered inland lake locks up on a '
        'modest total. A wide, wind exposed body like Saginaw Bay needs far more, because wind keeps the water '
        'moving and mixing, and moving water sheds cold instead of holding it. That is why two waters a hundred '
        'miles apart sit at completely different stages in the same week, and why a single statewide ice number '
        'would be worse than none at all.</p>'
        + typical_freeze_faq() +
        '<h3>Which Michigan lakes have satellite ice cover data?</h3>'
        '<p>NOAA provides two distinct Great Lakes products: a daily whole-lake GLERL ice-cover percentage, and '
        'a mapped NOAA/NWS USNIC ice-concentration analysis for selected waters including Saginaw Bay, '
        'Lake St. Clair, Little Bay de Noc, and Grand Traverse Bay. The regional chart describes geographic '
        'ice-cover categories, not measured ice thickness. Charts can be missing or too old to present as live. '
        'Houghton Lake and Burt and Mullett Lakes have no comparable NOAA regional chart, so their pages use '
        'observed nearby weather and accumulated cold, not remotely observed lake ice. Never apply a '
        'parent-lake average to a particular bay or shoreline.</p>'

        '<h2>More from the network</h2>'
        '<div class="anchor-list">'
        '<a href="/michigan-ice/ice-safety.html">Ice safety, and what the DNR actually says</a>'
        '<a href="/michigan-ice/freezing-degree-days.html">How accumulated cold predicts ice</a>'
        '<a href="/michigan-ice/ice-cover-history.html">Great Lakes ice cover today</a>'
        '<a href="https://greatlakeslevels.org">Great Lakes Levels</a>'
        '<a href="https://michigantroutreport.com">Michigan Trout Report</a>'
        '<a href="https://whitetail.chrisizworski.com">Michigan Whitetail Report</a>'
        '</div>'
        + index_footer
    )
    (OUT / "index.html").write_text(head(
        "Michigan Ice Report: Ice Cover Today | Chris Izworski",
        "Michigan ice report today for Saginaw Bay, Houghton Lake, Lake St. Clair and three more waters: "
        "season cold vs normal, NOAA ice cover and live wind.",
        url, ld, search_preview=ICE_HUB_SEARCH_PREVIEW,
        extra_css=(ROOT / "scripts" / "ice" / "water-picker.css").read_text()) + body)


def build_safety():
    url = SITE + "/ice-safety.html"
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "Article", "@id": url + "#article",
         "headline": "Michigan Ice Safety: What the DNR Actually Says",
         "description": "Michigan DNR rejects the standard inch thickness guide for ice safety. Here is what it says "
                        "instead, why Great Lakes bay ice is treated as more fragile, and how to test ice yourself.",
         "author": {"@id": PERSON_ID}, "publisher": {"@id": PERSON_ID},
         "dateModified": ICE_SUBPAGE_DATE_MODIFIED,
         "inLanguage": "en-US", "mainEntityOfPage": url,
         "isPartOf": {"@id": SITE + "/#website"}},
        breadcrumb([("Michigan Ice Report", SITE + "/"), ("Ice safety", url)]),
        PERSON_NODE,
    ]}
    body = (
        header("/ice-safety.html") +
        '<h1 style="font-size:30px;margin:22px 0 0">Michigan ice safety, and what the DNR actually says</h1>'
        '<p class="lede">Most ice safety pages reprint a thickness chart: four inches to walk, eight to drive. '
        'Michigan does not endorse that chart. Understanding why is more useful than memorizing it.</p>'

        '<div class="card warn"><div class="kicker">The state position</div>'
        '<p style="margin:0;font-size:16px">The Michigan DNR states that there is no reliable inch thickness rule for '
        'determining whether ice is safe, and that ice should be tested with a spud, needle bar, or auger. Its stated '
        'mantra is that no ice is safe ice.</p></div>'

        '<h2>Why Michigan rejects the thickness chart</h2>'
        '<p>The familiar chart exists because it is simple, and simplicity is exactly its problem. The DNR position is '
        'that ice seldom forms at a uniform rate, so a single number cannot describe a sheet. Three or four inches on '
        'a small sheltered pond with no inflow is a completely different material from the same measured thickness '
        'over a river with current, or over the open bays of the Great Lakes.</p>'
        '<p>The state is explicit on that last point, and it matters enormously for Michigan specifically: ice '
        'covering the bays of the Great Lakes will always be more fragile than the chart implies. Saginaw Bay, Little '
        'Bay de Noc, Grand Traverse Bay, and Anchor Bay on Lake St. Clair are all in that category. Four of the six '
        'waters tracked on this site are Great Lakes water.</p>'
        '<p>There is a second reason the chart misleads, and it has nothing to do with thickness. Ice quality varies '
        'as much as ice depth. New clear ice with a bluish tint is the strongest ice there is. Ice formed from melted '
        'and refrozen snow is the weakest, and a foot of that old air filled ice can be less trustworthy than a couple '
        'of inches of fresh black ice. A tape measure cannot tell the difference. Your eyes and a spud bar can.</p>'

        '<h2>What actually changes ice strength</h2>'
        '<ul class="tight">'
        '<li><strong>Current.</strong> Moving water erodes ice from underneath, where there is no visible sign. River '
        'mouths, narrows, connecting channels, and chain of lakes systems are all suspect. The DNR calls out chain '
        'systems as specifically unpredictable.</li>'
        '<li><strong>Snow cover.</strong> Snow insulates, which slows ice growth, and it adds weight to the sheet. It '
        'also hides everything: cracks, leads, pressure ridges, and thin patches.</li>'
        '<li><strong>Wind.</strong> On a big shallow bay, an offshore wind can shear a sheet and open a lead behind '
        'people who walked out on solid ice. This is the classic Saginaw Bay rescue scenario.</li>'
        '<li><strong>Springs and inflow.</strong> Groundwater and inlets create local soft spots that show no surface '
        'difference at all.</li>'
        '<li><strong>Age and thaw cycles.</strong> Ice that has melted and refrozen repeatedly is structurally worse '
        'than its thickness suggests, no matter how thick it measures.</li>'
        '<li><strong>Concentrated load.</strong> Vehicles, crowds of shanties, and groups standing together all '
        'concentrate weight in a way a single person walking does not.</li>'
        '</ul>'

        '<h2>How to test it yourself</h2>'
        '<p>The DNR guidance is to test thickness and quality with a spud bar, needle bar, or auger, and to keep '
        'testing as you go rather than once at the edge. Practical version:</p>'
        '<ul class="tight">'
        '<li>Check at the shoreline, then every few steps as you move out. Ice that is six or seven inches in one spot '
        'can be two a short distance away.</li>'
        '<li>Look at what comes out of the hole. Clear and bluish is the good case. White, granular, or layered is not.</li>'
        '<li>Measure properly. Hook the bottom edge of the ice with a tape rather than judging by how fast the auger '
        'went through, which consistently makes ice feel thicker than it is.</li>'
        '<li>Carry ice picks or claws where you can reach them with your hands, not in a bag.</li>'
        '<li>Wear a flotation device. A float suit is the single piece of gear most likely to change an outcome.</li>'
        '<li>Do not walk out in single file as a group, and do not stand together in one spot once you are out.</li>'
        '<li>Tell somebody on shore where you are going and when you will be back.</li>'
        '<li>Take a phone, and know that on a big bay you may not have signal where you are going.</li>'
        '</ul>'

        '<h2>The specific Michigan failure pattern</h2>'
        '<p>The recurring Saginaw Bay incident is not people walking onto obviously bad ice. It is people walking onto '
        'genuinely solid ice, fishing for several hours, and finding that an offshore wind opened a crack between them '
        'and shore while they were sitting. The ice they tested was fine. The ice they needed to walk back across was '
        'not there anymore.</p>'
        '<p>That failure mode is why wind direction belongs on an ice conditions page at all, and why this site shows '
        'it. If the wind is pushing ice away from the shore you parked on, that is a reason to reconsider regardless '
        'of how much cold has accumulated.</p>'

        '<h2>What this site is for</h2>'
        '<p>Accumulated cold tells you whether ice should be forming. Satellite cover tells you whether the lake is '
        'freezing at a large scale. Neither one measures the ice under your boots, and neither one can. Use this to '
        'decide whether the drive is worth it, then make the real decision on the ice with a spud bar in your hand.</p>'

        '<div class="anchor-list">'
        '<a href="https://www.michigan.gov/dnr/education/safety-info/ice">Michigan DNR ice safety</a>'
        '<a href="/michigan-ice/">Current conditions</a>'
        '<a href="/michigan-ice/freezing-degree-days.html">How accumulated cold works</a>'
        '<a href="/michigan-ice/regions/saginaw-bay.html">Saginaw Bay, where wind is the hazard</a>'
        '<a href="/michigan-ice/regions/lake-st-clair.html">Lake St. Clair, where current is the hazard</a>'
        '</div>'
        + FOOTER
    )
    (OUT / "ice-safety.html").write_text(head(
        "Michigan Ice Safety: No Reliable Inch Rule | Chris Izworski",
        "The Michigan DNR recognizes no reliable inch thickness rule. What it says instead, why Great Lakes bay "
        "ice is more fragile, and how to test with a spud bar.",
        url, ld) + body)


def build_method():
    url = SITE + "/freezing-degree-days.html"
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "Article", "@id": url + "#article",
         "headline": "Freezing Degree Days: How Accumulated Cold Predicts Ice Growth",
         "description": "What accumulated freezing degree days are, how the modified Stefan equation converts them to "
                        "an ice thickness estimate, and why that estimate overpredicts thin early season ice.",
         "author": {"@id": PERSON_ID}, "publisher": {"@id": PERSON_ID},
         "dateModified": ICE_SUBPAGE_DATE_MODIFIED,
         "inLanguage": "en-US", "mainEntityOfPage": url,
         "isPartOf": {"@id": SITE + "/#website"}},
        breadcrumb([("Michigan Ice Report", SITE + "/"), ("How it works", url)]),
        PERSON_NODE,
    ]}
    body = (
        header("/freezing-degree-days.html") +
        '<h1 style="font-size:30px;margin:22px 0 0">Freezing degree days, and how accumulated cold predicts ice</h1>'
        '<p class="lede">Ice thickness follows the square root of accumulated cold. That relationship is over a '
        'century old, it is used in real engineering work, and it has a specific weakness that matters a great deal '
        'for anyone standing on early season ice.</p>'
        + SAFETY_BANNER +
        '<h2>What a freezing degree day is</h2>'
        '<p>Take a day, average its high and low temperature, and subtract that average from 32 degrees Fahrenheit. A '
        'day averaging 22 degrees contributes 10 freezing degree days. A day averaging 40 degrees contributes negative '
        '8, because it takes heat back out of the sheet. Add those up across the winter and you get accumulated '
        'freezing degree days, usually written AFDD.</p>'
        '<p>That single running total captures something a thermometer reading cannot. Ice does not care what the '
        'temperature is this morning. It cares how much heat has left the water since freeze up, and AFDD is a direct '
        'proxy for exactly that. It is also why a warm spell is genuinely destructive rather than merely a pause: '
        'those days subtract.</p>'
        '<p>This site computes AFDD for each water from daily maximum and minimum temperature records at a nearby '
        'climate station, using the standard method of summing the daily differences from freezing across the season.</p>'

        '<h2>From accumulated cold to an ice thickness estimate</h2>'
        '<p>The relationship between AFDD and ice thickness is called the Stefan equation, after the physicist who '
        'derived it in 1891 for sea ice. In the form used by the US Army Corps of Engineers for practical work, '
        'thickness in inches equals a coefficient multiplied by the square root of AFDD in Fahrenheit degree days.</p>'
        '<p>The coefficient carries all of the local reality: how much snow is insulating the sheet, whether the water '
        'is windswept or sheltered, whether there is current. Corps guidance uses values in the range of roughly 0.5 '
        'for a snow covered sheltered sheet up to around 0.8 for a windy lake with little snow. As a worked example '
        'from that guidance, a coefficient of 0.6 applied to 300 accumulated freezing degree days predicts a sheet '
        'about 10 inches thick.</p>'
        '<p>The square root is the important part. It means ice growth decelerates. Getting the first four inches '
        'takes far less accumulated cold than adding the next four, because the ice itself insulates the water below '
        'from the air above. This is why a hard cold snap early in the season changes conditions dramatically and the '
        'same cold snap in February barely moves the number.</p>'

        '<div class="card warn"><div class="kicker">The weakness that matters most</div>'
        '<p style="margin:0;font-size:16px">Published work on this method notes that it overpredicts thickness for '
        'newly formed thin ice. The error runs in the dangerous direction, and it runs that way precisely during the '
        'early season window when people are most eager to get out. Treat any early season estimate as optimistic.</p>'
        '</div>'

        '<h2>Why this site shows the range and not a number</h2>'
        '<p>Because the coefficient depends on snow and wind and shelter, a single number would be false precision. '
        'This site shows accumulated cold as the primary figure, which is a measurement rather than a model, and gives '
        'the modeled thickness only as a range across plausible coefficients.</p>'
        '<p>Even that range assumes a uniform sheet, which never exists. Michigan DNR is direct about this: ice does '
        'not form at a uniform rate, and thickness can vary by feet within a few yards. A model built on a single air '
        'temperature record cannot know about the spring hole, the current seam, or the pressure ridge. Those are the '
        'things that actually put people in the water.</p>'

        '<h2>What the numbers mean in practice</h2>'
        '<div class="tbl-wrap"><table><thead><tr><th>Accumulated cold</th><th>What it implies</th><th>How to read it</th></tr></thead><tbody>'
        '<tr><td class="num">0 to 50</td><td>Little or no ice expected</td>'
        '<td>Early season or post thaw. Open water and skim ice.</td></tr>'
        '<tr><td class="num">50 to 150</td><td>Ice forming</td>'
        '<td>The most dangerous window. The model is least reliable here and it errs optimistic.</td></tr>'
        '<tr><td class="num">150 to 350</td><td>Ice building</td>'
        '<td>Sheets developing on shallow water. Deep and current driven water still unreliable.</td></tr>'
        '<tr><td class="num">350 to 700</td><td>Sustained cold</td>'
        '<td>Established ice on shallow waters in a normal winter. Local variation still governs.</td></tr>'
        '<tr><td class="num">700 and above</td><td>Hard winter accumulation</td>'
        '<td>Deep water begins locking up. Michigan reaches this in colder years.</td></tr>'
        '</tbody></table></div>'
        '<p class="note">These bands describe what the physics implies about formation, not whether any particular '
        'spot will hold you. Nothing in this table is a safety threshold.</p>'

        '<h2>Where the data comes from</h2>'
        '<p>Daily maximum and minimum temperatures come from the Applied Climate Information System, which serves the '
        'official daily climate record for United States stations. Current conditions come from the National Weather '
        'Service API. Great Lakes ice cover comes from NOAA GLERL, built on National Ice Center analyses.</p>'
        '<div class="anchor-list">'
        '<a href="https://www.rcc-acis.org/">Applied Climate Information System</a>'
        '<a href="https://www.glerl.noaa.gov/data/ice/">NOAA GLERL ice data</a>'
        '<a href="/michigan-ice/">Current conditions</a>'
        '<a href="/michigan-ice/ice-safety.html">Ice safety</a>'
        '<a href="/michigan-ice/ice-cover-history.html">54 year ice history</a>'
        '</div>'
        + FOOTER
    )
    (OUT / "freezing-degree-days.html").write_text(head(
        "Freezing Degree Days: How Cold Predicts Ice Thickness",
        "What freezing degree days are, how the modified Stefan equation turns them into an ice thickness "
        "range, and why it overpredicts thin early ice.",
        url, ld) + body)


def basin_daily_peak():
    """Compute the 54-year basin calendar-day mean peak from the pinned NOAA GLERL file.

    Keep the exact source columns, including NA and recorded 0, so this analysis
    remains auditable and deterministic without a network dependency at build time.
    NOAA source: https://www.glerl.noaa.gov/data/ice/glicd/daily/bas.txt
    """
    path = ROOT / "scripts" / "ice" / "data" / "noaa-basin-daily-1973-2026.txt"
    lines = path.read_text(encoding="utf-8").splitlines()
    years = [int(year) for year in lines[0].split()]
    if len(years) != 54 or years[0] != 1973 or years[-1] != 2026:
        raise ValueError("Unexpected NOAA basin climatology columns; review before updating the 54-year page")
    best = None
    for line in lines[1:]:
        cells = line.split()
        if len(cells) != len(years) + 1 or not cells[0][:3].isalpha():
            continue
        measured = [float(value) for value in cells[1:] if value != "NA"]
        if not measured or any(not (0 <= value <= 100) for value in measured):
            continue
        mean = sum(measured) / len(measured)
        if best is None or mean > best[1]:
            best = (cells[0], mean, len(measured))
    if best is None:
        raise ValueError("No valid basin climatology observations")
    import datetime
    date = datetime.datetime.strptime(best[0], "%b-%d").strftime("%B %-d")
    return date, best[1], best[2], len(years), years[0], years[-1]


def build_history():
    url = SITE + "/ice-cover-history.html"
    peak_day, peak_mean, peak_observations, n_years, first_year, last_year = basin_daily_peak()
    answer = (
        "Great Lakes ice cover today means the percentage of the five Great Lakes' combined surface that NOAA's "
        "Great Lakes Environmental Research Laboratory estimates is ice-covered. The daily NOAA GLERL analysis "
        "tracks broad lake and basin coverage, not thickness, strength, or conditions at a shoreline. "
        f"Across {n_years} recorded ice years ({first_year} to {last_year}) in the daily NOAA climatology, "
        f"the basin's average coverage reaches its seasonal high around {peak_day}, at {peak_mean:.1f} percent. "
        "That is an average of measured ice cover on a calendar date, not a forecast for this winter or a promise "
        "that any lake will freeze. A single day's percentage can swing dramatically from year to year because "
        "cold air, water temperature, wind, storms, and ice movement interact differently across shallow bays "
        "and deep open water. The record also has days without an observation. Those gaps are not zeros. "
        "Use the dated live comparison below for the current year, and check local official conditions "
        "separately before making any decision near ice."
    )
    assert 134 <= len(answer.split()) <= 167, "The static answer must stay 134-167 words"
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "Article", "@id": url + "#article",
         "headline": "Great Lakes ice cover today, against 54 years of record",
         "description": "How much of the Great Lakes is frozen today? Compare NOAA GLERL lake and basin percentages with 54 years of daily ice records.",
         "author": {"@id": PERSON_ID}, "publisher": {"@id": PERSON_ID},
         "dateModified": ICE_HISTORY_DATE_MODIFIED,
         "inLanguage": "en-US", "mainEntityOfPage": url,
         "isPartOf": {"@id": SITE + "/#website"}},
        breadcrumb([("Michigan Ice Report", SITE + "/"), ("Great Lakes ice cover today", url)]),
        PERSON_NODE,
    ]}
    body = (
        header("/ice-cover-history.html") +
        '<style>'
        '.ice-record-board{width:100%;border-collapse:collapse}'
        '.ice-record-board th,.ice-record-board td{padding:12px 9px;border-bottom:1px solid #d2e1e5;text-align:left;vertical-align:middle}'
        '.ice-record-board th{font-size:12px;color:#36505b;letter-spacing:.03em}'
        '.ice-record-board .ice-number{font:700 23px/1.1 system-ui,sans-serif;white-space:nowrap}'
        '.ice-record-board small{display:block;color:#3f5967;font-size:12px;margin-top:4px;line-height:1.4}'
        '.ice-range{position:relative;height:11px;border-radius:12px;background:#dbe9ed;min-width:128px;margin:7px 0}'
        '.ice-range .ice-fill{position:absolute;left:0;top:0;bottom:0;background:#327d91;border-radius:12px}'
        '.ice-range .ice-mean{position:absolute;top:-4px;height:19px;border-left:3px solid #ad6c28}'
        '.ice-range .ice-today{position:absolute;top:-3px;height:17px;border-left:3px solid #153d60}'
        '.ice-range-legend{display:flex;justify-content:space-between;gap:9px;color:#355666;font-size:11px}'
        '.ice-chart{width:100%;height:auto;display:block;background:#f6fafb;border:1px solid #d2e1e5;border-radius:10px}'
        '.ice-chart-legend{display:flex;flex-wrap:wrap;gap:15px;font-size:13px;color:#334b5c;margin-top:8px}'
        '.ice-chart-legend span::before{content:"";display:inline-block;width:16px;height:4px;vertical-align:middle;margin-right:5px;background:#154d72}'
        '.ice-chart-legend .ice-mean-key::before{background:#c17d35}'
        '.ice-chart-legend .ice-band-key::before{height:10px;background:#c3dbe5}'
        '.ice-chart-table{max-height:400px;overflow:auto}'
        '.ice-chart-table table{width:100%;border-collapse:collapse}'
        '.ice-chart-table th,.ice-chart-table td{padding:7px 10px;border-bottom:1px solid #d2e1e5;text-align:left}'
        '.ice-chart-table td:not(:first-child){font-variant-numeric:tabular-nums}'
        '#hist-offseason{padding:12px 14px;border-left:4px solid #ad6c28;background:#fff7e9}'
        '@media(max-width:610px){.ice-record-board th,.ice-record-board td{padding:10px 6px;font-size:12px}'
        '.ice-record-board .ice-number{font-size:20px}.ice-range{min-width:88px}'
        '.ice-range-legend{font-size:10px}}'
        '</style>'
        '<h1 style="font-size:30px;margin:22px 0 0">Great Lakes ice cover today, against 54 years of record</h1>'
        f'<p class="lede" id="hist-answer">{answer}</p>'
        + SAFETY_BANNER +
        '<section aria-labelledby="hist-board-heading">'
        '<h2 id="hist-board-heading">Today against the record</h2>'
        '<p class="note">NOAA GLERL measures the share of each whole lake covered by ice. '
        'A lake-wide percentage says nothing about the ice under a person\'s feet.</p>'
        '<p id="hist-detail" role="status" aria-live="polite">Checking NOAA daily observations and the historical record.</p>'
        '<p id="hist-offseason" role="status" hidden></p>'
        '<div class="tbl-wrap"><table class="ice-record-board">'
        '<thead><tr><th scope="col">Lake or basin</th><th scope="col">Current ice and rank</th>'
        '<th scope="col">Historical span and mean</th></tr></thead>'
        '<tbody id="hist-board"><tr><td colspan="3">Loading measured records.</td></tr></tbody>'
        '</table></div><p class="note" id="hist-stamp"></p></section>'
        '<section id="hist-observed-change" aria-labelledby="hist-change-heading">'
        '<h2 id="hist-change-heading">Where the ice is changing</h2>'
        '<p>Recent measured changes will appear when NOAA observations are available. Missing data does not mean zero ice.</p></section>'
        '<section aria-labelledby="hist-season-heading">'
        '<h2 id="hist-season-heading">How this ice year is unfolding</h2>'
        '<p>Follow measured daily ice cover against the long-term mean. The shaded range shows '
        'the lowest and highest recorded percentages for each date, not a prediction.</p>'
        '<p><label for="hist-lake-selector">Compare water: </label>'
        '<select id="hist-lake-selector">'
        '<option value="total">Five-lake total</option>'
        '<option value="superior">Lake Superior</option>'
        '<option value="michigan">Lake Michigan</option>'
        '<option value="huron">Lake Huron</option>'
        '<option value="erie">Lake Erie</option>'
        '<option value="ontario">Lake Ontario</option>'
        '</select></p>'
        '<figure><svg class="ice-chart" id="hist-chart" viewBox="0 0 960 300" '
        'role="img" aria-label="Seasonal NOAA Great Lakes ice cover compared with historic mean and range">'
        '<text x="38" y="40" fill="#355666">Loading NOAA ice cover record</text></svg>'
        '<figcaption class="ice-chart-legend">'
        '<span>Observed season</span><span class="ice-mean-key">54-year mean</span>'
        '<span class="ice-band-key">Historical min to max</span></figcaption></figure>'
        '<details><summary>Read the chart as a daily data table</summary>'
        '<div class="ice-chart-table"><table>'
        '<caption>Measured ice cover and historical bounds for each date, in percent</caption>'
        '<thead><tr><th>Date</th><th>This ice year</th><th>Mean</th><th>Min</th>'
        '<th>Max</th><th>Years recorded</th></tr></thead>'
        '<tbody id="hist-chart-data"><tr><td colspan="6">Loading data.</td></tr></tbody>'
        '</table></div></details>'
        '<noscript><p>Live comparisons require JavaScript. The NOAA historical analysis and its '
        'source remain available in the written answer above.</p></noscript>'
        '</section>'
        '<h2>Why the comparison changes from lake to lake</h2>'
        '<p>Shallow Lake Erie responds quickly to a sustained freeze, while deep water in Superior '
        'and Michigan can remain open much longer. Wind can spread, break or compress floating ice. '
        'Ontario, Huron and their sheltered bays have different shapes and exposure. A basin average '
        'does not describe an individual harbor or bay.</p>'
        '<p>Ice years are labeled by their January year. A 2026 ice year includes November and '
        'December 2025. The 54-year file includes years 1973 through 2026, but early and late dates '
        'have fewer measured values. Those gaps remain missing, not zero. The rank counts only '
        'winters measured on the same date.</p>'
        '<div class="anchor-list">'
        '<a href="https://www.glerl.noaa.gov/data/ice/glicd/daily/bas.txt">NOAA GLERL daily basin climatology</a>'
        '<a href="https://www.glerl.noaa.gov/data/ice/">NOAA GLERL ice data</a>'
        '<a href="/michigan-ice/">Michigan ice conditions</a>'
        '<a href="/michigan-ice/ice-safety.html">Michigan DNR ice safety guidance</a>'
        '</div>'
        + FOOTER
    )
    (OUT / "ice-cover-history.html").write_text(head(
        "Great Lakes Ice Cover Today vs Record | Chris Izworski",
        "How much of the Great Lakes is frozen today? Compare NOAA GLERL's five lake percentages and basin total with 54 years of historical ice data.",
        url, ld) + body)

def _access_label(r):
    # First named access point; skip a generic "town accesses" label in favor of the next named place.
    parts = [p.strip() for p in r['access'].split(',') if p.strip()]
    for p in parts:
        if 'accesses' not in p:
            return p
    return parts[0]


def build_region(r):
    url = f"{SITE}/regions/{r['slug']}.html"
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "WebPage", "@id": url + "#webpage", "url": url,
         "name": f"{r['name']} Ice Conditions",
         "description": f"Accumulated freezing degree days, current temperature and wind, and ice context for "
                        f"{r['name']}.",
         "isPartOf": {"@id": SITE + "/#website"},
         "dateModified": ICE_ROOT_DATE_MODIFIED,
         "inLanguage": "en-US", "author": {"@id": PERSON_ID}, "publisher": {"@id": PERSON_ID},
         "breadcrumb": {"@id": url + "#breadcrumb"}},
        breadcrumb([("Michigan Ice Report", SITE + "/"), (r["name"], url)]),
        PERSON_NODE,
    ]}
    notes = "".join(f'<div class="tile"><h3>{t}</h3><p>{d}</p></div>' for t, d in r["notes"])
    question_cards = "".join(
        f'<div class="tile"><h3>{question}</h3><p>{answer}</p></div>'
        for question, answer in REGION_DECISIONS[r["slug"]]["questions"])

    others = "".join(
        f'<div class="tile"><h3><a href="/michigan-ice/regions/{o["slug"]}.html">{o["short"]}</a></h3>'
        f'<p>{o["blurb"][:130]}...</p></div>'
        for o in REGIONS if o["slug"] != r["slug"])

    if r["lake"]:
        cover_line = (f'<div class="stat"><div class="lbl">{r["lakeName"]} ice</div>'
                      f'<div class="val mono" id="r-cover">...</div>'
                      f'<div class="sub">satellite cover</div></div>')
        cover_note = (f'Satellite ice cover shown here is for {r["lakeName"]} as a whole, not for this specific water. '
                      f'It is a directional signal about the lake, not a measurement of the ice where you fish.')
    else:
        cover_line = ('<div class="stat"><div class="lbl">Satellite ice</div>'
                      '<div class="val mono">n/a</div><div class="sub">inland lake</div></div>')
        cover_note = ('There is no NOAA satellite ice cover product for inland lakes at this scale. For this water the '
                      'only honest signal available from a distance is accumulated cold, and that is all this page '
                      'claims to show.')

    cameras = r.get("cameras", [])
    camera_section = ""
    if cameras:
        camera_cards = "".join(
            f'<div class="field-camera" data-field-camera="{camera}">'
            '<p class="camera-out">Loading the camera...</p></div>'
            for camera in cameras)
        camera_section = (
            '<section aria-labelledby="surface-camera-heading">'
            '<h2 id="surface-camera-heading">Current surface views</h2>'
            '<p class="note">Live views of the surface, updated through the day.</p>'
            f'<div class="field-camera-grid">{camera_cards}</div>'
            '</section>')

    body = (
        header("/") +
        f'<h1 style="font-size:30px;margin:22px 0 0">{r["name"]} ice conditions</h1>'
        f'<p class="lede">{r["blurb"]}</p>'
        f'<p class="note">Access areas: {r["access"]}. Temperature record from {r["acisName"]}.</p>'
        + SAFETY_BANNER +

        f'<div class="card" data-region="{r["slug"]}" id="region-live">'
        '<div class="kicker">Current readings <span class="badge live">live</span></div>'
        '<div class="stat-row">'
        '<div class="stat"><div class="lbl">Season cold</div><div class="val mono" id="r-afdd">...</div>'
        '<div class="sub">accumulated F days</div></div>'
        '<div class="stat"><div class="lbl">Vs normal</div><div class="val mono" id="r-vsnorm">...</div>'
        '<div class="sub">for this date</div></div>'
        '<div class="stat"><div class="lbl">Air temp</div><div class="val mono" id="r-temp">...</div>'
        '<div class="sub">deg F now</div></div>'
        '<div class="stat"><div class="lbl">Wind</div><div class="val mono" id="r-wind">...</div>'
        '<div class="sub" id="r-wind-sub">mph</div></div>'
        + cover_line +
        '</div>'
        '<div class="acc" id="acc-region" style="margin-top:14px">'
        '<div class="acc-track"><div class="acc-fill" style="width:0%"></div>'
        '<div class="acc-normal" style="left:0%"></div></div>'
        '<div class="acc-legend"><span data-f="accnow">0</span><span data-f="accnorm">normal</span></div>'
        '</div>'
        '<p style="margin:14px 0 0;font-size:15.5px" id="r-read">Loading.</p>'
        '<p class="note" id="r-stamp"></p>'
        '</div>'

        + FISHING_TRIP + camera_section +

        f'<h2>What this water is like</h2><p>{r["detail"]}</p>'
        f'<p class="note">{cover_note}</p>'

        '<h2>What to know before you go</h2>'
        f'<div class="grid two">{notes}</div>'

        f'<h2>{r["name"]} ice questions</h2>'
        '<p>These answers describe how this water behaves and what remote data can or cannot tell you. They do not verify local thickness or safety.</p>'
        f'<div class="grid two">{question_cards}</div>'
        '<div class="card"><div class="kicker">Winter companion</div><p style="margin:0 0 8px"><strong>Planning a snow day instead of a hard-water trip?</strong> Compare Michigan cross-country ski regions, then use the live XC tool for the current snow signal.</p>'
        '<p style="margin:0"><a href="https://chrisizworski.com/michigan-cross-country-skiing/">Michigan XC ski planner</a> &middot; <a href="https://xcski.chrisizworski.com/">Live XC conditions</a></p></div>'

        '<h2>The other waters</h2>'
        '<p>These six waters behave differently enough that a plan built for one can be wrong on another. Depth, '
        'current, and wind exposure all change the picture.</p>'
        f'<div class="grid three">{others}</div>'

        '<h2>Related</h2>'
        '<div class="anchor-list">'
        '<a href="/michigan-ice/">All waters, current conditions</a>'
        '<a href="/michigan-ice/ice-safety.html">Ice safety and DNR guidance</a>'
        '<a href="/michigan-ice/freezing-degree-days.html">How accumulated cold works</a>'
        '<a href="/michigan-ice/ice-cover-history.html">54 year ice history</a>'
        '</div>'
        + FOOTER
    )
    (OUT / "regions" / f"{r['slug']}.html").write_text(head(
        f"{r['name']} Ice Conditions Today | Chris Izworski",
        f"{r['name']} ice report today: is ice forming yet? Season cold vs a 10-year normal, live air temp "
        f"and wind, and access notes for {_access_label(r)}.",
        url, ld) + body)


build_index()
build_safety()
build_method()
build_history()
for r in REGIONS:
    build_region(r)

print("pages written:")
for p in sorted(OUT.rglob("*.html")):
    print(f"  {p.relative_to(OUT)}  {p.stat().st_size:,} bytes")


assert BASE == "/michigan-ice", "BASE and the hardcoded hrefs in these generators must agree"


# Checksum manifest. The 10 pages under public/michigan-ice/ are generated, so a
# hand edit there is silently destroyed on the next run. A Node test compares the
# committed HTML against these hashes and fails if they drift, which turns an
# invisible loss into a red build.
manifest = {}
for f in sorted(OUT.rglob("*.html")):
    manifest[str(f.relative_to(OUT))] = hashlib.sha256(f.read_bytes()).hexdigest()
(pathlib.Path(__file__).resolve().parent / "generated.json").write_text(
    json.dumps({"outputDir": "public/michigan-ice", "files": manifest}, indent=2, sort_keys=True) + "\n")
print(f"wrote checksum manifest for {len(manifest)} generated pages")
