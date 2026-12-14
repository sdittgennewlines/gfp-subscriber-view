"""
build_reports.py: adds the Weekly Forecast Monitor and forecast report PDFs to
the site and writes data/reports.json, which lists them.

    python3 tools/build_reports.py "<folder with the PDFs>"

What it does
  1. Copies each PDF into reports/ (weekly/ or forecasts/), dropping " (1)"
     and similar download suffixes from the name. PDFs already there are
     replaced, so re-running with new files is safe.
  2. Reads each PDF's first page (needs pdftotext, from poppler) for:
       Weekly Forecast Monitors: the period it covers ("Nov. 21 – Dec. 4, 2026")
                                 and its SUMMARY paragraph (the global overview);
       forecast reports:         the publication month and the "at a Glance"
                                 paragraph.
  3. Writes data/reports.json, keeping its podcast entries and any web links
     (url: the abridged version on the New Lines website) already set for a forecast report.

Gap weeks: at the end of every quarter there is a week with no Weekly
Forecast Monitor, because that is the week the quarterly (or annual) forecast
comes out. Each such week is given to the forecast for the quarter starting
nearest to it (Q2 for the week ending April 3, the annual forecast for the
weeks around January 1). The site then shows that forecast for the week.

Why PDFs don't slow the site down: they are separate files that load only
when a reader clicks one. The pages read data/reports.json, which holds just
titles, dates, summaries and file names (a few kilobytes).
"""
import json
import re
import shutil
import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else sys.exit("usage: build_reports.py <folder with the PDFs>")
OUT = REPO / "reports"
JSON = REPO / "data" / "reports.json"

MONTHS = {m: i for i, m in enumerate(["january", "february", "march", "april", "may", "june", "july", "august",
                                       "september", "october", "november", "december"], 1)}
ORDINAL = {"Q1": "First", "Q2": "Second", "Q3": "Third", "Q4": "Fourth"}


def clean_name(name):
    """'2026 Annual Forecast (1).pdf' -> '2026 Annual Forecast.pdf'"""
    return re.sub(r"\s*\(\d+\)(?=\.pdf$)", "", name, flags=re.I)


def first_pages(pdf, pages=2):
    return subprocess.run(["pdftotext", "-l", str(pages), "-layout", str(pdf), "-"],
                          capture_output=True, text=True).stdout


def plain(pdf, pages=1):
    return subprocess.run(["pdftotext", "-l", str(pages), str(pdf), "-"], capture_output=True, text=True).stdout


def paragraph(text):
    """Join wrapped lines; fix the ligatures pdftotext leaves ('ﬁ' -> 'fi')."""
    text = text.replace("ﬁ", "fi").replace("ﬂ", "fl").replace("ﬀ", "ff").replace("ﬃ", "ffi").replace("ﬄ", "ffl")
    text = re.sub(r"\s+", " ", text).strip()
    return re.sub(r"(?<!\.)\.\.(?!\.)", ".", text)  # "the U.K.." at a sentence end


def friday_ending(d):
    """The Friday that ends d's Saturday-to-Friday week."""
    return d + timedelta(days=(4 - d.weekday()) % 7)


def wfm_details(pdf, issued):
    """Period covered and the SUMMARY paragraph of a Weekly Forecast Monitor."""
    txt = plain(pdf)
    start = None
    m = re.search(r"For\s+([A-Z][a-z]+)\.?\s+(\d{1,2})\s*[–-]\s*(?:([A-Z][a-z]+)\.?\s+)?(\d{1,2})\s*,?\s*(\d{4})", txt)
    if m:
        mon = MONTHS.get(next((k for k in MONTHS if k.startswith(m.group(1).lower()[:3])), ""), None)
        if mon:
            year = int(m.group(5)) - (1 if mon > issued.month else 0)
            start = date(year, mon, int(m.group(2)))
    summary = ""
    s = re.search(r"SUMMARY\s*\n(.*?)(?:\n\s*\n|Geopolitical Hotspots)", txt, re.S)
    if s:
        summary = paragraph(s.group(1))
    return start, summary


def forecast_details(pdf, year_hint):
    """Publication month ('SEPTEMBER 2026') and the 'at a Glance' paragraph."""
    txt = plain(pdf, 2)
    published = None
    m = re.search(r"\b(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)\s+(\d{4})\b", txt)
    if m:
        published = date(int(m.group(2)), MONTHS[m.group(1).lower()], 1)
    summary = ""
    g = re.search(r"at a Glance\s*\n(.*?)(?:\n\s*\n)", txt, re.S)
    if g:
        summary = paragraph(g.group(1))
    return published, summary


