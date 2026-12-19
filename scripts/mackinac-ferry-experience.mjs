// Indexable entry points stay available if the verified snapshot cannot be loaded.
export function ferryExperienceMarkup(priceGuide=""){
  return `<section class="shell ferry-lab" id="ferry-compare" aria-label="Compare ferry costs and times">
  <form id="ferry-form" class="ferry-form" autocomplete="off">
    <h2>Plan your crossing</h2>
    <div id="ferry-quick" hidden></div>
    <div class="ferry-fields">
      <label>Travel date<input id="ferry-date" type="date" required></label>
      <label>Coming from<select id="ferry-origin"><option value="lower">South (LP)</option><option value="upper">North (UP)</option><option value="either">Either port</option></select></label>
      <label>Adults 13+<input id="ferry-adults" type="number" min="1" max="30" value="2" inputmode="numeric" required></label>
      <label>Visit<select id="ferry-trip"><option value="day">Day trip</option><option value="overnight">Overnight</option></select></label>
      <label>At your port (ET)<input id="ferry-arrive" type="time" value="09:00" required></label>
      <label id="ferry-goal-label">Time on island<select id="ferry-goal"><option value="0">Any length</option><option value="120">2 hours</option><option value="180">3 hours</option><option value="240" selected>4 hours</option><option value="300">5 hours</option><option value="330">5½ hours</option><option value="360">6 hours</option><option value="420">7 hours</option><option value="480">8 hours</option></select></label>
      <label id="ferry-nights-label" hidden>Nights away<input id="ferry-nights" type="number" min="1" max="14" value="1" inputmode="numeric" required disabled></label>
      <label id="ferry-by-label">Leave island by<input id="ferry-by" type="time" value="17:00"></label>
      <label id="ferry-extra-label">Extra drive<select id="ferry-extra"><option value="0">No extra time</option><option value="15">15 min</option><option value="30" selected>30 min</option><option value="45">45 min</option><option value="60">1 hour</option><option value="90">1½ hours</option><option value="120">2 hours</option></select></label>
    </div>
    <details class="ferry-extras">
      <summary id="ferry-details">Kids, bikes, parking &amp; tolls</summary>
      <div class="ferry-fields">
        <label>Kids 5–12<input id="ferry-kids" type="number" min="0" max="30" value="0" inputmode="numeric" required></label>
        <label>Bikes<input id="ferry-bikes" type="number" min="0" max="30" value="0" inputmode="numeric" required></label>
        <label>Kids age 4<input id="ferry-age4" type="number" min="0" max="30" value="0" inputmode="numeric" required></label>
        <label>Kids 0–3<input id="ferry-infants" type="number" min="0" max="30" value="0" inputmode="numeric" required></label>
        <label>Parking<select id="ferry-parking"><option value="standard">Standard lot</option><option value="none">No vehicle</option></select></label>
        <label>Compare by<select id="ferry-priority"><option value="price">Lowest cost</option><option value="time">Most time</option><option value="balanced">Closest side</option><option value="classic">Classic ferry</option></select></label>
        <label id="ferry-crossings-label">Other side tolls<select id="ferry-crossings"><option value="2">Both ways</option><option value="1">One way</option></select></label>
        <label id="ferry-payment-label">Standard car<select id="ferry-payment"><option value="cash">Cash</option><option value="card">Credit / debit</option></select></label>
      </div>
      <p class="ferry-caption" id="ferry-assumptions"></p>
      <p class="ferry-caption">Clear the return time to see later boats. For an RV, trailer or MacPass, <a href="/mackinac-bridge-tolls/">check your toll separately</a>. Confirm oversized parking with your ferry line.</p>
      <label class="ferry-check"><input id="ferry-luggage" type="checkbox">Extra luggage, stroller or help unloading</label>
      <label class="ferry-check"><input id="ferry-pets" type="checkbox">Traveling with a pet</label>
      <label class="ferry-check"><input id="ferry-military" type="checkbox">All paying travelers qualify for military rates</label>
    </details>
    <button type="submit" class="ferry-submit">Compare ferries <span aria-hidden="true">→</span></button>
  </form>
  <div class="ferry-board">
    <div id="ferry-results" class="ferry-results" tabindex="-1" aria-live="polite"><p>Choose your travel date for published round-trip fares and times.</p></div>
    <div id="ferry-conditions" hidden>
      <button type="button" id="ferry-load-schedule">Check current conditions</button>
      <span id="ferry-bridge-link" hidden><a href="/mackinac-bridge-live/">Bridge status</a> · <a href="https://mdotjboss.state.mi.us/MiDrive/">Mi Drive</a></span>
      <div id="ferry-service-data" aria-live="polite"></div>
    </div>
    <details class="ferry-more" id="ferry-season-review" hidden>
      <summary>Which dates give me more time for less?</summary>
      <div id="ferry-season-results"></div>
    </details>
    <div id="ferry-other"></div>
    <p class="ferry-sources">Check with the operators for schedule changes and final prices.
      <a href="https://www.sheplersferry.com/ticket-options/">Shepler’s tickets</a> · <a href="https://www.sheplersferry.com/mackinaw-city-schedule/">Mackinaw City</a> · <a href="https://www.sheplersferry.com/st-ignace-schedule/">St. Ignace</a> · <a href="https://www.arnoldtransitcompany.com/summer-ferry-rates/">Arnold summer fares</a> · <a href="https://www.arnoldtransitcompany.com/summer-schedule/">Summer schedule</a> · <a href="https://www.arnoldtransitcompany.com/winter-rates/">Winter fares</a> · <a href="https://www.arnoldtransitcompany.com/winter-schedule/">Winter schedule</a>
    </p>
    <noscript>Enable JavaScript for custom estimates, or use the ferry links above.</noscript>
  </div>
  </section>
  <section class="shell ferry-reference" id="ferry-prices" aria-labelledby="price-title">
    <div class="eyebrow">Shepler’s vs. Arnold Transit</div>
    <h2 id="price-title">How much is the ferry to Mackinac Island?</h2>
    <p>Compare round-trip tickets, parking and bike charges for the same travel dates. Shepler’s and Arnold Fast serve both Mackinaw City and St. Ignace in summer. Arnold Classic uses a separate dock in St. Ignace.</p>
    <!-- ferry-prices:start -->${priceGuide}<!-- ferry-prices:end -->
    <p><a href="#ferry-compare">Calculate my trip</a> · <a href="https://www.sheplersferry.com/ticket-options/">Shepler’s ticket prices</a> · <a href="https://www.arnoldtransitcompany.com/summer-ferry-rates/">Arnold summer fares</a> · <a href="https://www.arnoldtransitcompany.com/winter-rates/">Arnold winter fares</a></p>
  </section>
  <div data-in-article-ad-break aria-hidden="true"></div>
  <section id="guide" class="shell ferry-journey" aria-labelledby="parking-title">
    <div class="ferry-head"><div class="eyebrow">Your first stop</div><h2 id="parking-title">Mackinac Island ferry parking and luggage drop-off</h2>
      <p>Start with the ferry company on your ticket. In St. Ignace, three different docks sit on the same street. If you’re staying overnight, your first stop may be the luggage drop-off.</p>
      <p>Driving north through the Lower Peninsula from Detroit, Chicago, Grand Rapids or Traverse City? Enter your arrival in Mackinaw City in Eastern time. Set extra drive time for St. Ignace, including the bridge. From the Upper Peninsula, start with St. Ignace instead.</p>
      <p>For a two-day visit, select Overnight and one night. If walking distance matters, confirm shuttle boarding and the nearest drop-off with your operator before parking. With children or bikes, enter ages and bike counts before comparing.</p>
    </div>
    <div class="ferry-docks">
      <article>
        <h3>Shepler’s · Mackinaw City</h3>
        <p><strong>Day trip</strong> Park at 311 S. Nicolet Street and take the shuttle. For bikes or help unloading, stop at 556 E. Central Avenue first.</p>
        <p><strong>Overnight</strong> Go to 199 Wendell Street with light bags. With bulky luggage, bikes or strollers, go to the Central Avenue dock first.</p>
        <a href="https://www.sheplersferry.com/mackinaw-city-parking/">Mackinaw City lot map and drop-off</a>
      </article>
      <article>
        <h3>Shepler’s · St. Ignace</h3>
        <p><strong>Day trip</strong> Start at the dock at 601 N. State Street for day parking.</p>
        <p><strong>Overnight</strong> Stop at 601 N. State Street first. Unload luggage, then drive to the standard overnight lot at 736 N. State Street and shuttle back.</p>
        <a href="https://www.sheplersferry.com/st-ignace-parking/">St. Ignace parking and shuttle</a>
      </article>
      <article>
        <h3>Arnold · Both ports</h3>
        <p><strong>Fast ferry</strong> The docks are at 801 S. Huron Street in Mackinaw City and 587 N. State Street in St. Ignace. Use the lot map for parking entrances.</p>
        <p><strong>Classic and winter service</strong> Use 99 N. State Street in St. Ignace. Register your vehicle for winter parking.</p>
        <a href="https://www.arnoldtransitcompany.com/summer-parking/">Summer lots</a> · <a href="https://www.arnoldtransitcompany.com/winter-parking/">Winter parking</a>
      </article>
    </div>
    <p class="ferry-bags"><strong>Does luggage cost extra?</strong> <a href="https://www.sheplersferry.com/travel-faqs/">Shepler’s carries luggage free</a>. <a href="https://www.arnoldtransitcompany.com/summer-ferry-rates/">Arnold’s summer fares</a> include personal luggage you can carry aboard yourself. Luggage carts and freight have separate charges. Ask your hotel about porter service on the island.</p>
    <div data-in-article-ad-break aria-hidden="true"></div>
    <div class="ferry-map-wrap"><iframe loading="lazy" title="OpenStreetMap of Mackinaw City, St. Ignace and Mackinac Island across the Straits" src="https://www.openstreetmap.org/export/embed.html?bbox=-84.82%2C45.74%2C-84.57%2C45.92&amp;layer=mapnik" referrerpolicy="no-referrer-when-downgrade"></iframe><div class="ferry-map-meta"><strong>Two mainland gateways, one Island</strong><span>Mackinaw City sits south of the Mackinac Bridge. St. Ignace is north. Your personalized dock and parking directions appear above.</span><a href="https://www.openstreetmap.org/#map=11/45.83/-84.71" target="_blank" rel="noopener">View larger map ↗</a></div></div>
    <div class="ferry-images"><figure><img loading="lazy" decoding="async" src="https://upload.wikimedia.org/wikipedia/commons/thumb/6/6c/The_Sheppler_ferry_dock%2C_Mackinaw_City%2C_Michigan.jpg/960px-The_Sheppler_ferry_dock%2C_Mackinaw_City%2C_Michigan.jpg" width="960" height="628" alt="Shepler's terminal entrance in Mackinaw City"><figcaption><strong>Shepler's Mackinaw City dock entrance.</strong> Day guests normally park elsewhere and take the shuttle. <a href="https://commons.wikimedia.org/wiki/File:The_Sheppler_ferry_dock,_Mackinaw_City,_Michigan.jpg" target="_blank" rel="noopener">Photo: Peter K Burian / Wikimedia Commons · CC BY-SA 4.0</a>.</figcaption></figure>
    <figure><img loading="lazy" decoding="async" src="https://upload.wikimedia.org/wikipedia/commons/thumb/6/6e/Mackinac_Island_July_2010_05_%28harbor_from_Fort_Street%29.JPG/960px-Mackinac_Island_July_2010_05_%28harbor_from_Fort_Street%29.JPG" width="960" height="720" alt="Mackinac Island harbor and ferry landing from above"><figcaption><strong>Arriving on the Island.</strong> Ferry docks are near downtown. Historic harbor photograph by <a href="https://commons.wikimedia.org/wiki/File:Mackinac_Island_July_2010_05_(harbor_from_Fort_Street).JPG" target="_blank" rel="noopener">Michael Barera, CC BY-SA 4.0</a>.</figcaption></figure></div>
    <div class="ferry-head ferry-schedule-info" id="ferry-schedules">
      <div class="eyebrow">Departure and return</div>
      <h2>Which ferry schedule fits your day?</h2>
      <p>Choose the time you expect to reach the port in <a href="#ferry-compare">the planner</a>. Allow an hour at Shepler’s or 45 minutes at Arnold. For overnight trips, enter your nights away to see boats on your return date.</p>
    </div>
    <div class="ferry-help-grid">
      <article><h3>Shepler’s</h3><p>A direct trip takes about 16 minutes. A Mighty Mac trip under the bridge adds about 10 minutes. Check the schedule for the port on your ticket.</p><p><a href="https://www.sheplersferry.com/mackinaw-city-schedule/">Mackinaw City</a> · <a href="https://www.sheplersferry.com/st-ignace-schedule/">St. Ignace</a></p></article>
      <article><h3>Arnold Fast and Classic</h3><p>The fast ferry takes about 20–25 minutes. Allow 30–40 minutes for Classic. Check the return column for the same service and port.</p><p><a href="https://www.arnoldtransitcompany.com/summer-schedule/">Arnold summer schedule</a></p></article>
      <article><h3>Winter from St. Ignace</h3><p>Check both directions, especially on Sundays and holidays. Wind and ice can change the crossing. Confirm service with Arnold before driving.</p><p><a href="https://www.arnoldtransitcompany.com/winter-schedule/">Winter schedule</a> · <a href="https://marine.weather.gov/MapClick.php?zoneid=LHZ345">Straits forecast</a></p></article>
    </div>
  </section>`;
}
