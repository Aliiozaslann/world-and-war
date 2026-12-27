package service;

import dto.WeaponSpecRequest;
import exception.ApiException;
import model.WeaponSpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import repository.WeaponSpecRepository;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.UUID;

@Service
public class WeaponSpecService {

    private final WeaponSpecRepository repository;
    private final Path uploadDirectory;

    public WeaponSpecService(WeaponSpecRepository repository,
                             @Value("${app.upload-dir:uploads/models}") String uploadDirectory) {
        this.repository = repository;
        this.uploadDirectory = Paths.get(uploadDirectory).toAbsolutePath().normalize();
    }

    @Transactional(readOnly = true)
    public List<WeaponSpec> findAll() {
        return repository.findAll();
    }

    @Transactional
    public WeaponSpec save(WeaponSpecRequest request) {
        String modelName = normalizeName(request.getModelName());
        WeaponSpec spec = repository.findById(modelName).orElseGet(WeaponSpec::new);
        spec.setModelName(modelName);
        spec.setModel3dUrl(request.getModel3dUrl());
        spec.setImageUrl(request.getImageUrl());
        spec.setCategory(request.getCategory());
        spec.setOrigin(request.getOrigin());
        spec.setSpeed(request.getSpeed());
        spec.setRange(request.getRange());
        spec.setArmament(request.getArmament());
        spec.setDescription(request.getDescription());
        return repository.save(spec);
    }

    @Transactional
    public boolean delete(String modelName) {
        String normalized = normalizeName(modelName);
        if (!repository.existsById(normalized)) {
            return false;
        }
        repository.deleteById(normalized);
        return true;
    }

    public String uploadModel(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Dosya boş");
        }
        String original = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().toLowerCase();
        boolean glb = original.endsWith(".glb");
        boolean gltf = original.endsWith(".gltf");
        if (!glb && !gltf) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Sadece .glb veya .gltf 3D model dosyaları yüklenebilir");
        }
        try {
            if (!hasValidSignature(file, glb)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "3D model içeriği dosya uzantısıyla eşleşmiyor");
            }
            Files.createDirectories(uploadDirectory);
            String filename = UUID.randomUUID() + (glb ? ".glb" : ".gltf");
            Path target = uploadDirectory.resolve(filename).normalize();
            if (!target.getParent().equals(uploadDirectory)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Geçersiz dosya yolu");
            }
            Files.copy(file.getInputStream(), target);
            return "/uploads/models/" + filename;
        } catch (IOException ex) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "3D model yüklenemedi");
        }
    }

    private boolean hasValidSignature(MultipartFile file, boolean glb) throws IOException {
        try (InputStream input = file.getInputStream()) {
            byte[] header = input.readNBytes(4);
            if (glb) {
                return header.length == 4 && header[0] == 'g' && header[1] == 'l' && header[2] == 'T' && header[3] == 'F';
            }
            String content = new String(file.getBytes(), StandardCharsets.UTF_8).trim();
            return content.startsWith("{") && content.length() <= 20_000_000;
        }
    }

    private String normalizeName(String modelName) {
        if (modelName == null || modelName.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Model adı zorunludur");
        }
        return modelName.trim();
    }
}
