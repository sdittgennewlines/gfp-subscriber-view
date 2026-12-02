/**
 * methodology-shots.cjs: takes the pictures on the GSI methodology page
 * (methodology.html) from the subscriber view itself, so they always look like
 * the real platform. Saves them in img/methodology/.
 *
 * Needs Playwright (npm i playwright) and the site served locally:
 *     python3 -m http.server 8766          # in the repo folder
 *     node tools/methodology-shots.cjs     # in another terminal
 *
 * Each picture is one view of the subscriber view, chosen by its address
 * (#tab=…&sel=…&week=…), so it can be re-taken after a design change.
 * Change a week or an incident below to show a different example.
 */
const { chromium } = require("playwright");
const path = require("path");

const BASE = process.env.GFP_URL || "http://localhost:8766/index.html";
const OUT = path.join(__dirname, "..", "img", "methodology");

const SHOTS = [
  // An incident in the Event Feed: its score, wording and what it counts toward.
  { file: "incident.png", hash: "tab=feed&week=2026-05-08&ev=2026-05-07-1qzsmzh", target: "#feedDetail", fit: true },
  // The GSI map, country level (spotlight countries).
  { file: "map-countries.png", hash: "tab=map&level=country&sel=Iran&week=2026-11-06", target: "#mapPanel" },
  // The GSI map, region level (the four regions).
  { file: "map-regions.png", hash: "tab=map&level=region&sel=MENA&week=2026-11-06", target: "#mapPanel" },
  // Iran's GSI over six months (the worked example).
  { file: "iran-trend.png", hash: "tab=map&level=country&sel=Iran&week=2026-08-21", target: "#profilePanel .trend", range: "6M" },
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 2 });
  for (const s of SHOTS) {
    await page.goto(`${BASE}#${s.hash}`, { waitUntil: "networkidle" });
    await page.reload({ waitUntil: "networkidle" }); // the address decides the view
    if (s.range) await page.click(`#profilePanel [data-range="${s.range}"]`);
    await page.waitForTimeout(600);
    // Interactive hints ("hover for details") mean nothing in a picture: hide them.
    await page.evaluate(() => document.querySelectorAll(".trend span").forEach((n) => { if (/hover for details/i.test(n.textContent) && !n.children.length) n.textContent = n.textContent.replace(/ · hover for details, click to open/, ""); }));
    const el = page.locator(s.target).first();
    let clip;
    if (s.fit) {
      // Crop to the content, not the panel's full fixed height.
      clip = await el.evaluate((node) => {
        const r = node.getBoundingClientRect();
        let bottom = r.top;
        for (const c of node.children) bottom = Math.max(bottom, c.getBoundingClientRect().bottom);
        return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: bottom - r.top + 20 };
      });
      await page.screenshot({ path: path.join(OUT, s.file), clip });
    } else {
      // A little white space around the element, so nothing touches the edge.
      await el.scrollIntoViewIfNeeded();
      const box = await el.boundingBox(); // in the visible window's coordinates
      const pad = 14;
      await page.screenshot({ path: path.join(OUT, s.file),
        clip: { x: box.x - pad, y: box.y - pad, width: box.width + 2 * pad, height: box.height + 2 * pad } });
    }
    console.log("saved", s.file);
  }
  await browser.close();
})();
