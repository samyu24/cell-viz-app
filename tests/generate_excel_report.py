import datetime
import json
import os
import sys
from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

RESULTS_DIR = os.environ.get(
    "CELLVIZ_RESULTS_DIR",
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "test-results")),
)
OUTPUT_XLSX = os.path.join(RESULTS_DIR, "CellViz_Test_Report.xlsx")

SUITES = [
    ("selenium.json", "Selenium_Tests", "Selenium UI Tests"),
    ("appium.json", "Appium_Tests", "Appium Mobile Web Tests"),
    ("vulnerability.json", "Vulnerability_Tests", "Vulnerability & Security Tests"),
    ("load.json", "Load_Tests", "Load & Performance Tests"),
]

DARK_GREEN = PatternFill("solid", fgColor="0D1F13")
MID_GREEN = PatternFill("solid", fgColor="1A3321")
SOFT_GREEN = PatternFill("solid", fgColor="EEF5F1")
PASS_FILL = PatternFill("solid", fgColor="DCFCE7")
FAIL_FILL = PatternFill("solid", fgColor="FEE2E2")
ZEBRA_FILL = PatternFill("solid", fgColor="F8FAFC")

HEADER_FONT = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
TITLE_FONT = Font(name="Calibri", size=16, bold=True, color="FFFFFF")
SUBTITLE_FONT = Font(name="Calibri", size=10, italic=True, color="D1FAE5")
BOLD_FONT = Font(name="Calibri", size=10, bold=True, color="0F172A")
REG_FONT = Font(name="Calibri", size=10, color="1E293B")
PASS_FONT = Font(name="Calibri", size=10, bold=True, color="166534")
FAIL_FONT = Font(name="Calibri", size=10, bold=True, color="991B1B")

THIN_BORDER = Border(
    left=Side(style="thin", color="CBD5E1"),
    right=Side(style="thin", color="CBD5E1"),
    top=Side(style="thin", color="CBD5E1"),
    bottom=Side(style="thin", color="CBD5E1"),
)


def style_range(ws, min_col, min_row, max_col, max_row, font=None, fill=None, alignment=None, border=None):
    for row in ws.iter_rows(min_row=min_row, max_row=max_row, min_col=min_col, max_col=max_col):
        for cell in row:
            if font:
                cell.font = font
            if fill:
                cell.fill = fill
            if alignment:
                cell.alignment = alignment
            if border:
                cell.border = border


def auto_fit_columns(ws, max_width=52):
    for col in ws.columns:
        col_letter = get_column_letter(col[0].column)
        longest = 10
        for cell in col:
            val = "" if cell.value is None else str(cell.value)
            longest = max(longest, min(len(val) + 3, max_width))
        ws.column_dimensions[col_letter].width = longest


def write_detail_sheet(wb: Workbook, sheet_name: str, suite_title: str, data: dict, is_load: bool = False):
    ws = wb.create_sheet(title=sheet_name)
    ws.views.sheetView[0].showGridLines = True

    if is_load:
        headers = [
            "Test ID", "Suite", "Category", "Test Case Name", "Endpoint / Target",
            "Concurrency", "Requests", "Avg Latency (ms)", "P95 Latency (ms)",
            "HTTP Status", "Expected Result", "Actual Result", "Duration (ms)", "Status",
        ]
    else:
        headers = [
            "Test ID", "Suite", "Category", "Test Case Name", "Target / Selector",
            "Expected Result", "Actual Result", "Duration (ms)", "Status",
        ]

    max_col = len(headers)
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=max_col)
    ws["A1"] = f"CellViz Pro — {suite_title} ({data.get('passed', 0)}/{data.get('total', 0)} Passed)"
    style_range(ws, 1, 1, max_col, 1, font=TITLE_FONT, fill=DARK_GREEN, alignment=Alignment(horizontal="left", vertical="center", indent=1))
    ws.row_dimensions[1].height = 30

    ws.append(headers)
    style_range(ws, 1, 2, max_col, 2, font=HEADER_FONT, fill=MID_GREEN, alignment=Alignment(horizontal="center", vertical="center", wrap_text=True), border=THIN_BORDER)
    ws.row_dimensions[2].height = 24

    for idx, rec in enumerate(data.get("records", []), start=3):
        extra = rec.get("extra", {}) or {}
        if is_load:
            row_vals = [
                rec.get("id", ""),
                rec.get("suite", ""),
                rec.get("category", ""),
                rec.get("name", ""),
                rec.get("target", ""),
                extra.get("concurrency", ""),
                extra.get("requests", ""),
                extra.get("avg_ms", ""),
                extra.get("p95_ms", ""),
                extra.get("http_status", ""),
                rec.get("expected", ""),
                rec.get("actual", ""),
                rec.get("duration_ms", 0),
                rec.get("status", ""),
            ]
        else:
            row_vals = [
                rec.get("id", ""),
                rec.get("suite", ""),
                rec.get("category", ""),
                rec.get("name", ""),
                rec.get("target", ""),
                rec.get("expected", ""),
                rec.get("actual", ""),
                rec.get("duration_ms", 0),
                rec.get("status", ""),
            ]
        sanitized_vals = [
            "".join(ch for ch in val if ord(ch) >= 32 or ch in "\t\n\r")
            if isinstance(val, str) else val
            for val in row_vals
        ]
        ws.append(sanitized_vals)
        fill = ZEBRA_FILL if idx % 2 == 0 else None
        style_range(ws, 1, idx, max_col, idx, font=REG_FONT, fill=fill, alignment=Alignment(vertical="center", wrap_text=True), border=THIN_BORDER)
        status_cell = ws.cell(row=idx, column=max_col)
        is_pass = rec.get("status") == "PASS"
        status_cell.fill = PASS_FILL if is_pass else FAIL_FILL
        status_cell.font = PASS_FONT if is_pass else FAIL_FONT
        status_cell.alignment = Alignment(horizontal="center", vertical="center")

    ws.freeze_panes = "A3"
    ws.auto_filter.ref = f"A2:{get_column_letter(max_col)}{max(2, len(data.get('records', [])) + 2)}"
    auto_fit_columns(ws)


