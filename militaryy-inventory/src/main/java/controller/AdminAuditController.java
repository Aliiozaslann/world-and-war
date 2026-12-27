package controller;

import dto.AuditEventResponse;
import exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import security.AdminAuthService;
import service.AuditService;

import java.util.List;

@RestController
@RequestMapping("/api/admin/audit")
public class AdminAuditController {

    private final AdminAuthService adminAuthService;
    private final AuditService auditService;

    public AdminAuditController(AdminAuthService adminAuthService, AuditService auditService) {
        this.adminAuthService = adminAuthService;
        this.auditService = auditService;
    }

    @GetMapping
    public List<AuditEventResponse> getRecentEvents(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @RequestParam(defaultValue = "50") int limit) {
        if (!adminAuthService.isAuthorized(adminKey)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Yetkisiz erişim");
        }
        return auditService.recent(limit);
    }
}
