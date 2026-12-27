package service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dto.WarriorAnalysisResponse.Engine;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Collections;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Predicate;

/**
 * OpenAI ya da Gemini'den JSON biçiminde analiz ister. Anahtar yoksa, saatlik sınır dolduysa ya da istek başarısızsa
 * boş sonuç döndürür; çağıran yerleşik motora geçer.
 */
@Component
class LlmClient {

    private static final Logger log = LoggerFactory.getLogger(LlmClient.class);

    private static final int CACHE_SIZE = 200;

    record Result<T>(Engine engine, T value) {}

    private final RestClient http;
    private final ObjectMapper objectMapper;
    private final String openAiKey;
    private final String openAiModel;
    private final String openAiUrl;
    private final String geminiKey;
    private final String geminiModel;
    private final String geminiUrl;
    private final int maxRequestsPerHour;
    private final Deque<Instant> recentRequests = new ArrayDeque<>();

    // Aynı veriyle aynı soru için modele yeniden ücretli istek gönderilmez; kayıt değişince istem de değişir
    private final Map<String, Result<?>> cache = Collections.synchronizedMap(new LinkedHashMap<>(16, .75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Result<?>> eldest) {
            return size() > CACHE_SIZE;
        }
    });

    LlmClient(
            ObjectMapper objectMapper,
            @Value("${app.ai.openai.api-key:}") String openAiKey,
            @Value("${app.ai.openai.model:}") String openAiModel,
            @Value("${app.ai.openai.base-url:}") String openAiUrl,
            @Value("${app.ai.gemini.api-key:}") String geminiKey,
            @Value("${app.ai.gemini.model:}") String geminiModel,
            @Value("${app.ai.gemini.base-url:}") String geminiUrl,
            @Value("${app.ai.max-requests-per-hour:60}") int maxRequestsPerHour) {
        this.objectMapper = objectMapper;
        this.openAiKey = openAiKey.trim();
        this.openAiModel = openAiModel;
        this.openAiUrl = openAiUrl;
        this.geminiKey = geminiKey.trim();
        this.geminiModel = geminiModel;
        this.geminiUrl = geminiUrl;
        this.maxRequestsPerHour = maxRequestsPerHour;
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
        factory.setReadTimeout(Duration.ofSeconds(45));
        this.http = RestClient.builder().requestFactory(factory).build();
    }

    <T> Optional<Result<T>> ask(String instructions, String prompt, Class<T> type, Predicate<T> complete) {
        if (openAiKey.isEmpty() && geminiKey.isEmpty()) return Optional.empty();
        String key = instructions + "\n" + prompt;
        Result<?> cached = cache.get(key);
        if (cached != null) return Optional.of(new Result<>(cached.engine(), type.cast(cached.value())));
        if (!reserveRequest()) return Optional.empty();
        Optional<Result<T>> result = send(instructions, prompt, type, complete);
        result.ifPresent(value -> cache.put(key, value));
        return result;
    }

    /** Uç noktalar herkese açık olduğundan ücretli istek sayısı saatlik olarak sınırlanır. */
    private synchronized boolean reserveRequest() {
        Instant now = Instant.now();
        while (!recentRequests.isEmpty() && recentRequests.peek().isBefore(now.minus(Duration.ofHours(1)))) recentRequests.poll();
        if (recentRequests.size() >= maxRequestsPerHour) return false;
        recentRequests.add(now);
        return true;
    }

    private <T> Optional<Result<T>> send(String instructions, String prompt, Class<T> type, Predicate<T> complete) {
        Engine engine = openAiKey.isEmpty() ? Engine.GEMINI : Engine.OPENAI;
        try {
            String json = engine == Engine.OPENAI ? askOpenAi(instructions, prompt) : askGemini(instructions, prompt);
            T value = objectMapper.readValue(json, type);
            if (value != null && complete.test(value)) return Optional.of(new Result<>(engine, value));
            log.warn("{} yanıtında eksik bölüm var, yerleşik analiz motoru kullanılıyor", engine);
        } catch (RestClientResponseException e) {
            // Yanıt gövdesi sağlayıcıya göre hassas ayrıntı içerebilir; yalnızca durum kodu yazılır
            log.warn("{} isteği {} ile reddedildi, yerleşik analiz motoru kullanılıyor", engine, e.getStatusCode());
        } catch (Exception e) {
            log.warn("{} yanıtı alınamadı ({}), yerleşik analiz motoru kullanılıyor", engine, e.getClass().getSimpleName());
        }
        return Optional.empty();
    }

    private String askOpenAi(String instructions, String prompt) {
        Map<String, Object> body = Map.of(
                "model", openAiModel,
                "response_format", Map.of("type", "json_object"),
                "messages", List.of(
                        Map.of("role", "system", "content", instructions),
                        Map.of("role", "user", "content", prompt)));
        JsonNode response = http.post().uri(openAiUrl + "/v1/chat/completions")
                .headers(headers -> headers.setBearerAuth(openAiKey))
                .contentType(MediaType.APPLICATION_JSON).body(body)
                .retrieve().body(JsonNode.class);
        return response.at("/choices/0/message/content").asText();
    }

    private String askGemini(String instructions, String prompt) {
        Map<String, Object> body = Map.of(
                "systemInstruction", Map.of("parts", List.of(Map.of("text", instructions))),
                "contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", prompt)))),
                "generationConfig", Map.of("responseMimeType", "application/json"));
        JsonNode response = http.post().uri(geminiUrl + "/v1beta/models/{model}:generateContent", geminiModel)
                .header("x-goog-api-key", geminiKey)
                .contentType(MediaType.APPLICATION_JSON).body(body)
                .retrieve().body(JsonNode.class);
        return response.at("/candidates/0/content/parts/0/text").asText();
    }
}
