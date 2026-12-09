# Baseline Selenium Test Cases Catalog
from typing import List, Dict

SELENIUM_CATEGORIES: List[Dict[str, str]] = [
    {"area": "Login Branding & Controls", "classification": "UI_UX"},
    {"area": "Auth Validation & Form Constraints", "classification": "VALIDATION"},
    {"area": "Signup & Mode Toggle Flows", "classification": "FUNCTIONAL"},
    {"area": "Dashboard KPI & Navigation", "classification": "FUNCTIONAL"},
    {"area": "New Experiment Modal & Boundary Inputs", "classification": "VALIDATION"},
    {"area": "Experiments Log Search & Filtering", "classification": "FUNCTIONAL"},
    {"area": "Experiment Workspace & MTT/Plate UI", "classification": "E2E"},
    {"area": "Reports Hub & Shared Report Routes", "classification": "INTEGRATION"},
    {"area": "Settings, Audit & Session Persistence", "classification": "REGRESSION"},
    {"area": "Browser History, Multi-Tab & Responsive Viewports", "classification": "UI_UX"},
    {"area": "Deployability & Asset Audits", "classification": "DEPLOYABILITY"},
]
