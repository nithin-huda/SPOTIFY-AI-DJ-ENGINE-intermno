package com.spotifydj.controller;

import com.spotifydj.model.DjModels.OptimizeQueueRequest;
import com.spotifydj.model.DjModels.OptimizeQueueResponse;
import com.spotifydj.model.DjModels.SmartQueueRequest;
import com.spotifydj.model.DjModels.SmartQueueResponse;
import com.spotifydj.model.DjModels.Track;
import com.spotifydj.model.DjModels.TransitionAnalysis;
import com.spotifydj.service.SmartQueueService;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/java")
public class DjQueueController {
    private final SmartQueueService smartQueueService;

    public DjQueueController(SmartQueueService smartQueueService) {
        this.smartQueueService = smartQueueService;
    }

    public record TransitionPairRequest(Track fromTrack, Track toTrack) {}

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of(
                "status", "ok",
                "service", "java-spring-boot-smart-queue",
                "runtime", "Java " + System.getProperty("java.version")
        );
    }

    @PostMapping("/queue/generate")
    public SmartQueueResponse generateSmartQueue(@Valid @RequestBody SmartQueueRequest request) {
        return smartQueueService.generateSmartQueue(request);
    }

    @PostMapping("/queue/optimize")
    public OptimizeQueueResponse optimizeQueue(@Valid @RequestBody OptimizeQueueRequest request) {
        return smartQueueService.optimizeQueue(
                request.currentTrack(),
                request.queue(),
                request.energyArc()
        );
    }

    @PostMapping("/transitions/analyze")
    public TransitionAnalysis analyzeTransition(@RequestBody TransitionPairRequest request) {
        return smartQueueService.analyzeTransition(request.fromTrack(), request.toTrack());
    }
}
