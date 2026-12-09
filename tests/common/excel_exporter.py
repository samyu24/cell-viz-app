import os
import re
from typing import Any, Dict, List
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill, Border, Side
from openpyxl.utils import get_column_letter


ILLEGAL_XML_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")

HEADER_FILL = PatternFill("solid", fgColor="0F2922")
HEADER_FONT = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
TITLE_FILL = PatternFill("solid", fgColor="10B981")
TITLE_FONT = Font(name="Calibri", size=14, bold=True, color="FFFFFF")
PASS_FILL = PatternFill("solid", fgColor="DCFCE7")
PASS_FONT = Font(name="Calibri", size=10, bold=True, color="166534")
FAIL_FILL = PatternFill("solid", fgColor="FEE2E2")
FAIL_FONT = Font(name="Calibri", size=10, bold=True, color="991B1B")
SKIP_FILL = PatternFill("solid", fgColor="FEF9C3")
SKIP_FONT = Font(name="Calibri", size=10, bold=True, color="854D0E")
ALT_FILL = PatternFill("solid", fgColor="F8FAFC")
THIN_BORDER = Border(
    left=Side(style="thin", color="CBD5E1"),
    right=Side(style="thin", color="CBD5E1"),
    top=Side(style="thin", color="CBD5E1"),
    bottom=Side(style="thin", color="CBD5E1"),
)

STANDARD_RESULT_HEADERS = [
    "Test ID",
    "Test Category",
    "Classification",
    "Test Name",
    "Objective",
    "Preconditions",
    "Steps",
    "Test Data",
    "Expected Result",
    "Actual Result",
    "Status",
    "Priority",
    "Severity",
    "Execution Time (ms)",
    "Error/Failure Message",
    "Screenshot/Artifact",
    "Remarks",
    "Automation Status",
]

LOAD_EXTRA_HEADERS = [
    "Users / Concurrency",
    "Spawn Rate (/s)",
    "Duration (s)",
    "Total Requests",
    "Failures",
    "Avg Latency (ms)",
    "P95 Latency (ms)",
    "Throughput (req/s)",
    "Threshold",
    "HTTP Status",
]

CLASSIFICATION_SHEETS = [
    "UI_UX",
    "FUNCTIONAL",
    "UNIT",
    "INTEGRATION",
    "VALIDATION",
    "NEGATIVE",
    "REGRESSION",
    "E2E",
    "SECURITY",
    "PERFORMANCE",
    "DEPLOYABILITY",
]


def sanitize_excel_value(val: Any) -> Any:
    if isinstance(val, str):
        return ILLEGAL_XML_RE.sub("", val)
    return val


def sanitize_row(vals: List[Any]) -> List[Any]:
    return [sanitize_excel_value(v) for v in vals]


def _style_header_row(ws, row_idx: int, num_cols: int) -> None:
    ws.row_dimensions[row_idx].height = 24
    for col_idx in range(1, num_cols + 1):
        c = ws.cell(row=row_idx, column=col_idx)
        c.fill = HEADER_FILL
        c.font = HEADER_FONT
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        c.border = THIN_BORDER


def _auto_fit_columns(ws, max_width: int = 44) -> None:
    for col_idx, col in enumerate(ws.columns, start=1):
        max_len = 12
        col_letter = get_column_letter(col_idx)
        for cell in col:
            val_str = str(cell.value or "")
            first_line = val_str.split("\n")[0]
            if len(first_line) > max_len:
                max_len = len(first_line)
        ws.column_dimensions[col_letter].width = min(max_len + 4, max_width)


def _record_to_row(rec: Dict[str, Any], include_load: bool) -> List[Any]:
    extra = rec.get("extra") or {}
    row = [
        rec.get("id", ""),
        rec.get("category", ""),
        rec.get("classification", ""),
        rec.get("name", ""),
        rec.get("objective", ""),
        rec.get("preconditions", ""),
        rec.get("steps", ""),
        rec.get("test_data", ""),
        rec.get("expected", ""),
        rec.get("actual", ""),
        rec.get("status", ""),
        rec.get("priority", "High"),
        rec.get("severity", "Major"),
        rec.get("duration_ms", 0),
        rec.get("error_message", ""),
        rec.get("screenshot", ""),
        rec.get("remarks", ""),
        rec.get("automation_status", "Automated"),
    ]
    if include_load:
        row.extend([
            extra.get("users", extra.get("concurrency", "")),
            extra.get("spawn_rate", ""),
            extra.get("duration_s", ""),
            extra.get("requests", ""),
            extra.get("failures", 0),
            extra.get("avg_ms", ""),
            extra.get("p95_ms", ""),
            extra.get("rps", ""),
            extra.get("threshold", ""),
            extra.get("http_status", ""),
        ])
    return row


