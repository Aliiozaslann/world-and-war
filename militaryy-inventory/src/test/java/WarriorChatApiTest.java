import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import model.ConflictZone;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import repository.ConflictZoneRepository;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Savaşçı panelinin anahtar tanımlı olmadığında kullandığı yerleşik motor. */
@SpringBootTest(classes = Main.class)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class WarriorChatApiTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired ConflictZoneRepository zones;

    private JsonNode chat(String mode, Object... fields) throws Exception {
        Map<String, Object> body = new HashMap<>(Map.of("mode", mode));
        for (int i = 0; i < fields.length; i += 2) body.put((String) fields[i], fields[i + 1]);
        String response = mvc.perform(post("/api/ai/warrior-chat").contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(body)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        JsonNode result = mapper.readTree(response);
        assertEquals("BUILT_IN", result.get("engine").asText());
        assertEquals(mode, result.get("mode").asText());
        assertTrue(result.get("sections").size() >= 2);
        for (JsonNode section : result.get("sections")) {
            assertFalse(section.get("body").asText().isBlank(), section.get("title").asText());
            assertFalse(section.get("body").asText().contains("null"), section.toString());
        }
        return result;
    }

    private static String pair(JsonNode result) {
        return result.at("/comparison/country1/id").asText() + "," + result.at("/comparison/country2/id").asText();
    }

    @Test
    void compareUsesInventoryValues() throws Exception {
        JsonNode result = chat("COMPARE", "country1Id", "turkey", "country2Id", "greece");
        assertEquals("turkey,greece", pair(result));
        assertTrue(result.get("answer").isNull());
        JsonNode personnel = result.at("/comparison/rows/0");
        assertEquals(425000, personnel.get("value1").asLong());
        assertEquals(142000, personnel.get("value2").asLong());
        assertEquals(1, personnel.get("leader").asInt());
        JsonNode domestic = result.at("/comparison/rows").get(result.at("/comparison/rows").size() - 1);
        assertEquals(80, domestic.get("value1").asInt());
        assertEquals(28, domestic.get("value2").asInt());
        assertTrue(result.at("/sections/0/body").asText().startsWith("Üstünlük: Türkiye."));
    }

    @Test
    void countAndRankDisagreementIsNotReportedAsClearWin() throws Exception {
        String verdict = chat("COMPARE", "country1Id", "north-korea", "country2Id", "uk").at("/sections/0/body").asText();
        assertTrue(verdict.startsWith("Tablo bölünmüş."), verdict);
    }

    @Test
    void countriesAreReadFromQuestion() throws Exception {
        assertEquals("turkey,greece", pair(chat("COMPARE", "userQuestion", "Türkiye'nin mi Yunanistan'ın mı ordusu daha güçlü?")));
        assertEquals("usa,china", pair(chat("COMPARE", "userQuestion", "abd ile çin")));
        assertEquals("south-korea,north-korea", pair(chat("COMPARE", "userQuestion", "güney kore kuzey kore'den güçlü mü")));
        assertEquals("usa,iran", pair(chat("COMPARE", "country1Id", "usa", "country2Id", "china", "userQuestion", "peki ya İran?")));

        JsonNode topic = chat("COMPARE", "country1Id", "usa", "country2Id", "china", "userQuestion", "Kimin tankı daha fazla?");
        assertTrue(topic.get("answer").asText().startsWith("• Ana muharebe tankı:"));
        assertFalse(topic.get("answer").asText().contains("Denizaltı"));

        JsonNode general = chat("COMPARE", "userQuestion", "Hangi ülke daha güçlü?");
        assertEquals("usa,russia", pair(general));
        assertTrue(general.get("answer").asText().contains("1. Amerika Birleşik Devletleri"));

        assertEquals("nigeria,egypt", pair(chat("COMPARE", "userQuestion", "Nijerya mı Mısır mı güçlü?")));
        assertTrue(chat("COMPARE", "userQuestion", "Venezuela mı Mısır mı güçlü?").get("answer").asText().contains("alınamayan: Venezuela"));
    }

    @Test
    void newsBriefSummarisesAndFiltersByCountry() throws Exception {
        JsonNode general = chat("NEWS_BRIEF");
        assertEquals(6, general.get("cards").size());
        assertEquals("Kritik", general.at("/cards/0/badge").asText());

        JsonNode ukraine = chat("NEWS_BRIEF", "userQuestion", "Ukrayna'daki son gelişmeler neler?");
        assertTrue(ukraine.get("title").asText().contains("Ukrayna"));
        ukraine.get("cards").forEach(card -> assertTrue((card.get("label").asText() + card.get("title").asText()).contains("Ukrayna"), card.toString()));

        assertTrue(chat("NEWS_BRIEF", "userQuestion", "zxqwv").get("answer").asText().contains("bulamadım"));
    }

    @Test
    void armsBriefSummarisesAndFiltersByCountry() throws Exception {
        JsonNode general = chat("ARMS_BRIEF", "userQuestion", "Son büyük silah alımlarını özetle");
        assertEquals("Küresel Silah Alımları", general.get("title").asText());
        assertEquals(6, general.get("cards").size());

        JsonNode turkey = chat("ARMS_BRIEF", "userQuestion", "Türkiye ne aldı?");
        assertTrue(turkey.get("cards").size() > 0);
        turkey.get("cards").forEach(card -> assertTrue(card.get("label").asText().contains("Türkiye"), card.toString()));

        JsonNode model = chat("ARMS_BRIEF", "userQuestion", "F-35");
        assertEquals("Silah Alımları: F-35", model.get("title").asText());
        model.get("cards").forEach(card -> assertTrue((card.get("title").asText() + card.get("body").asText()).contains("F-35"), card.toString()));
        assertEquals("Silah Alımları: uçağı", chat("ARMS_BRIEF", "userQuestion", "savaş uçağı alımları").get("title").asText());
    }

    @Test
    void conflictReturnsFourSectionsAndFacts() throws Exception {
        ConflictZone zone = zones.findAll().get(0);
        JsonNode result = chat("CONFLICT", "conflictId", zone.getId(), "userQuestion", "Bu savaş neden çıktı?");
        assertEquals(4, result.get("sections").size());
        assertEquals("Savaş Ne Zaman Başladı?", result.at("/sections/0/title").asText());
        assertEquals(zone.getParties(), result.at("/facts/0/value").asText());
        assertTrue(result.get("answer").asText().contains(zone.getRootCauses()));
    }

    @Test
    void invalidRequestsAreRejected() throws Exception {
        for (String body : new String[]{
                "{}", "{\"mode\":\"YOK\"}", "{\"mode\":\"CONFLICT\"}",
                "{\"mode\":\"COMPARE\",\"country1Id\":\"usa\",\"country2Id\":\"USA\"}",
                "{\"mode\":\"NEWS_BRIEF\",\"userQuestion\":\"" + "a".repeat(501) + "\"}"}) {
            mvc.perform(post("/api/ai/warrior-chat").contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isBadRequest());
        }
        for (String body : new String[]{"{\"mode\":\"CONFLICT\",\"conflictId\":999999}", "{\"mode\":\"COMPARE\",\"country1Id\":\"yok\"}"}) {
            mvc.perform(post("/api/ai/warrior-chat").contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isNotFound());
        }
    }

    @Test
    void unknownAddressIsNotReportedAsServerError() throws Exception {
        mvc.perform(post("/api/ai/yok").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isNotFound());
    }

    /** Yerli sanayi oranı hem sayfada hem sunucuda tutuluyor; biri değişip diğeri unutulursa bu test düşer. */
    @Test
    void domesticIndexMatchesHomePage() throws Exception {
        String page = Files.readString(Path.of("src/main/resources/static/index.html"));
        String table = page.substring(page.indexOf("const DOMESTIC_DEFENSE_INDEX = {"));
        Matcher entries = Pattern.compile("\"([a-z-]+)\":\\s*(\\d+)").matcher(table.substring(0, table.indexOf("};")));
        Map<String, Integer> expected = new HashMap<>();
        while (entries.find()) expected.put(entries.group(1), Integer.valueOf(entries.group(2)));

        Class<?> index = Class.forName("service.DomesticDefenseIndex");
        var field = index.getDeclaredField("RATIOS");
        field.setAccessible(true);
        assertEquals(expected, field.get(null));
    }
}
