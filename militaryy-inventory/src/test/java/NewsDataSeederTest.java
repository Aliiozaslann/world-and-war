import config.NewsDataSeeder;
import model.ArmsDeal;
import model.ConflictZone;
import model.NewsItem;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import repository.ArmsDealRepository;
import repository.ConflictZoneRepository;
import repository.NewsItemRepository;

import java.util.List;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(classes = Main.class, properties = "spring.datasource.url=jdbc:h2:mem:seeder_test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
@ActiveProfiles("test")
@DirtiesContext
class NewsDataSeederTest {

    @Autowired NewsDataSeeder seeder;
    @Autowired NewsItemRepository news;
    @Autowired ConflictZoneRepository conflicts;
    @Autowired ArmsDealRepository deals;

    @Test
    void fullSetIsCompleteAndSmallSetIsUpgradedWithoutDuplicates() {
        assertTrue(news.count() >= 150 && conflicts.count() >= 100 && deals.count() >= 150);
        for (ConflictZone zone : conflicts.findAll()) {
            for (Object value : new Object[]{zone.getFrontlineSummary(), zone.getCasualtyEstimateNote(), zone.getStartInfo(),
                    zone.getRootCauses(), zone.getOutlook(), zone.getLatitude(), zone.getLongitude()}) {
                assertNotNull(value, zone.getName());
            }
        }

        long newsCount = news.count(), conflictCount = conflicts.count(), dealCount = deals.count();
        seeder.run();
        assertEquals(List.of(newsCount, conflictCount, dealCount), List.of(news.count(), conflicts.count(), deals.count()));

        // Eski küçük set: birkaç kayıt, biri yönetici tarafından düzenlenmiş, analiz alanları boş
        keepFirst(news, 18);
        keepFirst(deals, 16);
        keepFirst(conflicts, 12);
        ConflictZone edited = conflicts.findAll().get(0);
        edited.setFrontlineSummary("Yönetici metni");
        edited.setStartInfo(null);
        conflicts.save(edited);

        seeder.run();
        assertEquals(List.of(newsCount, conflictCount, dealCount), List.of(news.count(), conflicts.count(), deals.count()));
        ConflictZone upgraded = conflicts.findById(edited.getId()).orElseThrow();
        assertEquals("Yönetici metni", upgraded.getFrontlineSummary());
        assertNotNull(upgraded.getStartInfo());
        assertUnique(news, NewsItem::getTitle);
        assertUnique(conflicts, ConflictZone::getName);
        assertUnique(deals, (ArmsDeal deal) -> deal.getBuyerCountry() + deal.getSellerCountry() + deal.getSystemName() + deal.getDealDate());
    }

    private static <T> void keepFirst(JpaRepository<T, Long> repository, int count) {
        List<T> all = repository.findAll();
        repository.deleteAll(all.subList(count, all.size()));
    }

    private static <T> void assertUnique(JpaRepository<T, Long> repository, Function<T, String> key) {
        assertEquals(repository.count(), repository.findAll().stream().map(key).distinct().count());
    }
}
