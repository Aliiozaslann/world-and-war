import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.charset.StandardCharsets;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(classes = Main.class)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CountryTimelineApiTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;

    @Test
    void responseWithoutYearKeepsItsShape() throws Exception {
        mvc.perform(get("/api/countries/turkey"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rank", is(8)))
                .andExpect(jsonPath("$.timeline").doesNotExist());
        assertEquals(json("/api/countries").size(), json("/api/countries?year=2026").size());
    }

    @Test
    void yearChangesInventoryRankingAndEra() throws Exception {
        JsonNode past = json("/api/countries/turkey?year=2010");
        JsonNode now = json("/api/countries/turkey?year=2026");
        JsonNode future = json("/api/countries/turkey?year=2030");
        assertEquals("HISTORICAL", past.at("/timeline/era").asText());
        assertEquals("CURRENT", now.at("/timeline/era").asText());
        assertEquals("PROJECTION", future.at("/timeline/era").asText());
        assertTrue(past.at("/timeline/metrics/ucavAndDrones").asInt() < now.at("/timeline/metrics/ucavAndDrones").asInt());
        assertTrue(future.at("/airForces/fighterAircraft").toString().contains("KAAN"));
        assertFalse(past.at("/timeline").has("changes"), "2010'un karşılaştırılacağı yıl yok");
        assertTrue(future.at("/timeline").has("changes"));
        // Liste ve tek ülke uç noktası aynı sonucu verir
        for (JsonNode country : json("/api/countries?year=2030")) {
            if (country.path("id").asText().equals("turkey")) assertEquals(future, country);
        }
    }

    @Test
    void invalidYearsAndUnknownCountry() throws Exception {
        for (String year : new String[]{"2009", "2031", "abc"}) {
            mvc.perform(get("/api/countries").param("year", year)).andExpect(status().isBadRequest());
        }
        mvc.perform(get("/api/countries/atlantis").param("year", "2020")).andExpect(status().isNotFound());
    }

    @Test
    void armsDealSummaryAcceptsAnySpelling() throws Exception {
        JsonNode reference = json("/api/arms-deals/summary?country=TR&year=2026");
        assertTrue(reference.at("/imports/total").asInt() > 0);
        assertTrue(reference.at("/exports/total").asInt() > 0);
        for (String name : new String[]{"turkey", "Türkiye", "TÜRKİYE", "tur"}) {
            JsonNode other = read(mvc.perform(get("/api/arms-deals/summary").param("country", name))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray());
            assertEquals(reference.get("deals"), other.get("deals"), name);
            assertEquals(reference.get("imports"), other.get("imports"), name);
        }
        mvc.perform(get("/api/arms-deals").param("country", "greece"))
                .andExpect(jsonPath("$", hasSize(json("/api/arms-deals/summary?country=greece").get("deals").size())));
    }

    @Test
    void armsDealSummaryTotalsMatchItsDeals() throws Exception {
        for (String country : new String[]{"turkey", "usa", "greece"}) {
            JsonNode body = json("/api/arms-deals/summary?country=" + country + "&year=2025");
            int imports = 0, delivered = 0, contracted = 0, negotiation = 0, testing = 0, inForce = 0;
            long value = 0;
            for (JsonNode deal : body.get("deals")) {
                String state = deal.get("status").asText();
                boolean signed = state.equals("DELIVERED") || state.equals("CONTRACTED");
                int year = Integer.parseInt(deal.get("dealDate").asText("9999").substring(0, 4));
                assertEquals(signed && year <= 2025, deal.get("inForce").asBoolean());
                if (deal.get("direction").asText().equals("EXPORT")) continue;
                imports++;
                switch (state) {
                    case "DELIVERED" -> delivered++;
                    case "CONTRACTED" -> contracted++;
                    case "IN_NEGOTIATION" -> negotiation++;
                    default -> testing++;
                }
                if (deal.get("inForce").asBoolean()) inForce++;
                if (signed) value += deal.get("estimatedValueUsd").asLong(0);
            }
            JsonNode stats = body.get("imports");
            assertEquals(imports, stats.get("total").asInt(), country);
            assertEquals(delivered, stats.get("delivered").asInt(), country);
            assertEquals(contracted, stats.get("contracted").asInt(), country);
            assertEquals(negotiation, stats.get("negotiation").asInt(), country);
            assertEquals(testing, stats.get("testing").asInt(), country);
            assertEquals(inForce, stats.get("inForce").asInt(), country);
            assertEquals(value, stats.get("estimatedValueUsd").asLong(), country);
        }
    }

    @Test
    void armsDealSummaryForCountryWithoutRecordsAndMissingCountry() throws Exception {
        mvc.perform(get("/api/arms-deals/summary").param("country", "honduras"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deals", hasSize(0)))
                .andExpect(jsonPath("$.imports.total", is(0)));
        mvc.perform(get("/api/arms-deals/summary")).andExpect(status().isBadRequest());
    }

    private JsonNode json(String path) throws Exception {
        return read(mvc.perform(get(path)).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray());
    }

    private JsonNode read(byte[] body) throws Exception {
        return mapper.readTree(new String(body, StandardCharsets.UTF_8));
    }
}
