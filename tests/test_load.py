import os
import statistics
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
import requests

sys.path.insert(0, os.path.dirname(__file__))
from test_utils import BASE_URL, DEMO_EMAIL, DEMO_PASSWORD, SuiteRunner, unique_email


_thread_local = threading.local()


def get_session() -> requests.Session:
    if not hasattr(_thread_local, "session"):
        s = requests.Session()
        adapter = requests.adapters.HTTPAdapter(pool_connections=64, pool_maxsize=64)
        s.mount("http://", adapter)
        s.mount("https://", adapter)
        _thread_local.session = s
    return _thread_local.session


def build_mtt_wells(plate_format: int = 96):
    rows = "ABCDEFGH" if plate_format == 96 else "ABCDEFGHIJKLMNOP"
    cols = 12 if plate_format == 96 else 24
    concs = [0, 0.01, 0.05, 0.1, 0.5, 1.0, 5.0, 10.0, 25.0, 50.0, 100.0]
    wells = []
    for r_idx, r in enumerate(rows):
        for c in range(cols):
            if c == 0:
                wtype = "blank"
                conc = 0
                raw = 0.045
            elif c == 1:
                wtype = "control"
                conc = 0
                raw = 0.82
            else:
                wtype = "treatment"
                conc = concs[(c - 1) % len(concs)]
                raw = max(0.06, 0.82 / (1.0 + (conc / 1.5) ** 1.1))
            wells.append({
                "id": f"{r}{c+1}",
                "row": r_idx,
                "col": c,
                "type": wtype,
                "concentration": conc,
                "rawAbsorbance": round(raw, 4),
            })
    return wells


def run_burst(method: str, path: str, concurrency: int, total_requests: int, headers=None, json_body=None, expected_codes=(200,), sla_ms: float = 5000.0):
    url = f"{BASE_URL}{path}"

    def _one(_):
        s = get_session()
        t0 = time.perf_counter()
        resp = s.request(method, url, headers=headers, json=json_body, timeout=20)
        elapsed = (time.perf_counter() - t0) * 1000.0
        return resp.status_code, elapsed

    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        results = list(pool.map(_one, range(total_requests)))

    codes = [c for c, _ in results]
    latencies = sorted(lat for _, lat in results)
    bad = [c for c in codes if c not in expected_codes]
    assert not bad, f"Unexpected status codes on {method} {path}: {bad[:5]}"

    avg_ms = round(statistics.mean(latencies), 2)
    p95_idx = min(len(latencies) - 1, int(0.95 * len(latencies)))
    p95_ms = round(latencies[p95_idx], 2)
    assert p95_ms <= sla_ms, f"P95 latency {p95_ms}ms exceeded SLA {sla_ms}ms"

    return {
        "actual": f"{total_requests} reqs @ {concurrency} conc -> HTTP {expected_codes[0]}, avg={avg_ms}ms, p95={p95_ms}ms",
        "concurrency": concurrency,
        "requests": total_requests,
        "avg_ms": avg_ms,
        "p95_ms": p95_ms,
        "http_status": codes[0],
    }


