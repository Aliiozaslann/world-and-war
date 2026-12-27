package service;

import java.text.Normalizer;
import java.util.Locale;

/** Türkçe karakter ve büyük/küçük harf duyarsız arama ("israil" → "İsrail"). */
final class SearchText {

    private SearchText() {}

    static String fold(String value) {
        if (value == null) return "";
        String decomposed = Normalizer.normalize(value.trim(), Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return decomposed.toLowerCase(Locale.ROOT).replace('ı', 'i');
    }

    /** Boş sorgu her şeyle eşleşir. */
    static boolean anyContains(String query, String... fields) {
        String needle = fold(query);
        if (needle.isEmpty()) return true;
        for (String field : fields) {
            if (fold(field).contains(needle)) return true;
        }
        return false;
    }

    /** Boş sorgu her şeyle eşleşir. */
    static boolean anyEquals(String query, String... fields) {
        String needle = fold(query);
        if (needle.isEmpty()) return true;
        for (String field : fields) {
            if (fold(field).equals(needle)) return true;
        }
        return false;
    }

    static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
