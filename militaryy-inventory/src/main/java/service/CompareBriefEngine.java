package service;

import dto.WarriorAnalysisResponse.Section;
import dto.WarriorChatResponse.Comparison;
import dto.WarriorChatResponse.Row;
import dto.WarriorChatResponse.Side;
import model.AirDefense;
import model.AirForces;
import model.Country;
import model.LandForces;
import model.NavalForces;

import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.function.ToLongFunction;
import java.util.stream.Collectors;

/** İki ülkenin envanter kayıtlarını belirlenimci biçimde karşılaştırır; kayıtta olmayan nitelik için hüküm vermez. */
final class CompareBriefEngine {

    private static final Locale TURKISH = Locale.forLanguageTag("tr-TR");

    /** {@code topics}: soruda geçtiğinde yalnızca bu başlığın yanıtlanmasını sağlayan sözcük başları. */
    private record Metric(String label, String unit, ToLongFunction<Country> value, String... topics) {}

    private static final List<Metric> METRICS = List.of(
            new Metric("Aktif personel", "", Country::getActivePersonnel, " personel", " asker ", " asker sayi"),
            new Metric("Ana muharebe tankı", "", c -> sum(land(c).getMainBattleTanks()), " tank"),
            new Metric("Zırhlı araç", "", c -> sum(land(c).getArmoredVehicles()), " zirhli"),
            new Metric("Topçu ve roketatar", "", c -> sum(land(c).getSelfPropelledArtillery(), land(c).getRocketArtillery()),
                    " topcu", " obus", " roket"),
            new Metric("Savaş uçağı", "", c -> sum(air(c).getFighterAircraft()), " ucak", " ucag", " jet", " hava kuvvet", " hava guc"),
            new Metric("Taarruz helikopteri", "", c -> sum(air(c).getAttackHelicopters()), " helikopter", " hava kuvvet", " hava guc"),
            new Metric("SİHA", "", c -> sum(air(c).getUcavAndDrones()), " siha", " iha", " dron", " insansiz", " hava kuvvet", " hava guc"),
            new Metric("Denizaltı", "", c -> sum(naval(c).getSubmarines()), " denizalti", " donanma", " deniz kuvvet", " deniz guc"),
            new Metric("Su üstü savaş gemisi", "", c -> sum(naval(c).getAircraftCarriers(), naval(c).getDestroyersAndFrigates(),
                    naval(c).getCorvettesAndPatrol()), " gemi", " firkateyn", " muhrip", " korvet", " donanma", " deniz kuvvet", " deniz guc"),
            new Metric("Uzun menzilli hava savunma", "", c -> sum(defense(c).getStrategicLongRange()), " hava savunma", " fuze savunma"),
            new Metric("Orta ve kısa menzilli hava savunma", "", c -> sum(defense(c).getMediumShortRange(), defense(c).getPointDefenseAndGun()),
                    " hava savunma", " fuze savunma"),
            new Metric("Yerli savunma sanayii oranı", "%", DomesticDefenseIndex::ratio, " yerli", " sanayi", " disa bagimli"));

    private CompareBriefEngine() {}

    /**
     * @param ranking    kullanıcı hiçbir ülke belirtmediyse sıralama düzeninde tüm ülkeler, yoksa boş
     * @param unrecorded soruda adı geçen ama envanterde bulunmayan ülkeler
     */
    static WarriorBrief compare(Country first, Country second, String question, List<Country> ranking, List<String> unrecorded) {
        List<Row> rows = METRICS.stream().map(metric -> {
            long a = metric.value().applyAsLong(first);
            long b = metric.value().applyAsLong(second);
            return new Row(metric.label(), a, b, metric.unit(), a == b ? 0 : a > b ? 1 : 2);
        }).toList();
        String verdict = verdict(first, second, rows);
        List<Section> sections = List.of(
                new Section("Genel Sonuç", verdict),
                new Section("Önde Olduğu Başlıklar: " + first.getName(), advantages(rows, 1, first, second)),
                new Section("Önde Olduğu Başlıklar: " + second.getName(), advantages(rows, 2, second, first)),
                new Section("Stratejik Değerlendirme", assessment(first, second, rows)));
        return new WarriorBrief(first.getName() + " – " + second.getName(), sections,
                new Comparison(side(first), side(second), rows), List.of(),
                question == null ? null : answer(first, second, rows, question, verdict, ranking, unrecorded));
    }

