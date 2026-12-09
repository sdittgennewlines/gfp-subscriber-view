/**
 * home.js: fills in the free Geopolitical Forecasts page (home.html).
 *
 * Reads only public files:
 *   data/free.json     the latest week (regions, spotlight countries, event count)
 *   data/world.json    map outlines
 *   data/reports.json  report links (the latest quarterly forecast and podcast episode)
 * and config.js → home for links, labels and placeholder text.
 *
 * Each box is filled by its own small function, inside try/catch, so a
 * problem in one (a missing file, say) leaves the rest of the page working.
 */
import { CONFIG } from "../config.js";
import { fill, fmt, ink, tint } from "./ui/format.js";
import { weekLabel, slashDate } from "./model/weeks.js";
import { podcastBox } from "./components/podcastBox.js";

const H = CONFIG.home;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

async function json(url) {
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

/* ------------------------------------------------------------ links */

function links() {
  // Subscribe buttons: the real sign-up page once it exists, otherwise the pop-up.
  const dialog = $("paywall");
  document.querySelectorAll("[data-subscribe]").forEach((a) => {
    a.href = H.subscribeUrl || "#subscribe";
    if (!H.subscribeUrl) a.addEventListener("click", (e) => { e.preventDefault(); dialog.showModal(); });
  });
  $("f-pw-subscribe").href = H.subscribeUrl || H.signInUrl;
  dialog.addEventListener("click", (e) => { if (e.target === dialog || e.target.closest("[data-close]")) dialog.close(); });
  // Other pages send readers here with #subscribe to open the pop-up.
  if (location.hash === "#subscribe" && !H.subscribeUrl) dialog.showModal();

  document.querySelectorAll("[data-signin]").forEach((a) => (a.href = H.signInUrl));
  contactForm();
  document.querySelectorAll(".method-link, #f-nav-method").forEach((a) => (a.href = H.methodologyUrl));
  $("f-sim-explore").href = H.simulationsUrl;
  $("f-sim-request").href = H.simulationRequestUrl;
  $("f-monitors-all").href = CONFIG.monitorsHubUrl;
  $("f-nav-monitors").href = CONFIG.monitorsHubUrl;
  $("f-price").textContent = H.price;
  $("f-student-school").textContent = H.studentSchool;
  $("f-map-free").href = H.mapUrl;
  $("f-map-card").href = H.mapUrl;

  const n = CONFIG.entities.filter((e) => e.level === "country").length;
  $("f-count-countries").textContent = n;
  document.querySelectorAll("[data-count-countries]").forEach((el) => (el.textContent = n));
}

/* ----------------------------------------------- lists from config.js */

function lists() {
  $("f-simulations").innerHTML = H.simulations.map((s) => `<a href="${esc(s.url)}">${esc(s.name)}</a>`).join("");
  // A monitor with a link opens it; one without is marked "Coming soon".
  $("f-monitors").innerHTML = H.monitors.map((m) => {
    const inner = `
      <span class="program">${esc(m.program)}</span>
      <span class="name">${esc(m.name)}</span>
      <span class="desc${m.description.startsWith("[") ? " placeholder" : ""}">${esc(m.description)}</span>
      <span class="cta">${m.url ? "OPEN MONITOR →" : "COMING SOON"}</span>`;
    return m.url ? `<a class="monitor" href="${esc(m.url)}">${inner}</a>` : `<div class="monitor soon">${inner}</div>`;
  }).join("");

  // The colour scale under the map heading.
  $("f-scale").innerHTML = `<span class="end">Destabilizing</span>${CONFIG.scale.map((s) => `<i style="background:${s.fill}" title="${esc(s.label)}"></i>`).join("")}<span class="end">Stabilizing</span>`;
}

/* ------------------------------------------- the latest week (free.json) */

function week(free) {
  const label = weekLabel(free.week, { upper: false, prefix: "" }); // "Oct 31–Nov 6, 2026"
  $("f-week-kicker").textContent = `THIS WEEK ON THE GSI · ${label.toUpperCase()}`;
  $("f-week-text").textContent = `week of ${label}`;
  $("f-events").textContent = free.events.toLocaleString("en-US");
}

/** One score in the side panel: name, value and its words ("Low escalation"). */
const scoreCard = (name, r) => `<div class="region">
      <span class="region-name">${esc(name)}</span>
      <span class="region-value" style="color:${ink(r.value)}">${fmt(r.value)}</span>
      <span class="region-band" style="background:${tint(r.value)};color:${ink(r.value)}">${esc(r.band)}</span>
    </div>`;

function regions(free) {
  const byKey = Object.fromEntries(free.regions.map((r) => [r.key, r]));
  $("f-regions").innerHTML = H.regionOrder.filter((k) => byKey[k]).map((k) => scoreCard(H.regionLabels[k] || byKey[k].name, byKey[k])).join("");
  // The two global themes (Global Energy, Global Climate), under the regions.
  $("f-themes").innerHTML = (free.themes || []).map((t) => scoreCard(t.name, t)).join("");
}

/** The world map with the spotlight countries shaded by their GSI for the week. */
function mapSvg(world, free, { small = false } = {}) {
  const value = new Map(free.countries.map((c) => [c.mapName, c]));
  const shapes = world.countries.map((c) => {
    const hit = value.get(c.name);
    const colour = hit ? (hit.value === null ? "#FFFFFF" : fill(hit.value)) : CONFIG.emptyPlaceFill;
    const title = hit && !small ? `<title>${esc(hit.name)}: ${fmt(hit.value)} (${esc(hit.band)})</title>` : "";
    return `<path d="${c.d}" fill="${colour}">${title}</path>`;
  }).join("");
  const label = small ? "" : `role="img" aria-label="World map shading ${free.countries.length} spotlight countries from red (destabilizing) through light purple (status quo) to blue (stabilizing) for the ${esc($("f-week-text").textContent)}"`;
  return `<svg viewBox="0 0 ${world.width} ${world.height}" ${label}>${shapes}</svg>`;
}

/* ---------------------------------- the latest podcast episode (reports.json) */

function podcast(reports) {
  $("f-pod-all").href = H.podcastAllUrl;
  const latest = [...(reports.podcast || [])].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  $("f-podcast").innerHTML = podcastBox(latest);
}

/* ------------------------- the latest Weekly Forecast Monitor (reports.json) */

const pdfLink = (a, path) => { a.href = encodeURI(path); a.target = "_blank"; a.rel = "noopener"; };
const monthYear = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/** Its title, date, opening SUMMARY paragraph (the global overview) and PDF. */
function weeklyMonitor(reports) {
  const w = (reports.weeklyMonitor?.issues || [])[0]; // newest first
  const summary = $("f-summary");
  if (!w) {
    summary.textContent = H.weeklySummary;
    summary.classList.add("placeholder");
    return;
  }
  const [from, to] = (w.period || `${w.issued}/${w.issued}`).split("/");
  const days = (new Date(to) - new Date(from)) / 864e5;
  $("f-wfm-title").textContent = `${days > 7 ? "Weeks" : "Week"} of ${weekRange(from, to)}`; // some monitors cover two weeks
  $("f-wfm-date").textContent = slashDate(w.issued);
  summary.textContent = w.summary || H.weeklySummary;
  summary.classList.toggle("placeholder", !w.summary);
  pdfLink($("f-wfm-link"), w.pdf);
}

/** "Nov 21 – Dec 4" */
function weekRange(from, to) {
  const f = (iso, opts) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
  const a = f(from, { month: "short", day: "numeric" });
  const b = from.slice(0, 7) === to.slice(0, 7) ? f(to, { day: "numeric" }) : f(to, { month: "short", day: "numeric" });
  return `${a} – ${b}`;
}

/* ------------------------------------------ latest forecast (reports.json) */

function quarterly(reports) {
  const q = (reports.quarterly || []).slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!q) return;
  $("f-q-title").textContent = q.title;
  $("f-q-date").textContent = monthYear(q.date);
  const link = $("f-q-link");
  // The abridged version on the New Lines website; the full report is for subscribers.
  if (q.url) link.href = q.url; else pdfLink(link, q.pdf);
  const teaser = $("f-q-teaser");
  teaser.textContent = q.summary || H.quarterlyTeaser;
  teaser.classList.toggle("placeholder", !q.summary);
}

