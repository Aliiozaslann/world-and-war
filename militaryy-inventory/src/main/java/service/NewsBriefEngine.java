package service;

import dto.WarriorAnalysisResponse.Section;
import dto.WarriorChatResponse.Card;
import model.ArmsDeal;
import model.ArmsDealStatus;
import model.NewsCategory;
import model.NewsItem;
import model.SeverityLevel;

import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** Haber ve silah alımı kayıtlarını belirlenimci biçimde özetler. Dönemler bugüne değil en yeni kayda göre hesaplanır. */
final class NewsBriefEngine {

    private static final Locale TURKISH = Locale.forLanguageTag("tr-TR");
    private static final int CARD_LIMIT = 6;

    // Soruda geçse de kayıt süzmeye yaramayan sözcükler (SearchText.fold biçiminde)
    private static final Set<String> NOISE = Set.of(
            "son", "yeni", "gelisme", "gelismeler", "gelismeleri", "gelismelerini", "haber", "haberler", "haberleri", "haberlerini", "ozetle", "ozet", "ozetler",
            "guncel", "neler", "ulke", "ulkeler", "ulkenin", "ulkesi", "ilgili", "silah", "silahlar", "alim", "alimi", "alimlar", "alimlari", "alimlarini", "satis", "satislari",
            "anlasma", "anlasmalar", "anlasmalari", "anlasmasi", "kuresel", "dunya", "dunyada", "dunyadaki", "misin", "buyuk", "onemli", "kritik", "hafta", "haftanin",
            "bugun", "bugunku", "ayin", "yil", "yilin", "cok", "fazla", "aldi", "alan", "satan", "satti", "satin", "aliyor", "satiyor", "kimden", "kime", "goster", "listele",
            "ver", "savunma", "askeri", "durum", "durumu", "olaylar", "olay", "tane", "gibi", "uzerine", "ait", "arasi", "arasindaki", "nelerdir", "siparis", "etti");

    private NewsBriefEngine() {}

    /**
     * @param all   yayındaki haberler, en yeni önce
     * @param codes soruda geçen ülkelerin ISO kodları
     */
    static WarriorBrief news(List<NewsItem> all, List<ArmsDeal> deals, List<String> codes, String question) {
        List<String> keywords = codes.isEmpty() ? keywords(question) : List.of();
        List<NewsItem> found = all.stream().filter(item -> codes.isEmpty()
                ? containsAll(keywords, item.getTitle(), item.getSummary(), item.getContent())
                : codes.contains(item.getCountryCode()) || mentions(codes, item.getTitle())).toList();
        boolean focused = !codes.isEmpty() || !keywords.isEmpty();
        boolean matched = focused && !found.isEmpty();
        List<NewsItem> scope = matched ? found : all;

        List<Section> sections = new ArrayList<>();
        sections.add(new Section("Genel Görünüm", newsOverview(scope)));
        if (!matched) sections.add(new Section("En Çok Haber Olan Ülkeler", topCountries(scope)));
        List<ArmsDeal> relatedDeals = codes.isEmpty() ? deals : deals.stream().filter(deal -> involves(codes, deal)).toList();
        sections.add(new Section(codes.isEmpty() ? "Son Büyük Silah Alımları" : "Silah Alımı Kayıtları", relatedDeals.isEmpty()
                ? "Bu başlıkta silah alımı kaydı yok."
                : biggestRecent(relatedDeals, 3).stream().map(deal -> "• " + dealLine(deal)).collect(Collectors.joining("\n"))));

        String subject = codes.isEmpty() ? asWritten(keywords, question) : names(codes);
        return new WarriorBrief(matched ? "Son Gelişmeler: " + subject : "Son Gelişmeler", sections, null,
                (matched ? scope.stream().limit(CARD_LIMIT) : mostCritical(scope).stream()).map(NewsBriefEngine::card).toList(),
                question == null ? null : newsAnswer(found, focused, subject));
    }