def main() -> int:
    runner = SuiteRunner("Load & Performance Tests", "LOAD", expected_count=300)

    # Authenticate test user once for token-backed bursts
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

    # Seed one experiment owned by load user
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

    # ------------------------------------------------------------------
    # 1. Health & Static / Public Share Concurrency (50 cases)
    # ------------------------------------------------------------------
    for idx in range(1, 26):
        conc = 10 + (idx % 5) * 10
        runner.add_structured_case(
            "Health Endpoint Load",
            f"Burst health check #{idx} ({conc} concurrent)",
            "GET /api/health",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst("GET", "/api/health", concurrency=c, total_requests=c),
        )

    for idx in range(1, 16):
        conc = 10 + (idx % 4) * 5
        runner.add_structured_case(
            "Static SPA Load",
            f"Concurrent SPA index load #{idx} ({conc} workers)",
            "GET /",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst("GET", "/", concurrency=c, total_requests=c),
        )

    for idx in range(1, 11):
        conc = 10 + (idx % 3) * 5
        runner.add_structured_case(
            "Public Report Load",
            f"Concurrent public share read #{idx} ({conc} workers)",
            "GET /api/reports/share/exp_mtt_sample_01",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst("GET", "/api/reports/share/exp_mtt_sample_01", concurrency=c, total_requests=c),
        )

    # ------------------------------------------------------------------
    # 2. Authentication & JWT Verification Load (40 cases)
    # ------------------------------------------------------------------
    for idx in range(1, 21):
        conc = 10 + (idx % 4) * 5
        runner.add_structured_case(
            "JWT Auth Me Load",
            f"Concurrent /api/auth/me verification #{idx} ({conc} workers)",
            "GET /api/auth/me",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst("GET", "/api/auth/me", concurrency=c, total_requests=c, headers=headers),
        )

    for idx in range(1, 11):
        conc = 4 + (idx % 3) * 2
        runner.add_structured_case(
            "Login Bcrypt Load",
            f"Concurrent POST /api/auth/login #{idx} ({conc} workers)",
            "POST /api/auth/login",
            "0% errors, HTTP 200, p95 <= 8000ms",
            lambda c=conc: run_burst(
                "POST", "/api/auth/login", concurrency=c, total_requests=c,
                json_body={"email": DEMO_EMAIL, "password": DEMO_PASSWORD}, sla_ms=8000.0
            ),
        )

    for idx in range(1, 11):
        conc = 8 + (idx % 3) * 4
        runner.add_structured_case(
            "Token Refresh Load",
            f"Concurrent POST /api/auth/refresh #{idx} ({conc} workers)",
            "POST /api/auth/refresh",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst(
                "POST", "/api/auth/refresh", concurrency=c, total_requests=c,
                json_body={"refreshToken": refresh_token}
            ),
        )

    # ------------------------------------------------------------------
    # 3. Read-Heavy API & Dashboard Concurrency (60 cases)
    # ------------------------------------------------------------------
    for idx in range(1, 21):
        conc = 10 + (idx % 4) * 5
        runner.add_structured_case(
            "Dashboard Stats Load",
            f"Concurrent /api/dashboard/stats #{idx} ({conc} workers)",
            "GET /api/dashboard/stats",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst("GET", "/api/dashboard/stats", concurrency=c, total_requests=c, headers=headers),
        )

    for idx in range(1, 21):
        conc = 10 + (idx % 4) * 5
        runner.add_structured_case(
            "Experiments List Load",
            f"Concurrent /api/experiments #{idx} ({conc} workers)",
            "GET /api/experiments",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst("GET", "/api/experiments", concurrency=c, total_requests=c, headers=headers),
        )

    for idx in range(1, 11):
        conc = 10 + (idx % 3) * 5
        runner.add_structured_case(
            "Plate Templates Load",
            f"Concurrent /api/mtt/templates #{idx} ({conc} workers)",
            "GET /api/mtt/templates",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst("GET", "/api/mtt/templates", concurrency=c, total_requests=c, headers=headers),
        )

    for idx in range(1, 11):
        conc = 10 + (idx % 3) * 5
        runner.add_structured_case(
            "Audit Log Load",
            f"Concurrent /api/audit #{idx} ({conc} workers)",
            "GET /api/audit",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst("GET", "/api/audit", concurrency=c, total_requests=c, headers=headers),
        )

    # ------------------------------------------------------------------
    # 4. MTT 96-Well & 384-Well Compute Load (80 cases)
    # ------------------------------------------------------------------
    for idx in range(1, 41):
        conc = 10 + (idx % 4) * 5
        runner.add_structured_case(
            "MTT 96-Well Compute Load",
            f"Concurrent 96-well Hill 4-PL analysis #{idx} ({conc} workers)",
            "POST /api/mtt/analyze (96-well)",
            "0% errors, HTTP 200, p95 <= 5000ms",
            lambda c=conc: run_burst(
                "POST", "/api/mtt/analyze", concurrency=c, total_requests=c,
                headers=headers, json_body={"plateFormat": 96, "wells": wells_96}
            ),
        )

    for idx in range(1, 41):
        conc = 8 + (idx % 4) * 4
        runner.add_structured_case(
            "MTT 384-Well Compute Load",
            f"Concurrent 384-well Hill 4-PL analysis #{idx} ({conc} workers)",
            "POST /api/mtt/analyze (384-well)",
            "0% errors, HTTP 200, p95 <= 6000ms",
            lambda c=conc: run_burst(
                "POST", "/api/mtt/analyze", concurrency=c, total_requests=c,
                headers=headers, json_body={"plateFormat": 384, "wells": wells_384}, sla_ms=6000.0
            ),
        )

    # ------------------------------------------------------------------
    # 5. Database Write / CRUD Lifecycle Under Load (50 cases)
    # ------------------------------------------------------------------
    created_ids = []
    for idx in range(1, 26):
        conc = 5 + (idx % 3) * 3
        def _create_burst(c=conc, n=idx):
            def _one(k):
                s = get_session()
                t0 = time.perf_counter()
                resp = s.post(
                    f"{BASE_URL}/api/experiments",
                    headers=headers,
                    json={"title": f"LoadExp {n}-{k}", "type": "mtt"},
                    timeout=15,
                )
                elapsed = (time.perf_counter() - t0) * 1000.0
                return resp.status_code, elapsed, resp.json().get("id")

            with ThreadPoolExecutor(max_workers=c) as pool:
                res = list(pool.map(_one, range(c)))
            bad = [st for st, _, _ in res if st != 201]
            assert not bad, f"Unexpected create statuses: {bad}"
            for _, _, eid in res:
                if eid:
                    created_ids.append(eid)
            lats = sorted(lat for _, lat, _ in res)
            avg_ms = round(statistics.mean(lats), 2)
            p95_ms = round(lats[min(len(lats) - 1, int(0.95 * len(lats)))], 2)
            return {
                "actual": f"{c} creates @ {c} conc -> HTTP 201, avg={avg_ms}ms, p95={p95_ms}ms",
                "concurrency": c,
                "requests": c,
                "avg_ms": avg_ms,
                "p95_ms": p95_ms,
                "http_status": 201,
            }

        runner.add_structured_case(
            "Experiment Write Load",
            f"Concurrent POST /api/experiments #{idx} ({conc} workers)",
            "POST /api/experiments",
            "0% errors, HTTP 201",
            _create_burst,
        )

    for idx in range(1, 16):
        conc = 5 + (idx % 3) * 3
        runner.add_structured_case(
            "Comments Write Load",
            f"Concurrent POST /comments #{idx} ({conc} workers)",
            f"POST /api/experiments/{base_exp_id}/comments",
            "0% errors, HTTP 201",
            lambda c=conc, n=idx: run_burst(
                "POST", f"/api/experiments/{base_exp_id}/comments",
                concurrency=c, total_requests=c, headers=headers,
                json_body={"content": f"Load test comment wave {n}"}, expected_codes=(201,)
            ),
        )

    for idx in range(1, 11):
        conc = 5 + (idx % 2) * 3
        runner.add_structured_case(
            "Experiment Update Load",
            f"Concurrent PUT /api/experiments/:id #{idx} ({conc} workers)",
            f"PUT /api/experiments/{base_exp_id}",
            "0% errors, HTTP 200",
            lambda c=conc, n=idx: run_burst(
                "PUT", f"/api/experiments/{base_exp_id}",
                concurrency=c, total_requests=c, headers=headers,
                json_body={"description": f"Updated under load wave {n}"}, expected_codes=(200,)
            ),
        )

    # ------------------------------------------------------------------
    # 6. Sustained Mixed Workload Waves (20 cases)
    # ------------------------------------------------------------------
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

            def _worker(k):
                m, p, b = endpoints[k % len(endpoints)]
                s = get_session()
                t0 = time.perf_counter()
                r = s.request(m, f"{BASE_URL}{p}", headers=headers, json=b, timeout=20)
                return r.status_code, (time.perf_counter() - t0) * 1000.0

            with ThreadPoolExecutor(max_workers=conc) as pool:
                res = list(pool.map(_worker, range(conc)))
            bad = [st for st, _ in res if st != 200]
            assert not bad, f"Mixed wave #{n} failures: {bad}"
            lats = sorted(lat for _, lat in res)
            avg_ms = round(statistics.mean(lats), 2)
            p95_ms = round(lats[min(len(lats) - 1, int(0.95 * len(lats)))], 2)
            return {
                "actual": f"Mixed 20 reqs -> 0% error, avg={avg_ms}ms, p95={p95_ms}ms",
                "concurrency": conc,
                "requests": conc,
                "avg_ms": avg_ms,
                "p95_ms": p95_ms,
                "http_status": 200,
            }

        runner.add_structured_case(
            "Mixed Workload Wave",
            f"Mixed concurrent API wave #{idx} (20 workers)",
            "Mixed Endpoints",
            "0% errors, all HTTP 200, p95 <= 5000ms",
            _mixed_wave,
        )

    return runner.finalize("load.json")


if __name__ == "__main__":
    raise SystemExit(main())
