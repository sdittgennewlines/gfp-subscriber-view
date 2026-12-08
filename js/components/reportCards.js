/**
 * reportCards.js: the week's three report cards, in a fixed order:
 *   1. Podcast (that week's Global Hotspots episode, in the New Lines website's box style)
 *   2. Weekly Forecast Monitor (that week's)
 *   3. Quarterly Forecast (the latest one published by that week)
 * In a forecast week (the end-of-quarter week with no monitor), the new
 * forecast comes first instead, followed by the podcast.
 *
 * Shared by the Overview (top right) and the bottom of the GSI Map.
 * reportCards(reports, week) returns the HTML of the three cards; wrap it in
 * an element with class "cards". Links come from data/reports.json, built by
 * tools/build_reports.py from the PDFs in reports/. A PDF loads only when
 * clicked, so the reports never slow the pages down.
 */
import { esc, safeUrl } from "../ui/dom.js";
import { longDate } from "../model/weeks.js";
import { podcastFor, podcastBox } from "./podcastBox.js";

/** A file path in the repo as a link ("reports/weekly/20261204 Weekly…pdf" → spaces encoded). */
export const fileUrl = (path) => (path ? encodeURI(path) : "");

/**
 * The Weekly Forecast Monitor covering a week, or null. A monitor can cover two
 * weeks (e.g. over Thanksgiving): it is listed under every week it covers.
 */
export const weeklyMonitorFor = (reports, week) =>
  (reports.weeklyMonitor?.issues || []).find((i) => i.covers.includes(week)) || null;

/** Its PDF link ("" when there is no monitor for that week). */
export const weeklyMonitorUrl = (reports, week) => fileUrl(weeklyMonitorFor(reports, week)?.pdf);

/** A forecast report's link: its web page if it has one, otherwise its PDF. */
// Subscribers get the full report (PDF); q.url is the abridged version on the New Lines website.
export const forecastUrl = (q) => (q.pdf ? fileUrl(q.pdf) : q.url);

/**
 * The forecast published in a week, or null. At the end of each quarter there is
 * a week with no Weekly Forecast Monitor: the quarterly (or annual) forecast
 * comes out instead, and the site shows it for that week.
 */
export const forecastOfWeek = (reports, week) => reports.quarterly.find((q) => (q.weeks || []).includes(week)) || null;

/** The newest forecast out by a week (by the week it was published, else its cover date). */
export const latestForecast = (reports, week) =>
  reports.quarterly.filter((q) => ((q.weeks && q.weeks[0]) || q.date) <= week)
    .sort((a, b) => (((a.weeks && a.weeks[0]) || a.date) < ((b.weeks && b.weeks[0]) || b.date) ? 1 : -1))[0] || null;

/** "September 2026" */
export const monthYear = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/**
 * The week's summary for the Overview's "Analyst summary": the Weekly Forecast
 * Monitor's opening SUMMARY paragraph, or, in a forecast week, the forecast's
 * "at a Glance" paragraph. { text, source } or null.
 */
export function weekSummary(reports, week) {
  const w = weeklyMonitorFor(reports, week);
  if (w && w.summary) return { text: w.summary, source: "Read the rest of this week's monitor", url: fileUrl(w.pdf) };
  const q = forecastOfWeek(reports, week);
  if (q && q.summary) return { text: q.summary, source: `Read the rest of the ${q.kind === "annual" ? "annual" : "quarterly"} forecast`, url: forecastUrl(q) };
  return null;
}


export function reportCards(reports, week) {
  const pod = podcastBox(podcastFor(reports, week), { kicker: "GLOBAL HOTSPOTS PODCAST" });
  const wfm = weeklyMonitorFor(reports, week);
  // In a forecast week (no monitor), the new forecast takes the monitor's place.
  const newForecast = wfm ? null : forecastOfWeek(reports, week);
  const quarterly = newForecast || latestForecast(reports, week);
  const forecastKind = (q) => (q.kind === "annual" ? "ANNUAL FORECAST" : "QUARTERLY FORECAST");
  const card = (url, kind, title, meta) => `
    <a class="rcard" href="${esc(safeUrl(url))}"${/\.pdf$/i.test(url) ? ' target="_blank" rel="noopener"' : ""}>
      <span class="k">${kind}</span>
      <span class="t">${esc(title)}</span>
      <span class="m">${esc(meta)}</span>
    </a>`;
  const forecastCard = (q, kind) => card(forecastUrl(q), kind, q.title, `${monthYear(q.date).toUpperCase()} · FULL REPORT (PDF)`);
  if (newForecast) {
    // The new forecast gets the most room: a large card filling the rest of the stack.
    const q = newForecast;
    return [pod, `
    <a class="rcard rcard-feature" href="${esc(safeUrl(forecastUrl(q)))}" target="_blank" rel="noopener">
      <span class="k">NEW THIS WEEK · ${forecastKind(q)}</span>
      <span class="t">${esc(q.title)}</span>
      <span class="m">${monthYear(q.date).toUpperCase()}</span>
      <span class="d">No Weekly Forecast Monitor this week: the unit's ${q.kind === "annual" ? "annual" : "quarterly"} forecast takes its place.</span>
      <span class="go">Read the full report (PDF) →</span>
    </a>`].join("");
  }
  return [
    pod,
    wfm ? card(fileUrl(wfm.pdf), "WEEKLY FORECAST MONITOR", `Weekly Forecast Monitor, ${longDate(wfm.issued).replace(/^(\w{3})\w*/, "$1")}`, "FULL REPORT · PDF") : "",
    quarterly ? forecastCard(quarterly, forecastKind(quarterly)) : ""
  ].join("");
}
