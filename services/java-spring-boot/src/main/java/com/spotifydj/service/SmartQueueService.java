package com.spotifydj.service;

import com.spotifydj.model.DjModels.CandidateScoreBreakdown;
import com.spotifydj.model.DjModels.OptimizeQueueResponse;
import com.spotifydj.model.DjModels.SmartQueueRequest;
import com.spotifydj.model.DjModels.SmartQueueResponse;
import com.spotifydj.model.DjModels.Track;
import com.spotifydj.model.DjModels.TransitionAnalysis;
import com.spotifydj.model.DjModels.UserPreferences;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;

/**
 * Primary Java business-logic engine for Smart Queue scoring, Camelot harmonic matching,
 * BPM lock calculation, repetition dampening, and greedy harmonic transition sequencing.
 */
@Service
public class SmartQueueService {

    public int camelotWheelDistance(int a, int b) {
        int diff = Math.abs(a - b);
        return Math.min(diff, 12 - diff);
    }

    public record HarmonicMatch(int score, String relation) {}

    public HarmonicMatch camelotCompatibility(String fromKey, String toKey) {
        int[] parsedFrom = parseCamelot(fromKey);
        int[] parsedTo = parseCamelot(toKey);
        int dist = camelotWheelDistance(parsedFrom[0], parsedTo[0]);
        boolean sameLetter = parsedFrom[1] == parsedTo[1];

        if (parsedFrom[0] == parsedTo[0] && sameLetter) {
            return new HarmonicMatch(100, "Exact Key Match");
        }
        if (parsedFrom[0] == parsedTo[0]) {
            return new HarmonicMatch(92, "Relative Major/Minor");
        }
        if (dist == 1 && sameLetter) {
            return new HarmonicMatch(94, "Adjacent Harmonic Step");
        }
        if (dist == 1) {
            return new HarmonicMatch(82, "Diagonal Energy Shift");
        }
        if (dist == 2 && sameLetter) {
            return new HarmonicMatch(74, "Energy Boost (+2)");
        }
        if (dist == 7 && sameLetter) {
            return new HarmonicMatch(66, "Modal Lift");
        }
        return new HarmonicMatch(Math.max(28, 62 - dist * 7), "Key Clash — Filter Mix");
    }

    public record BpmMatch(int score, double delta) {}

    public BpmMatch bpmCompatibility(double fromBpm, double toBpm) {
        double direct = Math.abs(toBpm - fromBpm);
        double half = Math.abs(toBpm - fromBpm / 2.0);
        double dbl = Math.abs(toBpm - fromBpm * 2.0);
        double effective = Math.min(direct, Math.min(half, dbl));

        int score;
        if (effective <= 1.5) {
            score = 100;
        } else if (effective <= 4.0) {
            score = (int) Math.round(95.0 - (effective - 1.5) * 3.0);
        } else if (effective <= 8.0) {
            score = (int) Math.round(87.0 - (effective - 4.0) * 4.5);
        } else if (effective <= 15.0) {
            score = (int) Math.round(69.0 - (effective - 8.0) * 3.5);
        } else {
            score = (int) Math.max(22, Math.round(44.0 - (effective - 15.0) * 1.2));
        }

        double roundedDelta = Math.round((toBpm - fromBpm) * 10.0) / 10.0;
        return new BpmMatch(score, roundedDelta);
    }

