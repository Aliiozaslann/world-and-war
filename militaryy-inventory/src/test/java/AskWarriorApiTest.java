import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import model.ConflictStatus;
import model.ConflictZone;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import repository.ConflictZoneRepository;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AskWarriorApiTest {

    private static JsonNode ask(MockMvc mvc, ObjectMapper mapper, Long id, String question) throws Exception {
        String body = mapper.writeValueAsString(question == null ? Map.of("conflictId", id) : Map.of("conflictId", id, "userQuestion", question));
        String response = mvc.perform(post("/api/ai/ask-warrior").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        return mapper.readTree(response);
    }

    @Nested
    @SpringBootTest(classes = Main.class)
    @AutoConfigureMockMvc
    @ActiveProfiles("test")
    class WithoutApiKey {

        @Autowired MockMvc mvc;
        @Autowired ObjectMapper mapper;
        @Autowired ConflictZoneRepository zones;

        @Test
        void everySeededConflictGetsFourFilledSections() throws Exception {
            assertTrue(zones.count() >= 100);
            for (ConflictZone zone : zones.findAll()) {
                JsonNode result = ask(mvc, mapper, zone.getId(), null);
                assertEquals("BUILT_IN", result.get("engine").asText());
                assertEquals(4, result.get("sections").size());
                for (JsonNode section : result.get("sections")) {
                    String text = section.get("body").asText();
                    assertTrue(text.length() > 60, zone.getName() + " / " + section.get("title"));
                    assertFalse(text.contains("null"), zone.getName());
                }
                assertTrue(result.get("sections").get(0).get("body").asText().contains(zone.getStartInfo()));
                assertTrue(result.get("answer").isNull());
            }
        }

        @Test
        void sparseConflictStillGetsAnswer() throws Exception {
            ConflictZone zone = new ConflictZone();
            zone.setName("Boş Kayıt");
            zone.setRegion("Deneme");
            zone.setParties("A / B");
            zone.setStatus(ConflictStatus.REGIONAL_TENSION);
            zone.setLastUpdated(LocalDateTime.now());
            Long id = zones.save(zone).getId();
            try {
                JsonNode result = ask(mvc, mapper, id, "Kuantum fiziği nedir?");
                result.get("sections").forEach(section -> assertTrue(section.get("body").asText().length() > 60));
                assertTrue(result.get("answer").asText().contains("güvenilir bir yanıt veremiyorum"));
            } finally {
                zones.deleteById(id);
            }
        }

        @Test
        void questionIsAnsweredFromRecord() throws Exception {
            ConflictZone zone = zones.findAll().stream().filter(item -> item.getName().equals("Sudan İç Savaşı")).findFirst().orElseThrow();
            assertTrue(ask(mvc, mapper, zone.getId(), "Bu savaş neden çıktı?").get("answer").asText().contains(zone.getRootCauses()));
            assertTrue(ask(mvc, mapper, zone.getId(), "KAÇ KİŞİ ÖLDÜ?").get("answer").asText().contains(zone.getCasualtyEstimateNote()));
        }

        @Test
        void invalidRequestsAreRejected() throws Exception {
            for (String body : new String[]{"{}", "bozuk", "{\"conflictId\":1,\"userQuestion\":\"" + "a".repeat(501) + "\"}"}) {
                mvc.perform(post("/api/ai/ask-warrior").contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isBadRequest());
            }
            mvc.perform(post("/api/ai/ask-warrior").contentType(MediaType.APPLICATION_JSON).content("{\"conflictId\":999999}"))
                    .andExpect(status().isNotFound());
        }
    }

    /** Gerçek sağlayıcı yerine yerel sahte sunucu kullanır; dış ağa istek gitmez. */
    abstract static class WithStub {
        static final AtomicInteger calls = new AtomicInteger();
        static volatile int stubStatus;
        static volatile String stubBody;
        static volatile String authorization;
        static final HttpServer server = start();

        @Autowired MockMvc mvc;
        @Autowired ObjectMapper mapper;
        @Autowired ConflictZoneRepository zones;

        static HttpServer start() {
            try {
                HttpServer http = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
                http.createContext("/", exchange -> {
                    calls.incrementAndGet();
                    authorization = exchange.getRequestURI() + " " + exchange.getRequestHeaders().getFirst("Authorization")
                            + " " + exchange.getRequestHeaders().getFirst("x-goog-api-key");
                    exchange.getRequestBody().readAllBytes();
                    byte[] bytes = stubBody.getBytes(StandardCharsets.UTF_8);
                    exchange.getResponseHeaders().add("Content-Type", "application/json");
                    exchange.sendResponseHeaders(stubStatus, bytes.length);
                    exchange.getResponseBody().write(bytes);
                    exchange.close();
                });
                http.start();
                return http;
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }

        static String url() { return "http://127.0.0.1:" + server.getAddress().getPort(); }

        @BeforeEach
        void reset() { calls.set(0); }

        Long zone(int index) { return zones.findAll().get(index).getId(); }

        static final String ANALYSIS = "{\\\"start\\\":\\\"s\\\",\\\"causes\\\":\\\"c\\\",\\\"losses\\\":\\\"l\\\",\\\"outlook\\\":\\\"o\\\",\\\"answer\\\":\\\"a\\\"}";
    }

    @Nested
    @SpringBootTest(classes = Main.class, properties = {"app.ai.openai.api-key=sahte", "app.ai.gemini.api-key=sahte-g", "app.ai.max-requests-per-hour=4"})
    @AutoConfigureMockMvc
    @ActiveProfiles("test")
    class WithOpenAi extends WithStub {

        @DynamicPropertySource
        static void stub(DynamicPropertyRegistry registry) { registry.add("app.ai.openai.base-url", WithStub::url); }

        @Test
        void usesModelCachesAndFallsBackOnFailure() throws Exception {
            stubStatus = 200;
            stubBody = "{\"choices\":[{\"message\":{\"content\":\"" + ANALYSIS + "\"}}]}";
            assertEquals("OPENAI", ask(mvc, mapper, zone(0), null).get("engine").asText());
            assertEquals("/v1/chat/completions Bearer sahte null", authorization);
            ask(mvc, mapper, zone(0), null);
            assertEquals(1, calls.get(), "aynı istek önbellekten gelmeli");
            assertEquals("a", ask(mvc, mapper, zone(0), "Soru").get("answer").asText());

            stubStatus = 500;
            assertEquals("BUILT_IN", ask(mvc, mapper, zone(1), null).get("engine").asText());
            stubStatus = 200;
            stubBody = "{\"choices\":[{\"message\":{\"content\":\"JSON değil\"}}]}";
            assertEquals("BUILT_IN", ask(mvc, mapper, zone(2), null).get("engine").asText());
            assertEquals(4, calls.get());
            assertEquals("BUILT_IN", ask(mvc, mapper, zone(3), null).get("engine").asText());
            assertEquals(4, calls.get(), "saatlik sınırdan sonra istek gitmemeli");
        }
    }

    @Nested
    @SpringBootTest(classes = Main.class, properties = {"app.ai.gemini.api-key=sahte-g"})
    @AutoConfigureMockMvc
    @ActiveProfiles("test")
    class WithGemini extends WithStub {

        @DynamicPropertySource
        static void stub(DynamicPropertyRegistry registry) { registry.add("app.ai.gemini.base-url", WithStub::url); }

        @Test
        void usesGeminiWhenOnlyItsKeyIsSet() throws Exception {
            stubStatus = 200;
            stubBody = "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"" + ANALYSIS + "\"}]}}]}";
            assertEquals("GEMINI", ask(mvc, mapper, zone(0), null).get("engine").asText());
            assertEquals("/v1beta/models/gemini-3.8-flash:generateContent null sahte-g", authorization);
        }
    }

    @Nested
    @SpringBootTest(classes = Main.class, properties = {"app.ai.openai.api-key=sahte", "app.ai.max-requests-per-hour=2"})
    @AutoConfigureMockMvc
    @ActiveProfiles("test")
    class ChatWithOpenAi extends WithStub {

        @DynamicPropertySource
        static void stub(DynamicPropertyRegistry registry) { registry.add("app.ai.openai.base-url", WithStub::url); }

        private JsonNode compare() throws Exception {
            String response = mvc.perform(post("/api/ai/warrior-chat").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"mode\":\"COMPARE\",\"country1Id\":\"usa\",\"country2Id\":\"china\"}"))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
            return mapper.readTree(response);
        }

        @Test
        void modelWritesProseButTableStaysFromDatabase() throws Exception {
            stubStatus = 200;
            stubBody = "{\"choices\":[{\"message\":{\"content\":\"{\\\"sections\\\":[\\\"tek\\\"],\\\"answer\\\":null}\"}}]}";
            assertEquals("BUILT_IN", compare().get("engine").asText(), "eksik bölümlü yanıt kullanılmamalı");

            stubBody = "{\"choices\":[{\"message\":{\"content\":\"{\\\"sections\\\":[\\\"m1\\\",\\\"m2\\\",\\\"m3\\\",\\\"m4\\\"],\\\"answer\\\":null}\"}}]}";
            JsonNode result = compare();
            assertEquals("OPENAI", result.get("engine").asText());
            assertEquals("m1", result.at("/sections/0/body").asText());
            assertEquals(1390000, result.at("/comparison/rows/0/value1").asLong());
            assertEquals("OPENAI", compare().get("engine").asText());
            assertEquals(2, calls.get(), "aynı istek önbellekten gelmeli");
        }
    }

    @AfterAll
    static void stopStub() { WithStub.server.stop(0); }
}
