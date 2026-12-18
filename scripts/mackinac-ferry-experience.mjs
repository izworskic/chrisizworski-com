// Indexable entry points stay available if the verified snapshot cannot be loaded.
export function ferryExperienceMarkup(){
  return `<section class="shell ferry-lab" id="ferry-compare" aria-label="Compare ferry costs and times">
  <form id="ferry-form" class="ferry-form" autocomplete="off">
    <h2>Your trip</h2>
    <div class="ferry-fields">
      <label>Travel date<input id="ferry-date" type="date" required></label>
      <label>Coming from<select id="ferry-origin"><option value="lower">Lower Peninsula</option><option value="upper">Upper Peninsula</option><option value="either">Either side</option></select></label>
      <label>Visit<select id="ferry-trip"><option value="day">Day trip</option><option value="overnight">Overnight</option></select></label>
      <label id="ferry-nights-label" hidden>Nights away<input id="ferry-nights" type="number" min="1" max="14" value="1" inputmode="numeric" required disabled></label>
      <label>Parking<select id="ferry-parking"><option value="standard">One vehicle</option><option value="none">No vehicle</option></select></label>
    </div>
    <div class="ferry-fields party">
      <label>Adults 13+<input id="ferry-adults" type="number" min="1" max="30" value="2" inputmode="numeric" required></label>
      <label>Kids 5–12<input id="ferry-kids" type="number" min="0" max="30" value="0" inputmode="numeric" required></label>
      <label>Bikes<input id="ferry-bikes" type="number" min="0" max="30" value="0" inputmode="numeric" required></label>
    </div>
    <details class="ferry-extras">
      <summary>Arrival time, under 5, luggage &amp; discounts</summary>
      <div class="ferry-fields">
        <label>Kids age 4<input id="ferry-age4" type="number" min="0" max="30" value="0" inputmode="numeric" required></label>
        <label>Kids 0–3<input id="ferry-infants" type="number" min="0" max="30" value="0" inputmode="numeric" required></label>
        <label>Arrive at port (ET)<input id="ferry-arrive" type="time"></label>
        <label>Compare by<select id="ferry-priority"><option value="balanced">Closest side</option><option value="price">Base price</option><option value="classic">Classic ferry</option></select></label>
      </div>
      <label class="ferry-check"><input id="ferry-luggage" type="checkbox">Extra luggage, stroller or help unloading</label>
      <label class="ferry-check"><input id="ferry-pets" type="checkbox">Traveling with a pet</label>
      <label class="ferry-check"><input id="ferry-military" type="checkbox">All paying travelers qualify for military rates</label>
    </details>
    <button type="submit" class="ferry-submit">Compare ferries <span aria-hidden="true">→</span></button>
  </form>
  <div class="ferry-board">
    <div id="ferry-results" class="ferry-results" tabindex="-1" aria-live="polite"><p>Choose your travel date for published round-trip fares and times.</p></div>
    <p class="ferry-sources">Check with the operators for schedule changes and final prices.
      <a href="https://www.sheplersferry.com/ticket-options/">Shepler’s tickets</a> · <a href="https://www.sheplersferry.com/mackinaw-city-schedule/">Mackinaw City</a> · <a href="https://www.sheplersferry.com/st-ignace-schedule/">St. Ignace</a> · <a href="https://www.arnoldtransitcompany.com/summer-ferry-rates/">Arnold summer fares</a> · <a href="https://www.arnoldtransitcompany.com/summer-schedule/">Summer schedule</a> · <a href="https://www.arnoldtransitcompany.com/winter-rates/">Winter fares</a> · <a href="https://www.arnoldtransitcompany.com/winter-schedule/">Winter schedule</a>
    </p>
    <button type="button" id="ferry-load-schedule">Check current Straits conditions</button>
    <div id="ferry-service-data" aria-live="polite"></div>
    <noscript>Enable JavaScript for custom estimates, or use the ferry links above.</noscript>
  </div>
  </section>
  <section id="guide" class="shell ferry-journey" aria-label="Ferry terminals and boarding">
    <div class="ferry-head"><div class="eyebrow">Get to the right dock</div><h2>From the parking lot to Mackinac Island</h2><p>Your results identify the right mainland terminal and parking instructions. Use the address for your <em>parking</em> lot, not always the ferry dock: the two can be different.</p></div>
    <div class="ferry-map-wrap"><iframe loading="lazy" title="OpenStreetMap of Mackinaw City, St. Ignace and Mackinac Island across the Straits" src="https://www.openstreetmap.org/export/embed.html?bbox=-84.82%2C45.74%2C-84.57%2C45.92&amp;layer=mapnik" referrerpolicy="no-referrer-when-downgrade"></iframe><div class="ferry-map-meta"><strong>Two mainland gateways, one Island</strong><span>Mackinaw City sits south of the Mackinac Bridge. St. Ignace is north. Your personalized dock and parking directions appear above.</span><a href="https://www.openstreetmap.org/#map=11/45.83/-84.71" target="_blank" rel="noopener">View larger map ↗</a></div></div>
    <div class="ferry-images"><figure><img loading="lazy" decoding="async" src="https://upload.wikimedia.org/wikipedia/commons/6/6c/The_Sheppler_ferry_dock%2C_Mackinaw_City%2C_Michigan.jpg" alt="Real photograph of Shepler's terminal entrance in Mackinaw City"><figcaption><strong>Shepler's Mackinaw City dock entrance.</strong> Day guests normally park elsewhere and take the shuttle. <a href="https://commons.wikimedia.org/wiki/File:The_Sheppler_ferry_dock,_Mackinaw_City,_Michigan.jpg" target="_blank" rel="noopener">Photo: Peter K Burian / Wikimedia Commons · CC BY-SA 4.0</a>.</figcaption></figure>
    <figure><img loading="lazy" decoding="async" src="https://upload.wikimedia.org/wikipedia/commons/thumb/6/6e/Mackinac_Island_July_2010_05_%28harbor_from_Fort_Street%29.JPG/960px-Mackinac_Island_July_2010_05_%28harbor_from_Fort_Street%29.JPG" alt="Real view of the Mackinac Island harbor and ferry landing from above"><figcaption><strong>Arriving on the Island.</strong> Ferry docks are near downtown. Historic harbor photograph by <a href="https://commons.wikimedia.org/wiki/File:Mackinac_Island_July_2010_05_(harbor_from_Fort_Street).JPG" target="_blank" rel="noopener">Michael Barera, CC BY-SA 4.0</a>.</figcaption></figure><figure><img loading="lazy" decoding="async" src="https://commons.wikimedia.org/wiki/Special:FilePath/Star%20Line%27s%20Mackinac%20Island%20Ferry%2C%20Mackinac%20Express.jpg?width=960" alt="Real historic photograph of the Mackinac Express ferry on the Straits"><figcaption><strong>The ferry ride itself.</strong> Mackinac Express photographed under earlier Star Line branding; historical view, not a promise of today's vessel. <a href="https://commons.wikimedia.org/wiki/File:Star_Line%27s_Mackinac_Island_Ferry,_Mackinac_Express.jpg" target="_blank" rel="noopener">Wikimedia Commons photo and license</a>.</figcaption></figure></div>
    <div class="ferry-help-grid">
      <article><h3>Where should I take my luggage?</h3><p>Shepler’s carries luggage free. For overnight trips from St. Ignace, stop at the dock first. In Mackinaw City, start at the dock if you need help with bags, bikes or strollers. Ask your hotel where to collect tagged bags on the island.</p></article>
      <article><h3>Taking a bike or stroller?</h3><p>Count each standard bicycle. Check with the ferry line for tandems, trailers, e-bikes and large wagons. Arnold lists personal carry-on luggage separately from carts and freight. Leave time to unload before parking.</p></article>
      <article><h3>When should we get there?</h3><p>Allow an hour at Shepler’s or 45 minutes at Arnold before your sailing. Add time on busy weekends. A ticket doesn’t reserve a seat on a particular boat. Check the <a href="https://marine.weather.gov/MapClick.php?zoneid=LHZ345">Straits marine forecast</a> and the operator’s alerts before you leave.</p></article>
    </div>
    <p class="ferry-refs">Parking maps and instructions · <a href="https://www.sheplersferry.com/mackinaw-city-parking/">Shepler’s Mackinaw City</a> · <a href="https://www.sheplersferry.com/st-ignace-parking/">Shepler’s St. Ignace</a> · <a href="https://www.arnoldtransitcompany.com/summer-parking/">Arnold summer</a> · <a href="https://www.arnoldtransitcompany.com/winter-parking/">Arnold winter</a></p>
  </section>`;
}
