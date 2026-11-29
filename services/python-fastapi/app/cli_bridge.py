"""
Stdlib JSON stdin/stdout bridge for running the Python acoustic intelligence engine
directly from the Node.js/Express gateway when the FastAPI HTTP container is not running.
"""

from __future__ import annotations

import json
import sys

from acoustic_engine import (
    acoustic_feature_similarity,
    analyze_transition,
    rank_python_recommendations,
)


def main() -> None:
    raw = sys.stdin.read()
    payload = json.loads(raw or "{}")
    action = payload.get("action", "transition")

    if action == "transition":
        result = analyze_transition(payload["fromTrack"], payload["toTrack"])
    elif action == "similarity":
        score = acoustic_feature_similarity(payload["track"], payload["profile"])
        result = {"trackId": payload["track"].get("id", ""), "similarityScore": score, "engine": "python-local-bridge"}
    elif action == "recommendations":
        ranked = rank_python_recommendations(
            catalog=payload.get("catalog", []),
            current_track=payload["currentTrack"],
            profile=payload.get("profile", {}),
            exclude_ids=set(payload.get("excludeIds", [])),
            limit=int(payload.get("limit", 6)),
        )
        result = {"recommendations": ranked, "engine": "python-local-bridge"}
    else:
        raise ValueError(f"Unsupported action: {action}")

    sys.stdout.write(json.dumps(result))


if __name__ == "__main__":
    main()
