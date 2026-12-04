/**
 * podcastBox.js: a Global Hotspots episode as a box, laid out like the New Lines
 * website's weekly podcast box (photo on the left, the title in the serif font
 * and a two-line excerpt on the right), styled like the site's other report
 * cards (light panel, gold rule on top). The whole box links to the episode's page on
 * newlinesinstitute.org.
 *
 * Episodes come from data/reports.json → podcast. Each has the week it belongs
 * to; podcastFor(reports, week) picks that week's episode, or the latest one
 * before it.
 *
 * Used by: the report cards (Overview, GSI Map), the Reports tab and the free
 * homepage (which loads its own copy of this file through the same import).
 */

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const shortDate = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric", timeZone: "UTC" });

/** The episode for a week: the latest one that week, else the latest before it. */
export function podcastFor(reports, week) {
  const eps = (reports.podcast || []).filter((e) => e.week <= week).sort((a, b) => (a.date < b.date ? 1 : -1));
  return eps.find((e) => e.week === week) || eps[0] || null;
}

/** The box's HTML. `kicker` is an optional small label above the title. */
export function podcastBox(ep, { kicker = "" } = {}) {
  if (!ep) return "";
  // ep.photo: our own copy (img/podcast, saved by tools/fetch_podcast_photos.py);
  // the New Lines original only until that copy exists.
  const src = ep.photo || ep.image;
  const photo = src
    ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'pbox-noimg',innerHTML:'GLOBAL<br>HOTSPOTS'}))">`
    : `<span class="pbox-noimg">GLOBAL<br>HOTSPOTS</span>`; // a few episodes have no photo
  return `
    <a class="pbox" href="${esc(ep.url)}" target="_blank" rel="noopener">
      <span class="pbox-photo">${photo}</span>
      <span class="pbox-info">
        ${kicker ? `<span class="pbox-k">${esc(kicker)}</span>` : ""}
        <span class="pbox-title">${esc(ep.title)}</span>
        <span class="pbox-excerpt">${esc(ep.excerpt)}…</span>
        <span class="pbox-date">${shortDate(ep.date)}</span>
      </span>
    </a>`;
}
