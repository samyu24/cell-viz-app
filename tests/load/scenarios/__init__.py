import statistics
import threading
import time
from concurrent.futures import ThreadPoolExecutor
import requests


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
                wtype, conc, raw = "blank", 0, 0.045
            elif c == 1:
                wtype, conc, raw = "control", 0, 0.82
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


def run_burst(
    base_url: str,
    method: str,
    path: str,
    concurrency: int,
    total_requests: int,
    headers=None,
    json_body=None,
    expected_codes=(200,),
    sla_ms: float = 5000.0,
    spawn_rate: int = 10,
):
    url = f"{base_url}{path}"
    wall_t0 = time.perf_counter()

    def _one(_):
        s = get_session()
        t0 = time.perf_counter()
        resp = s.request(method, url, headers=headers, json=json_body, timeout=20)
        elapsed = (time.perf_counter() - t0) * 1000.0
        return resp.status_code, elapsed

    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        results = list(pool.map(_one, range(total_requests)))

    wall_s = max(0.001, time.perf_counter() - wall_t0)
    codes = [c for c, _ in results]
    latencies = sorted(lat for _, lat in results)
    bad = [c for c in codes if c not in expected_codes]
    assert not bad, f"Unexpected status codes on {method} {path}: {bad[:5]}"

    avg_ms = round(statistics.mean(latencies), 2)
    p95_idx = min(len(latencies) - 1, int(0.95 * len(latencies)))
    p95_ms = round(latencies[p95_idx], 2)
    rps = round(total_requests / wall_s, 2)
    assert p95_ms <= sla_ms, f"P95 latency {p95_ms}ms exceeded SLA {sla_ms}ms"

    return {
        "actual": f"{total_requests} reqs @ {concurrency} conc -> HTTP {codes[0]}, avg={avg_ms}ms, p95={p95_ms}ms, rps={rps}",
        "users": concurrency,
        "concurrency": concurrency,
        "spawn_rate": spawn_rate,
        "duration_s": round(wall_s, 3),
        "requests": total_requests,
        "failures": 0,
        "avg_ms": avg_ms,
        "p95_ms": p95_ms,
        "rps": rps,
        "threshold": f"0% err, p95 <= {int(sla_ms)}ms",
        "http_status": codes[0],
    }
