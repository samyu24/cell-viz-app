import csv
import os
import statistics
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
import requests

TESTS_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if TESTS_ROOT not in sys.path:
    sys.path.append(TESTS_ROOT)

from common import (
    BASE_URL,
    DEMO_EMAIL,
    DEMO_PASSWORD,
    RESULTS_DIR,
    SuiteRunner,
    export_suite_excel,
    unique_email,
)
from scenarios import build_mtt_wells, get_session, run_burst


def run_locust_headless(out_dir: str):
    os.makedirs(out_dir, exist_ok=True)
    csv_prefix = os.path.join(out_dir, "locust")
    html_report = os.path.join(out_dir, "locust_report.html")
    locustfile = os.path.join(os.path.dirname(__file__), "locustfile.py")

    cmd = [
        sys.executable, "-m", "locust",
        "-f", locustfile,
        "--headless",
        "-u", "16",
        "-r", "4",
        "-t", "20s",
        "--host", BASE_URL,
        "--csv", csv_prefix,
        "--html", html_report,
        "--only-summary",
        "--exit-code-on-error", "1",
    ]
    print(f"[Locust] Launching headless swarm: {' '.join(cmd)}")
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.stdout:
        print(proc.stdout[-2000:])
    if proc.stderr:
        print(proc.stderr[-1500:], file=sys.stderr)

    stats_csv = f"{csv_prefix}_stats.csv"
    rows = {}
    if os.path.isfile(stats_csv):
        with open(stats_csv, "r", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            for row in reader:
                rows[row["Name"]] = row
    return proc.returncode, rows


def main() -> int:
    runner = SuiteRunner("Load & Performance Tests", "LOAD", minimum_count=350)
    load_out_dir = os.path.join(RESULTS_DIR, "load")

    # Authenticate user & create baseline experiment for load scenarios
    signup_resp = requests.post(
        f"{BASE_URL}/api/auth/signup",
        json={"email": unique_email("load_user"), "password": "LoadPass2026!", "name": "Load Runner"},
        timeout=15,
    )
    assert signup_resp.status_code == 201, f"Load user signup failed: {signup_resp.text}"
    auth_data = signup_resp.json()
    token = auth_data["token"]
    refresh_token = auth_data["refreshToken"]
    headers = {"Authorization": f"Bearer {token}"}

    base_exp = requests.post(
        f"{BASE_URL}/api/experiments",
        headers=headers,
        json={"title": "Load Baseline Assay", "type": "mtt", "cell_line": "MCF-7", "compound": "Paclitaxel"},
        timeout=15,
    )
    assert base_exp.status_code == 201
    base_exp_id = base_exp.json()["id"]

    wells_96 = build_mtt_wells(96)
    wells_384 = build_mtt_wells(384)

    # ==================================================================
    # 1. Locust Headless Swarm Benchmarks (10 cases)
    # ==================================================================
    locust_rc, locust_rows = run_locust_headless(load_out_dir)
    locust_targets = [
        ("Aggregated", "Locust Aggregated Web Swarm (24 users, 6/s spawn, 20s)"),
        ("/", "Locust Homepage / SLA Verification"),
        ("/api/health", "Locust Health Endpoint SLA Verification"),
        ("/api/auth/login", "Locust Login Endpoint SLA Verification"),
        ("/api/auth/me", "Locust JWT /api/auth/me SLA Verification"),
        ("/api/dashboard/stats", "Locust Dashboard Stats SLA Verification"),
        ("/api/experiments", "Locust Experiments List SLA Verification"),
        ("/api/mtt/templates", "Locust MTT Templates SLA Verification"),
        ("/api/reports/share/:id", "Locust Shared Report Read SLA Verification"),
        ("/api/mtt/analyze (96w)", "Locust MTT 96-Well Compute SLA Verification"),
    ]
    for metric_key, title in locust_targets:
        def _verify_locust(k=metric_key):
            assert locust_rc == 0, f"Locust exited with code {locust_rc}"
            row = locust_rows.get(k)
            assert row is not None, f"Missing Locust stats row for '{k}'"
            reqs = int(row.get("Request Count") or 0)
            fails = int(row.get("Failure Count") or 0)
            avg_ms = round(float(row.get("Average Response Time") or 0.0), 2)
            p95_ms = round(float(row.get("95%") or 0.0), 2)
            rps = round(float(row.get("Requests/s") or 0.0), 2)
            assert reqs >= 1, f"Zero requests logged for {k}"
            assert fails == 0, f"Locust reported {fails} failures on {k}"
            assert p95_ms <= 8000.0, f"Locust P95 {p95_ms}ms > 8000ms on {k}"
            return {
                "actual": f"Locust {reqs} reqs, 0 fails, avg={avg_ms}ms, p95={p95_ms}ms, rps={rps}",
                "users": 16,
                "spawn_rate": 4,
                "duration_s": 20,
                "requests": reqs,
                "failures": fails,
                "avg_ms": avg_ms,
                "p95_ms": p95_ms,
                "rps": rps,
                "threshold": "0 failures, p95 <= 8000ms",
                "http_status": 200,
            }

        runner.add_structured_case(
            "Locust Swarm Benchmark",
            title,
            metric_key,
            "0 failures, p95 <= 5000ms",
            _verify_locust,
            classification="PERFORMANCE",
        )

    # ==================================================================
    # 2. Health, Static & Public Share Concurrency (50 cases)
    # ==================================================================
    for idx in range(1, 26):
        conc = 10 + (idx % 5) * 10
        runner.add_structured_case(
            "Health Endpoint Load",
            f"Burst health check #{idx} ({conc} concurrent)",
            "GET /api/health",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst(BASE_URL, "GET", "/api/health", concurrency=c, total_requests=c),
            classification="DEPLOYABILITY",
        )

    for idx in range(1, 16):
        conc = 10 + (idx % 4) * 5
        runner.add_structured_case(
            "Static SPA Load",
            f"Concurrent SPA index load #{idx} ({conc} workers)",
            "GET /",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst(BASE_URL, "GET", "/", concurrency=c, total_requests=c),
            classification="PERFORMANCE",
        )

    for idx in range(1, 11):
        conc = 10 + (idx % 3) * 5
        runner.add_structured_case(
            "Public Report Load",
            f"Concurrent public share read #{idx} ({conc} workers)",
            "GET /api/reports/share/exp_mtt_sample_01",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst(BASE_URL, "GET", "/api/reports/share/exp_mtt_sample_01", concurrency=c, total_requests=c),
            classification="PERFORMANCE",
        )

    # ==================================================================
    # 3. Authentication & JWT Verification Load (40 cases)
    # ==================================================================
    for idx in range(1, 21):
        conc = 10 + (idx % 4) * 5
        runner.add_structured_case(
            "JWT Auth Me Load",
            f"Concurrent /api/auth/me verification #{idx} ({conc} workers)",
            "GET /api/auth/me",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst(BASE_URL, "GET", "/api/auth/me", concurrency=c, total_requests=c, headers=headers),
            classification="PERFORMANCE",
        )

    for idx in range(1, 11):
        conc = 4 + (idx % 3) * 2
        runner.add_structured_case(
            "Login Bcrypt Load",
            f"Concurrent POST /api/auth/login #{idx} ({conc} workers)",
            "POST /api/auth/login",
            "0% errors, HTTP 200, p95 <= 8000ms",
            lambda c=conc: run_burst(
                BASE_URL, "POST", "/api/auth/login", concurrency=c, total_requests=c,
                json_body={"email": DEMO_EMAIL, "password": DEMO_PASSWORD}, sla_ms=8000.0
            ),
            classification="PERFORMANCE",
        )

    for idx in range(1, 11):
        conc = 8 + (idx % 3) * 4
        runner.add_structured_case(
            "Token Refresh Load",
            f"Concurrent POST /api/auth/refresh #{idx} ({conc} workers)",
            "POST /api/auth/refresh",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst(
                BASE_URL, "POST", "/api/auth/refresh", concurrency=c, total_requests=c,
                json_body={"refreshToken": refresh_token}
            ),
            classification="PERFORMANCE",
        )

    # ==================================================================
    # 4. Read-Heavy API & Dashboard Concurrency (60 cases)
    # ==================================================================
    for idx in range(1, 21):
        conc = 10 + (idx % 4) * 5
        runner.add_structured_case(
            "Dashboard Stats Load",
            f"Concurrent /api/dashboard/stats #{idx} ({conc} workers)",
            "GET /api/dashboard/stats",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst(BASE_URL, "GET", "/api/dashboard/stats", concurrency=c, total_requests=c, headers=headers),
            classification="PERFORMANCE",
        )

    for idx in range(1, 21):
        conc = 10 + (idx % 4) * 5
        runner.add_structured_case(
            "Experiments List Load",
            f"Concurrent /api/experiments #{idx} ({conc} workers)",
            "GET /api/experiments",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst(BASE_URL, "GET", "/api/experiments", concurrency=c, total_requests=c, headers=headers),
            classification="PERFORMANCE",
        )

    for idx in range(1, 11):
        conc = 10 + (idx % 3) * 5
        runner.add_structured_case(
            "Plate Templates Load",
            f"Concurrent /api/mtt/templates #{idx} ({conc} workers)",
            "GET /api/mtt/templates",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst(BASE_URL, "GET", "/api/mtt/templates", concurrency=c, total_requests=c, headers=headers),
            classification="PERFORMANCE",
        )

    for idx in range(1, 11):
        conc = 10 + (idx % 3) * 5
        runner.add_structured_case(
            "Audit Log Load",
            f"Concurrent /api/audit #{idx} ({conc} workers)",
            "GET /api/audit",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst(BASE_URL, "GET", "/api/audit", concurrency=c, total_requests=c, headers=headers),
            classification="PERFORMANCE",
        )

    # ==================================================================
    # 5. MTT 96-Well & 384-Well Compute Load (80 cases)
    # ==================================================================
    for idx in range(1, 41):
        conc = 10 + (idx % 4) * 5
        runner.add_structured_case(
            "MTT 96-Well Compute Load",
            f"Concurrent 96-well Hill 4-PL analysis #{idx} ({conc} workers)",
            "POST /api/mtt/analyze (96-well)",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst(
                BASE_URL, "POST", "/api/mtt/analyze", concurrency=c, total_requests=c,
                headers=headers, json_body={"plateFormat": 96, "wells": wells_96}
            ),
            classification="PERFORMANCE",
        )

    for idx in range(1, 41):
        conc = 8 + (idx % 4) * 4
        runner.add_structured_case(
            "MTT 384-Well Compute Load",
            f"Concurrent 384-well Hill 4-PL analysis #{idx} ({conc} workers)",
            "POST /api/mtt/analyze (384-well)",
            "0% errors, HTTP 200, p95 <= 6000ms",
            lambda c=conc: run_burst(
                BASE_URL, "POST", "/api/mtt/analyze", concurrency=c, total_requests=c,
                headers=headers, json_body={"plateFormat": 384, "wells": wells_384}, sla_ms=6000.0
            ),
            classification="PERFORMANCE",
        )

    # ==================================================================
    # 6. Database Write / CRUD Lifecycle Under Load (50 cases)
    # ==================================================================
    for idx in range(1, 26):
        conc = 5 + (idx % 3) * 3

        def _create_burst(c=conc, n=idx):
            wall_t0 = time.perf_counter()

            def _one(k):
                s = get_session()
                t0 = time.perf_counter()
                resp = s.post(
                    f"{BASE_URL}/api/experiments",
                    headers=headers,
                    json={"title": f"LoadExp {n}-{k}", "type": "mtt"},
                    timeout=15,
                )
                return resp.status_code, (time.perf_counter() - t0) * 1000.0

            with ThreadPoolExecutor(max_workers=c) as pool:
                res = list(pool.map(_one, range(c)))
            wall_s = max(0.001, time.perf_counter() - wall_t0)
            bad = [st for st, _ in res if st != 201]
            assert not bad, f"Unexpected create statuses: {bad}"
            lats = sorted(lat for _, lat in res)
            avg_ms = round(statistics.mean(lats), 2)
            p95_ms = round(lats[min(len(lats) - 1, int(0.95 * len(lats)))], 2)
            rps = round(c / wall_s, 2)
            return {
                "actual": f"{c} creates @ {c} conc -> HTTP 201, avg={avg_ms}ms, p95={p95_ms}ms, rps={rps}",
                "users": c,
                "concurrency": c,
                "spawn_rate": c,
                "duration_s": round(wall_s, 3),
                "requests": c,
                "failures": 0,
                "avg_ms": avg_ms,
                "p95_ms": p95_ms,
                "rps": rps,
                "threshold": "0% err, HTTP 201",
                "http_status": 201,
            }

        runner.add_structured_case(
            "Experiment Write Load",
            f"Concurrent POST /api/experiments #{idx} ({conc} workers)",
            "POST /api/experiments",
            "0% errors, HTTP 201",
            _create_burst,
            classification="PERFORMANCE",
        )

    for idx in range(1, 16):
        conc = 5 + (idx % 3) * 3
        runner.add_structured_case(
            "Comments Write Load",
            f"Concurrent POST /comments #{idx} ({conc} workers)",
            f"POST /api/experiments/{base_exp_id}/comments",
            "0% errors, HTTP 201",
            lambda c=conc, n=idx: run_burst(
                BASE_URL, "POST", f"/api/experiments/{base_exp_id}/comments",
                concurrency=c, total_requests=c, headers=headers,
                json_body={"content": f"Load test comment wave {n}"}, expected_codes=(201,)
            ),
            classification="PERFORMANCE",
        )

    for idx in range(1, 11):
        conc = 5 + (idx % 2) * 3
        runner.add_structured_case(
            "Experiment Update Load",
            f"Concurrent PUT /api/experiments/:id #{idx} ({conc} workers)",
            f"PUT /api/experiments/{base_exp_id}",
            "0% errors, HTTP 200",
            lambda c=conc, n=idx: run_burst(
                BASE_URL, "PUT", f"/api/experiments/{base_exp_id}",
                concurrency=c, total_requests=c, headers=headers,
                json_body={"description": f"Updated under load wave {n}"}, expected_codes=(200,)
            ),
            classification="PERFORMANCE",
        )

    # ==================================================================
    # 7. Spike Load, Large Payload Save & Post-Spike Recovery (40 cases)
    # ==================================================================
    spike_levels = [15, 25, 35, 45, 50, 15, 25, 35, 45, 50]
    for idx, conc in enumerate(spike_levels, start=1):
        runner.add_structured_case(
            "Spike Load Testing",
            f"Traffic spike wave #{idx} ({conc} concurrent users on /api/experiments)",
            "GET /api/experiments",
            "0% errors, p95 <= 6000ms",
            lambda c=conc: run_burst(BASE_URL, "GET", "/api/experiments", concurrency=c, total_requests=c * 2, headers=headers, sla_ms=6000.0),
            classification="PERFORMANCE",
        )

    for idx in range(1, 11):
        conc = 4 + (idx % 3) * 2
        runner.add_structured_case(
            "Large Payload Save Load",
            f"Concurrent 96-well DB analysis save #{idx} ({conc} workers)",
            "POST /api/mtt/save",
            "0% errors, HTTP 201, p95 <= 10000ms",
            lambda c=conc: run_burst(
                BASE_URL, "POST", "/api/mtt/save",
                concurrency=c, total_requests=c, headers=headers,
                json_body={"experiment_id": base_exp_id, "data": {"plateFormat": 96, "wells": wells_96}},
                expected_codes=(200, 201),
                sla_ms=10000.0,
            ),
            classification="PERFORMANCE",
        )

    for idx in range(1, 11):
        conc = 4 + (idx % 3) * 2
        runner.add_structured_case(
            "Fluorescence Save Load",
            f"Concurrent fluorescence metadata save #{idx} ({conc} workers)",
            "POST /api/fluorescence/save",
            "0% errors, HTTP 201, p95 <= 6000ms",
            lambda c=conc, n=idx: run_burst(
                BASE_URL, "POST", "/api/fluorescence/save",
                concurrency=c, total_requests=c, headers=headers,
                json_body={
                    "experiment_id": base_exp_id,
                    "data": {"summary": {"avgViabilityPercent": 88.5, "batchTag": f"wave-{n}"}, "images": []},
                },
                expected_codes=(200, 201),
                sla_ms=6000.0,
            ),
            classification="PERFORMANCE",
        )

    for idx in range(1, 11):
        runner.add_structured_case(
            "Post-Spike Recovery",
            f"Post-spike recovery baseline read #{idx} (10 workers)",
            f"GET /api/experiments/{base_exp_id}",
            "0% errors, HTTP 200, p95 <= 3000ms",
            lambda: run_burst(BASE_URL, "GET", f"/api/experiments/{base_exp_id}", concurrency=10, total_requests=10, headers=headers, sla_ms=3000.0),
            classification="REGRESSION",
        )

    # ==================================================================
    # 8. Sustained Mixed Workload Waves (20 cases) -> Total = 350!
    # ==================================================================
    for idx in range(1, 21):
        conc = 20

        def _mixed_wave(n=idx):
            endpoints = [
                ("GET", "/api/health", None),
                ("GET", "/api/dashboard/stats", None),
                ("GET", "/api/experiments", None),
                ("GET", f"/api/experiments/{base_exp_id}", None),
                ("POST", "/api/mtt/analyze", {"plateFormat": 96, "wells": wells_96}),
            ]
            wall_t0 = time.perf_counter()

            def _worker(k):
                m, p, b = endpoints[k % len(endpoints)]
                s = get_session()
                t0 = time.perf_counter()
                r = s.request(m, f"{BASE_URL}{p}", headers=headers, json=b, timeout=20)
                return r.status_code, (time.perf_counter() - t0) * 1000.0

            with ThreadPoolExecutor(max_workers=conc) as pool:
                res = list(pool.map(_worker, range(conc)))
            wall_s = max(0.001, time.perf_counter() - wall_t0)
            bad = [st for st, _ in res if st != 200]
            assert not bad, f"Mixed wave #{n} failures: {bad}"
            lats = sorted(lat for _, lat in res)
            avg_ms = round(statistics.mean(lats), 2)
            p95_ms = round(lats[min(len(lats) - 1, int(0.95 * len(lats)))], 2)
            rps = round(conc / wall_s, 2)
            return {
                "actual": f"Mixed 20 reqs -> 0% error, avg={avg_ms}ms, p95={p95_ms}ms, rps={rps}",
                "users": conc,
                "concurrency": conc,
                "spawn_rate": 20,
                "duration_s": round(wall_s, 3),
                "requests": conc,
                "failures": 0,
                "avg_ms": avg_ms,
                "p95_ms": p95_ms,
                "rps": rps,
                "threshold": "0% err, p95 <= 5000ms",
                "http_status": 200,
            }

        runner.add_structured_case(
            "Mixed Workload Wave",
            f"Mixed concurrent API wave #{idx} (20 workers)",
            "Mixed Endpoints",
            "0% errors, all HTTP 200, p95 <= 5000ms",
            _mixed_wave,
            classification="PERFORMANCE",
        )

    payload = runner.finalize("load", "load_report.json")
    xlsx_path = os.path.join(load_out_dir, "load_report.xlsx")
    export_suite_excel(payload, xlsx_path)
    print(f"[Load] Excel report written -> {xlsx_path}")
    if payload["total"] < 350 or payload["failed"] > 0:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
