"""
Spotify AI DJ Engine — Python Acoustic Intelligence Core.

Provides pure-Python harmonic (Camelot wheel), tempo (BPM & half/double time),
acoustic feature-vector similarity, transition analysis, and personalized track ranking.
Used directly by FastAPI (app/main.py) and by the Node.js gateway bridge.
"""

from __future__ import annotations

import math
from typing import Any


def parse_camelot(key: str) -> tuple[int, str]:
    key = (key or "8A").strip().upper()
    letter = key[-1] if key and key[-1] in ("A", "B") else "A"
    try:
        num = int(key[:-1])
    except ValueError:
        num = 8
    num = ((num - 1) % 12) + 1
    return num, letter


def camelot_wheel_distance(a: int, b: int) -> int:
    diff = abs(a - b)
    return min(diff, 12 - diff)


def camelot_compatibility(from_key: str, to_key: str) -> tuple[int, str]:
    n1, l1 = parse_camelot(from_key)
    n2, l2 = parse_camelot(to_key)
    dist = camelot_wheel_distance(n1, n2)

    if n1 == n2 and l1 == l2:
        return 100, "Exact Key Match"
    if n1 == n2 and l1 != l2:
        return 92, "Relative Major/Minor"
    if dist == 1 and l1 == l2:
        return 94, "Adjacent Harmonic Step"
    if dist == 1 and l1 != l2:
        return 82, "Diagonal Energy Shift"
    if dist == 2 and l1 == l2:
        return 74, "Energy Boost (+2)"
    if dist == 7 and l1 == l2:
        return 66, "Modal Lift"
    return max(28, 62 - dist * 7), "Key Clash — Filter Mix"


def bpm_compatibility(from_bpm: float, to_bpm: float) -> tuple[int, float]:
    direct_delta = abs(to_bpm - from_bpm)
    half_delta = abs(to_bpm - from_bpm / 2.0)
    double_delta = abs(to_bpm - from_bpm * 2.0)
    effective_delta = min(direct_delta, half_delta, double_delta)

    if effective_delta <= 1.5:
        score = 100
    elif effective_delta <= 4.0:
        score = round(95 - (effective_delta - 1.5) * 3.0)
    elif effective_delta <= 8.0:
        score = round(87 - (effective_delta - 4.0) * 4.5)
    elif effective_delta <= 15.0:
        score = round(69 - (effective_delta - 8.0) * 3.5)
    else:
        score = max(22, round(44 - (effective_delta - 15.0) * 1.2))

    return int(score), round(to_bpm - from_bpm, 1)


def acoustic_feature_similarity(track: dict[str, Any], target: dict[str, Any]) -> int:
    bpm_score, _ = bpm_compatibility(float(target.get("targetBpm", 122)), float(track.get("bpm", 122)))
    d_energy = abs(float(track.get("energy", 0.7)) - float(target.get("energy", 0.75)))
    d_dance = abs(float(track.get("danceability", 0.75)) - float(target.get("danceability", 0.8)))
    d_valence = abs(float(track.get("valence", 0.5)) - float(target.get("valence", 0.5)))
    d_acoustic = abs(float(track.get("acousticness", 0.2)) - float(target.get("acousticness", 0.2)))

    euclidean = math.sqrt(
        (d_energy * 1.3) ** 2
        + (d_dance * 1.1) ** 2
        + (d_valence * 0.85) ** 2
        + (d_acoustic * 0.85) ** 2
    )
    feature_score = max(0.0, min(100.0, (1.0 - euclidean / 1.85) * 100.0))

    genre_filter = target.get("genreFilter", "All")
    genre_bonus = 6 if (genre_filter == "All" or track.get("genre") == genre_filter) else -14

    combined = bpm_score * 0.38 + feature_score * 0.62 + genre_bonus
    return int(max(15, min(99, round(combined))))


def analyze_transition(from_track: dict[str, Any], to_track: dict[str, Any]) -> dict[str, Any]:
    harmonic_score, relation = camelot_compatibility(
        str(from_track.get("camelotKey", "8A")),
        str(to_track.get("camelotKey", "8A")),
    )
    bpm_score, bpm_delta = bpm_compatibility(
        float(from_track.get("bpm", 122)),
        float(to_track.get("bpm", 122)),
    )
    energy_delta = round(float(to_track.get("energy", 0.7)) - float(from_track.get("energy", 0.7)), 2)
    energy_flow = max(40.0, 100.0 - abs(energy_delta) * 115.0)
    overall = int(round(harmonic_score * 0.45 + bpm_score * 0.35 + energy_flow * 0.20))

    abs_bpm = abs(bpm_delta)
    if abs_bpm > 12:
        technique = "Echo Out"
        crossfade_sec = 4
        cue_note = f"Engage 1/2-beat delay tail to bridge {abs_bpm:.0f} BPM tempo jump cleanly."
    elif harmonic_score >= 90 and abs_bpm <= 4:
        technique = "Harmonic Blend"
        crossfade_sec = 12
        cue_note = f"16-bar melodic blend on {from_track.get('camelotKey')} -> {to_track.get('camelotKey')}."
    elif energy_delta >= 0.14:
        technique = "Energy Lift"
        crossfade_sec = 8
        cue_note = "Sweep HPF on outgoing deck and drop incoming kick on bar 1."
    elif harmonic_score < 70:
        technique = "Filter Sweep"
        crossfade_sec = 6
        cue_note = "Low-pass outgoing mids to mask harmonic tension during phrase handoff."
    else:
        technique = "EQ Bass Swap"
        crossfade_sec = 8
        cue_note = "Swap low-end EQ cleanly at the 8-bar percussion break."

    return {
        "fromTrackId": from_track.get("id", ""),
        "toTrackId": to_track.get("id", ""),
        "overallScore": overall,
        "harmonicScore": harmonic_score,
        "bpmScore": bpm_score,
        "bpmDelta": bpm_delta,
        "harmonicRelation": relation,
        "energyDelta": energy_delta,
        "recommendedCrossfadeSec": crossfade_sec,
        "technique": technique,
        "cueNote": cue_note,
        "engine": "python-fastapi",
    }


def rank_python_recommendations(
    catalog: list[dict[str, Any]],
    current_track: dict[str, Any],
    profile: dict[str, Any],
    exclude_ids: set[str] | None = None,
    limit: int = 6,
) -> list[dict[str, Any]]:
    excluded = set(exclude_ids or set())
    excluded.add(str(current_track.get("id", "")))

    scored: list[dict[str, Any]] = []
    for track in catalog:
        tid = str(track.get("id", ""))
        if tid in excluded:
            continue
        transition = analyze_transition(current_track, track)
        similarity = acoustic_feature_similarity(track, profile)
        match_score = int(round(similarity * 0.55 + transition["overallScore"] * 0.45))
        scored.append(
            {
                "trackId": tid,
                "title": track.get("title", ""),
                "artist": track.get("artist", ""),
                "matchScore": match_score,
                "harmonicCompatibility": transition["harmonicScore"],
                "bpmDelta": transition["bpmDelta"],
                "technique": transition["technique"],
                "harmonicRelation": transition["harmonicRelation"],
                "engine": "python-fastapi",
            }
        )

    scored.sort(key=lambda item: (-item["matchScore"], abs(item["bpmDelta"])))
    return scored[: max(1, min(limit, 20))]
