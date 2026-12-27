package dto;

import model.ConflictStatus;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;

/** Savaşçı'ya Sor yanıtı. {@code answer} yalnızca kullanıcı ek soru sorduğunda doludur. */
public record WarriorAnalysisResponse(
        Long conflictId,
        String conflictName,
        ConflictStatus status,
        Engine engine,
        List<Section> sections,
        String question,
        String answer,
        List<RelatedNews> relatedNews,
        Instant generatedAt) {

    public enum Engine { OPENAI, GEMINI, BUILT_IN }

    public record Section(String title, String body) {}

    public record RelatedNews(Long id, String title, LocalDateTime publishedAt, String sourceName, String sourceUrl) {}
}
