package service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import model.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import repository.CountryRepository;

import java.io.InputStream;
import java.util.HashMap;
import java.util.List;
import java.util.Optional;

@Service
public class CountryService {

    private final CountryRepository countryRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public CountryService(CountryRepository countryRepository) {
        this.countryRepository = countryRepository;
    }

    @PostConstruct
    @Transactional
    public void initDatabaseFromJsonIfEmpty() {
        if (countryRepository.count() > 0) {
            return;
        }
        try (InputStream inputStream = getClass().getResourceAsStream("/data/countries.json")) {
            if (inputStream != null) {
                List<Country> loaded = objectMapper.readValue(inputStream, new TypeReference<List<Country>>() {});
                countryRepository.saveAll(loaded);
                System.out.println("Başarılı: " + loaded.size() + " ülke countries.json dosyasından PostgreSQL'e aktarıldı.");
            } else {
                System.err.println("Uyarı: /data/countries.json bulunamadı!");
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    public List<Country> getAllCountries() {
        return countryRepository.findAllByOrderByRankAsc();
    }

    public Optional<Country> getCountryById(String id) {
        return countryRepository.findById(id.toLowerCase());
    }

    @Transactional
    public Country saveOrUpdateCountry(Country country) {
        if (country.getId() != null) {
            country.setId(country.getId().trim().toLowerCase());
        }
        ensureNestedStructures(country);
        return countryRepository.save(country);
    }

    @Transactional
    public boolean deleteCountry(String id) {
        String normalizedId = id.trim().toLowerCase();
        if (countryRepository.existsById(normalizedId)) {
            countryRepository.deleteById(normalizedId);
            return true;
        }
        return false;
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