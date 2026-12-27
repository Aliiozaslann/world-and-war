package config;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import model.AirDefense;
import model.AirForces;
import model.Country;
import model.LandForces;
import model.NavalForces;
import model.WeaponSpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import repository.CountryRepository;
import repository.WeaponSpecRepository;

import java.io.InputStream;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Component
public class WeaponCatalogSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(WeaponCatalogSeeder.class);
    private final WeaponSpecRepository weaponSpecRepository;
    private final CountryRepository countryRepository;
    private final ObjectMapper objectMapper;

    public WeaponCatalogSeeder(
            WeaponSpecRepository weaponSpecRepository,
            CountryRepository countryRepository,
            ObjectMapper objectMapper) {
        this.weaponSpecRepository = weaponSpecRepository;
        this.countryRepository = countryRepository;
        this.objectMapper = objectMapper;
    }

    @Override
    public void run(String... args) {
        try {
            int added = 0;

            // 1. Varsa weapons.json dosyasındaki hazır kartları aktar
            ClassPathResource resource = new ClassPathResource("data/weapons.json");
            if (resource.exists()) {
                try (InputStream is = resource.getInputStream()) {
                    List<WeaponSpec> presetList = objectMapper.readValue(is, new TypeReference<List<WeaponSpec>>() {});
                    for (WeaponSpec preset : presetList) {
                        if (preset.getModelName() == null || preset.getModelName().isBlank()) continue;
                        String name = preset.getModelName().trim();
                        if (!weaponSpecRepository.existsById(name)) {
                            preset.setModelName(name);
                            weaponSpecRepository.save(preset);
                            added++;
                        }
                    }
                }
            }

            // 2. Veritabanındaki TÜM ülkelerin TÜM kuvvetlerindeki silahları topla
            Set<String> discoveredWeapons = new LinkedHashSet<>();
            List<Country> allCountries = countryRepository.findAll();

            for (Country c : allCountries) {
                collectFromMap(c.getLandForces() != null ? c.getLandForces().getMainBattleTanks() : null, discoveredWeapons);
                collectFromMap(c.getLandForces() != null ? c.getLandForces().getArmoredVehicles() : null, discoveredWeapons);
                collectFromMap(c.getLandForces() != null ? c.getLandForces().getSelfPropelledArtillery() : null, discoveredWeapons);
                collectFromMap(c.getLandForces() != null ? c.getLandForces().getRocketArtillery() : null, discoveredWeapons);

                AirForces af = c.getAirForces();
                if (af != null) {
                    collectFromMap(af.getFighterAircraft(), discoveredWeapons);
                    collectFromMap(af.getAttackHelicopters(), discoveredWeapons);
                    collectFromMap(af.getUcavAndDrones(), discoveredWeapons);
                    collectFromMap(af.getTransportAndTanker(), discoveredWeapons);
                }

                NavalForces nf = c.getNavalForces();
                if (nf != null) {
                    collectFromMap(nf.getAircraftCarriers(), discoveredWeapons);
                    collectFromMap(nf.getSubmarines(), discoveredWeapons);
                    collectFromMap(nf.getDestroyersAndFrigates(), discoveredWeapons);
                    collectFromMap(nf.getCorvettesAndPatrol(), discoveredWeapons);
                }

                AirDefense ad = c.getAirDefense();
                if (ad != null) {
                    collectFromMap(ad.getStrategicLongRange(), discoveredWeapons);
                    collectFromMap(ad.getMediumShortRange(), discoveredWeapons);
                    collectFromMap(ad.getPointDefenseAndGun(), discoveredWeapons);
                }
            }

            for (String weaponName : discoveredWeapons) {
                if (!weaponSpecRepository.existsById(weaponName)) {
                    WeaponSpec spec = new WeaponSpec();
                    spec.setModelName(weaponName);
                    spec.setModel3dUrl("");
                    weaponSpecRepository.save(spec);
                    added++;
                }
            }

            log.info("3D silah kataloğu hazır: toplam {} platform, {} yeni kayıt", weaponSpecRepository.count(), added);
        } catch (Exception e) {
            throw new IllegalStateException("Silah kataloğu senkronizasyonu başarısız", e);
        }
    }

    private void collectFromMap(Map<String, Integer> map, Set<String> target) {
        if (map == null || map.isEmpty()) return;
        for (String key : map.keySet()) {
            if (key != null && !key.isBlank()) {
                target.add(key.trim());
            }
        }
    }
}