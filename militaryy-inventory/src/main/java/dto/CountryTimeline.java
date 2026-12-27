package dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;
import java.util.Map;

/** Seçilen yılın hesaplanmış özeti. Değişim alanları bir önceki yıla göredir; 2010'da karşılaştırılacak yıl olmadığından boştur. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record CountryTimeline(
        int year,
        Era era,
        double powerScore,
        Double powerScoreChange,
        int baseRank,
        Integer previousRank,
        Integer rankChange,
        int anchoredSystems,
        int ruleBasedSystems,
        Map<String, Integer> metrics,
        Map<String, Integer> changes,
        Map<String, Map<String, Integer>> systemChanges,
        List<SystemEvent> entered,
        List<SystemEvent> retired) {

    public enum Era { HISTORICAL, CURRENT, PROJECTION }

    /** Envantere ilk kez giren veya tamamen çıkan sistem. */
    public record SystemEvent(String category, String name, int count) {}
}
