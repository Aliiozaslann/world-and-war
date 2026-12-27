package dto;

import java.time.Instant;

public record AuditEventResponse(
        Instant timestamp,
        String action,
        String resourceId,
        String outcome,
        String requestId) {
}
