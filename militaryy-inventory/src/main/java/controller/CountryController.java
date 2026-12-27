package controller;

import dto.CountryRequest;
import dto.CountryResponse;
import exception.ApiException;
import model.Country;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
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
import service.CountryService;
import service.InventoryTimelineService;

import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/countries")
@Validated
public class CountryController {

    private final CountryService countryService;
    private final AdminAuthService adminAuthService;
    private final AuditService auditService;
    private final InventoryTimelineService inventoryTimelineService;

    public CountryController(CountryService countryService, AdminAuthService adminAuthService, AuditService auditService,
                             InventoryTimelineService inventoryTimelineService) {
        this.countryService = countryService;
        this.adminAuthService = adminAuthService;
        this.auditService = auditService;
        this.inventoryTimelineService = inventoryTimelineService;
    }

    @GetMapping
    public List<CountryResponse> getAllCountries(@RequestParam(required = false) Integer year) {
        if (year != null) {
            return inventoryTimelineService.forYear(countryService.getAllCountries(), year);
        }
        return countryService.getAllCountries().stream().map(CountryResponse::from).toList();
    }

    @GetMapping("/{id}")
    public ResponseEntity<CountryResponse> getCountryById(
            @PathVariable String id, @RequestParam(required = false) Integer year) {
        if (year != null) {
            // Sıralama tüm ülkelere bağlı olduğundan tek ülke için de liste hesaplanır
            return inventoryTimelineService.forYear(countryService.getAllCountries(), year).stream()
                    .filter(country -> country.id().equalsIgnoreCase(id.trim()))
                    .findFirst().map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());
        }
        return countryService.getCountryById(id)
                .map(country -> ResponseEntity.ok(CountryResponse.from(country)))
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/admin/verify")
    public ResponseEntity<Map<String, Boolean>> verifyAdmin(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey) {
        if (!adminAuthService.isAuthorized(adminKey)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Geçersiz yönetici anahtarı");
        }
        return ResponseEntity.ok(Map.of("authenticated", true));
    }

    @PostMapping
    public ResponseEntity<CountryResponse> createCountry(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @Valid @RequestBody CountryRequest request) {
        requireAdmin(adminKey);
        Country saved = countryService.createCountry(toCountry(request, request.getId()));
        auditService.record("COUNTRY_CREATE", saved.getId(), "SUCCESS");
        return ResponseEntity.status(HttpStatus.CREATED).body(CountryResponse.from(saved));
    }

    @PutMapping("/{id}")
    public ResponseEntity<CountryResponse> updateCountry(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @PathVariable String id,
            @Valid @RequestBody CountryRequest request) {
        requireAdmin(adminKey);
        Country updated = countryService.updateCountry(id, toCountry(request, id));
        auditService.record("COUNTRY_UPDATE", updated.getId(), "SUCCESS");
        return ResponseEntity.ok(CountryResponse.from(updated));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> deleteCountry(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @PathVariable String id) {
        requireAdmin(adminKey);
        if (!countryService.deleteCountry(id)) {
            return ResponseEntity.notFound().build();
        }
        String normalizedId = id.trim().toLowerCase();
        auditService.record("COUNTRY_DELETE", normalizedId, "SUCCESS");
        return ResponseEntity.ok(Map.of("deleted", normalizedId));
    }

    private void requireAdmin(String adminKey) {
        if (!adminAuthService.isAuthorized(adminKey)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Yetkisiz erişim");
        }
    }

    private Country toCountry(CountryRequest request, String id) {
        Country country = new Country();
        country.setId(id);
        country.setRank(request.getRank());
        country.setName(request.getName());
        country.setFlagCode(request.getFlagCode());
        country.setActivePersonnel(request.getActivePersonnel());
        country.setLandForces(request.getLandForces());
        country.setAirForces(request.getAirForces());
        country.setNavalForces(request.getNavalForces());
        country.setAirDefense(request.getAirDefense());
        return country;
    }
}
