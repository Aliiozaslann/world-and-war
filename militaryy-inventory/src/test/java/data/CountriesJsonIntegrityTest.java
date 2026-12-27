package data;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import model.Country;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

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
}
