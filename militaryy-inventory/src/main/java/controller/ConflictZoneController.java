package controller;

import dto.ConflictZoneRequest;
import exception.ApiException;
import model.ConflictStatus;
import model.ConflictZone;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import security.AdminAuthService;
import service.AuditService;
import service.ConflictZoneService;

import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/conflicts")
public class ConflictZoneController {

    private final ConflictZoneService conflictZoneService;
    private final AdminAuthService adminAuthService;
    private final AuditService auditService;

    public ConflictZoneController(ConflictZoneService conflictZoneService, AdminAuthService adminAuthService, AuditService auditService) {
        this.conflictZoneService = conflictZoneService;
        this.adminAuthService = adminAuthService;
        this.auditService = auditService;
    }

    @GetMapping
    public List<ConflictZone> search(
            @RequestParam(required = false) ConflictStatus status,
            @RequestParam(required = false) String region,
            @RequestParam(required = false) String country,
            @RequestParam(required = false) String q) {
        return conflictZoneService.search(status, region, country, q);
    }

    @GetMapping("/{id}")
    public ConflictZone getById(@PathVariable Long id) {
        return conflictZoneService.get(id);
    }

    @PostMapping
    public ResponseEntity<ConflictZone> create(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @Valid @RequestBody ConflictZoneRequest request) {
        requireAdmin(adminKey);
        ConflictZone saved = conflictZoneService.create(request);
        auditService.record("CONFLICT_CREATE", String.valueOf(saved.getId()), "SUCCESS");
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PutMapping("/{id}")
    public ConflictZone update(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @PathVariable Long id,
            @Valid @RequestBody ConflictZoneRequest request) {
        requireAdmin(adminKey);
        ConflictZone updated = conflictZoneService.update(id, request);
        auditService.record("CONFLICT_UPDATE", String.valueOf(id), "SUCCESS");
        return updated;
    }

    @DeleteMapping("/{id}")
    public Map<String, Long> delete(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @PathVariable Long id) {
        requireAdmin(adminKey);
        conflictZoneService.delete(id);
        auditService.record("CONFLICT_DELETE", String.valueOf(id), "SUCCESS");
        return Map.of("deleted", id);
    }

    private void requireAdmin(String adminKey) {
        if (!adminAuthService.isAuthorized(adminKey)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Yetkisiz erişim");
        }
    }
}