    private static String verdict(Country a, Country b, List<Row> rows) {
        long leadsA = rows.stream().filter(row -> row.leader() == 1).count();
        long leadsB = rows.stream().filter(row -> row.leader() == 2).count();
        long ties = rows.size() - leadsA - leadsB;
        String count = rows.size() + " başlıkta önde olma sayısı: " + a.getName() + " " + leadsA + ", " + b.getName() + " " + leadsB
                + (ties > 0 ? " (" + ties + " eşit)" : "") + ". ";
        String ranks = "Global sıralama: " + a.getName() + " " + a.getRank() + ", " + b.getName() + " " + b.getRank() + ". ";
        Country byCount = leadsA > leadsB ? a : leadsB > leadsA ? b : null;
        Country byRank = a.getRank() < b.getRank() ? a : b.getRank() < a.getRank() ? b : null;
        if (byCount == null && byRank == null) return "Denge: iki ülke birbirine çok yakın. " + count + ranks.trim();
        if (byCount == null) {
            return "Hafif üstünlük: " + byRank.getName() + ". " + count + ranks + "Başlık sayısı eşit olduğundan sonucu sıralama belirliyor.";
        }
        if (byRank == null) return "Üstünlük: " + byCount.getName() + ". " + count + ranks.trim();
        if (byRank == byCount) return "Üstünlük: " + byCount.getName() + ". " + count + ranks + "Envanter ve sıralama aynı tarafı gösteriyor.";
        return "Tablo bölünmüş. " + count + ranks + "Sayısal üstünlük " + byCount.getName() + " tarafında, genel sıralamada ise "
                + byRank.getName() + " daha yukarıda. Adet sayımı platformların modernliğini yansıtmadığı için iki ölçüt ayrışabilir.";
    }

    private static String advantages(List<Row> rows, int leader, Country owner, Country other) {
        String lines = rows.stream().filter(row -> row.leader() == leader)
                .sorted(Comparator.comparingDouble(CompareBriefEngine::gap).reversed())
                .map(row -> "• " + line(row, leader, other)).collect(Collectors.joining("\n"));
        return lines.isEmpty() ? "Karşılaştırılan başlıkların hiçbirinde " + owner.getName() + " sayısal olarak önde değil." : lines;
    }

    private static String line(Row row, int leader, Country other) {
        long high = leader == 1 ? row.value1() : row.value2();
        long low = leader == 1 ? row.value2() : row.value1();
        String text = row.label() + ": " + number(high, row.unit()) + " (" + other.getName() + ": " + number(low, row.unit());
        if (!row.unit().isEmpty()) return text + ", " + (high - low) + " puan fark)";
        if (low == 0) return text + ")";
        double ratio = (double) high / low;
        return text + ", " + (ratio < 1.1 ? "fark %10'un altında" : decimal(ratio) + " kat") + ")";
    }

    private static double gap(Row row) {
        long high = Math.max(row.value1(), row.value2());
        long low = Math.min(row.value1(), row.value2());
        return low == 0 ? (high == 0 ? 0 : Double.MAX_VALUE) : (double) high / low;
    }

    private static String assessment(Country a, Country b, List<Row> rows) {
        List<String> parts = new ArrayList<>();
        int ratioA = DomesticDefenseIndex.ratio(a);
        int ratioB = DomesticDefenseIndex.ratio(b);
        parts.add(Math.abs(ratioA - ratioB) < 5
                ? "• Sürdürülebilirlik: Yerli sanayi oranları birbirine yakın (" + a.getName() + " %" + ratioA + ", " + b.getName() + " %" + ratioB
                        + "); uzun bir çatışmada belirleyici olan stok ve dış tedarik olur."
                : "• Sürdürülebilirlik: Yerli sanayi oranı daha yüksek olan " + (ratioA > ratioB ? a : b).getName() + " (%" + Math.max(ratioA, ratioB)
                        + "), uzun bir çatışmada mühimmat ve yedek parça ikmalinde daha az dışa bağımlıdır. Diğer tarafın oranı %"
                        + Math.min(ratioA, ratioB) + ".");
        String close = rows.stream().filter(row -> row.value1() > 0 && row.value2() > 0 && gap(row) < 1.1)
                .map(Row::label).collect(Collectors.joining(", "));
        if (!close.isEmpty()) parts.add("• Yakın başlıklar: " + close + ". Fark %10'un altında olduğundan kesin üstünlük sayılmaz.");
        String missing = rows.stream().filter(row -> row.value1() == 0 || row.value2() == 0).map(Row::label).collect(Collectors.joining(", "));
        if (!missing.isEmpty()) {
            parts.add("• Veri notu: En az bir ülke için 0 görünen başlıklar: " + missing + ". Bu, envanterde kayıt bulunmadığı anlamına gelir.");
        }
        parts.add("• Sınırlar: Tablo adet karşılaştırmasıdır. Eğitim, modernlik, coğrafya, ittifaklar ve nükleer caydırıcılık bu sayılara dahil değildir.");
        return String.join("\n", parts);
    }