def _write_records_sheet(wb: Workbook, sheet_name: str, title: str, records: List[Dict[str, Any]], include_load: bool) -> None:
    ws = wb.create_sheet(sheet_name[:31])
    headers = list(STANDARD_RESULT_HEADERS) + (LOAD_EXTRA_HEADERS if include_load else [])
    num_cols = len(headers)

    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=num_cols)
    t = ws.cell(row=1, column=1, value=sanitize_excel_value(title))
    t.fill = TITLE_FILL
    t.font = TITLE_FONT
    t.alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[1].height = 28

    ws.append(sanitize_row(headers))
    _style_header_row(ws, 2, num_cols)

    status_col = headers.index("Status") + 1
    for r_offset, rec in enumerate(records, start=3):
        ws.append(sanitize_row(_record_to_row(rec, include_load)))
        is_alt = r_offset % 2 == 1
        for c_idx in range(1, num_cols + 1):
            cell = ws.cell(row=r_offset, column=c_idx)
            cell.border = THIN_BORDER
            cell.alignment = Alignment(vertical="top", wrap_text=True)
            if is_alt and c_idx != status_col:
                cell.fill = ALT_FILL
        st_cell = ws.cell(row=r_offset, column=status_col)
        st_val = str(st_cell.value or "")
        st_cell.alignment = Alignment(horizontal="center", vertical="center")
        if st_val == "PASS":
            st_cell.fill = PASS_FILL
            st_cell.font = PASS_FONT
        elif st_val == "FAIL":
            st_cell.fill = FAIL_FILL
            st_cell.font = FAIL_FONT
        else:
            st_cell.fill = SKIP_FILL
            st_cell.font = SKIP_FONT

    ws.freeze_panes = "A3"
    ws.auto_filter.ref = f"A2:{get_column_letter(num_cols)}{max(2, len(records) + 2)}"
    _auto_fit_columns(ws)


