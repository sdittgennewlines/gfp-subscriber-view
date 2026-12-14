"""
build_preview.py: the free preview of the latest Weekly Forecast Monitor
(data/latest-preview.json), shown on latest.html.

Reads the newest issue in data/reports.json, pulls the text out of its PDF
(pdftotext) and keeps:
  - the SUMMARY paragraph,
  - the first two Geopolitical Hotspots sections (the second one fades out on
    the page, under the sign-in / subscribe prompt),
  - the names of everything else in the issue ("Also in this issue").

Run by tools/build_reports.py; can also be run on its own:
    python3 tools/build_preview.py
"""
import json, os, re, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPORTS = os.path.join(ROOT, "data", "reports.json")
OUT = os.path.join(ROOT, "data", "latest-preview.json")
LIG = {"ﬁ": "fi", "ﬂ": "fl", "ﬀ": "ff", "ﬃ": "ffi", "ﬄ": "ffl"}
SECTIONS_SHOWN = 2


def text_of(pdf):
    raw = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True, check=True).stdout
    for a, b in LIG.items():
        raw = raw.replace(a, b)
    lines = []
    for ln in raw.splitlines():
        s = ln.strip()
        if s in ("NEW LINES INSTITUTE",) or re.match(r"^WEEKLY FORECAST MONITOR\s+\d+$", s):
            continue  # page header and footer
        lines.append(s)
    return lines


def blocks(lines):
    """Split into (heading, [paragraphs]); a heading is SUMMARY, "1. Middle East", or an ALL-CAPS label."""
    out, head, para, paras = [], None, [], []
    def flush_para():
        nonlocal para
        if para:
            paras.append(re.sub(r"(?<!\.)\.\.(?!\.)", ".", re.sub(r"\s+", " ", " ".join(para)).strip()))
            para = []
    def flush_block():
        nonlocal paras
        flush_para()
        if head is not None:
            out.append((head, paras))
        paras = []
    for s in lines:
        is_head = s == "SUMMARY" or re.match(r"^\d+\.\s+\S", s) or s in ("Geopolitical Hotspots", "Global Connectivity") \
            or (len(s) < 60 and s.isupper() and re.search(r"[A-Z]{3}", s))
        if is_head:
            flush_block(); head = s; continue
        if re.fullmatch(r"\d{1,3}", s):
            continue  # a page number
        if not s:
            flush_para(); continue
        if s.startswith("Forecast – "):
            flush_para(); paras.append(s); continue
        para.append(s)
    flush_block()
    return out


def main():
    r = json.load(open(REPORTS, encoding="utf-8"))
    issue = r["weeklyMonitor"]["issues"][0]
    bl = blocks(text_of(os.path.join(ROOT, issue["pdf"])))
    summary = next((p[0] for h, p in bl if h == "SUMMARY" and p), "")
    numbered = [(h, p) for h, p in bl if re.match(r"^\d+\.", h)]
    shown = [{"heading": re.sub(r"^\d+\.\s+", "", h), "paragraphs": [x for x in p if not x.startswith("Forecast – ")]}
             for h, p in numbered[:SECTIONS_SHOWN]]
    more = [re.sub(r"^\d+\.\s+", "", h) for h, _ in numbered[SECTIONS_SHOWN:]]
    if any(h == "Global Connectivity" for h, _ in bl):
        more.append("Global Connectivity: energy, trade and technology")
    preview = {"week": issue["week"], "issued": issue["issued"], "period": issue["period"],
               "summary": summary, "sections": shown, "more": more}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(preview, f, indent=2, ensure_ascii=False); f.write("\n")
    print(f"latest-preview.json: {issue['week']}, {len(shown)} sections shown, {len(more)} more")


if __name__ == "__main__":
    main()
