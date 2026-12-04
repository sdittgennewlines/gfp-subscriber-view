/**
 * overview.js: the OVERVIEW tab, "Weekly Global Forecast Overview".
 *
 *   ┌ Analyst summary ─┬ Weekly Forecast Monitor ┬ Podcast ┬ Quarterly ┐
 *   ├──────────────────┴─────────┬───────────────┴─────────┴───────────┤
 *   │ Incidents this week │ Most destabilized │ Most stabilized        │
 *   ├─────────────────────────────────────────────────────────────────┤
 *   │ Key incidents this week                              [Download] │
 *   ├────────────────────────────────┬────────────────────────────────┤
 *   │ Biggest movers      [Download] │ Regions and global themes  [⤓] │
 *   ├────────────────────────────────┼────────────────────────────────┤
 *   │ What happened       [Download] │ Stability balance          [⤓] │
 *   ├────────────────────────────────┴────────────────────────────────┤
 *   │ GSI over time: last week / quarter / all time        [Download] │
 *   └─────────────────────────────────────────────────────────────────┘
 *
 * HOW EACH CHART IS BUILT
 *   For every chart there is one *data* function (keyIncidentsData,
 *   moversData, ...) that does the counting. Its result feeds both
 *     - the HTML on the page (keyIncidentsHtml, moversHtml, ...), and
 *     - the download spec (specs.<chart>) → CSV, Excel and PNG via
 *       actions/exportDialog.js and export/pngCharts.js.
 *   So the page and every download always show the same numbers.
 *
 * "Key incidents" are picked automatically until the sheet has a Featured
 * column: the week's incidents with the largest headline scores (either
 * direction), ties broken by date, repeats skipped.
 *
 * Everything links into the other tabs: a country opens it on the GSI Map,
 * an incident opens it in the Event Feed.
 *
 * Reads:  state.week
 * Writes: tab, sel, level, week, ev
 * DOM:    #screen-overview
 */
import { byId, esc, onAction } from "../ui/dom.js";
import { fmt, fmtInt, fmtChange, fill, ink, badgeStyle, plural } from "../ui/format.js";
import { addDays, shortDate, weekShort, weekLabel } from "../model/weeks.js";
import { reportCards, weekSummary } from "../components/reportCards.js";
import { openExport, downloadButton } from "../actions/exportDialog.js";
import { tableImage, barsImage, stackedImage } from "../export/pngCharts.js";

const KEY_INCIDENTS = 8; // how many key incidents to list
const MOVERS = 6; // how many biggest movers
const BALANCE_WEEKS = 12; // weeks in the stability-balance chart
const CATEGORY_COLOURS = ["#1B1725", "#7A6528", "#BFA359", "#8C8A91", "#DCDAD3"];
// Direction of each incident's headline GSI (whatever the level's words:
// destabilization/escalation/disruption are all "Destabilizing").
const DIRECTION_COLOURS = { Destabilizing: "#C4483B", "Status quo": "#ADA2D3", Stabilizing: "#3D6FB0" };
const KIND = { country: "Country", region: "Region", theme: "Global theme" };

// Round for downloads: one decimal, as shown on the page.
const r1 = (v) => (v === null || v === undefined ? null : Math.round(v * 10) / 10);

