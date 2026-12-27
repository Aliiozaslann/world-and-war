import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(classes = Main.class)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class NewsCenterApiTest {

    private static final String KEY = "test-admin-key";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;

    @Test
    void seedIsLoadedAndExistingEndpointsStillWork() throws Exception {
        for (String path : new String[]{"/api/news", "/api/conflicts", "/api/arms-deals", "/api/countries", "/api/weapons"}) {
            mvc.perform(get(path)).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(greaterThan(5))));
        }
    }

    @Test
    void filtersAndTurkishInsensitiveSearch() throws Exception {
        mvc.perform(get("/api/news").param("category", "ARMS_DEAL").param("country", "TR"))
                .andExpect(jsonPath("$", hasSize(greaterThan(0))))
                .andExpect(jsonPath("$[*].category", everyItem(is("ARMS_DEAL"))))
                .andExpect(jsonPath("$[*].countryCode", everyItem(is("tr"))));
        mvc.perform(get("/api/arms-deals").param("seller", "ingiltere")).andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(get("/api/arms-deals").param("seller", "turkiye"))
                .andExpect(jsonPath("$", hasSize(greaterThan(0))))
                .andExpect(jsonPath("$[*].sellerCountry", everyItem(is("Türkiye"))));
        mvc.perform(get("/api/conflicts").param("status", "FROZEN"))
                .andExpect(jsonPath("$", hasSize(greaterThan(0))))
                .andExpect(jsonPath("$[*].status", everyItem(is("FROZEN"))));
        mvc.perform(get("/api/conflicts").param("country", "israil")).andExpect(jsonPath("$", hasSize(greaterThan(0))));
        mvc.perform(get("/api/news").param("category", "YOK")).andExpect(status().isBadRequest());
    }

    @Test
    void writesRequireAdminKeyAndCrudWorks() throws Exception {
        crud("/api/news", "{\"title\":\"Deneme\",\"category\":\"GEOPOLITICS\",\"severityLevel\":\"LOW\",\"isActive\":true}", "title");
        crud("/api/conflicts", "{\"name\":\"Deneme\",\"region\":\"R\",\"parties\":\"A / B\",\"status\":\"ACTIVE\"}", "name");
        crud("/api/arms-deals", "{\"systemName\":\"Deneme\",\"buyerCountry\":\"A\",\"sellerCountry\":\"B\",\"status\":\"TESTING\"}", "systemName");
    }

    @Test
    void inactiveNewsIsHiddenFromPublic() throws Exception {
        long id = create("/api/news", "{\"title\":\"Taslak\",\"category\":\"GEOPOLITICS\",\"severityLevel\":\"LOW\",\"isActive\":false}");
        mvc.perform(get("/api/news").param("q", "taslak")).andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(get("/api/news/" + id)).andExpect(status().isNotFound());
        mvc.perform(get("/api/news").param("includeInactive", "true")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/news").param("includeInactive", "true").param("q", "taslak").header("X-Admin-Key", KEY))
                .andExpect(jsonPath("$", hasSize(1))).andExpect(jsonPath("$[0].isActive", is(false)));
        mvc.perform(delete("/api/news/" + id).header("X-Admin-Key", KEY)).andExpect(status().isOk());
    }

    @Test
    void invalidInputIsRejected() throws Exception {
        mvc.perform(json(post("/api/news"), "{\"title\":\"x\",\"category\":\"GEOPOLITICS\",\"severityLevel\":\"LOW\",\"sourceUrl\":\"javascript:alert(1)\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.sourceUrl").exists());
        mvc.perform(json(post("/api/conflicts"), "{\"name\":\"x\",\"region\":\"r\",\"parties\":\"p\",\"status\":\"ACTIVE\",\"latitude\":91,\"longitude\":0}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.latitude").exists());
        mvc.perform(json(post("/api/arms-deals"), "{\"systemName\":\"x\",\"buyerCountry\":\"A\",\"sellerCountry\":\"B\",\"status\":\"TESTING\",\"quantity\":-1}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.quantity").exists());
    }

    private void crud(String path, String body, String nameField) throws Exception {
        mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isUnauthorized());
        long id = create(path, body);
        String item = path + "/" + id;
        String changed = body.replace("Deneme", "Güncel");
        mvc.perform(put(item).contentType(MediaType.APPLICATION_JSON).content(changed)).andExpect(status().isUnauthorized());
        mvc.perform(json(put(item), changed)).andExpect(status().isOk());
        mvc.perform(get(item)).andExpect(jsonPath("$." + nameField, is("Güncel")));
        mvc.perform(delete(item)).andExpect(status().isUnauthorized());
        mvc.perform(delete(item).header("X-Admin-Key", KEY)).andExpect(status().isOk());
        mvc.perform(get(item)).andExpect(status().isNotFound());
    }

    private long create(String path, String body) throws Exception {
        String response = mvc.perform(json(post(path), body)).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        JsonNode node = mapper.readTree(response);
        return node.get("id").asLong();
    }

    private MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body) {
        return request.header("X-Admin-Key", KEY).contentType(MediaType.APPLICATION_JSON).content(body);
    }
}
