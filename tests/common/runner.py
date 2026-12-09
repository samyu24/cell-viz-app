import json
import os
import time
import uuid
from dataclasses import dataclass, asdict
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional


BASE_URL = os.environ.get("CELLVIZ_BASE_URL", os.environ.get("BASE_URL", "http://127.0.0.1:3000")).rstrip("/")
APPIUM_URL = os.environ.get("APPIUM_SERVER_URL", "http://127.0.0.1:4723").rstrip("/")
RESULTS_DIR = os.environ.get("CELLVIZ_RESULTS_DIR", os.path.join(os.path.dirname(__file__), "..", "..", "test-results"))
DEMO_EMAIL = os.environ.get("CELLVIZ_DEMO_EMAIL", "researcher@cellviz.org")
DEMO_PASSWORD = os.environ.get("CELLVIZ_DEMO_PASSWORD", "cellviz2026")


def infer_classification(suite_name: str, category: str, name: str) -> str:
    text = f"{category} {name}".lower()
    if "load" in suite_name.lower() or "performance" in suite_name.lower():
        if "deploy" in text or "health" in text:
            return "DEPLOYABILITY"
        return "PERFORMANCE"
    if "dast" in suite_name.lower() or "security" in suite_name.lower():
        if "cors" in text or "header" in text or "method" in text or "config" in text or "robots" in text:
            return "SECURITY"
        return "SECURITY"
    if "deploy" in text or "console" in text or "readiness" in text or "health" in text or "csp" in text:
        return "DEPLOYABILITY"
    if "e2e" in text or "workflow" in text or "logout" in text or "session" in text or "persistence" in text or "create " in text:
        return "E2E"
    if "regression" in text or "cycle" in text or "reload" in text or "back" in text or "forward" in text:
        return "REGRESSION"
    if "invalid" in text or "negative" in text or "empty" in text or "malformed" in text or "duplicate" in text or "short password" in text or "offline" in text or "error" in text:
        return "NEGATIVE"
    if "validation" in text or "required" in text or "boundary" in text or "special char" in text:
        return "VALIDATION"
    if "api" in text or "shared report" in text or "audit" in text or "save" in text:
        return "INTEGRATION"
    if "ui" in text or "branding" in text or "responsive" in text or "viewport" in text or "breakpoint" in text or "touch" in text or "scroll" in text or "accessibility" in text or "orientation" in text or "landscape" in text or "portrait" in text or "display" in text or "visible" in text:
        return "UI_UX"
    return "FUNCTIONAL"


@dataclass
class TestRecord:
    id: str
    suite: str
    category: str
    classification: str
    name: str
    objective: str
    preconditions: str
    steps: str
    test_data: str
    target: str
    expected: str
    actual: str
    status: str
    priority: str
    severity: str
    duration_ms: float
    error_message: str
    screenshot: str
    remarks: str
    automation_status: str
    extra: Dict[str, Any]


