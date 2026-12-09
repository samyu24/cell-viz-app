import json
import os
from typing import Any, Dict, List


def load_zap_report(json_path: str) -> Dict[str, Any]:
    if not os.path.isfile(json_path):
        raise FileNotFoundError(f"OWASP ZAP report missing at {json_path}")
    with open(json_path, "r", encoding="utf-8") as f:
        return json.load(f)


def extract_zap_alerts(report: Dict[str, Any]) -> List[Dict[str, Any]]:
    alerts: List[Dict[str, Any]] = []
    for site in report.get("site", []) or []:
        for alert in site.get("alerts", []) or []:
            alerts.append(alert)
    return alerts
