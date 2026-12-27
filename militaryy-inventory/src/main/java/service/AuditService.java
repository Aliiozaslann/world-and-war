package service;

import dto.AuditEventResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

@Service
public class AuditService {
    private static final Logger log = LoggerFactory.getLogger(AuditService.class);
    private static final int MAX_RECENT_EVENTS = 200;

    private final Deque<AuditEventResponse> recentEvents = new ArrayDeque<>();

    public void record(String action, String resourceId, String outcome) {
        AuditEventResponse event = new AuditEventResponse(
                Instant.now(),
                safe(action),
                safe(resourceId),
                safe(outcome),
                safe(MDC.get("requestId")));
        synchronized (recentEvents) {
            recentEvents.addFirst(event);
            while (recentEvents.size() > MAX_RECENT_EVENTS) {
                recentEvents.removeLast();
            }
        }
        log.info("audit action={} resourceId={} outcome={} requestId={}",
                event.action(), event.resourceId(), event.outcome(), event.requestId());
    }

    public List<AuditEventResponse> recent(int limit) {
        int safeLimit = Math.max(1, Math.min(limit, MAX_RECENT_EVENTS));
        synchronized (recentEvents) {
            return new ArrayList<>(recentEvents).subList(0, Math.min(safeLimit, recentEvents.size()));
        }
    }

    private String safe(String value) {
        return value == null || value.isBlank() ? "-" : value;
    }
}
