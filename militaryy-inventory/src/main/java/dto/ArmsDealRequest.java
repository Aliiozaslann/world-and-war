package dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import model.ArmsDealStatus;

import java.time.LocalDate;

public record ArmsDealRequest(
        @NotBlank @Size(max = 150) String buyerCountry,
        @NotBlank @Size(max = 150) String sellerCountry,
        @NotBlank @Size(max = 200) String systemName,
        @Size(max = 100) String category,
        @PositiveOrZero Integer quantity,
        @PositiveOrZero Long estimatedValueUsd,
        @NotNull ArmsDealStatus status,
        LocalDate dealDate,
        @Size(max = 5000) String notes) {
}
