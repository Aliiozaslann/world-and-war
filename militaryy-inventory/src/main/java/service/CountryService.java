package service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import exception.ApiException;
import jakarta.annotation.PostConstruct;
import model.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import repository.CountryRepository;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.HashSet;

@Service
public class CountryService {

    private static final Logger log = LoggerFactory.getLogger(CountryService.class);
    private static final int MAX_INVENTORY_COUNT = 10_000_000;

    private final CountryRepository countryRepository;
    private final ObjectMapper objectMapper;

    public CountryService(CountryRepository countryRepository, ObjectMapper objectMapper) {
        this.countryRepository = countryRepository;
        this.objectMapper = objectMapper;
    }

    /**
     * countries.json'ı veritabanına yansıtır: eksik ülkeleri ekler, daha önce bu dosyadan yüklenip elle
     * değiştirilmemiş kayıtları yeni sürüme günceller. Yönetici panelinden düzenlenmiş ülkelere dokunmaz.
     */
    @PostConstruct
    @Transactional
    public void synchronizeSeed() {
        List<Country> loaded = read("/data/countries.json", new TypeReference<>() {});
        validateDataset(loaded);
        Map<String, Set<String>> history = read("/data/countries_seed_history.json", new TypeReference<>() {});
        List<Country> changed = new ArrayList<>();
        List<String> edited = new ArrayList<>();
        int added = 0;
        for (Country seed : loaded) {
            seed.setId(normalizeId(seed.getId()));
            seed.setSeedFingerprint(SeedFingerprint.of(seed));
            Country stored = countryRepository.findById(seed.getId()).orElse(null);
            if (stored == null) {
                added++;
                changed.add(seed);
            } else if (!seed.getSeedFingerprint().equals(stored.getSeedFingerprint())) {
                String content = SeedFingerprint.of(stored);
                boolean untouched = content.equals(stored.getSeedFingerprint())
                        || content.equals(seed.getSeedFingerprint())
                        || history.getOrDefault(seed.getId(), Set.of()).contains(content);
                if (untouched) changed.add(seed);
                else edited.add(seed.getId());
            }
        }
        countryRepository.saveAll(changed);
        log.info("Ülke veri seti eşitlendi: {} kayıt, {} yeni, {} güncellendi", loaded.size(), added, changed.size() - added);
        if (!edited.isEmpty()) log.warn("Elle düzenlenmiş ülkeler korundu, yeni veri uygulanmadı: {}", edited);
    }

    private <T> T read(String file, TypeReference<T> type) {
        try (InputStream input = getClass().getResourceAsStream(file)) {
            if (input == null) throw new IllegalStateException(file + " bulunamadı");
            return objectMapper.readValue(input, type);
        } catch (IOException ex) {
            throw new IllegalStateException("Ülke başlangıç verileri yüklenemedi: " + file, ex);
        }
    }

    @Transactional(readOnly = true)
    public List<Country> getAllCountries() {
        return countryRepository.findAllByOrderByRankAsc();
    }

    @Transactional(readOnly = true)
    public Optional<Country> getCountryById(String id) {
        return countryRepository.findById(normalizeId(id));
    }

    @Transactional
    public Country createCountry(Country country) {
        String normalizedId = normalizeId(country.getId());
        if (countryRepository.existsById(normalizedId)) {
            throw new ApiException(HttpStatus.CONFLICT, "Bu ülke ID'si zaten mevcut");
        }
        country.setId(normalizedId);
        normalizeAndValidate(country, true);
        return countryRepository.save(country);
    }

    @Transactional
    public Country updateCountry(String id, Country country) {
        String normalizedId = normalizeId(id);
        if (!countryRepository.existsById(normalizedId)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Ülke bulunamadı");
        }
        country.setId(normalizedId);
        normalizeAndValidate(country, true);
        return countryRepository.save(country);
    }

    @Transactional
    public boolean deleteCountry(String id) {
        String normalizedId = normalizeId(id);
        if (!countryRepository.existsById(normalizedId)) {
            return false;
        }
        countryRepository.deleteById(normalizedId);
        return true;
    }

    private void validateDataset(List<Country> countries) {
        Set<String> ids = new HashSet<>();
        for (Country country : countries) {
            String id = normalizeId(country.getId());
            if (!ids.add(id)) {
                throw new IllegalStateException("countries.json duplicate ID içeriyor: " + id);
            }
            try {
                normalizeAndValidate(country, false);
            } catch (ApiException ex) {
                throw new IllegalStateException("Geçersiz ülke verisi: " + id + " - " + ex.getMessage(), ex);
            }
        }
    }