    /** @param all silah alımları, en yeni önce */
    static WarriorBrief arms(List<ArmsDeal> all, List<String> codes, String question) {
        List<String> keywords = codes.isEmpty() ? keywords(question) : List.of();
        List<ArmsDeal> found = all.stream().filter(deal -> codes.isEmpty()
                ? containsAll(keywords, deal.getSystemName(), deal.getCategory(), deal.getBuyerCountry(), deal.getSellerCountry(), deal.getNotes())
                : involves(codes, deal)).toList();
        boolean focused = !codes.isEmpty() || !keywords.isEmpty();
        boolean matched = focused && !found.isEmpty();
        List<ArmsDeal> scope = matched ? found : all;
        List<Section> sections = List.of(
                new Section("Genel Görünüm", armsOverview(scope)),
                new Section("En Büyük Alıcılar", totals(scope, ArmsDeal::getBuyerCountry)),
                new Section("Öne Çıkan Satıcılar", totals(scope, ArmsDeal::getSellerCountry)),
                new Section("Talep Edilen Sistemler", ranked(scope, deal -> Objects.requireNonNullElse(deal.getCategory(), "Sınıflandırılmamış"), 5)));
        String subject = codes.isEmpty() ? asWritten(keywords, question) : names(codes);
        return new WarriorBrief(matched ? "Silah Alımları: " + subject : "Küresel Silah Alımları", sections, null,
                (matched ? scope.stream().limit(CARD_LIMIT) : biggestRecent(scope, CARD_LIMIT).stream()).map(NewsBriefEngine::card).toList(),
                question == null ? null : armsAnswer(found, focused, subject));
    }

    // --- Haberler ---

    private static String newsOverview(List<NewsItem> items) {
        if (items.isEmpty()) return "Henüz haber kaydı yok.";
        List<NewsItem> week = lastWeek(items);
        return "Toplam " + items.size() + " haber kaydı var; en yenisi " + BuiltInWarriorEngine.date(items.get(0).getPublishedAt())
                + " tarihli. O tarihe kadarki yedi günde " + week.size() + " haber yer alıyor: "
                + count(week, SeverityLevel.CRITICAL) + " kritik, " + count(week, SeverityLevel.HIGH) + " yüksek önemde.\n\n"
                + "Yedi günün konu dağılımı:\n" + ranked(week, item -> categoryName(item.getCategory()), 4);
    }

    private static String topCountries(List<NewsItem> items) {
        List<NewsItem> withCountry = lastWeek(items).stream().filter(item -> item.getCountryCode() != null).toList();
        return withCountry.isEmpty() ? "Haberlerde ülke bilgisi yok."
                : "Son yedi günün haberlerine göre:\n" + ranked(withCountry, item -> CountryMentions.label(item.getCountryCode()), 5);
    }

    private static String newsAnswer(List<NewsItem> found, boolean focused, String subject) {
        if (found.isEmpty()) {
            return focused ? "“" + subject + "” için haber kaydı bulamadım. Genel tabloyu aşağıda özetliyorum." : "Henüz haber kaydı yok.";
        }
        // Ayrıntılar kartlarda yer aldığından yanıt yalnızca en önemli kaydı aktarır
        NewsItem lead = focused ? found.get(0) : mostCritical(found).get(0);
        return (focused ? subject + " ile ilgili " + found.size() + " haber kaydı var. En güncel gelişme, " : "Öne çıkan gelişme, ")
                + BuiltInWarriorEngine.date(lead.getPublishedAt()) + ": " + lead.getTitle() + "."
                + (lead.getSummary() == null ? "" : " " + lead.getSummary());
    }

    private static List<NewsItem> lastWeek(List<NewsItem> items) {
        if (items.isEmpty()) return items;
        LocalDateTime since = items.get(0).getPublishedAt().minusDays(7);
        return items.stream().filter(item -> item.getPublishedAt().isAfter(since)).toList();
    }

    private static List<NewsItem> mostCritical(List<NewsItem> items) {
        List<NewsItem> week = lastWeek(items);
        return (week.size() >= CARD_LIMIT ? week : items.stream().limit(CARD_LIMIT).toList()).stream()
                .sorted(Comparator.comparing(NewsItem::getSeverityLevel, Comparator.reverseOrder())
                        .thenComparing(NewsItem::getPublishedAt, Comparator.reverseOrder()))
                .limit(CARD_LIMIT).toList();
    }

    private static long count(List<NewsItem> items, SeverityLevel level) {
        return items.stream().filter(item -> item.getSeverityLevel() == level).count();
    }

    private static Card card(NewsItem item) {
        String country = item.getCountryCode() == null ? "" : CountryMentions.label(item.getCountryCode()) + " · ";
        String badge = switch (item.getSeverityLevel()) {
            case CRITICAL -> "Kritik";
            case HIGH -> "Yüksek";
            case MEDIUM -> "Orta";
            case LOW -> "Düşük";
        };
        String tone = switch (item.getSeverityLevel()) {
            case CRITICAL -> "rose";
            case HIGH -> "amber";
            case MEDIUM -> "sky";
            case LOW -> "slate";
        };
        return new Card(item.getTitle(), item.getSummary(), country + categoryName(item.getCategory()), badge, tone,
                item.getPublishedAt().toLocalDate(), item.getSourceName(), item.getSourceUrl());
    }

