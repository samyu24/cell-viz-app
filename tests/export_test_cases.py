import ast
import csv
import json
import os
import sys

TESTS_ROOT = os.path.abspath(os.path.dirname(__file__))
ROOT_DIR = os.path.abspath(os.path.join(TESTS_ROOT, ".."))
sys.path.insert(0, TESTS_ROOT)

from openpyxl import Workbook
from openpyxl.styles import Alignment
from openpyxl.utils import get_column_letter
from common.excel_exporter import sanitize_row, TITLE_FILL, TITLE_FONT, HEADER_FILL, HEADER_FONT


def export_catalog(out_dir: str, slug: str, title: str, rows: list) -> None:
    os.makedirs(out_dir, exist_ok=True)

    json_path = os.path.join(out_dir, f"{slug}.json")
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(rows, f, indent=2)

    headers = [
        "Test ID",
        "Category",
        "Classification",
        "Test Name",
        "Objective",
        "Preconditions",
        "Steps",
        "Test Data",
        "Target",
        "Expected Result",
        "Priority",
        "Automation Status",
    ]
    csv_path = os.path.join(out_dir, f"{slug}.csv")
    with open(csv_path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(headers)
        for r in rows:
            w.writerow([
                r["id"], r["category"], r["classification"], r["name"],
                r["objective"], r["preconditions"], r["steps"], r["test_data"],
                r["target"], r["expected"], r["priority"], "Automated",
            ])

    xlsx_path = os.path.join(out_dir, f"{slug}.xlsx")
    wb = Workbook()
    ws = wb.active
    ws.title = "TEST_CASE_CATALOG"
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=len(headers))
    ws["A1"] = title
    ws["A1"].fill = TITLE_FILL
    ws["A1"].font = TITLE_FONT
    ws.append(headers)
    for col in range(1, len(headers) + 1):
        c = ws.cell(row=2, column=col)
        c.fill = HEADER_FILL
        c.font = HEADER_FONT
        c.alignment = Alignment(horizontal="center")
    for r in rows:
        ws.append(sanitize_row([
            r["id"], r["category"], r["classification"], r["name"],
            r["objective"], r["preconditions"], r["steps"], r["test_data"],
            r["target"], r["expected"], r["priority"], "Automated",
        ]))
    for col_idx in range(1, len(headers) + 1):
        ws.column_dimensions[get_column_letter(col_idx)].width = 28
    wb.save(xlsx_path)
    print(f"Exported catalog -> {xlsx_path} ({len(rows)} entries)")


def extract_from_json_or_ast(report_json: str, py_file: str, prefix: str):
    if os.path.isfile(report_json):
        with open(report_json, "r", encoding="utf-8") as f:
            data = json.load(f)
        rows = []
        for rec in data.get("records", []):
            rows.append({
                "id": rec.get("id", ""),
                "category": rec.get("category", ""),
                "classification": rec.get("classification", "FUNCTIONAL"),
                "name": rec.get("name", ""),
                "objective": rec.get("objective", ""),
                "preconditions": rec.get("preconditions", ""),
                "steps": rec.get("steps", ""),
                "test_data": rec.get("test_data", "-"),
                "target": rec.get("target", ""),
                "expected": rec.get("expected", ""),
                "priority": rec.get("priority", "High"),
            })
        if rows:
            return rows

    tree = ast.parse(open(py_file, encoding="utf-8").read())
    items = []
    idx = 0
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            if node.func.attr in ("run_case", "add_structured_case") and len(node.args) >= 4:
                idx += 1
                cat = ast.unparse(node.args[0]).strip("'\"")
                pat = ast.unparse(node.args[1]).strip("'\"")
                tgt = ast.unparse(node.args[2]).strip("'\"")
                exp = ast.unparse(node.args[3]).strip("'\"")
                cls_val = "FUNCTIONAL"
                for kw in node.keywords:
                    if kw.arg == "classification":
                        cls_val = ast.unparse(kw.value).strip("'\"")
                items.append({
                    "id": f"{prefix}-{idx:03d}",
                    "category": cat,
                    "classification": cls_val,
                    "name": pat,
                    "objective": f"Verify {pat}",
                    "preconditions": "CellViz Pro server & PostgreSQL active",
                    "steps": f"Execute {pat} on {tgt}",
                    "test_data": "-",
                    "target": tgt,
                    "expected": exp,
                    "priority": "High",
                })
    return items


def main() -> int:
    out_dir = os.path.join(ROOT_DIR, "test-cases")
    results_root = os.path.join(ROOT_DIR, "test-results")
    specs = [
        ("selenium_test_cases", "SEL", "CellViz Pro — Selenium Web Test Case Specification", os.path.join(results_root, "selenium", "selenium_report.json"), os.path.join(TESTS_ROOT, "selenium", "test_selenium.py")),
        ("appium_test_cases", "APP", "CellViz Pro — Appium Mobile Web Test Case Specification", os.path.join(results_root, "appium", "appium_report.json"), os.path.join(TESTS_ROOT, "appium", "test_appium.py")),
        ("load_test_cases", "LOAD", "CellViz Pro — Load & Performance Test Case Specification", os.path.join(results_root, "load", "load_report.json"), os.path.join(TESTS_ROOT, "load", "run_load_tests.py")),
        ("dast_test_cases", "DAST", "CellViz Pro — OWASP ZAP DAST Security Test Case Specification", os.path.join(results_root, "dast", "dast_report.json"), os.path.join(TESTS_ROOT, "dast", "run_dast_tests.py")),
    ]
    for slug, prefix, title, json_p, py_p in specs:
        export_catalog(out_dir, slug, title, extract_from_json_or_ast(json_p, py_p, prefix))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