    private void normalizeAndValidate(Country country, boolean apiRequest) {
        if (country.getName() == null || country.getName().isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Ülke adı zorunludur");
        }
        if (country.getRank() < 0 || country.getActivePersonnel() < 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Sıralama ve personel değerleri negatif olamaz");
        }
        ensureNestedStructures(country);
        validateMap(country.getLandForces().getMainBattleTanks());
        validateMap(country.getLandForces().getArmoredVehicles());
        validateMap(country.getLandForces().getSelfPropelledArtillery());
        validateMap(country.getLandForces().getRocketArtillery());
        validateMap(country.getAirForces().getFighterAircraft());
        validateMap(country.getAirForces().getAttackHelicopters());
        validateMap(country.getAirForces().getUcavAndDrones());
        validateMap(country.getAirForces().getTransportAndTanker());
        validateMap(country.getNavalForces().getAircraftCarriers());
        validateMap(country.getNavalForces().getSubmarines());
        validateMap(country.getNavalForces().getDestroyersAndFrigates());
        validateMap(country.getNavalForces().getCorvettesAndPatrol());
        validateMap(country.getAirDefense().getStrategicLongRange());
        validateMap(country.getAirDefense().getMediumShortRange());
        validateMap(country.getAirDefense().getPointDefenseAndGun());
    }

    private void validateMap(Map<String, Integer> values) {
        for (Map.Entry<String, Integer> entry : values.entrySet()) {
            if (entry.getKey() == null || entry.getKey().isBlank()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Envanter platform adı boş olamaz");
            }
            if (entry.getValue() == null || entry.getValue() < 0 || entry.getValue() > MAX_INVENTORY_COUNT) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Envanter miktarı geçersiz");
            }
        }
    }

    private String normalizeId(String id) {
        if (id == null || id.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Ülke ID alanı zorunludur");
        }
        return id.trim().toLowerCase();
    }

    private void ensureNestedStructures(Country c) {
        if (c.getLandForces() == null) c.setLandForces(new LandForces());
        if (c.getLandForces().getMainBattleTanks() == null) c.getLandForces().setMainBattleTanks(new HashMap<>());
        if (c.getLandForces().getArmoredVehicles() == null) c.getLandForces().setArmoredVehicles(new HashMap<>());
        if (c.getLandForces().getSelfPropelledArtillery() == null) c.getLandForces().setSelfPropelledArtillery(new HashMap<>());
        if (c.getLandForces().getRocketArtillery() == null) c.getLandForces().setRocketArtillery(new HashMap<>());
        if (c.getAirForces() == null) c.setAirForces(new AirForces());
        if (c.getAirForces().getFighterAircraft() == null) c.getAirForces().setFighterAircraft(new HashMap<>());
        if (c.getAirForces().getAttackHelicopters() == null) c.getAirForces().setAttackHelicopters(new HashMap<>());
        if (c.getAirForces().getUcavAndDrones() == null) c.getAirForces().setUcavAndDrones(new HashMap<>());
        if (c.getAirForces().getTransportAndTanker() == null) c.getAirForces().setTransportAndTanker(new HashMap<>());
        if (c.getNavalForces() == null) c.setNavalForces(new NavalForces());
        if (c.getNavalForces().getAircraftCarriers() == null) c.getNavalForces().setAircraftCarriers(new HashMap<>());
        if (c.getNavalForces().getSubmarines() == null) c.getNavalForces().setSubmarines(new HashMap<>());
        if (c.getNavalForces().getDestroyersAndFrigates() == null) c.getNavalForces().setDestroyersAndFrigates(new HashMap<>());
        if (c.getNavalForces().getCorvettesAndPatrol() == null) c.getNavalForces().setCorvettesAndPatrol(new HashMap<>());
        if (c.getAirDefense() == null) c.setAirDefense(new AirDefense());
        if (c.getAirDefense().getStrategicLongRange() == null) c.getAirDefense().setStrategicLongRange(new HashMap<>());
        if (c.getAirDefense().getMediumShortRange() == null) c.getAirDefense().setMediumShortRange(new HashMap<>());
        if (c.getAirDefense().getPointDefenseAndGun() == null) c.getAirDefense().setPointDefenseAndGun(new HashMap<>());
    }
}
