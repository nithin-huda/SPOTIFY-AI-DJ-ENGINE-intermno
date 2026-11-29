import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))

from acoustic_engine import (  # noqa: E402
    acoustic_feature_similarity,
    analyze_transition,
    bpm_compatibility,
    camelot_compatibility,
    camelot_wheel_distance,
    rank_python_recommendations,
)


class AcousticEngineTests(unittest.TestCase):
    def test_camelot_wheel_wraps_across_12_and_1(self) -> None:
        self.assertEqual(camelot_wheel_distance(12, 1), 1)
        self.assertEqual(camelot_wheel_distance(1, 12), 1)
        self.assertEqual(camelot_wheel_distance(8, 2), 6)

    def test_camelot_compatibility_tiers(self) -> None:
        score_exact, label_exact = camelot_compatibility("8A", "8A")
        self.assertEqual(score_exact, 100)
        self.assertEqual(label_exact, "Exact Key Match")

        score_adj, _ = camelot_compatibility("12A", "1A")
        self.assertEqual(score_adj, 94)

        score_rel, _ = camelot_compatibility("8A", "8B")
        self.assertEqual(score_rel, 92)

    def test_bpm_compatibility_handles_locked_and_double_time(self) -> None:
        locked_score, delta = bpm_compatibility(122, 123)
        self.assertEqual(locked_score, 100)
        self.assertEqual(delta, 1.0)

        double_score, _ = bpm_compatibility(64, 128)
        self.assertEqual(double_score, 100)

    def test_transition_technique_selection(self) -> None:
        t1 = {"id": "trk-01", "bpm": 122, "camelotKey": "8A", "energy": 0.72}
        t2 = {"id": "trk-07", "bpm": 123, "camelotKey": "8A", "energy": 0.76}
        t3 = {"id": "trk-06", "bpm": 96, "camelotKey": "3A", "energy": 0.42}

        blend = analyze_transition(t1, t2)
        self.assertEqual(blend["technique"], "Harmonic Blend")
        self.assertGreaterEqual(blend["overallScore"], 90)

        jump = analyze_transition(t1, t3)
        self.assertEqual(jump["technique"], "Echo Out")

    def test_rank_python_recommendations_excludes_current_and_sorts_desc(self) -> None:
        catalog = [
            {"id": "trk-01", "title": "A", "artist": "X", "genre": "Melodic House", "bpm": 122, "camelotKey": "8A", "energy": 0.72, "danceability": 0.81, "valence": 0.44, "acousticness": 0.18},
            {"id": "trk-07", "title": "B", "artist": "Y", "genre": "Melodic House", "bpm": 123, "camelotKey": "8A", "energy": 0.76, "danceability": 0.84, "valence": 0.50, "acousticness": 0.16},
            {"id": "trk-06", "title": "C", "artist": "Z", "genre": "Velvet Downtempo", "bpm": 96, "camelotKey": "3A", "energy": 0.42, "danceability": 0.61, "valence": 0.55, "acousticness": 0.62},
        ]
        profile = {"targetBpm": 123, "energy": 0.75, "danceability": 0.82, "valence": 0.48, "acousticness": 0.18, "genreFilter": "All"}

        ranked = rank_python_recommendations(catalog, catalog[0], profile, limit=2)
        self.assertEqual(len(ranked), 2)
        self.assertEqual(ranked[0]["trackId"], "trk-07")
        self.assertGreater(ranked[0]["matchScore"], ranked[1]["matchScore"])

        sim = acoustic_feature_similarity(catalog[1], profile)
        self.assertGreaterEqual(sim, 90)


if __name__ == "__main__":
    unittest.main()
