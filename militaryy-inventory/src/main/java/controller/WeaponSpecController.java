package controller;

import model.WeaponSpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import repository.WeaponSpecRepository;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/weapons")
@CrossOrigin(origins = "*")
public class WeaponSpecController {

    private final WeaponSpecRepository weaponSpecRepository;

    @Value("${app.admin.secret:waw2026admin}")
    private String adminSecret;

    public WeaponSpecController(WeaponSpecRepository weaponSpecRepository) {
        this.weaponSpecRepository = weaponSpecRepository;
    }

    private boolean isAuthorized(String token) {
        return token != null && token.equals(adminSecret);
    }

    @GetMapping
    public List<WeaponSpec> getAllSpecs() {
        return weaponSpecRepository.findAll();
    }

    @PostMapping
    public ResponseEntity<?> saveOrUpdateSpec(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @RequestBody WeaponSpec spec) {
        if (!isAuthorized(adminKey)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Yetkisiz erişim"));
        }
        if (spec.getModelName() == null || spec.getModelName().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Model adı zorunludur"));
        }
        spec.setModelName(spec.getModelName().trim());
        return ResponseEntity.ok(weaponSpecRepository.save(spec));
    }

    @DeleteMapping
    public ResponseEntity<?> deleteSpec(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @RequestParam String modelName) {
        if (!isAuthorized(adminKey)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Yetkisiz erişim"));
        }
        if (weaponSpecRepository.existsById(modelName)) {
            weaponSpecRepository.deleteById(modelName);
            return ResponseEntity.ok(Map.of("deleted", modelName));
        }
        return ResponseEntity.notFound().build();
    }

    // Bilgisayardan Doğrudan 3D Model (.glb / .gltf) Yükleme
    @PostMapping("/upload-model")
    public ResponseEntity<?> uploadWeaponModel(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @RequestParam("file") MultipartFile file) {
        if (!isAuthorized(adminKey)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Yetkisiz erişim"));
        }
        if (file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Dosya boş"));
        }

        String original = file.getOriginalFilename() != null ? file.getOriginalFilename().toLowerCase() : "";
        if (!original.endsWith(".glb") && !original.endsWith(".gltf")) {
            return ResponseEntity.badRequest().body(Map.of("error", "Sadece .glb veya .gltf 3D model dosyaları yüklenebilir"));
        }

        try {
            Path uploadDir = Paths.get("uploads", "models");
            Files.createDirectories(uploadDir);

            String ext = original.endsWith(".gltf") ? ".gltf" : ".glb";
            String filename = UUID.randomUUID() + ext;

            Path target = uploadDir.resolve(filename);
            Files.copy(file.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);

            return ResponseEntity.ok(Map.of("model3dUrl", "/uploads/models/" + filename));
        } catch (IOException e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", "3D model yüklenemedi"));
        }
    }
}