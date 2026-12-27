package dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record AskWarriorRequest(
        @NotNull(message = "Analiz için bir çatışma seçilmelidir") Long conflictId,
        @Size(max = 500, message = "Soru en fazla 500 karakter olabilir") String userQuestion) {
}
