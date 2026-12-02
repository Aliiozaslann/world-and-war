package config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

@Configuration
public class WebConfig implements WebMvcConfigurer {
    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        try {
            Path uploadDir = Paths.get("uploads").toAbsolutePath().normalize();
            Files.createDirectories(uploadDir.resolve("models"));
            String uploadUri = uploadDir.toUri().toString();
            if (!uploadUri.endsWith("/")) {
                uploadUri += "/";
            }
            registry.addResourceHandler("/uploads/**")
                    .addResourceLocations(uploadUri);
        } catch (Exception e) {
            e.printStackTrace();
        }
    }
}