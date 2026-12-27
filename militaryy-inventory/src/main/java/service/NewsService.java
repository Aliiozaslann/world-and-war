package service;

import dto.NewsItemRequest;
import exception.ApiException;
import model.NewsCategory;
import model.NewsItem;
import model.SeverityLevel;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import repository.NewsItemRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;

@Service
public class NewsService {

    private final NewsItemRepository repository;

    public NewsService(NewsItemRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public List<NewsItem> search(NewsCategory category, SeverityLevel severity, String country, String query, boolean includeInactive) {
        return repository.findAllByOrderByPublishedAtDescIdDesc().stream()
                .filter(item -> includeInactive || item.isActive())
                .filter(item -> category == null || item.getCategory() == category)
                .filter(item -> severity == null || item.getSeverityLevel() == severity)
                .filter(item -> SearchText.anyEquals(country, item.getCountryCode(), item.getRelatedCountryId()))
                .filter(item -> SearchText.anyContains(query, item.getTitle(), item.getSummary(), item.getContent(), item.getSourceName()))
                .toList();
    }

    @Transactional(readOnly = true)
    public NewsItem get(Long id, boolean includeInactive) {
        return repository.findById(id)
                .filter(item -> includeInactive || item.isActive())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Haber bulunamadı"));
    }

    @Transactional
    public NewsItem create(NewsItemRequest request) {
        return repository.save(apply(new NewsItem(), request));
    }

    @Transactional
    public NewsItem update(Long id, NewsItemRequest request) {
        return repository.save(apply(get(id, true), request));
    }

    @Transactional
    public void delete(Long id) {
        repository.delete(get(id, true));
    }

    private NewsItem apply(NewsItem item, NewsItemRequest request) {
        String code = SearchText.trimToNull(request.countryCode());
        String countryId = SearchText.trimToNull(request.relatedCountryId());
        item.setTitle(request.title().trim());
        item.setSummary(SearchText.trimToNull(request.summary()));
        item.setContent(SearchText.trimToNull(request.content()));
        item.setCategory(request.category());
        item.setCountryCode(code == null ? null : code.toLowerCase(Locale.ROOT));
        item.setRelatedCountryId(countryId == null ? null : countryId.toLowerCase(Locale.ROOT));
        item.setSourceName(SearchText.trimToNull(request.sourceName()));
        item.setSourceUrl(SearchText.trimToNull(request.sourceUrl()));
        item.setSeverityLevel(request.severityLevel());
        if (request.publishedAt() != null) item.setPublishedAt(request.publishedAt());
        else if (item.getPublishedAt() == null) item.setPublishedAt(LocalDateTime.now());
        if (request.isActive() != null) item.setActive(request.isActive());
        return item;
    }
}
