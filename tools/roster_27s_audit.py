"""Read-only intake scan for 27S roster workbooks. Emits aggregate counts only."""
from __future__ import annotations
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import re
import unicodedata

import openpyxl

CATEGORIES = ("弟兄", "姊妹")

def tab_family(title):
    normalized = unicodedata.normalize("NFKC", title).strip()
    if re.search(r"(?:25|26)[FS]", normalized, re.IGNORECASE):
        return "historical_tabs"
    if re.search(r"無聯絡方式|無心願|不適合呼牧", normalized):
        return "supplemental_worklist_tabs"
    if re.search(r"統計|邀約情形|即時更新", normalized):
        return "summary_or_event_tabs"
    return "other_unclassified_tabs"


def tab_family(title):
    normalized = unicodedata.normalize("NFKC", title).strip()
    if re.search(r"(?:25|26)[FS]", normalized, re.IGNORECASE):
        return "historical_tabs"
    if re.search(r"無聯絡方式|無心願|不適合呼牧", normalized):
        return "supplemental_worklist_tabs"
    if re.search(r"統計|邀約情形|即時更新", normalized):
        return "summary_or_event_tabs"
    return "other_unclassified_tabs"



def key(value):
    if value is None or isinstance(value, bool):
        return ""
    if not isinstance(value, (str, int, float)):
        return ""
    value = unicodedata.normalize("NFKC", str(value))
    return re.sub(r"\s+", "", value).strip()


def scan(paths):
    names = defaultdict(list)
    ids = defaultdict(list)
    total = Counter()
    source_reports = []
    sheets_review = Counter()
    for path in sorted(paths):
        workbook = openpyxl.load_workbook(path, read_only=True, data_only=False, keep_links=False)
        cache = openpyxl.load_workbook(path, read_only=True, data_only=True, keep_links=False)
        report = Counter()
        try:
            additional = set(workbook.sheetnames) - set(CATEGORIES)
            sheets_review["other_tabs"] += len(additional)
            sheets_review.update(tab_family(title) for title in additional)
            for category in CATEGORIES:
                if category not in workbook.sheetnames:
                    report["missing_master_tabs"] += 1
                    continue
                raw = workbook[category]
                cooked = cache[category]
                heading = next(raw.iter_rows(min_row=1, max_row=1, max_col=60, values_only=True), ())
                name_column = next((i for i, value in enumerate(heading) if key(value) == "姓名"), None)
                if name_column is None:
                    report["unmapped_master_tabs"] += 1
                    continue
                id_column = next((i for i, value in enumerate(heading) if key(value) == "編號"), None)
                if id_column is None:
                    report["tabs_without_id_header"] += 1
                columns = max(name_column, id_column or 0) + 1
                cached_rows = cooked.iter_rows(min_row=2, max_col=columns, values_only=True)
                raw_rows = raw.iter_rows(min_row=2, max_col=columns)
                for cached, cells in zip(cached_rows, raw_rows, strict=True):
                    if cells[name_column].data_type == "e" or (cells[name_column].data_type == "f" and not cached[name_column]):
                        report["unresolved_name_cells"] += 1
                        continue
                    name = key(cached[name_column])
                    if not name:
                        continue
                    if name in {"姓名", "合計", "總計"}:
                        report["repeated_headings"] += 1
                        continue
                    if not isinstance(cached[name_column], str):
                        report["invalid_name_type"] += 1
                        continue
                    report["rows_with_name"] += 1
                    # These transient keys never leave this process. Coincidences are review flags, never merges.
                    names[category, name].append(path.stem)
                    roster_id = key(cached[id_column]) if id_column is not None else ""
                    if roster_id and not roster_id.startswith("#"):
                        ids[path.stem, category, roster_id].append(name)
                    else:
                        report["rows_without_usable_id"] += 1
        finally:
            workbook.close()
            cache.close()
        source_reports.append({"source": path.name, **report})
        total.update(report)
    return {
        "workbooks": len(source_reports),
        **total,
        **sheets_review,
        "same_name_groups": sum(len(group) > 1 for group in names.values()),
        "same_name_cross_workbook_groups": sum(len(set(group)) > 1 for group in names.values()),
        "reused_id_within_workbook_and_tab_groups": sum(len(group) > 1 for group in ids.values()),
        "sources": source_reports,
        "production_writes": 0,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source_dir", type=Path, help="Private input directory; never under the public checkout.")
    args = parser.parse_args()
    root = args.source_dir.resolve(strict=True)
    repo = Path(__file__).resolve().parents[1]
    if root.is_relative_to(repo) or not root.is_dir():
        parser.error("Choose a private input directory outside the repository.")
    paths = list(root.rglob("27S呼牧_*.xlsx"))
    if not paths:
        parser.error("No 27S roster workbook found.")
    print(json.dumps(scan(paths), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