def export_suite_excel(data: Dict[str, Any], out_xlsx_path: str) -> str:
    os.makedirs(os.path.dirname(out_xlsx_path), exist_ok=True)
    wb = Workbook()
    ws_sum = wb.active
    ws_sum.title = "SUMMARY"

    suite_name = data.get("suite", "Test Suite")
    records = data.get("records", [])
    include_load = "load" in suite_name.lower() or "performance" in suite_name.lower()

    ws_sum.merge_cells("A1:D1")
    t = ws_sum["A1"]
    t.value = sanitize_excel_value(f"{suite_name} — Execution Summary Report")
    t.fill = TITLE_FILL
    t.font = TITLE_FONT
    t.alignment = Alignment(horizontal="left", vertical="center")
    ws_sum.row_dimensions[1].height = 30

    summary_rows = [
        ("Total Tests", data.get("total", len(records))),
        ("Passed", data.get("passed", 0)),
        ("Failed", data.get("failed", 0)),
        ("Skipped", data.get("skipped", 0)),
        ("Blocked", data.get("blocked", 0)),
        ("Pass Percentage", f"{data.get('pass_percentage', 0.0)}%"),
        ("Execution Time (s)", data.get("execution_time_s", 0)),
        ("Category", suite_name),
        ("Environment", data.get("environment", "")),
        ("Build / Commit", data.get("commit", "")),
        ("Timestamp", data.get("timestamp", "")),
        ("Deployment Readiness", data.get("deployment_readiness", "NOT READY")),
    ]

    ws_sum.append(["Metric", "Value", "Notes", "Gate"])
    _style_header_row(ws_sum, 2, 4)

    for idx, (k, v) in enumerate(summary_rows, start=3):
        gate = ""
        if k == "Deployment Readiness":
            gate = "GREEN" if v == "READY" else "BLOCKED"
        elif k == "Failed":
            gate = "PASS" if v == 0 else "FAIL"
        ws_sum.append(sanitize_row([k, v, suite_name, gate]))
        for c_idx in range(1, 5):
            cell = ws_sum.cell(row=idx, column=c_idx)
            cell.border = THIN_BORDER
        if k == "Deployment Readiness":
            val_cell = ws_sum.cell(row=idx, column=2)
            val_cell.fill = PASS_FILL if v == "READY" else FAIL_FILL
            val_cell.font = PASS_FONT if v == "READY" else FAIL_FONT

    # Category breakdown table on SUMMARY sheet
    cat_start = len(summary_rows) + 5
    ws_sum.cell(row=cat_start - 1, column=1, value="Category Breakdown").font = Font(bold=True, size=12)
    ws_sum.cell(row=cat_start, column=1, value="Category")
    ws_sum.cell(row=cat_start, column=2, value="Total")
    ws_sum.cell(row=cat_start, column=3, value="Passed")
    ws_sum.cell(row=cat_start, column=4, value="Failed")
    _style_header_row(ws_sum, cat_start, 4)

    by_cat: Dict[str, List[int]] = {}
    for rec in records:
        c_name = str(rec.get("category", "General"))
        by_cat.setdefault(c_name, [0, 0, 0])
        by_cat[c_name][0] += 1
        if rec.get("status") == "PASS":
            by_cat[c_name][1] += 1
        elif rec.get("status") == "FAIL":
            by_cat[c_name][2] += 1

    r_ptr = cat_start + 1
    for c_name, (tot, p_cnt, f_cnt) in by_cat.items():
        ws_sum.cell(row=r_ptr, column=1, value=sanitize_excel_value(c_name)).border = THIN_BORDER
        ws_sum.cell(row=r_ptr, column=2, value=tot).border = THIN_BORDER
        ws_sum.cell(row=r_ptr, column=3, value=p_cnt).border = THIN_BORDER
        f_cell = ws_sum.cell(row=r_ptr, column=4, value=f_cnt)
        f_cell.border = THIN_BORDER
        f_cell.fill = PASS_FILL if f_cnt == 0 else FAIL_FILL
        r_ptr += 1

    _auto_fit_columns(ws_sum, max_width=55)

    # Sheet 2: TEST RESULTS (all records)
    _write_records_sheet(wb, "TEST RESULTS", f"{suite_name} — Detailed Test Results ({len(records)} Cases)", records, include_load)

    # Additional classification tabs
    for cls_tab in CLASSIFICATION_SHEETS:
        cls_recs = [r for r in records if str(r.get("classification", "")).upper() == cls_tab]
        if cls_recs:
            _write_records_sheet(wb, cls_tab, f"{suite_name} — {cls_tab} ({len(cls_recs)} Cases)", cls_recs, include_load)

    wb.save(out_xlsx_path)
    return out_xlsx_path


def export_combined_summary_excel(suites_data: List[Dict[str, Any]], out_xlsx_path: str) -> str:
    os.makedirs(os.path.dirname(out_xlsx_path), exist_ok=True)
    wb = Workbook()
    ws = wb.active
    ws.title = "EXECUTIVE_SUMMARY"

    ws.merge_cells("A1:I1")
    t = ws["A1"]
    t.value = "CellViz Pro — Final CI/CD Automated Quality Summary"
    t.fill = TITLE_FILL
    t.font = TITLE_FONT
    t.alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[1].height = 30

    headers = [
        "Suite",
        "Total Tests",
        "Passed",
        "Failed",
        "Skipped",
        "Blocked",
        "Pass Rate (%)",
        "Execution Time (s)",
        "Deployment Readiness",
    ]
    ws.append(headers)
    _style_header_row(ws, 2, len(headers))

    grand_total = grand_pass = grand_fail = grand_skip = grand_blk = 0
    grand_time = 0.0
    for idx, d in enumerate(suites_data, start=3):
        tot = d.get("total", 0)
        p = d.get("passed", 0)
        f = d.get("failed", 0)
        s = d.get("skipped", 0)
        b = d.get("blocked", 0)
        pct = d.get("pass_percentage", 0.0)
        tm = d.get("execution_time_s", 0.0)
        rdy = d.get("deployment_readiness", "NOT READY")

        grand_total += tot
        grand_pass += p
        grand_fail += f
        grand_skip += s
        grand_blk += b
        grand_time += float(tm)

        ws.append(sanitize_row([d.get("suite", ""), tot, p, f, s, b, pct, round(float(tm), 2), rdy]))
        for c_idx in range(1, 10):
            ws.cell(row=idx, column=c_idx).border = THIN_BORDER
        rc = ws.cell(row=idx, column=9)
        rc.fill = PASS_FILL if rdy == "READY" else FAIL_FILL
        rc.font = PASS_FONT if rdy == "READY" else FAIL_FONT

    tot_row_idx = len(suites_data) + 3
    overall_pct = round((grand_pass / grand_total * 100.0), 2) if grand_total else 0.0
    overall_rdy = "READY" if (grand_total >= 1402 and grand_fail == 0 and grand_blk == 0) else "NOT READY"
    ws.append([
        "GRAND TOTAL",
        grand_total,
        grand_pass,
        grand_fail,
        grand_skip,
        grand_blk,
        overall_pct,
        round(grand_time, 2),
        overall_rdy,
    ])
    for c_idx in range(1, 10):
        cell = ws.cell(row=tot_row_idx, column=c_idx)
        cell.font = Font(bold=True)
        cell.border = THIN_BORDER
    ws.cell(row=tot_row_idx, column=9).fill = PASS_FILL if overall_rdy == "READY" else FAIL_FILL

    _auto_fit_columns(ws)

    # Also include per-suite summary sheets in the combined workbook
    for d in suites_data:
        short_name = d.get("prefix", "SUITE")
        recs = d.get("records", [])
        include_load = "load" in d.get("suite", "").lower()
        _write_records_sheet(wb, f"{short_name}_RESULTS", f"{d.get('suite', '')} ({len(recs)} Cases)", recs, include_load)

    wb.save(out_xlsx_path)
    return out_xlsx_path


