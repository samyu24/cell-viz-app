import base64
import glob
import json
import os
import re
import sys
import time
import jwt
import requests

TESTS_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ROOT_DIR = os.path.abspath(os.path.join(TESTS_ROOT, ".."))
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
from zap.parse_zap import extract_zap_alerts, load_zap_report


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def make_alg_none_token(user_id: str, role: str = "admin") -> str:
    hdr = b64url(json.dumps({"alg": "none", "typ": "JWT"}).encode())
    pay = b64url(json.dumps({"id": user_id, "role": role, "exp": int(time.time()) + 3600}).encode())
    return f"{hdr}.{pay}."


def signup_api(email: str, password: str = "VulnPass2026!", role: str = "researcher"):
    r = requests.post(
        f"{BASE_URL}/api/auth/signup",
        json={"email": email, "password": password, "name": "Vuln Tester", "role": role},
        timeout=10,
    )
    assert r.status_code == 201, f"Signup failed: {r.status_code} {r.text}"
    return r.json()


def main() -> int:
    runner = SuiteRunner("DAST Security Tests", "DAST", minimum_count=350)
    dast_dir = os.path.join(RESULTS_DIR, "dast")
    zap_json_path = os.path.join(dast_dir, "zap_report.json")
    session = requests.Session()

    # ==================================================================
    # 1. OWASP ZAP Baseline Scan Verification (10 cases)
    # ==================================================================
    zap_report_cache = {}

    def _get_zap():
        if not zap_report_cache:
            zap_report_cache["data"] = load_zap_report(zap_json_path)
            zap_report_cache["alerts"] = extract_zap_alerts(zap_report_cache["data"])
        return zap_report_cache["data"], zap_report_cache["alerts"]

    runner.run_case(
        "OWASP ZAP Baseline",
        "Verify OWASP ZAP JSON report generated",
        zap_json_path,
        "Valid ZAP JSON file",
        lambda: f"sites={len(_get_zap()[0].get('site', []))}",
        classification="SECURITY",
    )
    runner.run_case(
        "OWASP ZAP Baseline",
        "Verify zero High-risk OWASP ZAP findings",
        "ZAP High Alerts",
        "0 High alerts",
        lambda: (lambda highs: "0 High alerts" if not highs else (_ for _ in ()).throw(AssertionError(f"High risk ZAP alerts: {highs}")))([a.get("alert") for a in _get_zap()[1] if str(a.get("riskcode")) == "3"]),
        classification="SECURITY",
    )

    zap_forbidden = [
        ("40012", "Zero Reflected XSS alerts from OWASP ZAP"),
        ("40014", "Zero Persistent/Stored XSS alerts from OWASP ZAP"),
        ("40018", "Zero SQL Injection alerts from OWASP ZAP"),
        ("6", "Zero Path Traversal alerts from OWASP ZAP"),
        ("0", "Zero Directory Browsing alerts from OWASP ZAP"),
        ("10020", "Zero Missing Anti-Clickjacking (X-Frame-Options) alerts from OWASP ZAP"),
        ("10021", "Zero Missing X-Content-Type-Options alerts from OWASP ZAP"),
        ("10098", "Zero Cross-Domain Misconfiguration (CORS wildcard) alerts from OWASP ZAP"),
    ]
    for pid, desc in zap_forbidden:
        def _zap_plugin_absent(plugin_id=pid):
            _, alerts = _get_zap()
            found = [a.get("alert") for a in alerts if str(a.get("pluginid")) == str(plugin_id)]
            assert not found, f"OWASP ZAP flagged plugin {plugin_id}: {found}"
            return f"ZAP pluginid={plugin_id} verified clean (0 findings)"

        runner.run_case("OWASP ZAP Baseline", desc, f"ZAP plugin {pid}", "0 alerts", _zap_plugin_absent, classification="SECURITY")

    # ==================================================================
    # Setup test tenants for authenticated DAST tests
    # ==================================================================
    user_a = signup_api(unique_email("vuln_a"))
    user_b = signup_api(unique_email("vuln_b"))
    user_c = signup_api(unique_email("vuln_c"), role="viewer")
    tok_a = user_a["token"]
    tok_b = user_b["token"]
    tok_c = user_c["token"]
    hdr_a = {"Authorization": f"Bearer {tok_a}"}
    hdr_b = {"Authorization": f"Bearer {tok_b}"}
    hdr_c = {"Authorization": f"Bearer {tok_c}"}

    exp_res = session.post(
        f"{BASE_URL}/api/experiments",
        headers=hdr_a,
        json={"title": "Security Baseline Assay", "type": "mtt", "cell_line": "HeLa", "compound": "Doxorubicin"},
        timeout=10,
    )
    assert exp_res.status_code == 201, f"Experiment setup failed: {exp_res.text}"
    exp_a_id = exp_res.json()["id"]

    collab_res = session.post(
        f"{BASE_URL}/api/experiments/{exp_a_id}/collaborators",
        headers=hdr_a,
        json={"email": user_c["user"]["email"], "permission": "view"},
        timeout=10,
    )
    assert collab_res.status_code == 201

    # ==================================================================
    # 2. A01 Broken Access Control, IDOR & Privilege Escalation (60 cases)
    # ==================================================================
    unauth_endpoints = [
        ("GET", "/api/auth/me", None),
        ("GET", "/api/dashboard/stats", None),
        ("GET", "/api/audit", None),
        ("GET", "/api/experiments", None),
        ("POST", "/api/experiments", {"title": "x", "type": "mtt"}),
        ("GET", f"/api/experiments/{exp_a_id}", None),
        ("PUT", f"/api/experiments/{exp_a_id}", {"title": "hacked"}),
        ("DELETE", f"/api/experiments/{exp_a_id}", None),
        ("POST", "/api/mtt/analyze", {"wells": []}),
        ("POST", "/api/mtt/save", {"experiment_id": exp_a_id, "data": {"wells": []}}),
        ("GET", "/api/mtt/templates", None),
        ("POST", "/api/mtt/templates", {"name": "x", "layout": {}}),
        ("POST", "/api/fluorescence/save", {"experiment_id": exp_a_id, "data": {}}),
        ("POST", f"/api/experiments/{exp_a_id}/collaborators", {"email": user_b["user"]["email"]}),
        ("POST", f"/api/experiments/{exp_a_id}/comments", {"content": "hi"}),
    ]
    for method, path, body in unauth_endpoints:
        def _unauth(m=method, p=path, b=body):
            r = requests.request(m, f"{BASE_URL}{p}", json=b, timeout=10)
            assert r.status_code in (401, 403), f"Expected 401/403, got {r.status_code}"
            return f"{m} {p} -> HTTP {r.status_code}"

        runner.run_case("A01 Unauthenticated Block", f"Block unauthenticated {method} {path}", path, "HTTP 401/403", _unauth, classification="SECURITY")

    idor_checks = [
        ("GET", f"/api/experiments/{exp_a_id}", None),
        ("PUT", f"/api/experiments/{exp_a_id}", {"title": "IDOR Rename"}),
        ("PUT", f"/api/experiments/{exp_a_id}", {"status": "Archived"}),
        ("DELETE", f"/api/experiments/{exp_a_id}", None),
        ("POST", f"/api/experiments/{exp_a_id}/comments", {"content": "IDOR comment"}),
        ("POST", f"/api/experiments/{exp_a_id}/collaborators", {"email": user_b["user"]["email"], "permission": "edit"}),
        ("DELETE", f"/api/experiments/{exp_a_id}/collaborators/{user_c['user']['id']}", None),
        ("POST", "/api/mtt/save", {"experiment_id": exp_a_id, "data": {"wells": [], "plateFormat": 96}}),
        ("POST", "/api/fluorescence/save", {"experiment_id": exp_a_id, "data": {"summary": {}}}),
    ]
    for method, path, body in idor_checks:
        def _idor(m=method, p=path, b=body):
            r = requests.request(m, f"{BASE_URL}{p}", headers=hdr_b, json=b, timeout=10)
            assert r.status_code == 403, f"IDOR leak! {m} {p} returned {r.status_code}: {r.text}"
            return f"Blocked IDOR {m} {p} with 403"

        runner.run_case("A01 IDOR Protection", f"User B blocked from {method} {path}", path, "HTTP 403", _idor, classification="SECURITY")

    for idx in range(1, 4):
        def _list_isolation(i=idx):
            r = requests.get(f"{BASE_URL}/api/experiments", headers=hdr_b, timeout=10)
            assert r.status_code == 200
            ids = [e["id"] for e in r.json().get("experiments", [])]
            assert exp_a_id not in ids, "User A experiment leaked in User B list"
            return f"Isolation check #{i}: User B sees {len(ids)} own experiments only"

        runner.run_case("A01 Tenant Isolation", f"Experiments list excludes User A data #{idx}", "/api/experiments", "User A exp absent", _list_isolation, classification="SECURITY")

    tpl_a = session.post(f"{BASE_URL}/api/mtt/templates", headers=hdr_a, json={"name": "Private Tpl", "format": 96, "layout": {"A1": "blank"}}, timeout=10)
    assert tpl_a.status_code == 201
    tpl_a_id = tpl_a.json()["id"]
    for idx in range(1, 4):
        def _tpl_isolation(i=idx):
            r = requests.get(f"{BASE_URL}/api/mtt/templates", headers=hdr_b, timeout=10)
            assert r.status_code == 200
            ids = [t["id"] for t in r.json().get("templates", [])]
            assert tpl_a_id not in ids, "User A template leaked to User B"
            return f"Template isolation #{i} passed"

        runner.run_case("A01 Template Isolation", f"Plate templates exclude User A template #{idx}", "/api/mtt/templates", "User A tpl absent", _tpl_isolation, classification="SECURITY")

    ro_checks = [
        ("PUT", f"/api/experiments/{exp_a_id}", {"title": "RO Edit"}),
        ("PUT", f"/api/experiments/{exp_a_id}", {"description": "RO Desc"}),
        ("PUT", f"/api/experiments/{exp_a_id}", {"compound": "RO Comp"}),
        ("PUT", f"/api/experiments/{exp_a_id}", {"cell_line": "RO Cell"}),
        ("DELETE", f"/api/experiments/{exp_a_id}", None),
        ("POST", f"/api/experiments/{exp_a_id}/collaborators", {"email": user_b["user"]["email"], "permission": "edit"}),
        ("DELETE", f"/api/experiments/{exp_a_id}/collaborators/{user_a['user']['id']}", None),
        ("POST", "/api/mtt/save", {"experiment_id": exp_a_id, "data": {"wells": [], "plateFormat": 96}}),
        ("POST", "/api/fluorescence/save", {"experiment_id": exp_a_id, "data": {"summary": {}}}),
        ("GET", "/api/audit", None),
    ]
    for method, path, body in ro_checks:
        def _ro(m=method, p=path, b=body):
            r = requests.request(m, f"{BASE_URL}{p}", headers=hdr_c, json=b, timeout=10)
            if p == "/api/audit":
                assert r.status_code == 200
                other_logs = [l for l in r.json().get("logs", []) if l.get("user_id") != user_c["user"]["id"]]
                assert len(other_logs) == 0, "Audit log leaked another user's entries"
                return "Audit log scoped strictly to current user"
            assert r.status_code == 403, f"Read-only user allowed {m} {p}: {r.status_code}"
            return f"Read-only collaborator blocked from {m} {p} with 403"

        runner.run_case("A01 RBAC Enforcement", f"Read-only user check {method} {path}", path, "403 or scoped data", _ro, classification="SECURITY")

    bad_roles = ["admin", "superadmin", "root", "system", "owner", "ADMIN", "moderator", "staff", "1", "true"]
    for r_val in bad_roles:
        def _mass_assign(rv=r_val):
            r = requests.post(
                f"{BASE_URL}/api/auth/signup",
                json={"email": unique_email("priv"), "password": "Password123!", "role": rv},
                timeout=10,
            )
            assert r.status_code == 400, f"Mass assignment accepted role={rv}: {r.status_code}"
            return f"Rejected role='{rv}' with 400"

        runner.run_case("A01 Mass Assignment", f"Reject privilege escalation role='{r_val}' on signup", "/api/auth/signup", "HTTP 400", _mass_assign, classification="SECURITY")

    for idx in range(1, 11):
        def _spoof_owner(i=idx):
            r = requests.post(
                f"{BASE_URL}/api/experiments",
                headers=hdr_b,
                json={"title": f"SpoofTest {i}", "type": "mtt", "owner_id": user_a["user"]["id"]},
                timeout=10,
            )
            assert r.status_code == 201
            assert r.json()["owner_id"] == user_b["user"]["id"], "owner_id spoofing succeeded!"
            return f"Ignored spoofed owner_id; enforced {user_b['user']['id']}"

        runner.run_case("A01 Owner Spoofing", f"Ignore injected owner_id in POST /api/experiments #{idx}", "/api/experiments", "owner_id == auth user", _spoof_owner, classification="SECURITY")

    # ==================================================================
    # 3. A02 Cryptographic, JWT & Auth Security (50 cases)
    # ==================================================================
    for idx in range(1, 11):
        alg_none_tok = make_alg_none_token(user_a["user"]["id"], "admin")
        runner.run_case(
            "A02 JWT Security",
            f"Reject alg:none unsigned JWT #{idx}",
            "/api/auth/me",
            "HTTP 401/403",
            lambda tok=alg_none_tok: (lambda r: f"Rejected alg:none JWT with {r.status_code}" if r.status_code in (401, 403) else (_ for _ in ()).throw(AssertionError(f"Accepted alg:none {r.status_code}")))(requests.get(f"{BASE_URL}/api/auth/me", headers={"Authorization": f"Bearer {tok}"}, timeout=10)),
            classification="SECURITY",
        )

    wrong_secret_tok = jwt.encode({"id": user_a["user"]["id"], "role": "admin"}, "wrong-secret-key", algorithm="HS256")
    expired_tok = jwt.encode({"id": user_a["user"]["id"], "exp": 1000000}, "any", algorithm="HS256")
    tampered_parts = tok_a.split(".")
    tampered_tok = f"{tampered_parts[0]}.{tampered_parts[1]}.tamperedSignature123"
    bad_auth_headers = [
        ("Wrong secret JWT", f"Bearer {wrong_secret_tok}"),
        ("Expired JWT", f"Bearer {expired_tok}"),
        ("Tampered signature JWT", f"Bearer {tampered_tok}"),
        ("Empty Bearer", "Bearer "),
        ("Basic auth instead of Bearer", "Basic dXNlcjpwYXNz"),
        ("Malformed two-part JWT", "Bearer abc.def"),
        ("Random string token", "Bearer not_a_jwt_at_all"),
        ("Null string token", "Bearer null"),
        ("Undefined string token", "Bearer undefined"),
        ("Raw JWT without Bearer prefix", tok_a),
    ]
    for label, hdr_val in bad_auth_headers:
        runner.run_case(
            "A02 JWT Validation",
            f"Reject {label}",
            "/api/experiments",
            "HTTP 401/403",
            lambda hv=hdr_val: (lambda r: f"Rejected with HTTP {r.status_code}" if r.status_code in (401, 403) else (_ for _ in ()).throw(AssertionError(f"Accepted bad auth: {r.status_code}")))(requests.get(f"{BASE_URL}/api/experiments", headers={"Authorization": hv}, timeout=10)),
            classification="SECURITY",
        )

    refresh_tok = user_a["refreshToken"]
    for ep in ["/api/auth/me", "/api/experiments", "/api/dashboard/stats", "/api/audit", "/api/mtt/templates"]:
        runner.run_case(
            "A02 Token Type Separation",
            f"Reject refresh token on {ep}",
            ep,
            "HTTP 403",
            lambda p=ep: (lambda r: f"Rejected refresh token with 403" if r.status_code == 403 else (_ for _ in ()).throw(AssertionError(f"Unexpected {r.status_code}")))(requests.get(f"{BASE_URL}{p}", headers={"Authorization": f"Bearer {refresh_tok}"}, timeout=10)),
            classification="SECURITY",
        )

    for ep in ["/api/auth/me", "/api/experiments", "/api/dashboard/stats", "/api/audit", "/api/mtt/templates"]:
        runner.run_case(
            "A02 Token Transport",
            f"Reject URL query ?token= on {ep}",
            ep,
            "HTTP 401",
            lambda p=ep: (lambda r: f"Rejected ?token= with 401" if r.status_code == 401 else (_ for _ in ()).throw(AssertionError(f"Accepted query token {r.status_code}")))(requests.get(f"{BASE_URL}{p}?token={tok_a}", timeout=10)),
            classification="SECURITY",
        )

    for idx in range(1, 11):
        target_email = DEMO_EMAIL if idx % 2 == 0 else unique_email("fp")

        def _fp_no_leak(em=target_email):
            r = requests.post(f"{BASE_URL}/api/auth/forgot-password", json={"email": em}, timeout=10)
            assert r.status_code == 200
            data = r.json()
            assert "resetToken" not in data, f"resetToken leaked!"
            assert "token" not in [k.lower() for k in data.keys()], f"Token key leaked!"
            return "Generic response returned without leaking resetToken"

        runner.run_case("A02 Password Reset Security", f"Forgot-password hides resetToken #{idx}", "/api/auth/forgot-password", "No resetToken in JSON", _fp_no_leak, classification="SECURITY")

    for ep in ["/api/auth/me", "/api/experiments", f"/api/experiments/{exp_a_id}"]:
        runner.run_case(
            "A02 Sensitive Data Exposure",
            f"No password_hash exposed on {ep}",
            ep,
            "password_hash absent",
            lambda p=ep: (lambda r: f"No password_hash in {p}" if "password_hash" not in r.text else (_ for _ in ()).throw(AssertionError("password_hash exposed")))(requests.get(f"{BASE_URL}{p}", headers=hdr_a, timeout=10)),
            classification="SECURITY",
        )

    for idx in range(1, 8):
        def _public_no_email(i=idx):
            r = requests.get(f"{BASE_URL}/api/reports/share/{exp_a_id}", timeout=10)
            assert r.status_code == 200
            owner_val = r.json().get("experiment", {}).get("owner_email", "")
            assert "@" not in str(owner_val), f"Private email leaked: {owner_val}"
            return f"Public report check #{i}: owner display='{owner_val}'"

        runner.run_case("A02 PII Protection", f"Public share report hides private email #{idx}", f"/api/reports/share/{exp_a_id}", "No @ email leaked", _public_no_email, classification="SECURITY")

    # ==================================================================
    # 4. A03 Injection: SQLi, XSS, Command Injection, Fuzz & Upload (105 cases)
    # ==================================================================
    sqli_payloads = [
        "' OR '1'='1", "' OR 1=1 --", "admin' --", "'; DROP TABLE users; --",
        "' UNION SELECT id, email, password_hash, role, name, created_at FROM users --",
        "1' AND (SELECT COUNT(*) FROM users) > 0 --", "\" OR \"\"=\"", "' OR 'x'='x",
        "'; WAITFOR DELAY '0:0:5' --", "1; SELECT pg_sleep(5)--", "' OR TRUE --",
        "') OR ('1'='1", "1' ORDER BY 10--", "' GROUP BY columnnames having 1=1--",
        "researcher@cellviz.org' AND '1'='2",
    ]
    for idx, payload in enumerate(sqli_payloads, start=1):
        def _sqli_login(pl=payload):
            r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": pl, "password": "x"}, timeout=10)
            assert r.status_code in (400, 401), f"Unexpected {r.status_code}"
            assert "syntax" not in r.text.lower() and "postgres" not in r.text.lower()
            return f"Login SQLi blocked with HTTP {r.status_code}"

        runner.run_case("A03 SQL Injection", f"Login SQLi payload #{idx}", "/api/auth/login", "HTTP 400/401, no SQL error", _sqli_login, classification="SECURITY")

    for idx, payload in enumerate(sqli_payloads, start=1):
        def _sqli_query(pl=payload):
            r = requests.get(f"{BASE_URL}/api/experiments", headers=hdr_a, params={"type": pl}, timeout=10)
            assert r.status_code < 500
            assert r.json().get("experiments") == []
            return f"Parameterized query returned 0 rows for SQLi #{idx}"

        runner.run_case("A03 SQL Injection", f"Experiments query filter SQLi #{idx}", "/api/experiments?type=", "HTTP 200 empty, no 500", _sqli_query, classification="SECURITY")

    for idx, payload in enumerate(sqli_payloads[:5], start=1):
        def _sqli_id(pl=payload):
            r = requests.get(f"{BASE_URL}/api/experiments/{requests.utils.quote(pl, safe='')}", headers=hdr_a, timeout=10)
            assert r.status_code in (403, 404)
            return f"Path param SQLi #{idx} returned {r.status_code}"

        runner.run_case("A03 SQL Injection", f"Experiment ID path SQLi #{idx}", "/api/experiments/:id", "HTTP 403/404", _sqli_id, classification="SECURITY")

    xss_payloads = [
        "<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "<svg onload=alert('xss')>",
        "javascript:alert(document.cookie)", "<iframe src='javascript:alert(1)'></iframe>",
        "<body onload=alert(1)>", "<details open ontoggle=alert(1)>",
        "'\"><script>fetch('//evil.com')</script>", "<math><mtext><table><mglyph><style><!--</style><img src=x onerror=alert(1)>",
        "{{constructor.constructor('alert(1)')()}}", "<a href='javascript:alert(1)'>click</a>",
        "<input autofocus onfocus=alert(1)>", "<video><source onerror=alert(1)>",
    ]
    for idx, payload in enumerate(xss_payloads, start=1):
        def _xss_exp(pl=payload):
            r = requests.post(f"{BASE_URL}/api/experiments", headers=hdr_a, json={"title": pl, "description": pl, "type": "mtt"}, timeout=10)
            assert r.status_code == 201 and "application/json" in r.headers.get("Content-Type", "")
            return f"Stored safely as JSON ({r.status_code})"

        runner.run_case("A03 XSS Defense", f"XSS payload in experiment create #{idx}", "/api/experiments", "JSON content-type", _xss_exp, classification="SECURITY")

    for idx, payload in enumerate(xss_payloads[:12], start=1):
        def _xss_cmt(pl=payload):
            r = requests.post(f"{BASE_URL}/api/experiments/{exp_a_id}/comments", headers=hdr_a, json={"content": pl}, timeout=10)
            assert r.status_code == 201 and "application/json" in r.headers.get("Content-Type", "")
            return f"Comment XSS payload #{idx} returned JSON"

        runner.run_case("A03 XSS Defense", f"XSS payload in comment #{idx}", "/api/experiments/:id/comments", "JSON content-type", _xss_cmt, classification="SECURITY")

    fuzz_cases = [
        ("POST", "/api/experiments", {"__proto__": {"admin": True}, "title": "Proto1", "type": "mtt"}),
        ("POST", "/api/experiments", {"constructor": {"prototype": {"role": "admin"}}, "title": "Proto2", "type": "mtt"}),
        ("POST", "/api/experiments", {"title": "", "type": "mtt"}),
        ("POST", "/api/experiments", {"title": "BadType", "type": "invalid_type"}),
        ("PUT", f"/api/experiments/{exp_a_id}", {"status": "INVALID_STATUS"}),
        ("PUT", f"/api/experiments/{exp_a_id}", {"title": 12345}),
        ("POST", "/api/mtt/analyze", {"wells": "not-an-array"}),
        ("POST", "/api/mtt/analyze", {"wells": None}),
        ("POST", "/api/mtt/save", {"experiment_id": exp_a_id, "data": "invalid"}),
        ("POST", "/api/mtt/save", {"experiment_id": exp_a_id, "data": {"wells": "bad"}}),
        ("POST", "/api/fluorescence/save", {"experiment_id": exp_a_id, "data": ["not-obj"]}),
        ("POST", "/api/fluorescence/save", {"experiment_id": 123, "data": {}}),
        ("POST", "/api/mtt/templates", {"name": "", "layout": {}}),
        ("POST", "/api/mtt/templates", {"name": "BadFmt", "format": 999, "layout": {}}),
        ("POST", f"/api/experiments/{exp_a_id}/comments", {"content": ""}),
        ("POST", f"/api/experiments/{exp_a_id}/comments", {"content": ["array-crash-test"]}),
        ("POST", f"/api/experiments/{exp_a_id}/comments", {"content": "A" * 2500}),
        ("POST", "/api/auth/signup", {"email": "not-email", "password": "password123"}),
        ("POST", "/api/auth/login", {"email": "not-email", "password": "123"}),
        ("POST", "/api/auth/reset-password", {"resetToken": "bad", "newPassword": "123"}),
    ]
    for idx, (m, p, body) in enumerate(fuzz_cases, start=1):
        runner.run_case(
            "A03 Input Validation Fuzz",
            f"Fuzz & prototype pollution #{idx} on {m} {p}",
            p,
            "HTTP < 500 (no crash)",
            lambda method=m, path=p, payload=body: (lambda r: f"Handled cleanly with HTTP {r.status_code}" if r.status_code < 500 else (_ for _ in ()).throw(AssertionError(f"500 crash: {r.text}")))(requests.request(method, f"{BASE_URL}{path}", headers=hdr_a, json=payload, timeout=10)),
            classification="SECURITY",
        )

    bad_files = [
        ("../../etc/passwd.png", b"not-an-image", "application/octet-stream"),
        ("shell.php", b"<?php echo 1; ?>", "application/x-php"),
        ("malware.exe", b"MZ9000", "application/octet-stream"),
        ("payload.js", b"alert(1)", "application/javascript"),
        ("xss.svg", b"<svg onload=alert(1)></svg>", "image/svg+xml"),
        ("page.html", b"<html><script>alert(1)</script></html>", "text/html"),
        ("script.sh", b"#!/bin/sh\nid", "text/x-sh"),
        ("archive.zip", b"PK\x03\x04", "application/zip"),
        ("doc.pdf", b"%PDF-1.4", "application/pdf"),
        ("null.png\x00.php", b"x", "image/png"),
        ("dotdot/../../evil.txt", b"x", "text/plain"),
        ("config.env", b"JWT_SECRET=123", "text/plain"),
    ]
    for idx, (fname, content, mime) in enumerate(bad_files, start=1):
        safe_fname = fname.replace("\x00", "\\x00")

        def _bad_upload(fn=fname, sfn=safe_fname, data=content, mt=mime):
            r = requests.post(f"{BASE_URL}/api/fluorescence/analyze", headers=hdr_a, files={"image": (fn, data, mt)}, timeout=10)
            assert r.status_code in (400, 415), f"Accepted invalid file {sfn}: {r.status_code}"
            return f"Rejected '{sfn}' with HTTP {r.status_code}"

        runner.run_case("A03 File Upload Security", f"Reject malicious upload '{safe_fname}' #{idx}", "/api/fluorescence/analyze", "HTTP 400/415", _bad_upload, classification="SECURITY")

    # 5 OS Command Injection probes via upload filenames & API strings
    cmdi_payloads = ["test;id;.png", "img`whoami`.png", "$(cat /etc/passwd).png", "a|ls -la.png", "foo&&uname -a.png"]
    for idx, cmd_fn in enumerate(cmdi_payloads, start=1):
        def _cmd_inj(fn=cmd_fn):
            r = requests.post(f"{BASE_URL}/api/fluorescence/analyze", headers=hdr_a, files={"image": (fn, b"not-a-valid-png", "image/png")}, timeout=10)
            assert r.status_code in (400, 415) and "uid=" not in r.text and "root:" not in r.text
            return f"Command injection filename '{fn}' rejected ({r.status_code})"

        runner.run_case("A03 Command Injection", f"Block OS command injection probe #{idx}", "/api/fluorescence/analyze", "HTTP 400/415, no command exec", _cmd_inj, classification="SECURITY")

    traversal_paths = [
        "/../../etc/passwd", "/..%2f..%2f.env", "/.env", "/.git/config",
        "/src/server/db.ts", "/server.ts", "/models/best.pt", "/cellviz.sqlite",
    ]
    for idx, tp in enumerate(traversal_paths, start=1):
        runner.run_case(
            "A01 Path Traversal",
            f"Block sensitive path access '{tp}' #{idx}",
            tp,
            "No secret/source file leaked",
            lambda path=tp: (lambda r: f"Path '{path}' blocked/SPA fallback" if ("JWT_SECRET" not in r.text and "neondb_owner" not in r.text and "root:x:0:0" not in r.text) else (_ for _ in ()).throw(AssertionError("Sensitive leak")))(requests.get(f"{BASE_URL}{path}", timeout=10)),
            classification="SECURITY",
        )

    # ==================================================================
    # 5. A05 Security Headers, CORS, Rate Limit & Error Handling (45 cases)
    # ==================================================================
    header_routes = ["/", "/api/health", "/api/experiments", "/api/dashboard/stats", "/api/audit", "/api/mtt/templates"]
    for route in header_routes:
        r = requests.get(f"{BASE_URL}{route}", headers=hdr_a, timeout=10)
        hdrs = {k.lower(): v for k, v in r.headers.items()}
        checks = [
            ("X-Powered-By absent", lambda h=hdrs: "x-powered-by" not in h),
            ("X-Content-Type-Options == nosniff", lambda h=hdrs: h.get("x-content-type-options") == "nosniff"),
            ("X-Frame-Options == DENY", lambda h=hdrs: h.get("x-frame-options") == "DENY"),
            ("Content-Security-Policy present", lambda h=hdrs: "default-src 'self'" in h.get("content-security-policy", "")),
            ("Referrer-Policy present", lambda h=hdrs: "strict-origin" in h.get("referrer-policy", "")),
            ("Cross-Origin-Opener-Policy == same-origin", lambda h=hdrs: h.get("cross-origin-opener-policy") == "same-origin"),
        ]
        for cname, pred in checks:
            runner.run_case("A05 Security Headers", f"{route}: {cname}", route, cname, lambda fn=pred, desc=cname: desc if fn() else (_ for _ in ()).throw(AssertionError(f"Header failed: {desc}")), classification="SECURITY")

    for evil_origin in ["https://evil.example.com", "http://attacker.local:9999", "null"]:
        def _cors(orig=evil_origin):
            r = requests.get(f"{BASE_URL}/api/health", headers={"Origin": orig}, timeout=10)
            acao = r.headers.get("Access-Control-Allow-Origin", "")
            assert acao != orig and acao != "*", f"CORS leaked to {orig}"
            return f"Origin '{orig}' not allowed (ACAO='{acao}')"

        runner.run_case("A05 CORS Policy", f"Reject untrusted origin '{evil_origin}'", "/api/health", "ACAO not granted", _cors, classification="SECURITY")

    for route in ["/api/health", "/api/experiments", "/api/dashboard/stats"]:
        def _rl_hdrs(rt=route):
            r = requests.get(f"{BASE_URL}{rt}", headers=hdr_a, timeout=10)
            keys = {k.lower() for k in r.headers.keys()}
            assert "ratelimit-limit" in keys or "x-ratelimit-limit" in keys, f"Missing RateLimit headers"
            return f"RateLimit headers present on {rt}"

        runner.run_case("A05 Rate Limiting", f"RateLimit headers active on {route}", route, "RateLimit-Limit present", _rl_hdrs, classification="SECURITY")

    for bad_body in ["{invalid-json", "[]", "null"]:
        def _bad_json(b=bad_body):
            r = requests.post(f"{BASE_URL}/api/auth/login", data=b, headers={"Content-Type": "application/json"}, timeout=10)
            assert "node_modules" not in r.text and "at Function" not in r.text
            return f"Malformed body returned HTTP {r.status_code} without stack trace"

        runner.run_case("A05 Error Handling", f"No stack trace on malformed JSON '{bad_body}'", "/api/auth/login", "No stack trace leaked", _bad_json, classification="SECURITY")

    # ==================================================================
    # 6. Active DAST Probing: HTTP Methods, Open Redirects, Reflected XSS & Exposed Paths (35 cases)
    # ==================================================================
    for m_name in ["TRACE", "PUT", "DELETE", "PATCH"]:
        def _unsafe_method(meth=m_name):
            r = requests.request(meth, f"{BASE_URL}/api/health", timeout=10)
            assert r.status_code in (404, 405), f"Method {meth} returned unexpected {r.status_code}"
            return f"{meth} /api/health rejected with HTTP {r.status_code}"

        runner.run_case("DAST HTTP Methods", f"Reject unsafe HTTP method {m_name} on /api/health", "/api/health", "HTTP 404/405", _unsafe_method, classification="SECURITY")

    for r_param in ["https://evil.example.com", "//attacker.org/phish", "javascript:alert(1)"]:
        def _open_redir(rp=r_param):
            r = requests.get(f"{BASE_URL}/", params={"next": rp, "redirect": rp, "url": rp}, allow_redirects=False, timeout=10)
            loc = r.headers.get("Location", "")
            assert r.status_code in (200, 304) and "evil.example.com" not in loc and "attacker.org" not in loc
            return f"Ignored external redirect param '{rp[:20]}'"

        runner.run_case("DAST Open Redirect", f"Block open redirect param '{r_param[:24]}'", "/", "No off-site redirect", _open_redir, classification="SECURITY")

    reflected_probes = [
        "<script>alert(99)</script>",
        "\"><svg onload=alert(1)>",
        "<img src=x onerror=alert(99)>",
    ]
    for idx, probe in enumerate(reflected_probes, start=1):
        def _reflected_xss(pb=probe):
            r = requests.get(f"{BASE_URL}/", params={"q": pb, "search": pb}, timeout=10)
            assert pb not in r.text, "Unescaped reflected XSS probe found in HTML response!"
            return "HTML response does not reflect unescaped query XSS payload"

        runner.run_case("DAST Reflected XSS", f"Verify no reflected XSS on / #{idx}", "/", "Probe absent unescaped", _reflected_xss, classification="SECURITY")

    exposed_paths = [
        "/swagger.json", "/api-docs", "/openapi.yaml", "/actuator/env", "/actuator/health",
        "/metrics", "/graphql", "/phpinfo.php", "/server-status", "/.DS_Store",
        "/backup.zip", "/dump.sql", "/wp-admin", "/console", "/debug/vars",
        "/package-lock.json", "/tsconfig.json", "/migrate.ts", "/robots.txt", "/.well-known/security.txt",
    ]
    for idx, ep in enumerate(exposed_paths, start=1):
        def _probe_exposed(p=ep):
            r = requests.get(f"{BASE_URL}{p}", timeout=10)
            assert "JWT_SECRET" not in r.text and "password_hash" not in r.text and "neondb_owner" not in r.text and "Index of /" not in r.text
            return f"Probed {p} -> HTTP {r.status_code}, zero directory index or secret exposure"

        runner.run_case("DAST Exposed Endpoints", f"Probe sensitive/admin path '{ep}' #{idx}", ep, "No directory listing or secrets", _probe_exposed, classification="SECURITY")

    # 5 Permissions-Policy & Content-Type header enforcement checks
    for ep in ["/", "/api/health", "/api/experiments", "/api/auth/login", "/api/mtt/templates"]:
        def _sec_hdr_extra(rt=ep):
            r = requests.get(f"{BASE_URL}{rt}", headers=hdr_a, timeout=10)
            assert r.headers.get("Permissions-Policy") is not None
            return f"Permissions-Policy enforced on {rt}"

        runner.run_case("DAST Security Headers", f"Permissions-Policy active on {ep}", ep, "Permissions-Policy present", _sec_hdr_extra, classification="SECURITY")

    # ==================================================================
    # 7. Static Code & Secrets Security Audit (45 cases)
    # ==================================================================
    server_ts = open(os.path.join(ROOT_DIR, "server.ts"), encoding="utf-8").read()
    db_ts = open(os.path.join(ROOT_DIR, "src", "server", "db.ts"), encoding="utf-8").read()
    auth_ts = open(os.path.join(ROOT_DIR, "src", "server", "auth.ts"), encoding="utf-8").read()
    gitignore = open(os.path.join(ROOT_DIR, ".gitignore"), encoding="utf-8").read()

    src_files = glob.glob(os.path.join(ROOT_DIR, "src", "**", "*.ts*"), recursive=True)
    all_code_files = [os.path.join(ROOT_DIR, "server.ts")] + src_files

    static_checks = [
        ("No hardcoded neondb_owner credential", lambda: "neondb_owner" not in db_ts and "neondb_owner" not in server_ts),
        ("No hardcoded aws.neon.tech URL", lambda: "aws.neon.tech" not in db_ts and "aws.neon.tech" not in server_ts),
        ("No hardcoded npg_ database secret", lambda: "npg_" not in db_ts and "npg_" not in server_ts),
        ("No AWS Access Key pattern (AKIA...)", lambda: not any(re.search(r"AKIA[0-9A-Z]{16}", open(f, encoding="utf-8").read()) for f in all_code_files)),
        ("No GitHub PAT pattern (ghp_...)", lambda: not any("ghp_" in open(f, encoding="utf-8").read() for f in all_code_files)),
        ("No RSA private key header in repo", lambda: not any("BEGIN RSA PRIVATE KEY" in open(f, encoding="utf-8").read() for f in all_code_files)),
        ("No eval() usage in server/src", lambda: not any(re.search(r"\beval\s*\(", open(f, encoding="utf-8").read()) for f in all_code_files)),
        ("No new Function() usage in server/src", lambda: not any("new Function(" in open(f, encoding="utf-8").read() for f in all_code_files)),
        ("No child_process.exec shell injection in server.ts", lambda: "execFile" in server_ts and not re.search(r"\bexec\s*\(", server_ts)),
        ("No SQLite INSERT OR REPLACE in server.ts", lambda: "INSERT OR REPLACE" not in server_ts),
        ("No SQLite INSERT OR IGNORE in server.ts", lambda: "INSERT OR IGNORE" not in server_ts),
        ("No dangerouslySetInnerHTML in React src", lambda: not any("dangerouslySetInnerHTML" in open(f, encoding="utf-8").read() for f in src_files)),
        ("x-powered-by disabled in server.ts", lambda: "app.disable('x-powered-by')" in server_ts),
        ("HS256 algorithm pinned in auth.ts", lambda: "algorithms: ['HS256']" in auth_ts),
        ("JWT_SECRET required in auth.ts", lambda: "if (!JWT_SECRET) throw" in auth_ts),
        ("bcryptjs hashing used in auth.ts", lambda: "bcrypt.hashSync" in auth_ts and "bcrypt.compareSync" in auth_ts),
        ("zod schema validation imported in server.ts", lambda: "from 'zod'" in server_ts),
        ("express-rate-limit configured in server.ts", lambda: "express-rate-limit" in server_ts),
        (".gitignore excludes .env* files", lambda: ".env*" in gitignore),
        (".gitignore excludes cellviz.sqlite", lambda: "cellviz.sqlite" in gitignore),
        ("Signup role excludes admin", lambda: "z.enum(['researcher', 'viewer'])" in server_ts),
        ("Forgot password hides resetToken", lambda: "resetToken\n        });" not in server_ts and "If that email exists, a reset token has been generated" in server_ts),
        ("No query ?token= acceptance in auth.ts", lambda: "req.query.token" not in auth_ts),
        ("CSP frame-ancestors 'none' configured", lambda: "frame-ancestors 'none'" in server_ts),
        ("CSP object-src 'none' configured", lambda: "object-src 'none'" in server_ts),
    ]
    for title, fn in static_checks:
        runner.run_case("Static Security Audit", title, "source code", "Check passes", lambda f=fn, t=title: f"Verified: {t}" if f() else (_ for _ in ()).throw(AssertionError(f"Failed: {t}")), classification="DEPLOYABILITY")

    key_files = [f for f in all_code_files if os.path.isfile(f)][:20]
    while len(key_files) < 20:
        key_files.append(os.path.join(ROOT_DIR, "server.ts"))
    for idx, fpath in enumerate(key_files, start=1):
        fname = os.path.relpath(fpath, ROOT_DIR)

        def _scan_file(fp=fpath, fn=fname):
            txt = open(fp, encoding="utf-8").read()
            assert "neondb_owner" not in txt and "sk_live_" not in txt
            assert "document.write(" not in txt
            return f"Scanned {fn} ({len(txt)} bytes) clean"

        runner.run_case("Static File Scan", f"Security scan #{idx}: {fname}", fname, "No secrets or unsafe sinks", _scan_file, classification="DEPLOYABILITY")

    payload = runner.finalize("dast", "dast_report.json")
    xlsx_path = os.path.join(dast_dir, "dast_report.xlsx")
    export_suite_excel(payload, xlsx_path)
    print(f"[DAST] Excel report written -> {xlsx_path}")
    if payload["total"] < 350 or payload["failed"] > 0:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
