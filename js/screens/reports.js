/**
 * reports.js: the REPORTS tab.
 *
 *   Weekly Forecast Monitors   one per published week, newest first, with
 *                              that week's incident count, the countries
 *                              that moved most, and its monitor's PDF
 *   Quarterly forecasts        annual and quarterly forecast reports (PDFs)
 *   Global Hotspots podcast    every episode, in the New Lines website's box style
 *
 * Reads:  nothing from state (the list doesn't change with the selected week)
 * Writes: tab, week (opening a week on the Overview)
 * DOM:    #screen-reports
 * Data:   data/reports.json (built by tools/build_reports.py from the PDFs in reports/)
 */
import { byId, esc, onAction, safeUrl } from "../ui/dom.js";
import { fmt, badgeStyle, plural } from "../ui/format.js";
import { weekLabel, longDate } from "../model/weeks.js";
import { weeklyMonitorFor, forecastOfWeek, fileUrl, forecastUrl } from "../components/reportCards.js";
import { podcastBox } from "../components/podcastBox.js";

const PODCASTS_SHOWN = 12; // episodes listed before "Show all"

const PDF = ' target="_blank" rel="noopener"'; // PDFs open in a new tab

const WEEKS_SHOWN = 12; // weekly monitors listed before "Show all"

export function createReports(ctx) {
  const { store, gsi, reports, incidents } = ctx;
  const el = byId("screen-reports");
  let showAll = false;
  let showAllPods = false;

  onAction(el, {
    week: (b) => { store.set({ tab: "overview", week: b.dataset.week }); window.scrollTo({ top: 0 }); },
    all: () => { showAll = true; render(); },
    allpods: () => { showAllPods = true; render(); },
    // Buttons, not #links: the address's # holds the tab and week.
    jump: (b) => byId(b.dataset.to)?.scrollIntoView({ behavior: "smooth", block: "start" })
  });

  /** One weekly monitor row: title, incident count, the two biggest country GSI values that week. */
  function weekly(week) {
    const n = incidents.filter((i) => i.week === week).length;
    const ranked = gsi.ranking("country", week).filter((r) => r.value !== null);
    const extremes = [ranked[0], ranked[ranked.length - 1]].filter((r, i, a) => r && a.indexOf(r) === i);
    // The monitor covering this week; one may cover two weeks (e.g. over a holiday).
    const wfm = weeklyMonitorFor(reports, week);
    // End-of-quarter weeks have no monitor: the quarterly (or annual) forecast came out instead.
    const fc = wfm ? null : forecastOfWeek(reports, week);
    const shared = wfm && wfm.week !== week;
    const title = wfm
      ? `<a class="t" href="${esc(fileUrl(wfm.pdf))}"${PDF}>${esc(reports.weeklyMonitor.label)}, ${longDate(week)} <span class="m">PDF ↗</span></a>`
      : fc ? `<a class="t" href="${esc(safeUrl(forecastUrl(fc)))}"${fc.url ? "" : PDF}>${esc(fc.title)} <span class="m">${fc.url ? "READ ONLINE" : "PDF ↗"}</span></a>`
      : `<span class="t">${longDate(week)}</span>`;
    const note = fc ? "Forecast week: no Weekly Forecast Monitor" : !wfm ? "No monitor published for this week" : shared ? `Covered by the monitor of ${longDate(wfm.issued)}` : "";
    const sum = wfm && !shared ? wfm.summary : fc ? fc.summary : "";
    return `
      <div class="rep-item">
        <span style="display:flex;flex-direction:column;gap:4px;max-width:760px">
          ${title}
          <span class="m">${weekLabel(week, { upper: false })} · ${plural(n, "incident")}${note ? ` · ${note}` : ""}</span>
          ${sum ? `<span class="rep-sum">${esc(sum)}</span>` : ""}
        </span>
        <span class="stats">
          ${extremes.map((r) => `<span>${esc(r.entity.name)} <span class="badge" style="${badgeStyle(r.value)}">${fmt(r.value)}</span></span>`).join("")}
          <button class="btn" data-action="week" data-week="${week}">Open week</button>
        </span>
      </div>`;
  }

  function render() {
    const weeks = [...gsi.weeks].reverse();
    const shown = showAll ? weeks : weeks.slice(0, WEEKS_SHOWN);
    el.innerHTML = `
      <nav class="rep-jump" aria-label="Jump to a section">
        <button class="btn" data-action="jump" data-to="rep-forecasts">Jump to Quarterly and Annual Reports ↓</button>
        <button class="btn" data-action="jump" data-to="rep-podcast">Jump to Global Hotspots Podcasts ↓</button>
      </nav>
      <div class="rep-section" id="rep-weekly">
        <h2>Weekly Forecast Monitors</h2>
        <p style="margin:-4px 0 14px;font-size:14.5px;color:var(--ink-2)">The full weekly report behind each week's GSI, published every Friday. Each opens as a PDF.</p>
        <div class="rep-list">${shown.map(weekly).join("")}</div>
        ${!showAll && weeks.length > WEEKS_SHOWN ? `<button class="more" data-action="all">Show all ${weeks.length} weeks</button>` : ""}
      </div>
      <div class="rep-section" id="rep-forecasts">
        <h2>Quarterly and annual forecasts</h2>
        <div class="rep-list">${reports.quarterly.map((q) => `
          <div class="rep-item">
            <span style="display:flex;flex-direction:column;gap:4px;max-width:760px">
              <a class="t" href="${esc(safeUrl(forecastUrl(q)))}"${q.url ? "" : PDF}>${esc(q.title)}</a>
              <span class="m">${new Date(q.date + "T00:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</span>
              ${q.summary ? `<span class="rep-sum">${esc(q.summary)}</span>` : ""}
            </span>
            <span class="stats">
              ${q.url ? `<a class="btn gold" href="${esc(safeUrl(q.url))}">Read online</a>` : ""}
              <a class="btn${q.url ? "" : " gold"}" href="${esc(fileUrl(q.pdf))}"${PDF}>PDF</a>
            </span>
          </div>`).join("")}</div>
      </div>
      <div class="rep-section" id="rep-podcast">
        <h2>Global Hotspots podcast</h2>
        <p style="margin:-4px 0 14px;font-size:14.5px;color:var(--ink-2)">The unit's weekly podcast. Each episode opens on the New Lines website.</p>
        <div class="pboxes">${[...reports.podcast].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, showAllPods ? undefined : PODCASTS_SHOWN).map((e) => podcastBox(e)).join("")}</div>
        ${!showAllPods && reports.podcast.length > PODCASTS_SHOWN ? `<button class="more" data-action="allpods">Show all ${reports.podcast.length} episodes</button>` : ""}
      </div>`;
  }

  let drawn = false;
  return { render: () => { if (!drawn) { drawn = true; render(); } } };
}
