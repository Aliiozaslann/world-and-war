package service;

import model.Country;

import java.util.Map;

/**
 * Yerli savunma sanayii oranı (%). Değerler index.html içindeki DOMESTIC_DEFENSE_INDEX tablosuyla aynıdır;
 * iki kopyanın ayrışmadığını WarriorChatApiTest denetler.
 */
final class DomesticDefenseIndex {

    static final Map<String, Integer> RATIOS = Map.ofEntries(
            Map.entry("usa", 98), Map.entry("russia", 94), Map.entry("china", 92), Map.entry("france", 88), Map.entry("uk", 84),
            Map.entry("germany", 82), Map.entry("turkey", 80), Map.entry("israel", 82), Map.entry("south-korea", 78), Map.entry("italy", 76),
            Map.entry("japan", 74), Map.entry("india", 68), Map.entry("sweden", 75), Map.entry("spain", 66), Map.entry("brazil", 62),
            Map.entry("iran", 70), Map.entry("pakistan", 58), Map.entry("north-korea", 72), Map.entry("ukraine", 54), Map.entry("poland", 48),
            Map.entry("egypt", 42), Map.entry("australia", 45), Map.entry("canada", 46), Map.entry("netherlands", 44), Map.entry("norway", 48),
            Map.entry("czechia", 52), Map.entry("serbia", 50), Map.entry("greece", 28), Map.entry("armenia", 18), Map.entry("azerbaijan", 34),
            Map.entry("georgia", 22), Map.entry("saudi-arabia", 24), Map.entry("uae", 32), Map.entry("qatar", 18), Map.entry("iraq", 15),
            Map.entry("syria", 16), Map.entry("jordan", 22), Map.entry("bulgaria", 30));

    private DomesticDefenseIndex() {}

    /** Özel kaydı olmayan ülkede sayfadaki gibi global sıralamadan tahmin edilir. */
    static int ratio(Country country) {
        Integer known = RATIOS.get(country.getId());
        return known != null ? known : (int) Math.max(12, Math.min(75, Math.round(62 - country.getRank() * 0.55)));
    }
}
