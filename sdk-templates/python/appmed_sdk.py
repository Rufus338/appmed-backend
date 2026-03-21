from dataclasses import dataclass
from typing import Any, Dict, Optional
import requests


@dataclass
class AppMedClient:
    api_key: str
    base_url: str = "https://api.appmed.example.com/api"

    def _headers(self) -> Dict[str, str]:
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

    def _request(self, method: str, path: str, payload: Optional[Dict[str, Any]] = None) -> Any:
        response = requests.request(
            method=method,
            url=f"{self.base_url}{path}",
            json=payload,
            headers=self._headers(),
            timeout=15,
        )
        response.raise_for_status()
        return response.json()

    def create_patient(self, payload: Dict[str, Any]) -> Any:
        return self._request("POST", "/patients", payload)