def main():
    old = json.loads(JSON.read_text()) if JSON.exists() else {}
    old_urls = {q.get("title"): q.get("url") for q in old.get("quarterly", [])}
    (OUT / "weekly").mkdir(parents=True, exist_ok=True)
    (OUT / "forecasts").mkdir(parents=True, exist_ok=True)

    issues, forecasts, renamed = [], [], []
    for pdf in sorted(SRC.glob("*.pdf")):
        name = clean_name(pdf.name)
        if name != pdf.name:
            renamed.append((pdf.name, name))
        w = re.match(r"(\d{4})(\d{2})(\d{2}) Weekly Forecast Monitor\.pdf$", name)
        f = re.match(r"(\d{4}) (Q[1-4] Forecast Report|Annual Forecast)\.pdf$", name)
        if w:
            dest = OUT / "weekly" / name
            shutil.copyfile(pdf, dest)
            issued = date(int(w.group(1)), int(w.group(2)), int(w.group(3)))
            start, summary = wfm_details(dest, issued)
            week = friday_ending(issued)
            # A monitor can cover two weeks (e.g. over a holiday): list every week it covers.
            covers = sorted({friday_ending(start).isoformat() if start else week.isoformat(), week.isoformat()})
            if start:
                d = friday_ending(start)
                while d < week:
                    covers.append(d.isoformat())
                    d += timedelta(days=7)
            issues.append({
                "week": week.isoformat(), "issued": issued.isoformat(),
                "period": f"{start.isoformat()}/{issued.isoformat()}" if start else "",
                "covers": sorted(set(covers)),
                "pdf": f"reports/weekly/{name}", "summary": summary,
            })
        elif f:
            dest = OUT / "forecasts" / name
            shutil.copyfile(pdf, dest)
            year, kind = f.group(1), f.group(2)
            title = f"{year} Annual Forecast" if kind == "Annual Forecast" else f"{year} {ORDINAL[kind[:2]]} Quarter Forecast Report"
            published, summary = forecast_details(dest, int(year))
            if not published:  # no date on the cover: the month before the period starts
                published = date(int(year) - 1, 12, 1) if kind == "Annual Forecast" else date(int(year), {"Q1": 1, "Q2": 3, "Q3": 6, "Q4": 9}[kind[:2]], 1)
            forecasts.append({
                "title": title, "kind": "annual" if kind == "Annual Forecast" else "quarterly",
                "date": published.isoformat(), "pdf": f"reports/forecasts/{name}",
                "url": old_urls.get(title) if (old_urls.get(title) or "#") != "#" else "",
                "summary": summary,
            })
        else:
            print("skipped (name not recognised):", pdf.name)

    issues.sort(key=lambda i: i["week"], reverse=True)

    # Gap weeks (no monitor covers them) between the first and last monitor.
    covered = {w for i in issues for w in i["covers"]}
    gaps, d = [], date.fromisoformat(issues[-1]["week"])
    while d <= date.fromisoformat(issues[0]["week"]):
        if d.isoformat() not in covered:
            gaps.append(d)
        d += timedelta(days=7)
    # Each gap goes to the forecast whose quarter starts within three weeks of it
    # (other gaps, e.g. Thanksgiving, have none).
    def quarter_start(q):
        year = int(q["title"][:4])
        if q["kind"] == "annual":
            return date(year, 1, 1)
        n = ["First", "Second", "Third", "Fourth"].index(q["title"].split()[1]) + 1
        return date(year, 3 * n - 2, 1)
    for q in forecasts:
        q["weeks"] = [g.isoformat() for g in gaps if abs((g - quarter_start(q)).days) <= 21]
    unassigned = [g.isoformat() for g in gaps if not any(g.isoformat() in q["weeks"] for q in forecasts)]

    forecasts.sort(key=lambda q: q["date"], reverse=True)
    data = {
        "_about": "Built by tools/build_reports.py from the PDFs in reports/. Weekly Forecast Monitors by the week they end (a monitor can cover two weeks); forecast reports newest first, each with the gap week(s) it was published in ('weeks'), when the site shows it instead of a monitor; podcast: Global Hotspots episodes from the New Lines website (title, date, the week it belongs to, page, photo, excerpt); kept when the script re-runs, so add new episodes by hand or ask Claude to refresh them.",
        "weeklyMonitor": {"label": "Weekly Forecast Monitor", "issues": issues},
        "quarterly": forecasts,
        "podcast": old.get("podcast", []),
    }
    JSON.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    # The free preview of the newest monitor, for latest.html
    import subprocess, sys
    subprocess.run([sys.executable, str(Path(__file__).with_name("build_preview.py"))], check=False)
    print(f"{len(issues)} weekly monitors, {len(forecasts)} forecast reports -> data/reports.json")
    for q in forecasts:
        if q["weeks"]:
            print(f"forecast week(s) for {q['title']}: {', '.join(q['weeks'])}")
    if unassigned:
        print("gap weeks with no forecast (holidays?):", ", ".join(unassigned))
    for a, b in renamed:
        print(f"renamed: {a} -> {b}")
    for i in issues:
        if not i["summary"]:
            print("no SUMMARY found:", i["pdf"])
    for q in forecasts:
        if not q["summary"]:
            print("no 'at a Glance' paragraph found:", q["pdf"])


if __name__ == "__main__":
    main()
