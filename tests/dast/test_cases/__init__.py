# Baseline DAST Security Test Cases Catalog
from typing import List, Dict

DAST_CATEGORIES: List[Dict[str, str]] = [
    {"area": "OWASP ZAP Baseline Integration", "classification": "SECURITY"},
    {"area": "A01 Broken Access Control & IDOR", "classification": "SECURITY"},
    {"area": "A02 Cryptographic, JWT & PII Protection", "classification": "SECURITY"},
    {"area": "A03 Injection, Fuzzing & Upload Security", "classification": "SECURITY"},
    {"area": "A05 Headers, CORS & Rate Limiting", "classification": "SECURITY"},
    {"area": "Active DAST HTTP Methods, Redirects & Exposed Paths", "classification": "SECURITY"},
    {"area": "Static Code & Secrets Security Audit", "classification": "DEPLOYABILITY"},
]
