package service;

import model.ConflictZone;
import model.NewsCategory;
import model.NewsItem;

import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/** Bir çatışma bölgesiyle ilgili haberleri, bölge adı ve taraflardaki ayırt edici sözcüklere göre seçer. */
final class RelatedNewsFinder {

    private static final int LIMIT = 6;

    // Tek başına hiçbir çatışmayı ayırt etmeyen sözcükler (SearchText.fold biçiminde)
    private static final Set<String> GENERIC = Set.of(
            "savas", "savasi", "ic", "sinir", "siniri", "hatti", "cephe", "cephesi", "catisma", "catismasi", "catismalari",
            "isyan", "isyani", "gerilim", "gerilimi", "kriz", "krizi", "ihtilaf", "ihtilafi", "anlasmazligi", "bogaz", "bogazi",
            "deniz", "denizi", "ada", "adasi", "adalari", "bolge", "bolgesi", "eyalet", "eyaleti", "havza", "havzasi", "golu", "korfez", "korfezi",
            "yarimada", "yarimadasi", "kusagi", "kusak", "ucgeni", "kuzey", "guney", "dogu", "bati", "kuzeyi", "guneyi", "dogusu", "batisi",
            "orta", "merkez", "ordu", "ordusu", "hukumet", "hukumeti", "yonetim", "yonetimi", "devlet", "devleti", "silahli", "kuvvet", "kuvvetleri",
            "guvenlik", "gucleri", "grup", "gruplar", "gruplari", "orgut", "orgutler", "orgutleri", "milis", "milisler", "milisleri", "cihatci",
            "ayrilikci", "etnik", "yerel", "ulusal", "halk", "kurtulus", "polis", "polisi", "ceteler", "ceteleri", "karteli", "kartelleri", "kartel",
            "taraf", "taraflar", "diger", "yeni", "eski", "ve", "ile", "bagli", "baglantili", "destekli", "onculugundeki", "koalisyon", "islam",
            "siddeti", "suc", "orgutlu", "cete", "operasyonlari", "saldirilari", "yonelik", "hava", "sahasi", "ihlalleri", "kanadi", "ikinci",
            "siyasi", "sabah", "ebu", "musa", "uyusturucu", "bolgeleri", "ulkeleri", "ulkelerine", "yuksek", "sinirotesi", "otesi", "uluslararasi", "birlesik", "afrika", "asya", "avrupa", "federal", "gecis", "yanlisi", "karsiti", "bagimsizlik", "savunma", "topluluklari", "cumhuriyeti");

    // Pek çok haberde geçtiği için tek başına yeterli kanıt sayılmayan aktörler
    private static final Set<String> COMMON_ACTORS = Set.of("abd", "rusya", "cin", "israil", "turkiye", "fransa", "nato", "hindistan", "iran", "isid", "kaide", "kurt", "pakistan");

    // Ayrı ülke ve bölgeleri anlatan çok sözcüklü adlar tek sözcük sayılır ("Güney Sudan" haberi Sudan ile, Nijerya haberi Nijer ile karışmasın)
    private static final Map<String, String> PHRASES = Map.of(
            "guney sudan", "guneysudan", "guney kore", "guneykore", "kuzey kore", "kuzeykore",
            "kore yarimadasi", "kuzeykore", "papua yeni gine", "yeniginepapua", "nijerya", "nigeria");

    private record Scored(NewsItem item, int score) {}

    private RelatedNewsFinder() {}

    static List<NewsItem> find(ConflictZone zone, List<NewsItem> news) {
        Set<String> name = distinctive(zone.getName());
        Set<String> parties = distinctive(zone.getParties());
        parties.removeAll(name);
        return news.stream()
                .filter(item -> item.getCategory() != NewsCategory.ARMS_DEAL)
                .map(item -> new Scored(item, score(item, name, parties)))
                .filter(scored -> scored.score() > 0)
                .sorted(Comparator.comparingInt(Scored::score).reversed()
                        .thenComparing(scored -> scored.item().getPublishedAt(), Comparator.nullsLast(Comparator.reverseOrder())))
                .limit(LIMIT)
                .map(Scored::item)
                .toList();
    }

    private static int score(NewsItem item, Set<String> name, Set<String> parties) {
        List<String> title = properNouns(item.getTitle());
        List<String> body = properNouns(item.getSummary() + " " + item.getContent());
        int byName = 0, byCommonName = 0, byParty = 0;
        for (String token : name) {
            if (COMMON_ACTORS.contains(token)) byCommonName += weight(token, title, body, 2);
            else byName += weight(token, title, body, 5);
        }
        for (String token : parties) {
            if (!COMMON_ACTORS.contains(token)) byParty += weight(token, title, body, 3);
        }
        // Bölge adı, adındaki iki yaygın aktör birden ya da en az iki ayırt edici taraf geçmeli
        boolean related = byName > 0 || byCommonName >= 4 || byParty >= 5;
        return related ? byName + byCommonName + byParty : 0;
    }

    private static int weight(String token, List<String> title, List<String> body, int value) {
        if (title.stream().anyMatch(word -> matches(word, token))) return value;
        return body.stream().anyMatch(word -> matches(word, token)) ? value - 1 : 0;
    }

    /** Uzun sözcüklerde Türkçe ekler ("husiler" → "husilerin") kabul edilir; kısalarda ("mali" ≠ "maliye") tam eşleşme aranır. */
    static boolean matches(String word, String token) {
        return token.length() >= 5 ? word.startsWith(token) : word.equals(token);
    }

    private static Set<String> distinctive(String text) {
        return properNouns(text).stream()
                .filter(word -> word.length() >= 3 && !GENERIC.contains(word))
                .collect(Collectors.toSet());
    }

    /** Yalnızca büyük harfle başlayan sözcükler; "siyasi", "yüksek" gibi genel sözcükler ilişki kurmasın. */
    private static List<String> properNouns(String text) {
        if (text == null) return List.of();
        String names = Arrays.stream(text.replaceAll("['’]\\p{L}+", "").split("[^\\p{L}\\p{M}\\p{N}]+"))
                .map(word -> !word.isEmpty() && Character.isUpperCase(word.codePointAt(0)) ? word : "|")
                .collect(Collectors.joining(" "));
        return words(names);
    }

    static List<String> words(String text) {
        String folded = SearchText.fold(text);
        for (Map.Entry<String, String> phrase : PHRASES.entrySet()) folded = folded.replace(phrase.getKey(), phrase.getValue());
        return Arrays.stream(folded.split("[^a-z0-9]+")).filter(word -> !word.isEmpty()).toList();
    }
}
