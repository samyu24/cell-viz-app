import json
import os
import shutil
import sys

TESTS_ROOT = os.path.abspath(os.path.dirname(__file__))
ROOT_DIR = os.path.abspath(os.path.join(TESTS_ROOT, ".."))
sys.path.insert(0, TESTS_ROOT)

from common import export_combined_summary_excel, export_combined_summary_html


def copy_tree_contents(src_dir: str, dst_dir: str) -> None:
    os.makedirs(dst_dir, exist_ok=True)
    if not os.path.isdir(src_dir):
        return
    for root, _, files in os.walk(src_dir):
        rel = os.path.relpath(root, src_dir)
        target_root = dst_dir if rel == "." else os.path.join(dst_dir, rel)
        os.makedirs(target_root, exist_ok=True)
        for fname in files:
            shutil.copy2(os.path.join(root, fname), os.path.join(target_root, fname))


def main() -> int:
    in_root = os.environ.get("BUNDLE_INPUT_DIR", os.path.join(ROOT_DIR, "test-results"))
    out_root = os.environ.get("BUNDLE_OUTPUT_DIR", os.path.join(ROOT_DIR, "reports"))

    if os.path.isdir(out_root):
        shutil.rmtree(out_root)
    os.makedirs(out_root, exist_ok=True)

    suites_spec = [
        ("selenium", "selenium", "selenium_report.json", "Selenium Web Tests", 351),
        ("appium", "appium", "appium_report.json", "Appium Mobile Web Tests", 351),
        ("load", "load-testing", "load_report.json", "Load & Performance Tests", 350),
        ("dast", "dast-security", "dast_report.json", "DAST Security Tests", 350),
    ]

    suites_data = []
    all_ok = True

    for src_sub, dst_sub, json_name, label, min_req in suites_spec:
        src_dir = os.path.join(in_root, src_sub)
        dst_dir = os.path.join(out_root, dst_sub)
        copy_tree_contents(src_dir, dst_dir)

        json_path = os.path.join(dst_dir, json_name)
        if not os.path.isfile(json_path):
            print(f"[MISSING] {label}: {json_path}", file=sys.stderr)
            all_ok = False
            continue

        with open(json_path, "r", encoding="utf-8") as f:
            data = json.load(f)

        tot = data.get("total", 0)
        passed = data.get("passed", 0)
        failed = data.get("failed", 0)
        print(f"[SUITE] {label}: Total={tot} Passed={passed} Failed={failed}")
        if tot < min_req or failed > 0:
            all_ok = False
        suites_data.append(data)

    if len(suites_data) == 4:
        xlsx_out = os.path.join(out_root, "FINAL_TEST_SUMMARY.xlsx")
        html_out = os.path.join(out_root, "FINAL_TEST_SUMMARY.html")
        export_combined_summary_excel(suites_data, xlsx_out)
        export_combined_summary_html(suites_data, html_out)
        print(f"[BUNDLE] Generated {xlsx_out} and {html_out}")

        summary_file = os.environ.get("GITHUB_STEP_SUMMARY")
        if summary_file:
            by_name = {d.get("prefix"): d for d in suites_data}
            sel = by_name.get("SEL", {})
            app = by_name.get("APP", {})
            ld = by_name.get("LOAD", {})
            da = by_name.get("DAST", {})
            overall = "PASS" if all_ok else "FAIL"
            with open(summary_file, "a", encoding="utf-8") as sf:
                sf.write("# Final CI/CD Quality Summary\n\n")
                sf.write(f"- **Selenium:** {'PASS' if sel.get('failed', 1) == 0 and sel.get('total', 0) >= 351 else 'FAIL'} ({sel.get('passed', 0)}/{sel.get('total', 0)})\n")
                sf.write(f"- **Appium:** {'PASS' if app.get('failed', 1) == 0 and app.get('total', 0) >= 351 else 'FAIL'} ({app.get('passed', 0)}/{app.get('total', 0)})\n")
                sf.write(f"- **Load Testing:** {'PASS' if ld.get('failed', 1) == 0 and ld.get('total', 0) >= 350 else 'FAIL'} ({ld.get('passed', 0)}/{ld.get('total', 0)})\n")
                sf.write(f"- **DAST:** {'PASS' if da.get('failed', 1) == 0 and da.get('total', 0) >= 350 else 'FAIL'} ({da.get('passed', 0)}/{da.get('total', 0)})\n\n")
                sf.write(f"**Overall Testing Status:** {overall}\n\n")
                sf.write(f"**Deployment Status:** {'READY' if all_ok else 'BLOCKED'}\n")

    return 0 if all_ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
