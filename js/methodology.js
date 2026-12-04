/**
 * methodology.js: small extras for the GSI methodology page (methodology.html).
 * The page reads fine without it; this only:
 *   - draws the colour scale from config.js, so it always matches the map;
 *   - fills in the number of spotlight countries;
 *   - points the call-to-action buttons at the links set in config.js → home.
 */
import { CONFIG } from "../config.js";

const H = CONFIG.home;
const $ = (id) => document.getElementById(id);

try {
  // The colour scale: one band per step of the map's scale, red to blue.
  $("m-scale").querySelector(".m-scale-bar").innerHTML = CONFIG.scale
    .map((s) => `<i style="background:${s.fill}" title="${s.label}"></i>`).join("");

  const n = CONFIG.entities.filter((e) => e.level === "country").length;
  $("m-countries").textContent = `${n} spotlight countries`;

  $("m-map").href = H.mapUrl;
  $("m-subscribe").href = H.subscribeUrl || "home.html#subscribe"; // the free page opens its subscriber pop-up
} catch (err) {
  console.error("methodology.js:", err);
}
