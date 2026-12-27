package data;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import model.Country;
import org.junit.jupiter.api.Test;
import service.InventoryTimelineService;

import java.io.InputStream;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CountriesJsonIntegrityTest {

    @Test
    void countryIdsAreUniqueAndInventoryCountsAreNonNegative() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        try (InputStream input = getClass().getResourceAsStream("/data/countries.json")) {
            assertNotNull(input);
            List<Country> countries = mapper.readValue(input, new TypeReference<>() {});
            Set<String> ids = new HashSet<>();
            assertFalse(countries.isEmpty());
            for (Country country : countries) {
                assertTrue(ids.add(country.getId()));
                assertTrue(country.getRank() >= 0);
                assertTrue(country.getActivePersonnel() >= 0);
            }
        }
    }

    /** Envanterde yalnızca SİHA'lar tutulur; FPV, kamikaze ve keşif dronları eklenmez. */
    @Test
    void unmannedInventoryContainsOnlyArmedDrones() throws Exception {
        List<String> excluded = List.of("FPV", "Kamikaze", "Keşif", "Gözetleme", "Harop", "Shahed-136", "Switchblade", "Global Hawk", "ScanEagle");
        try (InputStream input = getClass().getResourceAsStream("/data/countries.json")) {
            List<Country> countries = new ObjectMapper().readValue(input, new TypeReference<>() {});
            for (Country country : countries) {
                for (String model : country.getAirForces().getUcavAndDrones().keySet()) {
                    assertTrue(excluded.stream().noneMatch(model::contains), country.getId() + ": " + model);
                }
            }
        }
    }

    private static List<Country> seed() throws Exception {
        try (InputStream input = CountriesJsonIntegrityTest.class.getResourceAsStream("/data/countries.json")) {
            return new ObjectMapper().readValue(input, new TypeReference<>() {});
        }
    }

    /** İlk 100 eksiksizdir: 1'den 100'e her sırada tek ülke, her ülkede benzersiz ad ve bayrak vardır. */
    @Test
    void topHundredRankingHasNoGaps() throws Exception {
        List<Country> countries = seed();
        assertEquals(IntStream.rangeClosed(1, 100).boxed().toList(), countries.stream().map(Country::getRank).sorted().toList());
        assertEquals(100, countries.stream().map(Country::getName).distinct().count());
        assertEquals(100, countries.stream().map(Country::getFlagCode).distinct().count());
        assertTrue(countries.stream().noneMatch(country -> country.getName().contains("\"")), "ülke adında tırnak kalmış");
    }

    /** Her kayıt gerçek bir sistemdir: adet pozitiftir, aynı sistem iki kategoride sayılmaz, koruma anlaşmaları envanter değildir. */
    @Test
    void everySystemIsCountedOnceWithPositiveQuantity() throws Exception {
        for (Country country : seed()) {
            Set<String> names = new HashSet<>();
            InventoryTimelineService.systemsOf(country).forEach((category, systems) -> systems.forEach((name, count) -> {
                String where = country.getId() + " / " + category + " / " + name;
                assertTrue(count > 0, where + ": adet");
                assertTrue(names.add(name), where + ": iki kez sayılmış");
                assertFalse(name.matches(".*(NATO|NORAD).*(Koruma|Kalkan|Policing).*"), where + ": silah değil");
            }));
            assertFalse(names.isEmpty(), country.getId());
        }
    }
}