def main() -> int:
    os.makedirs(RESULTS_DIR, exist_ok=True)
    loaded = []
    all_ok = True

    for fname, sheet_name, title in SUITES:
        fpath = os.path.join(RESULTS_DIR, fname)
        if not os.path.exists(fpath):
            all_ok = False
            data = {"suite": title, "total": 0, "expected_count": 300, "passed": 0, "failed": 300, "records": []}
            print(f"[MISSING] {title}: {fpath} not found")
        else:
            with open(fpath, "r", encoding="utf-8") as f:
                data = json.load(f)
            print(f"[SUITE] {title}: Total={data.get('total', 0)} Passed={data.get('passed', 0)} Failed={data.get('failed', 0)}")
            if data.get("total", 0) != 300 or data.get("failed", 0) > 0:
                all_ok = False
                for rec in [r for r in data.get("records", []) if r.get("status") != "PASS"][:10]:
                    print(f"   FAIL {rec.get('id')}: {rec.get('name')} -> {rec.get('actual')}")
        loaded.append((sheet_name, title, data))

    wb = Workbook()
    ws_sum = wb.active
    ws_sum.title = "Executive_Summary"
    ws_sum.views.sheetView[0].showGridLines = True

    ws_sum.merge_cells("A1:G1")
    ws_sum["A1"] = "CellViz Pro — GitHub CI Automated Test Execution Report"
    style_range(ws_sum, 1, 1, 7, 1, font=TITLE_FONT, fill=DARK_GREEN, alignment=Alignment(horizontal="left", vertical="center", indent=1))
    ws_sum.row_dimensions[1].height = 34

    ws_sum.merge_cells("A2:G2")
    ws_sum["A2"] = "300 Selenium + 300 Appium + 300 Vulnerability + 300 Load = 1,200 Automated Test Cases"
    style_range(ws_sum, 1, 2, 7, 2, font=SUBTITLE_FONT, fill=MID_GREEN, alignment=Alignment(horizontal="left", vertical="center", indent=1))
    ws_sum.row_dimensions[2].height = 22

    meta_rows = [
        ("Repository", os.environ.get("GITHUB_REPOSITORY", "samyu24/cell-viz-app")),
        ("Branch", os.environ.get("GITHUB_REF_NAME", "main")),
        ("Commit SHA", os.environ.get("GITHUB_SHA", "local-run")),
        ("GitHub Run ID", os.environ.get("GITHUB_RUN_ID", "local")),
        ("Generated (UTC)", datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")),
    ]
    row_cursor = 4
    for k, v in meta_rows:
        ws_sum.cell(row=row_cursor, column=1, value=k).font = BOLD_FONT
        ws_sum.cell(row=row_cursor, column=1).fill = SOFT_GREEN
        ws_sum.cell(row=row_cursor, column=2, value=v).font = REG_FONT
        ws_sum.merge_cells(start_row=row_cursor, start_column=2, end_row=row_cursor, end_column=4)
        style_range(ws_sum, 1, row_cursor, 4, row_cursor, border=THIN_BORDER)
        row_cursor += 1

    table_start = row_cursor + 1
    sum_headers = ["Test Suite", "Total Cases", "Passed", "Failed", "Pass Rate (%)", "Avg Case Duration (ms)", "Overall Status"]
    for c_idx, h in enumerate(sum_headers, start=1):
        ws_sum.cell(row=table_start, column=c_idx, value=h)
    style_range(ws_sum, 1, table_start, 7, table_start, font=HEADER_FONT, fill=MID_GREEN, alignment=Alignment(horizontal="center", vertical="center"), border=THIN_BORDER)
    ws_sum.row_dimensions[table_start].height = 24

    grand_total = 0
    grand_passed = 0
    grand_failed = 0
    all_durations = []

    curr_row = table_start + 1
    for sheet_name, title, data in loaded:
        tot = int(data.get("total", 0))
        pas = int(data.get("passed", 0))
        fai = int(data.get("failed", 0))
        rate = round((pas / tot) * 100.0, 2) if tot else 0.0
        durs = [r.get("duration_ms", 0) for r in data.get("records", [])]
        avg_d = round(sum(durs) / len(durs), 2) if durs else 0.0
        status_txt = "PASS" if tot == 300 and fai == 0 else "FAIL"

        grand_total += tot
        grand_passed += pas
        grand_failed += fai
        all_durations.extend(durs)

        vals = [title, tot, pas, fai, rate, avg_d, status_txt]
        for c_idx, val in enumerate(vals, start=1):
            ws_sum.cell(row=curr_row, column=c_idx, value=val)
        style_range(ws_sum, 1, curr_row, 7, curr_row, font=REG_FONT, alignment=Alignment(horizontal="center", vertical="center"), border=THIN_BORDER)
        ws_sum.cell(row=curr_row, column=1).alignment = Alignment(horizontal="left", vertical="center")
        ws_sum.cell(row=curr_row, column=1).font = BOLD_FONT
        st_cell = ws_sum.cell(row=curr_row, column=7)
        st_cell.fill = PASS_FILL if status_txt == "PASS" else FAIL_FILL
        st_cell.font = PASS_FONT if status_txt == "PASS" else FAIL_FONT
        curr_row += 1

    # Grand Total Row
    grand_rate = round((grand_passed / grand_total) * 100.0, 2) if grand_total else 0.0
    grand_avg = round(sum(all_durations) / len(all_durations), 2) if all_durations else 0.0
    grand_status = "PASS" if grand_total == 1200 and grand_failed == 0 else "FAIL"
    tot_vals = ["TOTAL (ALL SUITES)", grand_total, grand_passed, grand_failed, grand_rate, grand_avg, grand_status]
    for c_idx, val in enumerate(tot_vals, start=1):
        ws_sum.cell(row=curr_row, column=c_idx, value=val)
    style_range(ws_sum, 1, curr_row, 7, curr_row, font=BOLD_FONT, fill=SOFT_GREEN, alignment=Alignment(horizontal="center", vertical="center"), border=THIN_BORDER)
    ws_sum.cell(row=curr_row, column=1).alignment = Alignment(horizontal="left", vertical="center")
    g_st = ws_sum.cell(row=curr_row, column=7)
    g_st.fill = PASS_FILL if grand_status == "PASS" else FAIL_FILL
    g_st.font = PASS_FONT if grand_status == "PASS" else FAIL_FONT

    # Bar Chart on Executive Summary
    chart = BarChart()
    chart.type = "col"
    chart.style = 10
    chart.title = "Test Execution Results by Suite (300 Each)"
    chart.y_axis.title = "Test Case Count"
    chart.x_axis.title = "Test Suite"
    data_ref = Reference(ws_sum, min_col=3, max_col=4, min_row=table_start, max_row=table_start + len(loaded))
    cats_ref = Reference(ws_sum, min_col=1, min_row=table_start + 1, max_row=table_start + len(loaded))
    chart.add_data(data_ref, titles_from_data=True)
    chart.set_categories(cats_ref)
    chart.width = 18
    chart.height = 10
    ws_sum.add_chart(chart, f"A{curr_row + 3}")

    auto_fit_columns(ws_sum, max_width=40)

    for sheet_name, title, data in loaded:
        write_detail_sheet(wb, sheet_name, title, data, is_load=(sheet_name == "Load_Tests"))

    wb.save(OUTPUT_XLSX)
    print(f"[Excel Report] Generated {OUTPUT_XLSX} | Total={grand_total} Passed={grand_passed} Failed={grand_failed}")
    return 0 if all_ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
