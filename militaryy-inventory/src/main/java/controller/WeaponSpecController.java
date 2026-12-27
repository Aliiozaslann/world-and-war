package controller;

import dto.WeaponSpecRequest;
import dto.WeaponSpecResponse;
import exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import security.AdminAuthService;
import service.AuditService;
import service.WeaponSpecService;

import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/weapons")
@Validated
public class WeaponSpecController {

    private final WeaponSpecService weaponSpecService;
    private final AdminAuthService adminAuthService;
    private final AuditService auditService;

    public WeaponSpecController(WeaponSpecService weaponSpecService, AdminAuthService adminAuthService, AuditService auditService) {
        this.weaponSpecService = weaponSpecService;
        this.adminAuthService = adminAuthService;
        this.auditService = auditService;
    }

    @GetMapping
    public List<WeaponSpecResponse> getAllSpecs() {
        return weaponSpecService.findAll().stream().map(WeaponSpecResponse::from).toList();
    }

    @PostMapping
    public ResponseEntity<WeaponSpecResponse> saveOrUpdateSpec(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @Valid @RequestBody WeaponSpecRequest request) {
        requireAdmin(adminKey);
        var saved = weaponSpecService.save(request);
        auditService.record("WEAPON_SAVE", saved.getModelName(), "SUCCESS");
        return ResponseEntity.ok(WeaponSpecResponse.from(saved));
    }

    @DeleteMapping
    public ResponseEntity<Map<String, String>> deleteSpec(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @RequestParam String modelName) {
        requireAdmin(adminKey);
        if (!weaponSpecService.delete(modelName)) {
            return ResponseEntity.notFound().build();
        }
        String normalizedName = modelName.trim();
        auditService.record("WEAPON_DELETE", normalizedName, "SUCCESS");
        return ResponseEntity.ok(Map.of("deleted", normalizedName));
    }

    @PostMapping("/upload-model")
    public ResponseEntity<Map<String, String>> uploadWeaponModel(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @RequestParam("file") MultipartFile file) {
        requireAdmin(adminKey);
        String modelUrl = weaponSpecService.uploadModel(file);
        auditService.record("MODEL_UPLOAD", modelUrl, "SUCCESS");
        return ResponseEntity.ok(Map.of("model3dUrl", modelUrl));
    }

    private void requireAdmin(String adminKey) {
        if (!adminAuthService.isAuthorized(adminKey)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Yetkisiz erişim");
        }
    }
}
