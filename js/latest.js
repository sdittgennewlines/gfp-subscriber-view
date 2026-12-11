/**
 * latest.js: the preview of the latest Weekly Forecast Monitor (latest.html).
 *
 * Shows the summary and the first hotspots from data/latest-preview.json,
 * this week's regional GSIs from data/free.json, and the list of what else
 * is in the issue inside the subscribe / sign-in prompt. The last section
 * fades into the prompt (CSS: .wfm-body .fade).
 */
import { CONFIG } from "../config.js";

const H = CONFIG.home;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const day = (iso, o) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", ...o });
const short = (v) => { const r = Math.round(v * 10) / 10; return r === 0 ? "0.0" : (r > 0 ? "+" : "−") + Math.abs(r).toFixed(1); };

async function main() {
  const [p, free] = await Promise.all([
    fetch("data/latest-preview.json").then((r) => r.json()),
    fetch("data/free.json").then((r) => r.json()).catch(() => null),
  ]);
  const [from, to] = p.period.split("/");
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  // "Dec 5–11, 2026" within a month, "Nov 21 – Dec 4, 2026" across two. (A day+year
  // format without the month prints oddly in some browsers, so the year is added by hand.)
  const range = sameMonth
    ? `${day(from, { month: "short", day: "numeric" })}–${day(to, { day: "numeric" })}, ${to.slice(0, 4)}`
    : `${day(from, { month: "short", day: "numeric" })} – ${day(to, { month: "short", day: "numeric", year: "numeric" })}`;
  const weeks = (new Date(to) - new Date(from)) / 864e5 > 7;
  $("l-title").textContent = `${weeks ? "Weeks" : "Week"} of ${range}`;
  $("l-issued").textContent = day(p.issued, { month: "long", day: "numeric", year: "numeric" }).toUpperCase();
  document.title = `Weekly Forecast Monitor, ${range} · New Lines Institute`;
  $("l-summary").textContent = p.summary;

  // The sections: the last one shown fades out into the prompt.
  $("l-body").innerHTML = p.sections.map((s, i) => `
    <section class="wfm-sec${i === p.sections.length - 1 ? " fade" : ""}">
      <h3>${i + 1}. ${esc(s.heading)}</h3>
      ${s.paragraphs.map((t) => `<p>${esc(t)}</p>`).join("")}
    </section>`).join("");
  $("l-more").innerHTML = p.more.map((m) => `<li>${esc(m)}</li>`).join("");

  // This week's GSI for the four regions
  if (free) {
    const order = H.regionOrder || [];
    const regions = (free.regions || []).slice().sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    $("l-regions").innerHTML = regions.map((r) => {
      const v = r.value, cls = v == null ? "" : v < 0 ? "neg" : v > 0 ? "pos" : "";
      return `<div class="wfm-reg ${cls}"><span>${esc(H.regionLabels?.[r.key] || r.name)}</span><b>${v == null ? "–" : short(v)}</b></div>`;
    }).join("");
  }
  document.querySelectorAll("[data-signin]").forEach((a) => (a.href = H.signInUrl));
  $("wfm").removeAttribute("aria-busy");
}

main().catch((err) => {
  console.error("latest.js:", err);
  $("l-summary").textContent = "The latest monitor couldn't be loaded. Please try again shortly.";
});