    private static String categoryName(NewsCategory category) {
        return switch (category) {
            case ARMS_DEAL -> "Silah alımı";
            case CONFLICT_UPDATE -> "Çatışma";
            case DEFENSE_TECH -> "Savunma teknolojisi";
            case GEOPOLITICS -> "Jeopolitik";
        };
    }

    // --- Silah alımları ---

    private static String armsOverview(List<ArmsDeal> deals) {
        if (deals.isEmpty()) return "Henüz silah alımı kaydı yok.";
        List<ArmsDeal> signed = deals.stream()
                .filter(deal -> deal.getStatus() == ArmsDealStatus.CONTRACTED || deal.getStatus() == ArmsDealStatus.DELIVERED).toList();
        List<ArmsDeal> talks = deals.stream().filter(deal -> deal.getStatus() == ArmsDealStatus.IN_NEGOTIATION).toList();
        long undisclosed = deals.stream().filter(deal -> deal.getEstimatedValueUsd() == null).count();
        return "İncelenen kayıt sayısı: " + deals.size() + "\n"
                + "• İmzalanan veya teslim edilen: " + signed.size() + " kayıt, açıklanan toplam " + usd(value(signed)) + "\n"
                + "• Müzakerede: " + talks.size() + " kayıt, açıklanan toplam " + usd(value(talks)) + "\n"
                + (undisclosed == 0 ? "" : "• Bedeli açıklanmayan: " + undisclosed + " kayıt; toplamlara dahil değil\n")
                + "\nBedeller basın, üretici ve resmî bildirimlere dayanan tahminlerdir.";
    }

    private static String armsAnswer(List<ArmsDeal> found, boolean focused, String subject) {
        if (found.isEmpty()) {
            return focused ? "“" + subject + "” için silah alımı kaydı bulamadım. Küresel tabloyu aşağıda özetliyorum." : "Henüz silah alımı kaydı yok.";
        }
        return (focused ? subject + " ile ilgili " + found.size() + " silah alımı kaydı var. En güncel kayıt: " : "Son bir yılın en yüksek bedelli alımı: ")
                + dealLine(focused ? found.get(0) : biggestRecent(found, 1).get(0));
    }

    /** En yeni kayıttan geriye bir yıl içindeki en yüksek bedelli alımlar; yeterli kayıt yoksa tüm kayıtlar kullanılır. */
    private static List<ArmsDeal> biggestRecent(List<ArmsDeal> deals, int limit) {
        LocalDate newest = deals.stream().map(ArmsDeal::getDealDate).filter(Objects::nonNull).max(Comparator.naturalOrder()).orElse(null);
        List<ArmsDeal> recent = newest == null ? deals : deals.stream()
                .filter(deal -> deal.getDealDate() != null && deal.getDealDate().isAfter(newest.minusYears(1))).toList();
        return (recent.size() >= limit ? recent : deals).stream()
                .sorted(Comparator.comparing(ArmsDeal::getEstimatedValueUsd, Comparator.nullsLast(Comparator.reverseOrder())))
                .limit(limit).toList();
    }

    private static String dealLine(ArmsDeal deal) {
        return deal.getSystemName()
                + (deal.getQuantity() == null ? "" : " (" + number(deal.getQuantity()) + " adet)")
                + ". Alıcı: " + deal.getBuyerCountry() + ". Satıcı: " + deal.getSellerCountry()
                + ". Bedel: " + (deal.getEstimatedValueUsd() == null ? "açıklanmadı" : usd(deal.getEstimatedValueUsd()))
                + ". Durum: " + statusName(deal.getStatus()).toLowerCase(TURKISH)
                + (deal.getDealDate() == null ? "" : ", " + BuiltInWarriorEngine.date(deal.getDealDate().atStartOfDay())) + ".";
    }

    private static Card card(ArmsDeal deal) {
        String tone = switch (deal.getStatus()) {
            case DELIVERED -> "emerald";
            case CONTRACTED -> "sky";
            case IN_NEGOTIATION -> "amber";
            case TESTING -> "slate";
        };
        String label = "Alıcı: " + deal.getBuyerCountry() + " · Satıcı: " + deal.getSellerCountry()
                + (deal.getQuantity() == null ? "" : " · " + number(deal.getQuantity()) + " adet")
                + " · " + (deal.getEstimatedValueUsd() == null ? "Bedel açıklanmadı" : usd(deal.getEstimatedValueUsd()));
        return new Card(deal.getSystemName(), deal.getNotes(), label, statusName(deal.getStatus()), tone, deal.getDealDate(), null, null);
    }

