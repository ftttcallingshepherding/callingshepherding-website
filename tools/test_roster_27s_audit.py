import json
from pathlib import Path
import tempfile
import unittest

import openpyxl
from roster_27s_audit import scan


class RosterAuditTest(unittest.TestCase):
    def test_counts_duplicates_no_ids_and_uncached_formulas_without_exposing_names(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            sources = []
            for area in ("虛構北區", "虛構南區"):
                workbook = openpyxl.Workbook()
                ws = workbook.active
                ws.title = "弟兄"
                ws.append(["編號", "姓名"])
                ws.append([1, "合成姓名"])
                ws.append([1, "另一個合成姓名"])
                ws.append([None, '=IF(1,"未確定","")'])
                ws = workbook.create_sheet("姊妹")
                ws.append([None, "姓名"])
                ws.append([None, "合成姊妹"])
                workbook.create_sheet("衍生統計")
                path = folder / f"27S呼牧_{area}.xlsx"
                workbook.save(path)
                sources.append(path)
            report = scan(sources)
            self.assertEqual(report["rows_with_name"], 6)
            self.assertEqual(report["same_name_cross_workbook_groups"], 3)
            self.assertEqual(report["unresolved_name_cells"], 2)
            self.assertEqual(report["rows_without_usable_id"], 2)
            self.assertEqual(report["reused_id_within_workbook_and_tab_groups"], 2)
            self.assertEqual(report["other_tabs"], 2)
            self.assertEqual(report["production_writes"], 0)
            self.assertNotIn("合成姓名", json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    unittest.main()