def export_combined_summary_html(suites_data: List[Dict[str, Any]], out_html_path: str) -> str:
    os.makedirs(os.path.dirname(out_html_path), exist_ok=True)
    grand_total = sum(d.get("total", 0) for d in suites_data)
    grand_pass = sum(d.get("passed", 0) for d in suites_data)
    grand_fail = sum(d.get("failed", 0) for d in suites_data)
    overall_status = "PASS" if (grand_fail == 0 and grand_total > 0) else "FAIL"

    rows_html = []
    for d in suites_data:
        rdy = d.get("deployment_readiness", "NOT READY")
        badge = "#166534" if rdy == "READY" else "#991b1b"
        bg = "#dcfce7" if rdy == "READY" else "#fee2e2"
        rows_html.append(
            f"<tr><td>{sanitize_excel_value(d.get('suite', ''))}</td>"
            f"<td>{d.get('total', 0)}</td>"
            f"<td>{d.get('passed', 0)}</td>"
            f"<td>{d.get('failed', 0)}</td>"
            f"<td>{d.get('pass_percentage', 0)}%</td>"
            f"<td>{d.get('execution_time_s', 0)}s</td>"
            f"<td><span style='background:{bg};color:{badge};padding:2px 8px;border-radius:4px;font-weight:bold'>{rdy}</span></td></tr>"
        )

    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>CellViz Pro — CI/CD Final Test Summary</title>
<style>
  body {{ font-family: Arial, sans-serif; margin: 32px; background: #f8fafc; color: #0f172a; }}
  h1 {{ color: #0f2922; }}
  .kpi {{ display: flex; gap: 16px; margin-bottom: 24px; }}
  .card {{ background: white; padding: 16px 24px; border-radius: 8px; border: 1px solid #cbd5e1; }}
  table {{ width: 100%; border-collapse: collapse; background: white; }}
  th, td {{ padding: 10px 12px; border: 1px solid #cbd5e1; text-align: left; }}
  th {{ background: #0f2922; color: white; }}
</style>
</head>
<body>
  <h1>CellViz Pro — Final CI/CD Quality Summary</h1>
  <div class="kpi">
    <div class="card"><strong>Total Tests:</strong> {grand_total}</div>
    <div class="card"><strong>Passed:</strong> {grand_pass}</div>
    <div class="card"><strong>Failed:</strong> {grand_fail}</div>
    <div class="card"><strong>Overall Status:</strong> {overall_status}</div>
  </div>
  <table>
    <thead>
      <tr><th>Suite</th><th>Total</th><th>Passed</th><th>Failed</th><th>Pass Rate</th><th>Time</th><th>Readiness</th></tr>
    </thead>
    <tbody>
      {''.join(rows_html)}
    </tbody>
  </table>
</body>
</html>"""
    with open(out_html_path, "w", encoding="utf-8") as f:
        f.write(html)
    return out_html_path
