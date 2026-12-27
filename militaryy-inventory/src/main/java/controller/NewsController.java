package controller;

import dto.NewsItemRequest;
import exception.ApiException;
import model.NewsCategory;
import model.NewsItem;
import model.SeverityLevel;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import security.AdminAuthService;
import service.AuditService;
import service.NewsService;

import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/news")
public class NewsController {

    private final NewsService newsService;
    private final AdminAuthService adminAuthService;
    private final AuditService auditService;

    public NewsController(NewsService newsService, AdminAuthService adminAuthService, AuditService auditService) {
        this.newsService = newsService;
        this.adminAuthService = adminAuthService;
        this.auditService = auditService;
    }

    /** Pasif haberler yalnızca yönetici anahtarıyla ve includeInactive=true ile listelenir. */
    @GetMapping
    public List<NewsItem> search(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @RequestParam(required = false) NewsCategory category,
            @RequestParam(required = false) SeverityLevel severity,
            @RequestParam(required = false) String country,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "false") boolean includeInactive) {
        if (includeInactive) requireAdmin(adminKey);
        return newsService.search(category, severity, country, q, includeInactive);
    }

    @GetMapping("/{id}")
    public NewsItem getById(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @PathVariable Long id) {
        return newsService.get(id, adminAuthService.isAuthorized(adminKey));
    }

    @PostMapping
    public ResponseEntity<NewsItem> create(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @Valid @RequestBody NewsItemRequest request) {
        requireAdmin(adminKey);
        NewsItem saved = newsService.create(request);
        auditService.record("NEWS_CREATE", String.valueOf(saved.getId()), "SUCCESS");
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PutMapping("/{id}")
    public NewsItem update(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @PathVariable Long id,
            @Valid @RequestBody NewsItemRequest request) {
        requireAdmin(adminKey);
        NewsItem updated = newsService.update(id, request);
        auditService.record("NEWS_UPDATE", String.valueOf(id), "SUCCESS");
        return updated;
    }

    @DeleteMapping("/{id}")
    public Map<String, Long> delete(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey,
            @PathVariable Long id) {
        requireAdmin(adminKey);
        newsService.delete(id);
        auditService.record("NEWS_DELETE", String.valueOf(id), "SUCCESS");
        return Map.of("deleted", id);
    }

    private void requireAdmin(String adminKey) {
        if (!adminAuthService.isAuthorized(adminKey)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Yetkisiz erişim");
        }
    }
}
