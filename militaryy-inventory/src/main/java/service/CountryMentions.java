package service;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;

/** Serbest Türkçe metinde geçen ülkeleri iki harfli ISO kodlarıyla bulur ("Türkiye'nin", "ABD ile", "güney kore"). */
final class CountryMentions {

    private static final Locale TURKISH = Locale.forLanguageTag("tr-TR");

    // Resmî Türkçe adın dışında yaygın kullanılan adlar
    private static final Map<String, List<String>> ALIASES = Map.of(
            "us", List.of("ABD", "Amerika", "USA"),
            "gb", List.of("İngiltere", "Britanya"),
            "ae", List.of("BAE"),
            "tr", List.of("TSK"),
            "cd", List.of("Kongo", "Demokratik Kongo"),
            "ps", List.of("Filistin", "Gazze"),
            "ci", List.of("Fildişi Sahili"),
            "cz", List.of("Çek Cumhuriyeti"),
            "tw", List.of("Tayvan"),
            "cy", List.of("Kıbrıs Rum Kesimi"));

    private static final String SHORT_NAME_SUFFIX = "(i|u|in|un|nin|nun|a|e|da|de|ta|te|dan|den|tan|ten|la|le|li|lu)?";

    private record Name(String code, List<String> words) {}

    /** Uzun adlar önce denenir: "Güney Afrika", "Afrika" ile başlayan bir ada yenik düşmesin. */
    private static final List<Name> NAMES = Arrays.stream(Locale.getISOCountries())
            .map(code -> code.toLowerCase(Locale.ROOT))
            .flatMap(code -> Stream.concat(Stream.of(displayName(code)), ALIASES.getOrDefault(code, List.of()).stream())
                    .map(name -> new Name(code, RelatedNewsFinder.words(name))))
            .sorted(Comparator.comparingInt((Name name) -> name.words().size()).reversed())
            .toList();

    private CountryMentions() {}

    /** Metindeki sırayla, yinelenmeden. */
    static List<String> find(String text) {
        List<String> words = RelatedNewsFinder.words(text);
        Set<String> codes = new LinkedHashSet<>();
        for (int i = 0; i < words.size(); i++) {
            for (Name name : NAMES) {
                if (startsAt(words, i, name.words())) {
                    codes.add(name.code());
                    i += name.words().size() - 1;
                    break;
                }
            }
        }
        return new ArrayList<>(codes);
    }

    static String label(String code) {
        return switch (code) {
            case "us" -> "ABD";
            case "ps" -> "Filistin";
            case "cd" -> "Kongo DC";
            default -> displayName(code);
        };
    }

    private static String displayName(String code) {
        return new Locale("", code).getDisplayCountry(TURKISH).replaceAll("\\s*\\(.*\\)", "");
    }

    private static boolean startsAt(List<String> words, int index, List<String> name) {
        int last = name.size() - 1;
        if (last < 0 || index + last >= words.size()) return false;
        for (int i = 0; i < last; i++) {
            if (!words.get(index + i).equals(name.get(i))) return false;
        }
        String word = words.get(index + last);
        String token = name.get(last);
        // Kısa adlarda ("Fas", "Çin") yalnızca bilinen ekler kabul edilir; "fason" Fas sayılmasın
        return token.length() >= 5 ? word.startsWith(token) : word.matches(token + SHORT_NAME_SUFFIX);
    }
}
