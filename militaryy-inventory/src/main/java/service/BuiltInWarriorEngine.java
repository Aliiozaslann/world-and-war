package service;

import model.ConflictStatus;
import model.ConflictZone;
import model.NewsItem;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * API anahtarı gerektirmeyen, belirlenimci analiz motoru. Yalnızca kayıttaki alanları ve ilgili haberleri birleştirir;
 * veride olmayan rakam ya da olasılık üretmez, eksik bilgiyi açıkça belirtir.
 */
final class BuiltInWarriorEngine {

    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.forLanguageTag("tr-TR"));

    private static final List<String> EQUIPMENT = List.of("tank", "ucak", "ucag", "dron", "gemi", "tanker", "helikopter", "fuze", "hava savunma", "denizalti", "zirhli");
    private static final List<String> CIVILIAN = List.of("sivil", "pazar", "kopru", "santral", "hastane", "okul", "yerinden", "liman", "terminal", "otobus", "multeci", "altyapi", "cocuk", "insani");
    private static final Set<String> QUESTION_NOISE = Set.of(
            "nedir", "neden", "nasil", "hangi", "kadar", "savas", "savasi", "savasin", "savasta", "catisma", "catismada", "catismanin", "olarak", "icin",
            "midir", "mudur", "olur", "olacak", "zaman", "hakkinda", "burada", "nerede", "kimler", "daha", "bana", "anlat", "soyle", "acikla", "sonra", "simdi",
            "rolu", "yapiyor", "oldu", "olan", "ile", "bir", "var", "mi", "mu", "ne", "kim", "kac", "ve", "bu", "su", "ya", "da", "de", "en");

    private BuiltInWarriorEngine() {}

    /** Sırasıyla dört başlığın metinleri. */
    static WarriorText analyze(ConflictZone zone, List<NewsItem> news, String question) {
        return new WarriorText(start(zone, news), causes(zone), losses(zone, news), outlook(zone),
                question == null ? null : answer(zone, news, question));
    }

    private static String start(ConflictZone zone, List<NewsItem> news) {
        if (zone.getStartInfo() != null) {
            return zone.getStartInfo() + "\n\nTaraflar: " + zone.getParties() + ". Bölge: " + zone.getRegion() + ".";
        }
        String oldest = news.stream().filter(item -> item.getPublishedAt() != null)
                .min(Comparator.comparing(NewsItem::getPublishedAt))
                .map(item -> " Merkezdeki en eski ilgili haber " + date(item.getPublishedAt()) + " tarihli: " + item.getTitle() + ".")
                .orElse("");
        return "Bu kayıtta doğrulanmış bir başlangıç tarihi bulunmuyor. " + zone.getName() + ", " + zone.getRegion()
                + " bölgesinde şu taraflar arasında izleniyor: " + zone.getParties() + "." + oldest;
    }

    private static String causes(ConflictZone zone) {
        if (zone.getRootCauses() != null) return zone.getRootCauses();
        return "Kök nedenler bu kayda henüz işlenmemiş. Eldeki veriye göre çatışmanın ekseni " + zone.getParties()
                + " arasındaki güç ve denetim mücadelesi. Ayrıntılı bir neden analizi için doğrulanmış kaynak girilmesi gerekiyor.";
    }

    private static String losses(ConflictZone zone, List<NewsItem> news) {
        List<String> parts = new ArrayList<>();
        parts.add("Personel ve can kaybı: " + orElse(zone.getCasualtyEstimateNote(), "Bu kayıtta doğrulanmış bir toplam yok."));
        String equipment = mentions(news, EQUIPMENT, "");
        parts.add("Ekipman: Bu kayıtta doğrulanmış toplam ekipman kaybı rakamı yok; taraf iddiaları bağımsız teyit olmadan toplama katılmaz."
                + (equipment == null ? "" : " Silah ve araç kullanımına ilişkin son haberler: " + equipment));
        parts.add("Sivil ve altyapı etkisi: " + orElse(mentions(news, CIVILIAN, orElse(equipment, "")),
                "İlgili haberlerde bu başlık için ayrı bir kayıt bulunmuyor."));
        parts.add("Cephede son durum (" + statusName(zone.getStatus()) + ", " + date(zone.getLastUpdated()) + "): "
                + orElse(zone.getFrontlineSummary(), "Cephe özeti henüz girilmemiş."));
        return String.join("\n\n", parts);
    }

    private static String outlook(ConflictZone zone) {
        String scenarios = switch (zone.getStatus()) {
            case ACTIVE -> """
                    • Yıpratma: Taraflardan biri belirgin üstünlük kurmazsa çatışma mevcut hatlarda sürer; belirleyici olan ikmal ve personel kapasitesidir.
                    • Tırmanma: Yeni bir cephe açılması ya da dış aktörün doğrudan katılımı çatışmanın alanını genişletir.
                    • Diplomasi: Esir takası, insani koridor veya yerel ateşkes gibi sınırlı adımlar daha geniş görüşmelerin ön koşulu olabilir.""";
            case ESCALATING -> """
                    • Tırmanma: Karşılıklı saldırıların sıklığı ve menzili artmayı sürdürürse çatışma komşu ülkelere ve ticaret yollarına yayılabilir.
                    • Sınırlı karşılık: Taraflar mesaj verip durursa gerilim yüksek ama denetim altında kalır.
                    • Diplomasi: Arabulucunun kısa sürede devreye girmesi, geri dönüşü zorlaşan adımlar atılmadan önce en etkili çıkış yoludur.""";
            case CEASEFIRE -> """
                    • Ateşkesin korunması: İhlaller sınırlı kalır ve denetim mekanizması çalışırsa kalıcı görüşmelere geçilebilir.
                    • Aşınma: Düşük yoğunluklu ihlaller birikirse taraflar ateşkesi fiilen terk edebilir.
                    • Çöküş: Yüksek kayıplı tek bir olay, çözülmemiş asıl sorunlar nedeniyle çatışmayı hızla yeniden başlatabilir.""";
            case FROZEN -> """
                    • Donmuş durum: Siyasi çözüm olmadan mevcut hatlar korunur; en olası görünüm değişimin yavaş olmasıdır.
                    • Yeniden alevlenme: Askerî dengedeki ani bir değişim ya da garantörün çekilmesi sıcak çatışmayı geri getirebilir.
                    • Diplomasi: Ulaşım, ticaret ve mahkûm değişimi gibi teknik konular güven artırıcı ilk adımlar olabilir.""";
            case REGIONAL_TENSION -> """
                    • Gri bölge: Devriye, tatbikat ve siyasi baskı, silahlı çatışma eşiğinin altında sürebilir.
                    • Kaza veya yanlış hesap: Sınırdaki ya da denizdeki bir temas hızla krize dönüşebilir.
                    • Diplomasi: Doğrudan iletişim hatları ve uluslararası yargı yolları gerilimi yönetilebilir düzeyde tutabilir.""";
        };
        return orElse(zone.getOutlook(), "Bu kayda özgü bir öngörü girilmemiş; aşağıdaki çerçeve çatışmanın güncel durumuna dayanır.")
                + "\n\nOlası senaryolar:\n" + scenarios
                + "\n\nBu bölüm bir değerlendirmedir, kesin tahmin değildir; yeni gelişmeler sonucu değiştirebilir.";
    }

    static String answer(ConflictZone zone, List<NewsItem> news, String question) {
        String asked = " " + String.join(" ", RelatedNewsFinder.words(question)) + " ";
        Set<String> parts = new LinkedHashSet<>();
        if (containsAny(asked, " kayip", " kayb", " olu ", " oldu ", " olen", " oldur", " yarali", " zayiat", " bilanco")) {
            parts.add(orElse(zone.getCasualtyEstimateNote(), "Bu kayıtta doğrulanmış bir kayıp toplamı yok."));
        }
        if (containsAny(asked, " ne olur", " gelecek", " senaryo", " biter", " bitecek", " bitme", " sonuc", " kazan", " olacak", " ongoru")) {
            parts.add(orElse(zone.getOutlook(), "Kayıtta bu çatışmaya özgü bir öngörü yok."));
        }
        if (containsAny(asked, " ne zaman basla", " baslangic", " nasil basla", " tarihce", " kac yil")) {
            parts.add(orElse(zone.getStartInfo(), "Kayıtta doğrulanmış bir başlangıç tarihi yok."));
        }
        if (containsAny(asked, " neden", " niye", " nicin", " sebe")) {
            parts.add(orElse(zone.getRootCauses(), "Kök nedenler bu kayda henüz işlenmemiş."));
        }
        if (containsAny(asked, " taraf", " kimler", " kim ")) parts.add("Taraflar: " + zone.getParties() + ".");
        if (containsAny(asked, " cephe", " son durum", " guncel", " su an")) {
            parts.add(orElse(zone.getFrontlineSummary(), "Cephe özeti henüz girilmemiş."));
        }
        List<String> matches = matchingSentences(zone, news, question).stream()
                .filter(sentence -> parts.stream().noneMatch(part -> part.contains(sentence))).toList();
        if (!matches.isEmpty()) parts.add("Kayıtlarda soruyla ilgili geçen bilgiler:\n• " + String.join("\n• ", matches));
        unknownCountries(zone, news, question).forEach(country ->
                parts.add("Kayıtlarda " + country + " ile bu çatışma arasındaki ilişkiye dair ayrı bir bilgi yok."));
        if (parts.isEmpty()) {
            return "Bu soruya kayıtlardaki verilerle güvenilir bir yanıt veremiyorum. Başlangıç, nedenler, kayıplar, taraflar, "
                    + "cephe durumu veya olası senaryolar hakkında sorabilirsin.";
        }
        return String.join("\n\n", parts);
    }

    /** Sorunun, soru kalıbı sözcükleri dışında kalan ayırt edici sözcükleri. */
    static List<String> keywords(String question) {
        return RelatedNewsFinder.words(question).stream()
                .filter(word -> word.length() >= 3 && !QUESTION_NOISE.contains(word)).distinct().toList();
    }

    /** Sorudaki ayırt edici sözcüklerin geçtiği cümleler; en çok üç tane. */
    private static List<String> matchingSentences(ConflictZone zone, List<NewsItem> news, String question) {
        Set<String> zoneWords = Set.copyOf(RelatedNewsFinder.words(zone.getName()));
        List<String> wanted = keywords(question).stream().filter(word -> !zoneWords.contains(word)).toList();
        if (wanted.isEmpty()) return List.of();
        record Hit(String sentence, long score) {}
        return Stream.concat(
                        Stream.of(zone.getFrontlineSummary(), zone.getStartInfo(), zone.getRootCauses(), zone.getOutlook(), zone.getCasualtyEstimateNote())
                                .filter(Objects::nonNull).flatMap(text -> Arrays.stream(text.split("(?<=[.!?])\\s+(?=[A-ZÇĞİÖŞÜ])"))),
                        news.stream().map(BuiltInWarriorEngine::newsLine))
                .distinct()
                .map(sentence -> {
                    List<String> words = RelatedNewsFinder.words(sentence);
                    return new Hit(sentence, wanted.stream().filter(token -> words.stream().anyMatch(word -> sameStem(word, token))).count());
                })
                .filter(hit -> hit.score() > 0)
                .sorted(Comparator.comparingLong(Hit::score).reversed())
                .limit(3).map(Hit::sentence).toList();
    }

    /** Soruda adı geçen ama kayıtların hiçbirinde bulunmayan ülkeler; yanıt bu eksiği sessizce geçmemeli. */
    private static List<String> unknownCountries(ConflictZone zone, List<NewsItem> news, String question) {
        String asked = " " + String.join(" ", RelatedNewsFinder.words(question)) + " ";
        String records = String.join(" ", RelatedNewsFinder.words(Stream.concat(
                Stream.of(zone.getName(), zone.getParties(), zone.getFrontlineSummary(), zone.getStartInfo(), zone.getRootCauses(),
                        zone.getOutlook(), zone.getCasualtyEstimateNote()),
                news.stream().map(item -> item.getTitle() + " " + item.getSummary())).filter(Objects::nonNull).collect(Collectors.joining(" "))));
        return Arrays.stream(Locale.getISOCountries())
                .map(code -> new Locale("", code).getDisplayCountry(Locale.forLanguageTag("tr-TR")))
                .filter(country -> {
                    String folded = String.join(" ", RelatedNewsFinder.words(country));
                    return asked.contains(" " + folded + " ") && !records.contains(folded);
                }).toList();
    }

    /** "nükleerin" ile "nükleer" gibi ekli biçimleri eşler. */
    static boolean sameStem(String word, String token) {
        return RelatedNewsFinder.matches(word, token) || (word.length() >= 5 && token.startsWith(word));
    }

    private static String mentions(List<NewsItem> news, List<String> terms, String alreadyUsed) {
        String lines = news.stream()
                .filter(item -> {
                    String text = " " + String.join(" ", RelatedNewsFinder.words(item.getTitle() + " " + item.getSummary()));
                    return terms.stream().anyMatch(term -> text.contains(" " + term));
                })
                .map(BuiltInWarriorEngine::newsLine)
                .filter(line -> !alreadyUsed.contains(line))
                .limit(2).collect(Collectors.joining(" "));
        return lines.isEmpty() ? null : lines;
    }

    private static String newsLine(NewsItem item) {
        String detail = item.getTitle() + "." + (item.getSummary() == null ? "" : " " + item.getSummary());
        return date(item.getPublishedAt()) + ": " + detail + (item.getSourceName() == null ? "" : " (Kaynak: " + item.getSourceName() + ")");
    }

    static String statusName(ConflictStatus status) {
        return switch (status) {
            case ACTIVE -> "aktif çatışma";
            case ESCALATING -> "tırmanıyor";
            case CEASEFIRE -> "ateşkes";
            case FROZEN -> "donmuş çatışma";
            case REGIONAL_TENSION -> "bölgesel gerilim";
        };
    }

    static String date(LocalDateTime value) {
        return value == null ? "tarih yok" : value.format(DATE);
    }

    private static boolean containsAny(String text, String... needles) {
        return Arrays.stream(needles).anyMatch(text::contains);
    }

    private static String orElse(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value;
    }
}
