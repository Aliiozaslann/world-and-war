package controller;

import model.Country;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import service.CountryService;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/countries")
@CrossOrigin(origins = "*")
public class CountryController {

    private final CountryService countryService;

    @Value("${app.admin.secret:waw2026admin}")
    private String adminSecret;

    public CountryController(CountryService countryService) {
        this.countryService = countryService;
    }

    private boolean isAuthorized(String token) {
        return token != null && token.equals(adminSecret);
    }

    @GetMapping
    public List<Country> getAllCountries() {
        return countryService.getAllCountries();
    }

    @GetMapping("/{id}")
    public ResponseEntity<Country> getCountryById(@PathVariable String id) {
        return countryService.getCountryById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    // Admin Giriş Doğrulama
    @PostMapping("/admin/verify")
    public ResponseEntity<?> verifyAdmin(@RequestHeader(value = "X-Admin-Key", required = false) String adminKey) {
        if (isAuthorized(adminKey)) {
            return ResponseEntity.ok(Map.of("authenticated", true));
        }
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Geçersiz yönetici anahtarı"));
    }

    // Yeni Ülke Ekle
    @PostMapping
    public ResponseEntity<?> createCountry(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @RequestBody Country country) {
        if (!isAuthorized(adminKey)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Yetkisiz erişim"));
        }
        if (country.getId() == null || country.getId().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Ülke ID alanı zorunludur"));
        }
        Country saved = countryService.saveOrUpdateCountry(country);
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    // Mevcut Ülkeyi Güncelle
    @PutMapping("/{id}")
    public ResponseEntity<?> updateCountry(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @PathVariable String id,
            @RequestBody Country country) {
        if (!isAuthorized(adminKey)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Yetkisiz erişim"));
        }
        country.setId(id);
        Country updated = countryService.saveOrUpdateCountry(country);
        return ResponseEntity.ok(updated);
    }

    // Ülke Sil
    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteCountry(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @PathVariable String id) {
        if (!isAuthorized(adminKey)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Yetkisiz erişim"));
        }
        if (countryService.deleteCountry(id)) {
            return ResponseEntity.ok(Map.of("deleted", id));
        }
        return ResponseEntity.notFound().build();
    }
}