    public TransitionAnalysis analyzeTransition(Track fromTrack, Track toTrack) {
        HarmonicMatch harmonic = camelotCompatibility(fromTrack.camelotKey(), toTrack.camelotKey());
        BpmMatch bpm = bpmCompatibility(fromTrack.bpm(), toTrack.bpm());
        double energyDelta = Math.round((toTrack.energy() - fromTrack.energy()) * 100.0) / 100.0;
        double energyFlow = Math.max(40.0, 100.0 - Math.abs(energyDelta) * 115.0);
        int overall = (int) Math.round(harmonic.score() * 0.45 + bpm.score() * 0.35 + energyFlow * 0.20);

        double absBpm = Math.abs(bpm.delta());
        String technique;
        int crossfadeSec;
        String cueNote;

        if (absBpm > 12.0) {
            technique = "Echo Out";
            crossfadeSec = 4;
            cueNote = String.format("Use 1/2-beat echo tail to bridge %.0f BPM jump cleanly.", absBpm);
        } else if (harmonic.score() >= 90 && absBpm <= 4.0) {
            technique = "Harmonic Blend";
            crossfadeSec = 12;
            cueNote = String.format("16-bar melodic blend on %s -> %s.", fromTrack.camelotKey(), toTrack.camelotKey());
        } else if (energyDelta >= 0.14) {
            technique = "Energy Lift";
            crossfadeSec = 8;
            cueNote = "High-pass outgoing lows and drop incoming kick on bar 1.";
        } else if (harmonic.score() < 70) {
            technique = "Filter Sweep";
            crossfadeSec = 6;
            cueNote = "Low-pass outgoing mids to soften harmonic tension across transition.";
        } else {
            technique = "EQ Bass Swap";
            crossfadeSec = 8;
            cueNote = "Clean bass swap at the 8-bar percussion break.";
        }

        return new TransitionAnalysis(
                fromTrack.id(),
                toTrack.id(),
                overall,
                harmonic.score(),
                bpm.score(),
                bpm.delta(),
                harmonic.relation(),
                energyDelta,
                crossfadeSec,
                technique,
                cueNote
        );
    }

    public CandidateScoreBreakdown scoreCandidate(
            Track candidate,
            Track anchor,
            UserPreferences prefs,
            Set<String> recentIds,
            Set<String> favoriteIds,
            List<Track> alreadyQueued
    ) {
        HarmonicMatch harmonic = camelotCompatibility(anchor.camelotKey(), candidate.camelotKey());
        BpmMatch bpm = bpmCompatibility(anchor.bpm(), candidate.bpm());
        double energyDiff = Math.abs(candidate.energy() - anchor.energy());
        int energyScore = (int) Math.max(30, Math.round(100.0 - energyDiff * 130.0));

        int prefScore = 72;
        if (prefs != null) {
            if (prefs.preferredGenres() != null && prefs.preferredGenres().contains(candidate.genre())) {
                prefScore += 14;
            }
            if (candidate.bpm() >= prefs.minBpm() && candidate.bpm() <= prefs.maxBpm()) {
                prefScore += 8;
            }
            if (Math.abs(candidate.energy() - prefs.preferredEnergy()) <= 0.18) {
                prefScore += 6;
            }
        }
        if (favoriteIds != null && favoriteIds.contains(candidate.id())) {
            prefScore += 8;
        }
        prefScore = Math.min(100, prefScore);

        boolean sameArtist = alreadyQueued.stream().anyMatch(t -> t.artist().equalsIgnoreCase(candidate.artist()));
        long sameGenreCount = alreadyQueued.stream().filter(t -> t.genre().equalsIgnoreCase(candidate.genre())).count();
        double diversityWeight = prefs != null ? prefs.diversityLevel() : 0.6;
        int diversityBonus = sameArtist ? -10 : (sameGenreCount == 0 ? (int) Math.round(diversityWeight * 10.0) : 2);
        int repetitionPenalty = (recentIds != null && recentIds.contains(candidate.id())) ? 22 : 0;

        double weighted = bpm.score() * 0.28
                + harmonic.score() * 0.28
                + energyScore * 0.18
                + prefScore * 0.26
                + diversityBonus
                - repetitionPenalty;

        int total = (int) Math.max(10, Math.min(99, Math.round(weighted)));
        return new CandidateScoreBreakdown(
                candidate.id(),
                total,
                bpm.score(),
                harmonic.score(),
                energyScore,
                prefScore,
                diversityBonus,
                repetitionPenalty
        );
    }

