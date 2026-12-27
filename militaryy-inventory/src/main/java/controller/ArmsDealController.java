package controller;

import dto.ArmsDealRequest;
import dto.CountryArmsDeals;
import exception.ApiException;
import model.ArmsDeal;
import model.ArmsDealStatus;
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
import service.ArmsDealService;

import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/arms-deals")
public class ArmsDealController {

    private final ArmsDealService armsDealService;
    private final AdminAuthService adminAuthService;
    private final AuditService auditService;

    public ArmsDealController(ArmsDealService armsDealService, AdminAuthService adminAuthService, AuditService auditService) {
        this.armsDealService = armsDealService;
        this.adminAuthService = adminAuthService;
        this.auditService = auditService;
    }

    @GetMapping
    public List<ArmsDeal> search(
            @RequestParam(required = false) ArmsDealStatus status,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String country,
            @RequestParam(required = false) String buyer,
            @RequestParam(required = false) String seller,
            @RequestParam(required = false) String q) {
        return armsDealService.search(status, category, country, buyer, seller, q);
    }

    /** Ülke sayfasındaki "Silah Alımları" bölümü: alım/ihracat özeti ve kayıtlar. */
    @GetMapping("/summary")
    public CountryArmsDeals summary(@RequestParam(required = false) String country,
                                    @RequestParam(required = false, defaultValue = "2026") int year) {
        return armsDealService.forCountry(country, year);
    }

    @GetMapping("/{id}")
    public ArmsDeal getById(@PathVariable Long id) {
        return armsDealService.get(id);
    }

    @PostMapping
    public ResponseEntity<ArmsDeal> create(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @Valid @RequestBody ArmsDealRequest request) {
        requireAdmin(adminKey);
        ArmsDeal saved = armsDealService.create(request);
        auditService.record("ARMS_DEAL_CREATE", String.valueOf(saved.getId()), "SUCCESS");
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PutMapping("/{id}")
    public ArmsDeal update(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @PathVariable Long id,
            @Valid @RequestBody ArmsDealRequest request) {
        requireAdmin(adminKey);
        ArmsDeal updated = armsDealService.update(id, request);
        auditService.record("ARMS_DEAL_UPDATE", String.valueOf(id), "SUCCESS");
        return updated;
    }

    @DeleteMapping("/{id}")
    public Map<String, Long> delete(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @PathVariable Long id) {
        requireAdmin(adminKey);
        armsDealService.delete(id);
        auditService.record("ARMS_DEAL_DELETE", String.valueOf(id), "SUCCESS");
        return Map.of("deleted", id);
    }

    private void requireAdmin(String adminKey) {
        if (!adminAuthService.isAuthorized(adminKey)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Yetkisiz erişim");
        }
    }
}
