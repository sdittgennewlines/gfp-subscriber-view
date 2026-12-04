/**
 * reportCards.js: the week's three report cards, in a fixed order:
 *   1. Weekly Forecast Monitor (that week's)
 *   2. Podcast (latest episode)
 *   3. Quarterly Forecast (the latest one published by that week)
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

export function reportCards(reports, week) {
  const quarterly = reports.quarterly.filter((q) => q.date <= week).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const pod = reports.podcast[0];
  const wfm = weeklyMonitorFor(reports, week);
  const card = (url, kind, title, meta) => `
    <a class="rcard" href="${esc(safeUrl(url))}"${/\.pdf$/i.test(url) ? ' target="_blank" rel="noopener"' : ""}>
      <span class="k">${kind}</span>
      <span class="t">${esc(title)}</span>
      <span class="m">${esc(meta)}</span>
    </a>`;
  return [
    wfm ? card(fileUrl(wfm.pdf), "WEEKLY FORECAST MONITOR", `Weekly Forecast Monitor, ${longDate(wfm.issued).replace(/^(\w{3})\w*/, "$1")}`, "FULL REPORT · PDF") : "",
    pod ? card(pod.url, "PODCAST", pod.title, `LISTEN · ${pod.duration}`) : "",
    quarterly ? card(forecastUrl(quarterly), quarterly.kind === "annual" ? "ANNUAL FORECAST" : "QUARTERLY FORECAST", quarterly.title,
      `${new Date(quarterly.date + "T00:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).toUpperCase()} · ${quarterly.url ? "READ ONLINE" : "PDF"}`) : ""
  ].join("");
}
