package service;

import dto.WarriorAnalysisResponse.Section;
import dto.WarriorChatResponse.Card;
import dto.WarriorChatResponse.Comparison;

import java.util.List;

/** Yerleşik motorun karşılaştırma, haber ve silah alımı modlarındaki çıktısı; dil modeline de kayıt olarak verilir. */
record WarriorBrief(String title, List<Section> sections, Comparison comparison, List<Card> cards, String answer) {

    /** Dil modelinden beklenen biçim: bölümlerin yeni metinleri (aynı sırada) ve varsa sorunun yanıtı. */
    record Prose(List<String> sections, String answer) {

        boolean isComplete(int expectedSections, boolean answerExpected) {
            return sections != null && sections.size() == expectedSections
                    && sections.stream().allMatch(text -> text != null && !text.isBlank())
                    && (!answerExpected || (answer != null && !answer.isBlank()));
        }
    }
}
