# Baseline Load & Performance Scenarios Catalog
from typing import List, Dict

LOAD_CATEGORIES: List[Dict[str, str]] = [
    {"area": "Locust Headless Swarm Benchmarks", "classification": "PERFORMANCE"},
    {"area": "Homepage, Health & Public Share Concurrency", "classification": "DEPLOYABILITY"},
    {"area": "Authentication & JWT Verification Load", "classification": "PERFORMANCE"},
    {"area": "Dashboard & Read-Heavy Query Load", "classification": "PERFORMANCE"},
    {"area": "MTT 96-Well & 384-Well Compute Load", "classification": "PERFORMANCE"},
    {"area": "Database CRUD Write Concurrency", "classification": "PERFORMANCE"},
    {"area": "Spike, Ramp-Up & Large Payload Waves", "classification": "PERFORMANCE"},
    {"area": "Sustained Mixed Load & Post-Spike Recovery", "classification": "REGRESSION"},
]
