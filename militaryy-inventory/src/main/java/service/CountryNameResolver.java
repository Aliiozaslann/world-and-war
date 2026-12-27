package service;

import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** "turkey", "Türkiye", "TR", "TUR" gibi yazımların hepsini aynı ISO ülke koduna çevirir. */
final class CountryNameResolver {

    private static final Map<String, String> CODES = new HashMap<>();

    static {
        // Resmî adların dışında kalan yaygın adlar ve bu projedeki ülke kimlikleri
        Map.ofEntries(
                Map.entry("us", "abd usa amerika america united-states"),
                Map.entry("gb", "uk ingiltere britanya england britain great-britain united-kingdom"),
                Map.entry("tr", "turkey turkiye"),
                Map.entry("ae", "bae uae"),
                Map.entry("kr", "south-korea guney-kore korea"),
                Map.entry("kp", "north-korea kuzey-kore"),
                Map.entry("cz", "czechia czech-republic cek-cumhuriyeti"),
                Map.entry("cy", "cyprus kibris-rum-kesimi gkry"),
                Map.entry("cd", "dr-congo kongo demokratik-kongo-cumhuriyeti"),
                Map.entry("ci", "ivory-coast fildisi-sahili"),
                Map.entry("mm", "myanmar burma"),
                Map.entry("nl", "holland"),
                Map.entry("tw", "taiwan tayvan"),
                Map.entry("sy", "syria suriye"),
                Map.entry("ru", "russia rusya")
        ).forEach((code, names) -> Arrays.stream(names.split(" ")).forEach(name -> CODES.put(key(name), code)));

        for (Locale language : new Locale[]{Locale.forLanguageTag("tr"), Locale.ENGLISH}) {
            for (String iso : Locale.getISOCountries()) {
                CODES.putIfAbsent(key(new Locale("", iso).getDisplayCountry(language)), iso.toLowerCase(Locale.ROOT));
            }
        }
        for (String iso : Locale.getISOCountries()) {
            CODES.putIfAbsent(key(iso), iso.toLowerCase(Locale.ROOT));
            CODES.putIfAbsent(key(new Locale("", iso).getISO3Country()), iso.toLowerCase(Locale.ROOT));
        }
    }

    private CountryNameResolver() {}

    /** "Fransa / İtalya" → {fr, it}; tanınmayan taraflar (ör. "Airbus (Avrupa)") atlanır. */
    static Set<String> codes(String value) {
        Set<String> found = new LinkedHashSet<>();
        if (value == null) return found;
        for (String part : value.replaceAll("\\([^)]*\\)", " ").split("/")) {
            String code = CODES.get(key(part));
            if (code != null) found.add(code);
        }
        return found;
    }

    /** Boş sorgu her şeyle eşleşir; tanınmayan adlar düz metin olarak karşılaştırılır. */
    static boolean matches(String query, String field) {
        if (query == null || query.isBlank()) return true;
        Set<String> wanted = codes(query);
        if (wanted.isEmpty()) return SearchText.anyEquals(query, field);
        return codes(field).stream().anyMatch(wanted::contains);
    }

    private static String key(String value) {
        return SearchText.fold(value).replaceAll("[^a-z0-9]+", " ").trim();
    }
}
