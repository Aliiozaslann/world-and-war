package dto;

import dto.WarriorAnalysisResponse.Engine;
import dto.WarriorAnalysisResponse.RelatedNews;
import dto.WarriorAnalysisResponse.Section;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * Savaşçı panelinin dört modda ortak yanıtı. Tablo, kart ve künye değerleri her zaman veritabanından gelir;
 * dil modeli yalnızca {@code sections} metinlerini ve {@code answer} alanını yazabilir.
 */
public record WarriorChatResponse(
        WarriorChatRequest.Mode mode,
        String title,
        Engine engine,
        List<Fact> facts,
        Comparison comparison,
        List<Section> sections,
        List<Card> cards,
        String question,
        String answer,
        List<RelatedNews> relatedNews,
        Instant generatedAt) {

    public record Fact(String label, String value) {}

    public record Comparison(Side country1, Side country2, List<Row> rows) {}

    public record Side(String id, String name, String flagCode, int rank) {}

    /** {@code leader}: 1 ya da 2 önde olan ülke, 0 eşitlik. */
    public record Row(String label, long value1, long value2, String unit, int leader) {}

    /** {@code tone}: rose, amber, sky, emerald ya da slate. */
    public record Card(String title, String body, String label, String badge, String tone,
                       LocalDate date, String source, String sourceUrl) {}
}