/* ---------------------------------------------------- Contact us (dialog) */

function contactForm() {
  const dlg = $("contact"), form = $("contact-form");
  const open = (e) => { e?.preventDefault(); dlg.showModal(); form.elements.name.focus(); };
  document.querySelectorAll("[data-contact]").forEach((a) => a.addEventListener("click", open));
  dlg.querySelector("[data-close]").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); }); // click outside to close
  if (location.hash === "#contact") open();
  if (H.contactFormAction) { form.action = H.contactFormAction; form.method = "post"; return; }
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const body = `${f.message}\n\n${f.name}${f.org ? ", " + f.org : ""}\n${f.email}`;
    location.href = `mailto:${H.contactEmail}?subject=${encodeURIComponent("Geopolitical Forecasts: " + f.topic)}&body=${encodeURIComponent(body)}`;
    dlg.close();
  });
}

/* ------------------------------------------------------------------ start */

function safely(name, fn) {
  try { fn(); } catch (err) { console.error(`home.js: ${name} failed`, err); }
}

safely("links", links);
safely("lists", lists);
Promise.allSettled([json("data/free.json"), json(CONFIG.files.world), json(CONFIG.files.reports)]).then(([free, world, reports]) => {
  if (free.status === "fulfilled") {
    safely("week", () => week(free.value));
    safely("regions", () => regions(free.value));
    if (world.status === "fulfilled") {
      safely("map", () => { $("f-map").innerHTML = mapSvg(world.value, free.value); });
      safely("mini map", () => { $("f-mini-map").innerHTML = mapSvg(world.value, free.value, { small: true }); });
    }
  } else {
    console.error(free.reason);
    $("f-regions").innerHTML = `<p class="placeholder">This week's numbers couldn't be loaded. Please reload the page.</p>`;
  }
  if (reports.status === "fulfilled") {
    safely("weekly monitor", () => weeklyMonitor(reports.value));
    safely("quarterly", () => quarterly(reports.value));
    safely("podcast", () => podcast(reports.value));
  }
});
