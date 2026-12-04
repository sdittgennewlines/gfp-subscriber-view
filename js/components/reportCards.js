/**
 * reportCards.js: the week's three report cards, in a fixed order:
 *   1. Weekly Forecast Monitor (that week's)
 *   2. Podcast (latest episode)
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
export const forecastUrl = (q) => q.url || fileUrl(q.pdf);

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
  if (w && w.summary) return { text: w.summary, source: `From the Weekly Forecast Monitor of ${monthDay(w.issued)}`, url: fileUrl(w.pdf) };
  const q = forecastOfWeek(reports, week);
  if (q && q.summary) return { text: q.summary, source: `From the ${q.title}`, url: forecastUrl(q) };
  return null;
}
const monthDay = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

export function reportCards(reports, week) {
  const pod = reports.podcast[0];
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
  const forecastCard = (q, kind) => card(forecastUrl(q), kind, q.title, `${monthYear(q.date).toUpperCase()} · ${q.url ? "READ ONLINE" : "PDF"}`);
  if (newForecast) {
    return [forecastCard(newForecast, `NEW THIS WEEK · ${forecastKind(newForecast)}`), pod ? card(pod.url, "PODCAST", pod.title, `LISTEN · ${pod.duration}`) : ""].join("");
  }
  return [
    wfm ? card(fileUrl(wfm.pdf), "WEEKLY FORECAST MONITOR", `Weekly Forecast Monitor, ${longDate(wfm.issued).replace(/^(\w{3})\w*/, "$1")}`, "FULL REPORT · PDF") : "",
    pod ? card(pod.url, "PODCAST", pod.title, `LISTEN · ${pod.duration}`) : "",
    quarterly ? forecastCard(quarterly, forecastKind(quarterly)) : ""
  ].join("");
}
