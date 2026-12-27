package config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    @Value("${app.cors.allowed-origins:http://localhost:8085}")
    private String allowedOrigins;

    @Value("${app.upload-dir:uploads/models}")
    private String uploadDirectory;

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins(allowedOrigins.split(","))
                .allowedMethods("GET", "POST", "PUT", "DELETE", "OPTIONS")
                .allowedHeaders("Content-Type", "X-Admin-Key")
                .maxAge(3600);
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        try {
            Path uploadDir = Paths.get(uploadDirectory).toAbsolutePath().normalize();
            Files.createDirectories(uploadDir);
            String uploadUri = uploadDir.toUri().toString();
            if (!uploadUri.endsWith("/")) {
                uploadUri += "/";
            }
            registry.addResourceHandler("/uploads/models/**")
                    .addResourceLocations(uploadUri);
        } catch (Exception ex) {
            throw new IllegalStateException("Model yükleme klasörü hazırlanamadı", ex);
        }
    }
}
