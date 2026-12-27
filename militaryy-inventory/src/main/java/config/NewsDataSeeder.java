package config;

import com.fasterxml.jackson.databind.ObjectMapper;
import model.ArmsDeal;
import model.ConflictZone;
import model.NewsItem;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import repository.ArmsDealRepository;
import repository.ConflictZoneRepository;
import repository.NewsItemRepository;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.BiConsumer;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Haber merkezi tablolarını data/news_seed.json ile doldurur. Boş ya da eski küçük seti ({@value #FULL_SET}'den az kayıt)
 * barındıran tabloya yalnızca eksik kayıtlar eklenir; daha dolu tabloya dokunulmaz.
 */
@Component
public class NewsDataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(NewsDataSeeder.class);

    static final int FULL_SET = 50;

    public record SeedData(List<NewsItem> news, List<ConflictZone> conflicts, List<ArmsDeal> armsDeals) {}

    private final NewsItemRepository newsItemRepository;
    private final ConflictZoneRepository conflictZoneRepository;
    private final ArmsDealRepository armsDealRepository;
    private final ObjectMapper objectMapper;
    private final JdbcTemplate jdbcTemplate;

    public NewsDataSeeder(
            NewsItemRepository newsItemRepository,
            ConflictZoneRepository conflictZoneRepository,
            ArmsDealRepository armsDealRepository,
            ObjectMapper objectMapper,
            JdbcTemplate jdbcTemplate) {
        this.newsItemRepository = newsItemRepository;
        this.conflictZoneRepository = conflictZoneRepository;
        this.armsDealRepository = armsDealRepository;
        this.objectMapper = objectMapper;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(String... args) {
        try (InputStream input = new ClassPathResource("data/news_seed.json").getInputStream()) {
            SeedData seed = objectMapper.readValue(input, SeedData.class);
            allowNewConflictStatuses();
            int news = seedMissing(newsItemRepository, seed.news(), item -> key(item.getTitle()), null);
            int conflicts = seedMissing(conflictZoneRepository, seed.conflicts(), zone -> key(zone.getName()), NewsDataSeeder::fillGaps);
            int deals = seedMissing(armsDealRepository, seed.armsDeals(), deal -> key(
                    deal.getBuyerCountry(), deal.getSellerCountry(), deal.getSystemName(), deal.getDealDate()), null);
            log.info("Haber merkezi hazır: {} yeni haber, {} yeni çatışma bölgesi, {} yeni silah alımı", news, conflicts, deals);
        } catch (Exception e) {
            // Yardımcı modül: örnek veri yüklenemezse envanter ve simülatör yine de açılmalı
            log.error("Haber merkezi başlangıç verileri yüklenemedi", e);
        }
    }

    /**
     * PostgreSQL'de önceki sürümün oluşturduğu CHECK kısıtı yeni REGIONAL_TENSION durumunu reddeder ve
     * ddl-auto=update mevcut kısıtı değiştirmez. Geçerli değerleri enum zaten sınırlıyor.
     */
    private void allowNewConflictStatuses() {
        jdbcTemplate.execute("ALTER TABLE conflict_zones DROP CONSTRAINT IF EXISTS conflict_zones_status_check");
    }

    private <T> int seedMissing(JpaRepository<T, Long> repository, List<T> records, Function<T, String> keyOf, BiConsumer<T, T> merge) {
        if (records == null || records.isEmpty() || repository.count() >= FULL_SET) return 0;
        Map<String, T> existing = new HashMap<>();
        repository.findAll().forEach(record -> existing.putIfAbsent(keyOf.apply(record), record));
        List<T> toSave = new ArrayList<>();
        int added = 0;
        for (T record : records) {
            T current = existing.putIfAbsent(keyOf.apply(record), record);
            if (current == null) {
                toSave.add(record);
                added++;
            } else if (merge != null) {
                merge.accept(current, record);
                toSave.add(current);
            }
        }
        repository.saveAll(toSave);
        return added;
    }

    /** Eski kayıtta boş kalan alanları tamamlar; dolu (yönetici tarafından düzenlenmiş olabilecek) alanları değiştirmez. */
    private static void fillGaps(ConflictZone current, ConflictZone seed) {
        if (current.getFrontlineSummary() == null) current.setFrontlineSummary(seed.getFrontlineSummary());
        if (current.getCasualtyEstimateNote() == null) current.setCasualtyEstimateNote(seed.getCasualtyEstimateNote());
        if (current.getStartInfo() == null) current.setStartInfo(seed.getStartInfo());
        if (current.getRootCauses() == null) current.setRootCauses(seed.getRootCauses());
        if (current.getOutlook() == null) current.setOutlook(seed.getOutlook());
        if (current.getLatitude() == null || current.getLongitude() == null) {
            current.setLatitude(seed.getLatitude());
            current.setLongitude(seed.getLongitude());
        }
    }

    private static String key(Object... parts) {
        return Arrays.stream(parts).map(part -> Objects.toString(part, "").trim()).collect(Collectors.joining("|"));
    }
}
