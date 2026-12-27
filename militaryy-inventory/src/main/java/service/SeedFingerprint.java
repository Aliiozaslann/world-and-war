package service;

import model.Country;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.TreeMap;

/**
 * Bir ülke kaydının içerik özeti. Veritabanındaki kaydın yüklendiği günden beri elle değiştirilip
 * değiştirilmediğini anlamak için kullanılır; anahtar sırası (jsonb sırayı korumaz) sonucu etkilemez.
 */
final class SeedFingerprint {

    private SeedFingerprint() {}

    static String of(Country country) {
        StringBuilder text = new StringBuilder()
                .append(country.getRank()).append('|').append(country.getName()).append('|')
                .append(country.getFlagCode()).append('|').append(country.getActivePersonnel());
        InventoryTimelineService.systemsOf(country).forEach((category, models) -> {
            text.append('\n').append(category);
            new TreeMap<>(models).forEach((name, count) -> text.append('|').append(name).append('=').append(count));
        });
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(text.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
