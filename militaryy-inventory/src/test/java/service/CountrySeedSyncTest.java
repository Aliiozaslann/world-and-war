package service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import model.Country;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import repository.CountryRepository;

import java.io.InputStream;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;

/** Yeni envanter sürümü eski veritabanına ulaşır, elle yapılan düzenlemeler korunur. */
class CountrySeedSyncTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private final Map<String, Country> table = new HashMap<>();
    private CountryService service;

    @BeforeEach
    void setUp() {
        CountryRepository repository = Mockito.mock(CountryRepository.class);
        Mockito.when(repository.findById(any())).thenAnswer(call -> Optional.ofNullable(table.get(call.<String>getArgument(0))));
        Mockito.when(repository.existsById(any())).thenAnswer(call -> table.containsKey(call.<String>getArgument(0)));
        Mockito.when(repository.save(any())).thenAnswer(call -> store(call.getArgument(0)));
        Mockito.when(repository.saveAll(any())).thenAnswer(call -> {
            Iterable<Country> all = call.getArgument(0);
            all.forEach(this::store);
            return all;
        });
        service = new CountryService(repository, MAPPER);
        service.synchronizeSeed();
    }

    @Test
    void emptyDatabaseGetsEveryCountryAndSecondStartChangesNothing() throws Exception {
        assertEquals(seed().size(), table.size());
        Country before = table.get("turkey");
        service.synchronizeSeed();
        assertEquals(before, table.get("turkey"));
    }

    @Test
    void untouchedOldRecordIsReplacedByNewSeed() {
        Country old = table.get("turkey");
        int expected = old.getActivePersonnel();
        old.setActivePersonnel(1);
        old.setSeedFingerprint(SeedFingerprint.of(old));
        service.synchronizeSeed();
        assertEquals(expected, table.get("turkey").getActivePersonnel());
    }

    @Test
    void recordEditedByAdminIsKept() throws Exception {
        Country edited = MAPPER.readValue(MAPPER.writeValueAsString(table.get("turkey")), Country.class);
        edited.setActivePersonnel(123_456);
        service.updateCountry("turkey", edited);
        assertNull(table.get("turkey").getSeedFingerprint());
        service.synchronizeSeed();
        assertEquals(123_456, table.get("turkey").getActivePersonnel());
    }

    @Test
    void fingerprintIgnoresKeyOrderButNotCounts() throws Exception {
        Country a = seed().get(0);
        Country b = seed().get(0);
        Map<String, Integer> tanks = new java.util.TreeMap<>(java.util.Comparator.reverseOrder());
        tanks.putAll(b.getLandForces().getMainBattleTanks());
        b.getLandForces().setMainBattleTanks(tanks);
        assertEquals(SeedFingerprint.of(a), SeedFingerprint.of(b));
        tanks.replaceAll((name, count) -> count + 1);
        assertNotEquals(SeedFingerprint.of(a), SeedFingerprint.of(b));
    }

    private Country store(Country country) {
        table.put(country.getId(), country);
        return country;
    }

    private static List<Country> seed() throws Exception {
        try (InputStream input = CountrySeedSyncTest.class.getResourceAsStream("/data/countries.json")) {
            return MAPPER.readValue(input, new TypeReference<>() {});
        }
    }
}