    public SmartQueueResponse generateSmartQueue(SmartQueueRequest request) {
        Set<String> used = new HashSet<>();
        used.add(request.currentTrack().id());

        Set<String> recent = request.recentTrackIds() != null ? new HashSet<>(request.recentTrackIds()) : Set.of();
        Set<String> favs = request.favoriteIds() != null ? new HashSet<>(request.favoriteIds()) : Set.of();

        List<Track> selected = new ArrayList<>();
        Map<String, CandidateScoreBreakdown> breakdowns = new LinkedHashMap<>();
        List<TransitionAnalysis> transitions = new ArrayList<>();

        Track anchor = request.currentTrack();
        int targetLen = Math.max(1, Math.min(request.length(), Math.max(1, request.catalog().size() - 1)));

        for (int i = 0; i < targetLen; i++) {
            Track bestTrack = null;
            CandidateScoreBreakdown bestScore = null;

            for (Track candidate : request.catalog()) {
                if (used.contains(candidate.id())) {
                    continue;
                }
                CandidateScoreBreakdown score = scoreCandidate(candidate, anchor, request.preferences(), recent, favs, selected);
                if (bestScore == null || score.totalScore() > bestScore.totalScore()) {
                    bestScore = score;
                    bestTrack = candidate;
                }
            }

            if (bestTrack == null) {
                break;
            }
            selected.add(bestTrack);
            used.add(bestTrack.id());
            breakdowns.put(bestTrack.id(), bestScore);
            transitions.add(analyzeTransition(anchor, bestTrack));
            anchor = bestTrack;
        }

        return new SmartQueueResponse(selected, breakdowns, transitions, "java-spring-boot");
    }

    public OptimizeQueueResponse optimizeQueue(Track currentTrack, List<Track> inputQueue, String arc) {
        String normalizedArc = (arc == null || arc.isBlank()) ? "build" : arc;
        double avgBefore = averageTransitionScore(currentTrack, inputQueue);

        List<Track> remaining = new ArrayList<>(inputQueue);
        List<Track> ordered = new ArrayList<>();
        Track anchor = currentTrack;

        while (!remaining.isEmpty()) {
            int bestIdx = 0;
            double bestScore = Double.NEGATIVE_INFINITY;
            int step = ordered.size();
            int total = inputQueue.size();

            for (int i = 0; i < remaining.size(); i++) {
                Track candidate = remaining.get(i);
                TransitionAnalysis analysis = analyzeTransition(anchor, candidate);
                double arcBonus = computeArcBonus(normalizedArc, candidate.energy(), anchor.energy(), step, total);
                double composite = analysis.overallScore() + arcBonus;
                if (composite > bestScore) {
                    bestScore = composite;
                    bestIdx = i;
                }
            }

            Track chosen = remaining.remove(bestIdx);
            ordered.add(chosen);
            anchor = chosen;
        }

        double avgAfter = averageTransitionScore(currentTrack, ordered);
        return new OptimizeQueueResponse(ordered, avgBefore, avgAfter, normalizedArc, "java-spring-boot");
    }

    private double computeArcBonus(String arc, double candidateEnergy, double anchorEnergy, int step, int total) {
        double progress = total <= 1 ? 1.0 : (double) step / (total - 1);
        return switch (arc) {
            case "build" -> (candidateEnergy >= anchorEnergy - 0.04 ? 6.0 : -4.0) + candidateEnergy * progress * 6.0;
            case "peak" -> candidateEnergy * 10.0;
            case "cooldown" -> (candidateEnergy <= anchorEnergy + 0.04 ? 6.0 : -4.0) + (1.0 - candidateEnergy) * progress * 6.0;
            default -> Math.max(0.0, 6.0 - Math.abs(candidateEnergy - anchorEnergy) * 20.0);
        };
    }

    private double averageTransitionScore(Track current, List<Track> queue) {
        if (queue.isEmpty()) {
            return 100.0;
        }
        double sum = 0.0;
        Track prev = current;
        for (Track track : queue) {
            sum += analyzeTransition(prev, track).overallScore();
            prev = track;
        }
        return Math.round((sum / queue.size()) * 10.0) / 10.0;
    }

    private int[] parseCamelot(String rawKey) {
        String key = (rawKey == null || rawKey.isBlank()) ? "8A" : rawKey.trim().toUpperCase();
        char letter = key.charAt(key.length() - 1);
        int letterCode = (letter == 'B') ? 1 : 0;
        int num;
        try {
            num = Integer.parseInt(key.substring(0, key.length() - 1));
        } catch (NumberFormatException ex) {
            num = 8;
        }
        num = ((num - 1) % 12 + 12) % 12 + 1;
        return new int[]{num, letterCode};
    }
}