class SuiteRunner:
    def __init__(self, suite_name: str, prefix: str, minimum_count: int = 351):
        self.suite_name = suite_name
        self.prefix = prefix
        self.minimum_count = minimum_count
        self.records: List[TestRecord] = []
        self.counter = 0
        self.suite_start = time.perf_counter()

    def run_case(
        self,
        category: str,
        name: str,
        target: str,
        expected: str,
        fn: Callable[[], str],
        *,
        classification: Optional[str] = None,
        objective: Optional[str] = None,
        preconditions: str = "CellViz Pro web server and PostgreSQL running",
        steps: Optional[str] = None,
        test_data: str = "-",
        priority: str = "High",
        severity: str = "Major",
        screenshot_fn: Optional[Callable[[str], str]] = None,
        remarks: str = "",
    ) -> None:
        self.counter += 1
        case_id = f"{self.prefix}-{self.counter:03d}"
        cls_name = classification or infer_classification(self.suite_name, category, name)
        start = time.perf_counter()
        err_msg = ""
        shot_path = ""
        try:
            actual = str(fn())
            status = "PASS"
            case_remarks = remarks or "Executed and verified automatically"
        except Exception as exc:
            err_msg = f"{type(exc).__name__}: {exc}"
            actual = f"FAILED: {err_msg}"
            status = "FAIL"
            case_remarks = remarks or "Assertion or runtime failure during execution"
            if screenshot_fn is not None:
                try:
                    shot_path = screenshot_fn(case_id) or ""
                except Exception:
                    shot_path = ""
        duration_ms = round((time.perf_counter() - start) * 1000.0, 2)
        self.records.append(
            TestRecord(
                id=case_id,
                suite=self.suite_name,
                category=category,
                classification=cls_name,
                name=name,
                objective=objective or f"Verify {name} on {target}",
                preconditions=preconditions,
                steps=steps or f"1. Open/target {target} | 2. Execute '{name}' | 3. Assert {expected}",
                test_data=test_data,
                target=target,
                expected=expected,
                actual=actual,
                status=status,
                priority=priority,
                severity=severity,
                duration_ms=duration_ms,
                error_message=err_msg,
                screenshot=shot_path,
                remarks=case_remarks,
                automation_status="Automated",
                extra={},
            )
        )

    def add_structured_case(
        self,
        category: str,
        name: str,
        target: str,
        expected: str,
        fn: Callable[[], Dict[str, Any]],
        *,
        classification: Optional[str] = None,
        objective: Optional[str] = None,
        preconditions: str = "CellViz Pro web server and PostgreSQL running",
        steps: Optional[str] = None,
        test_data: str = "-",
        priority: str = "High",
        severity: str = "Major",
        remarks: str = "",
    ) -> None:
        self.counter += 1
        case_id = f"{self.prefix}-{self.counter:03d}"
        cls_name = classification or infer_classification(self.suite_name, category, name)
        start = time.perf_counter()
        extra: Dict[str, Any] = {}
        err_msg = ""
        try:
            res = fn()
            actual = str(res.get("actual", "Passed"))
            extra = {k: v for k, v in res.items() if k != "actual"}
            status = str(res.get("status_override", "PASS"))
            if status == "FAIL":
                err_msg = actual
                case_remarks = remarks or str(res.get("remarks", "Threshold or security check failed"))
            else:
                case_remarks = remarks or str(res.get("remarks", "Verified within acceptable threshold"))
        except Exception as exc:
            err_msg = f"{type(exc).__name__}: {exc}"
            actual = f"FAILED: {err_msg}"
            status = "FAIL"
            case_remarks = remarks or "Check failed during execution"
        duration_ms = round((time.perf_counter() - start) * 1000.0, 2)
        self.records.append(
            TestRecord(
                id=case_id,
                suite=self.suite_name,
                category=category,
                classification=cls_name,
                name=name,
                objective=objective or f"Verify {name} on {target}",
                preconditions=preconditions,
                steps=steps or f"1. Target {target} | 2. Run '{name}' | 3. Validate {expected}",
                test_data=test_data,
                target=target,
                expected=expected,
                actual=actual,
                status=status,
                priority=priority,
                severity=severity,
                duration_ms=duration_ms,
                error_message=err_msg,
                screenshot="",
                remarks=case_remarks,
                automation_status="Automated",
                extra=extra,
            )
        )

    def finalize(self, sub_dir: str, json_filename: str) -> Dict[str, Any]:
        out_dir = os.path.join(RESULTS_DIR, sub_dir)
        os.makedirs(out_dir, exist_ok=True)
        out_path = os.path.join(out_dir, json_filename)

        total_sec = round(time.perf_counter() - self.suite_start, 2)
        passed = sum(1 for r in self.records if r.status == "PASS")
        failed = sum(1 for r in self.records if r.status == "FAIL")
        skipped = sum(1 for r in self.records if r.status == "SKIP")
        blocked = sum(1 for r in self.records if r.status == "BLOCKED")
        pass_pct = round((passed / len(self.records) * 100.0), 2) if self.records else 0.0
        readiness = "READY" if (len(self.records) >= self.minimum_count and failed == 0 and blocked == 0) else "NOT READY"

        payload = {
            "suite": self.suite_name,
            "prefix": self.prefix,
            "total": len(self.records),
            "minimum_count": self.minimum_count,
            "passed": passed,
            "failed": failed,
            "skipped": skipped,
            "blocked": blocked,
            "pass_percentage": pass_pct,
            "execution_time_s": total_sec,
            "environment": os.environ.get("CI_ENVIRONMENT", "GitHub Actions (Ubuntu + PostgreSQL 16 + Node 20)"),
            "commit": os.environ.get("GITHUB_SHA", "local"),
            "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
            "deployment_readiness": readiness,
            "records": [asdict(r) for r in self.records],
        }
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2)

        print(f"[{self.suite_name}] Total={len(self.records)} Passed={passed} Failed={failed} PassRate={pass_pct}% Time={total_sec}s -> {out_path}")
        if failed > 0:
            for r in self.records:
                if r.status != "PASS":
                    print(f"  FAIL {r.id} ({r.category} | {r.name}): {r.actual}")

        summary_file = os.environ.get("GITHUB_STEP_SUMMARY")
        if summary_file:
            with open(summary_file, "a", encoding="utf-8") as sf:
                sf.write(f"# {self.suite_name} Summary\n\n")
                sf.write(f"- **Total Tests:** {len(self.records)}\n")
                sf.write(f"- **Passed:** {passed}\n")
                sf.write(f"- **Failed:** {failed}\n")
                sf.write(f"- **Skipped:** {skipped}\n")
                sf.write(f"- **Pass Rate:** {pass_pct}%\n")
                sf.write(f"- **Execution Time:** {total_sec}s\n")
                sf.write(f"- **Deployment Readiness:** {'PASS' if readiness == 'READY' else 'FAIL'}\n\n")
                if failed > 0:
                    sf.write("| ID | Category | Test Name | Error |\n|---|---|---|---|\n")
                    for r in self.records:
                        if r.status != "PASS":
                            err = r.actual.replace("\n", " ").replace("|", "/")[:200]
                            sf.write(f"| {r.id} | {r.category} | {r.name} | {err} |\n")
                    sf.write("\n")

        return payload


def unique_email(prefix: str = "testuser") -> str:
    return f"{prefix}_{uuid.uuid4().hex[:10]}@cellviz-test.org"