export function createOverview(ctx) {
  const { cfg, store, gsi, incidents, reports } = ctx;
  const el = byId("screen-overview");
  const inWeek = (week) => incidents.filter((i) => i.week === week);
  let specs = {}; // download specs for the current week, by chart id

  onAction(el, {
    // Open an entity on the GSI Map (optionally at another week).
    entity: (b) => {
      const e = gsi.entity(b.dataset.key);
      store.set({ tab: "map", level: e.level === "country" ? "country" : "region", sel: e.key, week: b.dataset.week || store.get().week, ev: null });
      window.scrollTo({ top: 0 });
    },
    // Open an incident in the Event Feed.
    incident: (b) => { store.set({ tab: "feed", ev: b.dataset.id }); window.scrollTo({ top: 0 }); },
    // A chart's Download button.
    download: (b) => specs[b.dataset.chart] && openExport(specs[b.dataset.chart])
  });

  /** A box with a heading and a Download button. */
  const box = (id, title, inner) => `
    <div class="ov-box">
      <div class="ov-head"><h2>${title}</h2>${downloadButton(id)}</div>
      ${inner}
    </div>`;

  /* ======================================================= DATA (counting) */

  function keyIncidentsData(weekIncs) {
    const seen = new Set(); // skip repeats: the sheet sometimes records one event twice under different types
    return [...weekIncs]
      .sort((a, b) => Math.abs(b.gsi ?? 0) - Math.abs(a.gsi ?? 0) || (a.date < b.date ? 1 : -1))
      .filter((i) => { const k = i.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
      .slice(0, KEY_INCIDENTS);
  }

  function moversData(week) {
    return cfg.entities
      .map((e) => ({ e, v: gsi.value(e.key, week).value, prev: gsi.value(e.key, addDays(week, -7)).value, c: gsi.change(e.key, week) }))
      .filter((r) => r.c !== null && Math.abs(r.c) >= 0.05)
      .sort((a, b) => Math.abs(b.c) - Math.abs(a.c))
      .slice(0, MOVERS);
  }

  const regionsData = (week) => ["region", "theme"].flatMap((level) => gsi.ranking(level, week));

  function categoryData(weekIncs) {
    const counts = new Map();
    weekIncs.forEach((i) => counts.set(i.category || "Uncategorized", (counts.get(i.category || "Uncategorized") || 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([category, n], i) => ({ category, n, colour: CATEGORY_COLOURS[i % CATEGORY_COLOURS.length] }));
  }

  // Per week: destabilizing (esc), status quo (sq) and stabilizing (de) incidents.
  function balanceData(week) {
    const weeks = gsi.weeks.filter((w) => w <= week).slice(-BALANCE_WEEKS);
    const data = weeks.map((w) => {
      const incs = inWeek(w);
      const count = (s) => incs.filter((i) => i.direction === s).length;
      return { w, esc: count("Destabilizing"), sq: count("Status quo"), de: count("Stabilizing") };
    });
    const share = (d) => (d.esc + d.de ? d.esc / (d.esc + d.de) : 0);
    const now = data[data.length - 1];
    const avg = data.slice(0, -1).reduce((s, d) => s + share(d), 0) / Math.max(1, data.length - 1);
    const verdict = !now || now.esc + now.de === 0 ? "No incidents moved the GSI this week."
      : `This week ${Math.round(share(now) * 100)}% of the incidents that moved the GSI were destabilizing (destabilization, escalation or disruption), ${share(now) > avg + 0.05 ? "above" : share(now) < avg - 0.05 ? "below" : "close to"} the ${data.length - 1}-week average of ${Math.round(avg * 100)}%.`;
    return { data, share, verdict };
  }

  /* ================================================== HTML (the page) */

  // The analyst summary is the week's Weekly Forecast Monitor SUMMARY paragraph
  // (or, in a forecast week, the forecast's "at a Glance"), from data/reports.json.
  const summaryHtml = (week) => {
    const s = weekSummary(reports, week);
    return s
      ? `<p>${esc(s.text)}</p><p class="ov-source"><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.source)} ↗</a></p>`
      : `<p class="placeholder">No Weekly Forecast Monitor was published for this week.</p>`;
  };
  const top = (week) => `
    <div class="ov-top">
      <div class="ov-box ov-summary">
        <h2>Analyst summary</h2>
        ${summaryHtml(week)}
      </div>
      <div class="cards">${reportCards(reports, week)}</div>
    </div>`;

  function keyFiguresHtml(week, weekIncs) {
    const ranks = gsi.ranking("country", week).filter((r) => r.value !== null);
    const worst = ranks[0];
    const best = ranks[ranks.length - 1];
    const scen = Object.keys(DIRECTION_COLOURS).map((s) => [s, weekIncs.filter((i) => i.direction === s).length]);
    const total = weekIncs.length || 1;
    const prevN = inWeek(addDays(week, -7)).length;
    // Only call a country "most destabilized" if it's below zero, "most stabilized" if above.
    const named = (r, ok, none) => r && ok
      ? `<button class="link" data-action="entity" data-key="${r.entity.key}"><span class="v" style="color:${ink(r.value)}">${esc(r.entity.name)}</span></button><span class="s">GSI ${fmt(r.value)} · ${plural(r.n, "incident")}</span>`
      : `<span class="v">–</span><span class="s">${none}</span>`;
    return `
      <div class="stat-row">
        <div class="stat">
          <span class="eyebrow">INCIDENTS THIS WEEK</span>
          <span class="v">${weekIncs.length}</span>
          <div class="mix" aria-hidden="true">${scen.map(([s, n]) => `<span style="flex:${n / total};background:${DIRECTION_COLOURS[s]}"></span>`).join("")}</div>
          <span class="mix-legend">${scen.map(([s, n]) => `<span><i style="background:${DIRECTION_COLOURS[s]}"></i>${s} ${n}</span>`).join("")}</span>
          <span class="s">${prevN} the week before.</span>
        </div>
        <div class="stat"><span class="eyebrow">MOST DESTABILIZED</span>${named(worst, worst?.value < 0, "No spotlight country destabilized this week.")}</div>
        <div class="stat"><span class="eyebrow">MOST STABILIZED</span>${named(best, best?.value > 0, "No spotlight country stabilized this week.")}</div>
      </div>`;
  }

  const keyIncidentsHtml = (picked) => box("keyIncidents", "Key incidents this week", `
    <span class="ov-sub">The week's highest-scoring incidents. Select one to read it in the Event Feed.</span>
    <div class="key-grid">${picked.length ? picked.map((i) => `
      <button class="key-ev" data-action="incident" data-id="${i.id}">
        <span class="d">${shortDate(i.date)}</span>
        <span class="b">
          <span class="t">${esc(i.title)}</span>
          <span class="m">${esc(i.location)} · ${esc(i.type)} · ${esc(i.label)}</span>
        </span>
        <span class="badge lg" style="${badgeStyle(i.gsi)};align-self:flex-start">GSI ${fmtInt(i.gsi)}</span>
      </button>`).join("") : `<p class="empty" style="padding:0">No incidents were recorded this week.</p>`}</div>`);

  const moversHtml = (rows) => box("movers", "Biggest movers", `
    <span class="block-hd" style="display:flex;justify-content:space-between"><span>CHANGE VS LAST WEEK</span><span>CHANGE · GSI</span></span>
    ${rows.length ? rows.map((r) => `
      <button class="mover" data-action="entity" data-key="${r.e.key}">
        <span class="n">${esc(r.e.name)}</span>
        <span class="r"><span style="color:${ink(r.c)};font-weight:700">${r.c > 0 ? "▲" : "▼"} ${fmtChange(r.c)}</span><span class="badge" style="${badgeStyle(r.v)}">${fmt(r.v)}</span></span>
      </button>`).join("") : `<p class="empty" style="padding:0">No week-on-week changes to show.</p>`}`);

  const regionsHtml = (rows) => box("regions", "Regions and global themes", `
    <span class="block-hd" style="display:flex;justify-content:space-between"><span>THIS WEEK</span><span>VS LAST WEEK · GSI</span></span>
    ${rows.map((r) => `
      <button class="mover" data-action="entity" data-key="${r.entity.key}">
        <span class="n">${esc(r.entity.name)}<span style="display:block;font-size:12px;color:var(--muted)">${KIND[r.entity.level]} · ${plural(r.n, "incident")}</span></span>
        <span class="r"><span>${fmtChange(r.change)}</span><span class="badge lg" style="${badgeStyle(r.value)}">${fmt(r.value)}</span></span>
      </button>`).join("")}`);

  function categoryHtml(rows) {
    const max = Math.max(1, ...rows.map((r) => r.n));
    return box("categories", "What happened", `
      <span class="block-hd">INCIDENTS THIS WEEK BY CATEGORY</span>
      ${rows.map((r) => `
        <div style="display:flex;flex-direction:column;gap:4px;padding:8px 0;border-bottom:1px solid var(--line-3)">
          <span style="display:flex;justify-content:space-between;font-size:13.5px"><span>${esc(r.category)}</span><b style="font-weight:500">${r.n}</b></span>
          <span style="height:8px;background:${r.colour};width:${(r.n / max) * 100}%"></span>
        </div>`).join("") || `<p class="empty" style="padding:0">No incidents this week.</p>`}`);
  }

  function balanceHtml(week, { data, verdict }) {
    const max = Math.max(1, ...data.map((d) => d.esc + d.sq + d.de));
    const colW = 100 / data.length;
    const bars = data.map((d, i) => {
      const h = (n) => (n / max) * 100;
      const on = d.w === week;
      return `<div class="bal-col${on ? " on" : ""}" style="width:${colW}%" title="${esc(`${weekShort(d.w)}: ${d.esc} destabilizing, ${d.sq} status quo, ${d.de} stabilizing`)}">
        <div class="bal-stack">
          <span style="height:${h(d.esc)}%;background:${DIRECTION_COLOURS.Destabilizing}"></span>
          <span style="height:${h(d.sq)}%;background:${DIRECTION_COLOURS["Status quo"]}"></span>
          <span style="height:${h(d.de)}%;background:${DIRECTION_COLOURS.Stabilizing}"></span>
        </div>
        <span class="bal-x">${i % 3 === 0 || on ? weekShort(d.w).replace(/[–-].*$/, "") : ""}</span>
      </div>`;
    }).join("");
    return box("balance", "Stability balance", `
      <span class="block-hd">INCIDENTS BY DIRECTION, LAST ${data.length} WEEKS</span>
      <p class="ov-sub" style="margin:10px 0 12px">${verdict}</p>
      <div class="bal" role="img" aria-label="${esc(data.map((d) => `${weekShort(d.w)}: ${d.esc} destabilizing, ${d.sq} status quo, ${d.de} stabilizing`).join("; "))}">${bars}</div>
      <span class="mix-legend" style="margin-top:8px">${Object.entries(DIRECTION_COLOURS).map(([s, c]) => `<span><i style="background:${c}"></i>${s}</span>`).join("")}</span>`);
  }

  /* ============================================ DOWNLOADS (one spec per chart) */

  function buildSpecs(week, d) {
    const wk = weekLabel(week, { upper: false });
    const file = (name) => `${name}-${week}`;
    return {
      keyIncidents: {
        title: "Key incidents this week", subtitle: `${wk} · highest-scoring incidents`, filename: file("key-incidents"),
        columns: [{ label: "Date", width: 12 }, { label: "Title", width: 60 }, { label: "Location", width: 18 }, { label: "Type", width: 26 }, { label: "Assessment", width: 26 }, { label: "Scope", width: 14 }, { label: "Headline GSI", width: 12 }, { label: "Source", width: 40 }],
        rows: d.keyIncidents.map((i) => [i.date, i.title, i.location, i.type, i.label, i.level, i.gsi, i.url]),
        image: () => tableImage({
          title: "Key incidents this week", subtitle: wk,
          // The 5th value of each row (location · type) is printed small under the title.
          columns: [{ label: "Date", width: 70 }, { label: "Incident", width: 500, sub: 4 }, { label: "Assessment", width: 190 }, { label: "GSI", width: 80, kind: "gsiInt", align: "center" }],
          rows: d.keyIncidents.map((i) => [shortDate(i.date), i.title, i.label, i.gsi, `${i.location} · ${i.type}`])
        })
      },
      movers: {
        title: "Biggest movers", subtitle: `${wk} · change in GSI vs last week`, filename: file("biggest-movers"),
        columns: [{ label: "Name", width: 28 }, { label: "Kind", width: 14 }, { label: "GSI this week", width: 14 }, { label: "GSI last week", width: 14 }, { label: "Change", width: 10 }],
        rows: d.movers.map((r) => [r.e.name, KIND[r.e.level], r1(r.v), r1(r.prev), r1(r.c)]),
        image: () => tableImage({
          title: "Biggest movers", subtitle: `${wk} · change in GSI vs last week`,
          columns: [{ label: "Name", width: 260 }, { label: "Kind", width: 130 }, { label: "Change", width: 140, kind: "change", align: "right" }, { label: "GSI", width: 110, kind: "gsi", align: "center" }],
          rows: d.movers.map((r) => [r.e.name, KIND[r.e.level], r.c, r.v])
        })
      },
      regions: {
        title: "Regions and global themes", subtitle: `${wk} · weekly GSI`, filename: file("regions-and-themes"),
        columns: [{ label: "Name", width: 30 }, { label: "Kind", width: 14 }, { label: "GSI", width: 10 }, { label: "Change vs last week", width: 20 }, { label: "Incidents", width: 10 }],
        rows: d.regions.map((r) => [r.entity.name, KIND[r.entity.level], r1(r.value), r1(r.change), r.n]),
        image: () => tableImage({
          title: "Regions and global themes", subtitle: `${wk} · weekly GSI`,
          columns: [{ label: "Name", width: 270 }, { label: "Kind", width: 120 }, { label: "Incidents", width: 90, kind: "num", align: "right" }, { label: "Vs last week", width: 130, kind: "change", align: "right" }, { label: "GSI", width: 100, kind: "gsi", align: "center" }],
          rows: d.regions.map((r) => [r.entity.name, KIND[r.entity.level], r.n, r.change, r.value])
        })
      },
      categories: {
        title: "What happened", subtitle: `${wk} · incidents by category`, filename: file("incidents-by-category"),
        columns: [{ label: "Category", width: 32 }, { label: "Incidents", width: 12 }],
        rows: d.categories.map((r) => [r.category, r.n]),
        image: () => barsImage({ title: "What happened", subtitle: `${wk} · incidents by category`, rows: d.categories.map((r) => ({ label: r.category, value: r.n, colour: r.colour })) })
      },
      balance: {
        title: "Stability balance", subtitle: `Incidents by direction, ${d.balance.data.length} weeks to ${wk.replace(/^Week of /, "")}`, filename: file("stability-balance"),
        columns: [{ label: "Week ending", width: 14 }, { label: "Destabilizing", width: 14 }, { label: "Status quo", width: 12 }, { label: "Stabilizing", width: 12 }, { label: "Destabilizing share (%)", width: 22 }],
        rows: d.balance.data.map((x) => [x.w, x.esc, x.sq, x.de, x.esc + x.de ? Math.round(d.balance.share(x) * 100) : null]),
        image: () => stackedImage({
          title: "Stability balance", subtitle: `Incidents by direction, last ${d.balance.data.length} weeks`, note: d.balance.verdict,
          columns: d.balance.data.map((x) => ({ label: weekShort(x.w).replace(/[–-].*$/, ""), highlight: x.w === week, parts: [
            { value: x.de, colour: DIRECTION_COLOURS.Stabilizing }, { value: x.sq, colour: DIRECTION_COLOURS["Status quo"] }, { value: x.esc, colour: DIRECTION_COLOURS.Destabilizing }] })),
          legend: Object.entries(DIRECTION_COLOURS).map(([label, colour]) => ({ label, colour }))
        })
      }
    };
  }

  /* ============================================================ render */
  function render(state) {
    const week = state.week;
    const weekIncs = inWeek(week);
    const d = {
      keyIncidents: keyIncidentsData(weekIncs),
      movers: moversData(week),
      regions: regionsData(week),
      categories: categoryData(weekIncs),
      balance: balanceData(week)
    };
    specs = buildSpecs(week, d);
    el.innerHTML = `
      ${top(week)}
      ${keyFiguresHtml(week, weekIncs)}
      ${keyIncidentsHtml(d.keyIncidents)}
      <div class="ov-pair">${moversHtml(d.movers)}${regionsHtml(d.regions)}</div>
      <div class="ov-pair">${categoryHtml(d.categories)}${balanceHtml(week, d.balance)}</div>
      <div id="gsiOverTime"></div>`; // filled by components/gsiOverTime.js (its own component)
  }

  return { render };
}