    private static String totals(List<ArmsDeal> deals, Function<ArmsDeal, String> country) {
        if (deals.isEmpty()) return "Kayıt yok.";
        return deals.stream().collect(Collectors.groupingBy(country)).entrySet().stream()
                .sorted(Comparator.comparingLong((Map.Entry<String, List<ArmsDeal>> entry) -> -value(entry.getValue())).thenComparing(Map.Entry::getKey))
                .limit(5)
                .map(entry -> "• " + entry.getKey() + ": " + entry.getValue().size() + " kayıt, "
                        + (value(entry.getValue()) == 0 ? "bedel açıklanmadı" : usd(value(entry.getValue()))))
                .collect(Collectors.joining("\n"));
    }

    private static long value(Collection<ArmsDeal> deals) {
        return deals.stream().map(ArmsDeal::getEstimatedValueUsd).filter(Objects::nonNull).mapToLong(Long::longValue).sum();
    }

    private static String statusName(ArmsDealStatus status) {
        return switch (status) {
            case DELIVERED -> "Teslim edildi";
            case CONTRACTED -> "Sözleşme imzalandı";
            case IN_NEGOTIATION -> "Müzakerede";
            case TESTING -> "Testte";
        };
    }

    // --- Ortak ---

    private static <T> String ranked(List<T> items, Function<T, String> key, int limit) {
        if (items.isEmpty()) return "Kayıt yok.";
        return items.stream().collect(Collectors.groupingBy(key, Collectors.counting())).entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey()))
                .limit(limit).map(entry -> "• " + entry.getKey() + ": " + entry.getValue() + " kayıt").collect(Collectors.joining("\n"));
    }

    private static List<String> keywords(String question) {
        return BuiltInWarriorEngine.keywords(joinModelCodes(question)).stream().filter(word -> !NOISE.contains(word)).toList();
    }

    /** "F-35" ve "S-400" tek sözcük sayılsın. */
    private static String joinModelCodes(String text) {
        return text == null ? "" : text.replaceAll("(?<=\\p{L})-(?=\\d)", "");
    }

    /** Anahtar sözcüklerin kullanıcının yazdığı hâli ("ucagi" değil "uçağı"). */
    private static String asWritten(List<String> keywords, String question) {
        if (keywords.isEmpty()) return "";
        return Stream.of(question.trim().split("[\\s.,;:!?\"“”()]+"))
                .filter(word -> RelatedNewsFinder.words(joinModelCodes(word)).stream().anyMatch(keywords::contains))
                .collect(Collectors.joining(" "));
    }

    private static boolean matches(String word, String keyword) {
        // Model kodunun ardından sürüm harfi gelebilir: "F-35" → "F-35A"
        return keyword.matches(".*\\d.*") ? word.startsWith(keyword) : BuiltInWarriorEngine.sameStem(word, keyword);
    }

    private static boolean containsAll(List<String> keywords, String... fields) {
        if (keywords.isEmpty()) return true;
        List<String> words = RelatedNewsFinder.words(joinModelCodes(Stream.of(fields).filter(Objects::nonNull).collect(Collectors.joining(" "))));
        return keywords.stream().allMatch(keyword -> words.stream().anyMatch(word -> matches(word, keyword)));
    }

    private static boolean mentions(List<String> codes, String text) {
        return CountryMentions.find(text).stream().anyMatch(codes::contains);
    }

    private static boolean involves(List<String> codes, ArmsDeal deal) {
        return mentions(codes, deal.getBuyerCountry()) || mentions(codes, deal.getSellerCountry());
    }

    private static String names(List<String> codes) {
        return codes.stream().map(CountryMentions::label).collect(Collectors.joining(", "));
    }

    private static String number(long value) {
        return NumberFormat.getIntegerInstance(TURKISH).format(value);
    }

    /** Sayfadaki formatUsd ile aynı biçim: "$24,3 milyar". */
    private static String usd(long value) {
        NumberFormat format = NumberFormat.getNumberInstance(TURKISH);
        if (value >= 1_000_000_000L) {
            format.setMaximumFractionDigits(2);
            return "$" + format.format(value / 1e9) + " milyar";
        }
        if (value >= 1_000_000L) {
            format.setMaximumFractionDigits(1);
            return "$" + format.format(value / 1e6) + " milyon";
        }
        return "$" + number(value);
    }
}