    private static String answer(Country a, Country b, List<Row> rows, String question, String verdict,
                                 List<Country> ranking, List<String> unrecorded) {
        String asked = " " + String.join(" ", RelatedNewsFinder.words(question)) + " ";
        List<String> parts = new ArrayList<>();
        if (!unrecorded.isEmpty()) {
            parts.add("Envanterde kaydı bulunmadığı için karşılaştırmaya alınamayan: " + String.join(", ", unrecorded) + ".");
        }
        if (!ranking.isEmpty()) {
            parts.add("Belirli bir ülke yazmadığın için global sıralamadaki ilk beşi veriyorum:\n" + ranking.stream().limit(5)
                    .map(country -> "• " + country.getRank() + ". " + country.getName()).collect(Collectors.joining("\n"))
                    + "\n\nAşağıda ilk iki sıra karşılaştırılıyor. Başka bir ikiliyi listeden seçebilir ya da adlarını yazabilirsin.");
        }
        List<Row> topics = new ArrayList<>();
        for (int i = 0; i < METRICS.size(); i++) {
            if (Arrays.stream(METRICS.get(i).topics()).anyMatch(asked::contains)) topics.add(rows.get(i));
        }
        if (!topics.isEmpty()) {
            parts.add(topics.stream().map(row -> "• " + row.label() + ": " + a.getName() + " " + number(row.value1(), row.unit()) + ", "
                    + b.getName() + " " + number(row.value2(), row.unit()) + ". "
                    + (row.leader() == 0 ? "Eşit." : "Önde olan: " + (row.leader() == 1 ? a : b).getName() + ".")).collect(Collectors.joining("\n")));
        } else if (ranking.isEmpty()) {
            parts.add(verdict);
        }
        if (asked.contains(" kazan") || asked.contains(" yener") || asked.contains(" savasir") || asked.contains(" savassa")) {
            parts.add("Envanter üstünlüğü bir savaşın sonucunu tek başına belirlemez. Mesafe, süre ve kuvvet dağılımını denemek için "
                    + "ana sayfadaki Harp Simülatörü'nü kullanabilirsin.");
        }
        return String.join("\n\n", parts);
    }

    private static Side side(Country country) {
        return new Side(country.getId(), country.getName(), country.getFlagCode(), country.getRank());
    }

    private static String number(long value, String unit) {
        return unit + NumberFormat.getIntegerInstance(TURKISH).format(value);
    }

    private static String decimal(double value) {
        NumberFormat format = NumberFormat.getNumberInstance(TURKISH);
        format.setMaximumFractionDigits(1);
        return format.format(value);
    }

    @SafeVarargs
    private static long sum(Map<String, Integer>... groups) {
        long total = 0;
        for (Map<String, Integer> group : groups) {
            if (group == null) continue;
            for (Integer value : group.values()) total += value == null ? 0 : value;
        }
        return total;
    }

    // Eski kayıtlarda kuvvet grubu hiç girilmemiş olabilir
    private static LandForces land(Country country) { return Optional.ofNullable(country.getLandForces()).orElseGet(LandForces::new); }
    private static AirForces air(Country country) { return Optional.ofNullable(country.getAirForces()).orElseGet(AirForces::new); }
    private static NavalForces naval(Country country) { return Optional.ofNullable(country.getNavalForces()).orElseGet(NavalForces::new); }
    private static AirDefense defense(Country country) { return Optional.ofNullable(country.getAirDefense()).orElseGet(AirDefense::new); }
}
