import os
from locust import HttpUser, between, task


DEMO_EMAIL = os.environ.get("CELLVIZ_DEMO_EMAIL", "researcher@cellviz.org")
DEMO_PASSWORD = os.environ.get("CELLVIZ_DEMO_PASSWORD", "cellviz2026")


def _sample_wells():
    concs = [0, 0.01, 0.05, 0.1, 0.5, 1.0, 5.0, 10.0, 25.0, 50.0, 100.0]
    wells = []
    for r_idx, r in enumerate("ABCDEFGH"):
        for c in range(12):
            if c == 0:
                wt, conc, raw = "blank", 0, 0.045
            elif c == 1:
                wt, conc, raw = "control", 0, 0.82
            else:
                wt = "treatment"
                conc = concs[(c - 1) % len(concs)]
                raw = max(0.06, 0.82 / (1.0 + (conc / 1.5) ** 1.1))
            wells.append({
                "id": f"{r}{c+1}",
                "row": r_idx,
                "col": c,
                "type": wt,
                "concentration": conc,
                "rawAbsorbance": round(raw, 4),
            })
    return wells


SAMPLE_WELLS = _sample_wells()


class CellVizWebUser(HttpUser):
    wait_time = between(0.05, 0.2)

    def on_start(self):
        self.headers = {}
        resp = self.client.post(
            "/api/auth/login",
            json={"email": DEMO_EMAIL, "password": DEMO_PASSWORD},
            name="/api/auth/login",
        )
        if resp.status_code == 200:
            tok = resp.json().get("token", "")
            if tok:
                self.headers = {"Authorization": f"Bearer {tok}"}

    @task(4)
    def health_check(self):
        self.client.get("/api/health", name="/api/health")

    @task(3)
    def homepage_spa(self):
        self.client.get("/", name="/")

    @task(3)
    def public_shared_report(self):
        self.client.get("/api/reports/share/exp_mtt_sample_01", name="/api/reports/share/:id")

    @task(4)
    def dashboard_stats(self):
        if self.headers:
            self.client.get("/api/dashboard/stats", headers=self.headers, name="/api/dashboard/stats")

    @task(4)
    def list_experiments(self):
        if self.headers:
            self.client.get("/api/experiments", headers=self.headers, name="/api/experiments")

    @task(2)
    def auth_me(self):
        if self.headers:
            self.client.get("/api/auth/me", headers=self.headers, name="/api/auth/me")

    @task(2)
    def templates_read(self):
        if self.headers:
            self.client.get("/api/mtt/templates", headers=self.headers, name="/api/mtt/templates")

    @task(2)
    def audit_read(self):
        if self.headers:
            self.client.get("/api/audit", headers=self.headers, name="/api/audit")

    @task(3)
    def mtt_96_compute(self):
        if self.headers:
            self.client.post(
                "/api/mtt/analyze",
                headers=self.headers,
                json={"plateFormat": 96, "wells": SAMPLE_WELLS},
                name="/api/mtt/analyze (96w)",
            )
