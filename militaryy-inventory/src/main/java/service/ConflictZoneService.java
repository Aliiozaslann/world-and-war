package service;

import dto.ConflictZoneRequest;
import exception.ApiException;
import model.ConflictStatus;
import model.ConflictZone;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import repository.ConflictZoneRepository;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class ConflictZoneService {

    private final ConflictZoneRepository repository;

    public ConflictZoneService(ConflictZoneRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public List<ConflictZone> search(ConflictStatus status, String region, String country, String query) {
        return repository.findAllByOrderByLastUpdatedDescIdAsc().stream()
                .filter(zone -> status == null || zone.getStatus() == status)
                .filter(zone -> SearchText.anyEquals(region, zone.getRegion()))
                .filter(zone -> SearchText.anyContains(country, zone.getName(), zone.getParties()))
                .filter(zone -> SearchText.anyContains(query, zone.getName(), zone.getRegion(), zone.getParties(), zone.getFrontlineSummary()))
                .toList();
    }

    @Transactional(readOnly = true)
    public ConflictZone get(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Çatışma bölgesi bulunamadı"));
    }

    @Transactional
    public ConflictZone create(ConflictZoneRequest request) {
        return repository.save(apply(new ConflictZone(), request));
    }

    @Transactional
    public ConflictZone update(Long id, ConflictZoneRequest request) {
        return repository.save(apply(get(id), request));
    }

    @Transactional
    public void delete(Long id) {
        repository.delete(get(id));
    }

    private ConflictZone apply(ConflictZone zone, ConflictZoneRequest request) {
        if ((request.latitude() == null) != (request.longitude() == null)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Enlem ve boylam birlikte girilmelidir");
        }
        zone.setName(request.name().trim());
        zone.setRegion(request.region().trim());
        zone.setParties(request.parties().trim());
        zone.setStatus(request.status());
        zone.setFrontlineSummary(SearchText.trimToNull(request.frontlineSummary()));
        zone.setCasualtyEstimateNote(SearchText.trimToNull(request.casualtyEstimateNote()));
        zone.setStartInfo(SearchText.trimToNull(request.startInfo()));
        zone.setRootCauses(SearchText.trimToNull(request.rootCauses()));
        zone.setOutlook(SearchText.trimToNull(request.outlook()));
        zone.setLatitude(request.latitude());
        zone.setLongitude(request.longitude());
        zone.setLastUpdated(request.lastUpdated() != null ? request.lastUpdated() : LocalDateTime.now());
        return zone;
    }
}
