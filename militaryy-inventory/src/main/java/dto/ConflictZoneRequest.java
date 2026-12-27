package dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import model.ConflictStatus;

import java.time.LocalDateTime;

public record ConflictZoneRequest(
        @NotBlank @Size(max = 200) String name,
        @NotBlank @Size(max = 100) String region,
        @NotBlank @Size(max = 500) String parties,
        @NotNull ConflictStatus status,
        @Size(max = 5000) String frontlineSummary,
        LocalDateTime lastUpdated,
        @Size(max = 2000) String casualtyEstimateNote,
        @Size(max = 3000) String startInfo,
        @Size(max = 3000) String rootCauses,
        @Size(max = 3000) String outlook,
        @DecimalMin("-90") @DecimalMax("90") Double latitude,
        @DecimalMin("-180") @DecimalMax("180") Double longitude) {
}
