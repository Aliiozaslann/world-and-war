package service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import dto.CountryResponse;
import dto.CountryTimeline;
import exception.ApiException;
import model.Country;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class InventoryTimelineServiceTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static InventoryTimelineService service;
    private static List<Country> countries;

    @BeforeAll
    static void load() throws Exception {
        service = new InventoryTimelineService(MAPPER);
        try (InputStream input = InventoryTimelineServiceTest.class.getResourceAsStream("/data/countries.json")) {
            countries = MAPPER.readValue(input, new TypeReference<>() {});
        }
    }

    @Test
    void interpolationFollowsAnchorRules() {
        TreeMap<Integer, Integer> anchors = new TreeMap<>(Map.of(2012, 10, 2016, 30, 2020, 0, 2024, 8));
        assertEquals(0, InventoryTimelineService.interpolate(anchors, 2011));
        assertEquals(10, InventoryTimelineService.interpolate(anchors, 2012));
        assertEquals(20, InventoryTimelineService.interpolate(anchors, 2014));
        assertEquals(0, InventoryTimelineService.interpolate(anchors, 2020));
        assertEquals(0, InventoryTimelineService.interpolate(anchors, 2023), "hizmete giriş yılından önce adet uydurulmaz");
        assertEquals(8, InventoryTimelineService.interpolate(anchors, 2024));
        assertEquals(8, InventoryTimelineService.interpolate(anchors, 2030));
    }

    @Test
    void dataFileMatchesCountriesJson() {
        Map<String, Country> byId = countries.stream().collect(Collectors.toMap(Country::getId, country -> country));
        service.data().countries().forEach((id, series) -> {
            assertTrue(byId.containsKey(id), "countries.json içinde olmayan ülke: " + id);
            Map<String, Map<String, Integer>> base = InventoryTimelineService.systemsOf(byId.get(id));
            if (series.systems() == null) return;
            series.systems().forEach((category, models) -> {
                assertTrue(InventoryTimelineService.CATEGORIES.contains(category), id + ": bilinmeyen kategori " + category);
                models.forEach((name, anchors) -> {
                    assertFalse(anchors.isEmpty(), id + " / " + name);
                    assertTrue(anchors.firstKey() >= 2010 && anchors.lastKey() <= 2030, id + " / " + name + ": yıl aralık dışında");
                    assertTrue(anchors.values().stream().allMatch(count -> count >= 0), id + " / " + name + ": negatif adet");
                    Integer current = base.get(category).get(name);
                    if (current == null) {
                        assertEquals(0, anchors.getOrDefault(2026, 0), id + " / " + name + ": 2026'da var ama countries.json'da yok");
                    }
                });
            });
        });
    }

    @Test
    void baseYearIsExactlyTheDatabaseInventory() {
        List<CountryResponse> current = service.forYear(countries, 2026);
        for (CountryResponse response : current) {
            Country source = find(response.id());
            assertEquals(source.getRank(), response.rank());
            assertEquals(source.getActivePersonnel(), response.activePersonnel());
            assertEquals(source.getLandForces().getMainBattleTanks(), response.landForces().getMainBattleTanks());
            assertEquals(source.getAirForces().getFighterAircraft(), response.airForces().getFighterAircraft());
            assertEquals(source.getNavalForces().getSubmarines(), response.navalForces().getSubmarines());
            assertEquals(source.getAirDefense().getStrategicLongRange(), response.airDefense().getStrategicLongRange());
            assertEquals(CountryTimeline.Era.CURRENT, response.timeline().era());
        }
    }

    @Test
    void everyYearIsConsistentForEveryCountry() {
        List<Integer> rankSlots = countries.stream().map(Country::getRank).sorted().toList();
        Map<String, CountryTimeline> previous = null;
        for (int year = 2010; year <= 2030; year++) {
            List<CountryResponse> result = service.forYear(countries, year);
            assertEquals(rankSlots, result.stream().map(CountryResponse::rank).toList(), year + ": sıra numaraları");
            for (CountryResponse country : result) {
                String label = country.id() + " " + year;
                CountryTimeline timeline = country.timeline();
                assertTrue(country.activePersonnel() >= 0, label);
                assertTrue(timeline.metrics().values().stream().allMatch(value -> value >= 0), label);
                assertTrue(timeline.powerScore() > 0 && timeline.powerScore() < 200, label);
                if (year != 2026) {
                    assertTrue(country.landForces().getMainBattleTanks().values().stream().allMatch(count -> count > 0), label);
                }
                if (previous == null) {
                    assertNull(timeline.changes(), label);
                } else {
                    CountryTimeline before = previous.get(country.id());
                    timeline.changes().forEach((metric, change) -> assertEquals(
                            timeline.metrics().get(metric) - before.metrics().get(metric), change, label + " " + metric));
                    timeline.systemChanges().forEach((category, changes) -> assertEquals(timeline.changes().get(category),
                            changes.values().stream().mapToInt(Integer::intValue).sum(), label + " " + category));
                }
            }
            previous = result.stream().collect(Collectors.toMap(CountryResponse::id, CountryResponse::timeline));
        }
    }

    @Test
    void knownProgrammesAppearInTheRightYears() {
        assertEquals(0, count("turkey", 2026, "fighterAircraft", "KAAN Block 10"));
        assertTrue(count("turkey", 2030, "fighterAircraft", "KAAN Block 10") > 0);
        assertTrue(count("turkey", 2030, "mainBattleTanks", "Altay") > count("turkey", 2026, "mainBattleTanks", "Altay"));
        assertEquals(0, count("turkey", 2010, "ucavAndDrones", "TB2"));
        assertTrue(count("turkey", 2020, "ucavAndDrones", "TB2") > 0);
        assertEquals(0, count("greece", 2015, "fighterAircraft", "Rafale"));
        assertTrue(count("greece", 2030, "fighterAircraft", "F-35") > 0);
        assertTrue(count("usa", 2030, "fighterAircraft", "F-35") > count("usa", 2020, "fighterAircraft", "F-35"));
        assertEquals(0, count("china", 2010, "aircraftCarriers", "Liaoning"));
        assertEquals(1, count("china", 2015, "aircraftCarriers", "Liaoning"));

        assertTrue(response("turkey", 2028).timeline().entered().stream().anyMatch(event -> event.name().contains("KAAN Block 10")));
        assertNotEquals(
                service.forYear(countries, 2010).stream().map(CountryResponse::id).toList(),
                service.forYear(countries, 2026).stream().map(CountryResponse::id).toList());
    }

    @Test
    void sourceCountriesAreNotModifiedAndResultIsDeterministic() throws Exception {
        String before = MAPPER.writeValueAsString(countries);
        String first = MAPPER.writeValueAsString(service.forYear(countries, 2030));
        assertEquals(first, MAPPER.writeValueAsString(service.forYear(countries, 2030)));
        assertEquals(before, MAPPER.writeValueAsString(countries));
    }

    @Test
    void outOfRangeYearIsRejected() {
        assertThrows(ApiException.class, () -> service.forYear(countries, 2009));
        assertThrows(ApiException.class, () -> service.forYear(countries, 2031));
    }

    @Test
    void countryWithoutTimelineEntryStillWorks() {
        Country unknown = new Country();
        unknown.setId("yeni-ulke");
        unknown.setName("Yeni Ülke");
        unknown.setRank(200);
        unknown.setActivePersonnel(1000);
        CountryResponse response = service.forYear(List.of(unknown), 2015).get(0);
        assertEquals(1000, response.activePersonnel());
        assertEquals(200, response.rank());
    }

    private static int count(String id, int year, String category, String nameFragment) {
        return service.snapshot(find(id), year).systems().get(category).entrySet().stream()
                .filter(model -> model.getKey().contains(nameFragment)).mapToInt(Map.Entry::getValue).sum();
    }

    private static CountryResponse response(String id, int year) {
        return service.forYear(countries, year).stream().filter(country -> country.id().equals(id)).findFirst().orElseThrow();
    }

    private static Country find(String id) {
        return countries.stream().filter(country -> country.getId().equals(id)).findFirst().orElseThrow();
    }

    /** Suriye envanteri 2024 sonunda çöktü; küçük 2026 tabanı geçmişteki sırasını ilk 20'ye taşımamalı. */
    @Test
    void collapsedInventoryDoesNotInflatePastRank() {
        CountryResponse syria = service.forYear(countries, 2015).stream().filter(c -> c.id().equals("syria")).findFirst().orElseThrow();
        assertTrue(syria.rank() > 20 && syria.rank() < 54, "2015 sırası: " + syria.rank());
        assertTrue(syria.airForces().getFighterAircraft().get("MiG-23ML / MF") > 0);
    }
}
