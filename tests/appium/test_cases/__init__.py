# Baseline Appium Mobile Test Cases Catalog
from typing import List, Dict

APPIUM_CATEGORIES: List[Dict[str, str]] = [
    {"area": "Mobile Device Emulation & Appium Session", "classification": "DEPLOYABILITY"},
    {"area": "Mobile Touch Targets & Responsive UI", "classification": "UI_UX"},
    {"area": "Mobile Auth, Validation & Signup", "classification": "VALIDATION"},
    {"area": "Mobile Navigation & Multi-Device Matrix", "classification": "UI_UX"},
    {"area": "Mobile Experiment Creation & Form Controls", "classification": "FUNCTIONAL"},
    {"area": "Mobile Search, Filter & Workspace", "classification": "E2E"},
    {"area": "Mobile Reports Hub & Shared Routes", "classification": "INTEGRATION"},
    {"area": "Mobile Touch Gestures (W3C Swipe/Tap)", "classification": "UI_UX"},
    {"area": "Mobile Offline & Network Recovery", "classification": "NEGATIVE"},
    {"area": "Mobile Orientation & Session Persistence", "classification": "REGRESSION"},
]
