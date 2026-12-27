package dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Savaşçı paneli isteği. Hangi alanların okunacağını {@code mode} belirler; diğerleri boş bırakılabilir. */
public record WarriorChatRequest(
        @NotNull(message = "Analiz modu seçilmelidir") Mode mode,
        Long conflictId,
        @Size(max = 64, message = "Ülke kimliği en fazla 64 karakter olabilir") String country1Id,
        @Size(max = 64, message = "Ülke kimliği en fazla 64 karakter olabilir") String country2Id,
        @Size(max = 500, message = "Soru en fazla 500 karakter olabilir") String userQuestion) {

    public enum Mode { COMPARE, NEWS_BRIEF, ARMS_BRIEF, CONFLICT }
}
