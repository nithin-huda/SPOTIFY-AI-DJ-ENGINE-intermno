package com.spotifydj.model;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.Map;

public final class DjModels {
    private DjModels() {}

    public record Track(
            @NotBlank String id,
            String title,
            String artist,
            String genre,
            @Min(60) @Max(200) double bpm,
            @NotBlank String camelotKey,
            double energy,
            double danceability,
            double valence,
            double acousticness
    ) {}

    public record UserPreferences(
            List<String> preferredGenres,
            double minBpm,
            double maxBpm,
            double preferredEnergy,
            String moodPreference,
            double diversityLevel
    ) {}

    public record CandidateScoreBreakdown(
            String trackId,
            int totalScore,
            int bpmScore,
            int harmonicScore,
            int energyScore,
            int preferenceScore,
            int diversityBonus,
            int repetitionPenalty
    ) {}

    public record TransitionAnalysis(
            String fromTrackId,
            String toTrackId,
            int overallScore,
            int harmonicScore,
            int bpmScore,
            double bpmDelta,
            String harmonicRelation,
            double energyDelta,
            int recommendedCrossfadeSec,
            String technique,
            String cueNote
    ) {}

    public record SmartQueueRequest(
            @NotEmpty List<Track> catalog,
            @NotNull Track currentTrack,
            UserPreferences preferences,
            List<String> recentTrackIds,
            List<String> favoriteIds,
            @Min(1) @Max(20) int length
    ) {}

    public record OptimizeQueueRequest(
            @NotNull Track currentTrack,
            @NotEmpty List<Track> queue,
            String energyArc
    ) {}

    public record SmartQueueResponse(
            List<Track> queue,
            Map<String, CandidateScoreBreakdown> breakdowns,
            List<TransitionAnalysis> transitions,
            String engine
    ) {}

    public record OptimizeQueueResponse(
            List<Track> orderedQueue,
            double avgBefore,
            double avgAfter,
            String energyArc,
            String engine
    ) {}
}
