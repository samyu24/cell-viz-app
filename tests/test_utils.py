import json
import os
import time
import uuid
from dataclasses import dataclass, asdict
from typing import Any, Callable, Dict, List


BASE_URL = os.environ.get("CELLVIZ_BASE_URL", "http://127.0.0.1:3000").rstrip("/")
APPIUM_URL = os.environ.get("APPIUM_SERVER_URL", "http://127.0.0.1:4723").rstrip("/")
RESULTS_DIR = os.environ.get("CELLVIZ_RESULTS_DIR", os.path.join(os.path.dirname(__file__), "..", "test-results"))
DEMO_EMAIL = os.environ.get("CELLVIZ_DEMO_EMAIL", "researcher@cellviz.org")
DEMO_PASSWORD = os.environ.get("CELLVIZ_DEMO_PASSWORD", "cellviz2026")


@dataclass
class TestRecord:
    id: str
    suite: str
    category: str
    name: str
    target: str
    expected: str
    actual: str
    duration_ms: float
    status: str
    extra: Dict[str, Any]


class SuiteRunner:
    def __init__(self, suite_name: str, prefix: str, expected_count: int = 300):
        self.suite_name = suite_name
        self.prefix = prefix
        self.expected_count = expected_count
        self.records: List[TestRecord] = []
        self.counter = 0

    def run_case(
        self,
        category: str,
        name: str,
        target: str,
        expected: str,
        fn: Callable[[], str],
    ) -> None:
        self.counter += 1
        case_id = f"{self.prefix}-{self.counter:03d}"
        start = time.perf_counter()
        try:
            actual = fn()
            status = "PASS"
        except Exception as exc:
            actual = f"FAILED: {type(exc).__name__}: {exc}"
            status = "FAIL"
        duration_ms = round((time.perf_counter() - start) * 1000.0, 2)
        self.records.append(
            TestRecord(
                id=case_id,
                suite=self.suite_name,
                category=category,
                name=name,
                target=target,
                expected=expected,
                actual=str(actual),
                duration_ms=duration_ms,
                status=status,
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
    ) -> None:
        self.counter += 1
        case_id = f"{self.prefix}-{self.counter:03d}"
        start = time.perf_counter()
        extra: Dict[str, Any] = {}
        try:
            res = fn()
            actual = str(res.get("actual", "Passed"))
            extra = {k: v for k, v in res.items() if k != "actual"}
            status = "PASS"
        except Exception as exc:
            actual = f"FAILED: {type(exc).__name__}: {exc}"
            status = "FAIL"
        duration_ms = round((time.perf_counter() - start) * 1000.0, 2)
        self.records.append(
            TestRecord(
                id=case_id,
                suite=self.suite_name,
                category=category,
                name=name,
                target=target,
                expected=expected,
                actual=actual,
                duration_ms=duration_ms,
                status=status,
                extra=extra,
            )
        )

    def finalize(self, filename: str) -> int:
        os.makedirs(RESULTS_DIR, exist_ok=True)
        out_path = os.path.join(RESULTS_DIR, filename)
        passed = sum(1 for r in self.records if r.status == "PASS")
        failed = sum(1 for r in self.records if r.status != "PASS")
        payload = {
            "suite": self.suite_name,
            "total": len(self.records),
            "expected_count": self.expected_count,
            "passed": passed,
            "failed": failed,
            "records": [asdict(r) for r in self.records],
        }
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2)

        print(f"[{self.suite_name}] Total={len(self.records)} Passed={passed} Failed={failed} -> {out_path}")
        if failed > 0:
            for r in self.records:
                if r.status != "PASS":
                    print(f"  FAIL {r.id} ({r.category} | {r.name}): {r.actual}")

        summary_file = os.environ.get("GITHUB_STEP_SUMMARY")
        if summary_file:
            with open(summary_file, "a", encoding="utf-8") as sf:
                sf.write(f"### {self.suite_name}: {passed}/{len(self.records)} Passed ({failed} Failed)\n")
                if failed > 0:
                    sf.write("| ID | Category | Test Name | Error |\n|---|---|---|---|\n")
                    for r in self.records:
                        if r.status != "PASS":
                            err = r.actual.replace("\n", " ").replace("|", "/")[:200]
                            sf.write(f"| {r.id} | {r.category} | {r.name} | {err} |\n")
                sf.write("\n")
        if len(self.records) != self.expected_count:
            print(f"  ERROR: Expected {self.expected_count} test cases, got {len(self.records)}")
            return 1
        return 0 if failed == 0 else 1


def unique_email(prefix: str = "testuser") -> str:
    return f"{prefix}_{uuid.uuid4().hex[:10]}@cellviz-test.org"
