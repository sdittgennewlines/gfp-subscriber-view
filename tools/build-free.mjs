#!/usr/bin/env node
/**
 * build-free.mjs: writes data/free.json, the ONLY data the free (public)
 * Geopolitical Forecasts page reads.
 *
 * WHY A SEPARATE FILE
 *   The free page shows just the latest week: four regional and two global-theme GSIs, the
 *   spotlight countries' colours on the map, and how many events there were.
 *   Giving it its own small file means the public page never loads the paid
 *   data (data/incidents.json). When the site moves behind the New Lines
 *   login, incidents.json is gated and free.json stays public.
 *
 * It uses the same GSI arithmetic as the subscriber view (js/model/gsi.js),
 * so the numbers always match.
 *
 * Run it on its own:            node tools/build-free.mjs
 * build-data.mjs also runs it after every data refresh.
 */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { CONFIG } from "../config.js";
import { createGsi } from "../js/model/gsi.js";
import { bandOf } from "../js/model/wording.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = "data/free.json";

export async function buildFree() {
  const { asOf, incidents } = JSON.parse(await readFile(path.join(ROOT, CONFIG.files.incidents), "utf8"));
  const gsi = createGsi(incidents, CONFIG, asOf);
  const week = gsi.latestWeek;
  const round1 = (v) => (v === null ? null : Math.round(v * 10) / 10);

  // One line per entity: its GSI for the latest week and the words for it.
  const line = (e) => {
    const { value } = gsi.value(e.key, week);
    return { key: e.key, name: e.name, value: round1(value), band: value === null ? "No scored events" : bandOf(value, e.level) };
  };
  const of = (level) => CONFIG.entities.filter((e) => e.level === level);

  const free = {
    generated: new Date().toISOString(),
    week, // the Friday that ends the latest published week
    events: incidents.filter((i) => i.week === week).length,
    regions: of("region").map(line),
    themes: of("theme").map(line), // Global Energy, Global Climate
    // Spotlight countries, with the name of their outline on the map.
    countries: of("country").map((e) => ({ ...line(e), mapName: CONFIG.placeAliases[e.place] || e.place })),
  };
  await writeFile(path.join(ROOT, OUT), JSON.stringify(free, null, 2));
  return free;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildFree()
    .then((f) => console.log(`Wrote ${OUT}: week ending ${f.week}, ${f.events} events, ${f.regions.length} regions, ${f.countries.length} countries.`))
    .catch((err) => { console.error(err.message); process.exit(1); });
}
