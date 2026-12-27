package dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import model.NewsCategory;
import model.SeverityLevel;

import java.time.LocalDateTime;

public record NewsItemRequest(
        @NotBlank @Size(max = 300) String title,
        @Size(max = 2000) String summary,
        @Size(max = 20000) String content,
        @NotNull NewsCategory category,
        @Size(max = 16) @Pattern(regexp = "[A-Za-z-]*", message = "Ülke kodu yalnızca harf içerebilir") String countryCode,
        @Size(max = 64) @Pattern(regexp = "[A-Za-z0-9-]*", message = "Ülke ID yalnızca harf, rakam ve tire içerebilir") String relatedCountryId,
        @Size(max = 200) String sourceName,
        @Size(max = 2048) @Pattern(regexp = "(?i)(https?://\\S+)?", message = "Kaynak linki http:// veya https:// ile başlamalıdır") String sourceUrl,
        LocalDateTime publishedAt,
        @NotNull SeverityLevel severityLevel,
        @JsonProperty("isActive") Boolean isActive) {
}
