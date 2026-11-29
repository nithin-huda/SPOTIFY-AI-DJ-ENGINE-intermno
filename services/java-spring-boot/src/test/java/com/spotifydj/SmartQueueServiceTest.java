package com.spotifydj;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.spotifydj.model.DjModels.SmartQueueRequest;
import com.spotifydj.model.DjModels.SmartQueueResponse;
import com.spotifydj.model.DjModels.Track;
import com.spotifydj.model.DjModels.UserPreferences;
import com.spotifydj.service.SmartQueueService;
import java.util.List;
import org.junit.jupiter.api.Test;

class SmartQueueServiceTest {
    private final SmartQueueService service = new SmartQueueService();

    @Test
    void camelotWheelWrapsCleanly() {
        assertEquals(1, service.camelotWheelDistance(12, 1));
        assertEquals(100, service.camelotCompatibility("8A", "8A").score());
        assertEquals(94, service.camelotCompatibility("12A", "1A").score());
    }

    @Test
    void generatesDuplicateFreeSmartQueue() {
        Track t1 = new Track("trk-01", "Glass Atrium", "Kiasmos", "Melodic House", 122, "8A", 0.72, 0.81, 0.44, 0.18);
        Track t2 = new Track("trk-07", "Emerald Courtyard", "Ben Bohmer", "Melodic House", 123, "8A", 0.76, 0.84, 0.50, 0.16);
        Track t3 = new Track("trk-06", "Prism on Walnut", "Bonobo", "Velvet Downtempo", 96, "3A", 0.42, 0.61, 0.55, 0.62);
        UserPreferences prefs = new UserPreferences(List.of("Melodic House"), 118, 128, 0.75, "Late Night", 0.6);

        SmartQueueResponse res = service.generateSmartQueue(
                new SmartQueueRequest(List.of(t1, t2, t3), t1, prefs, List.of(), List.of("trk-07"), 2)
        );

        assertEquals(2, res.queue().size());
        assertEquals("trk-07", res.queue().get(0).id());
        assertTrue(res.transitions().get(0).overallScore() >= 90);
    }
}
