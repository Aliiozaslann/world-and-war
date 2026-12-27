package service;

import com.fasterxml.jackson.databind.ObjectMapper;
import dto.CountryResponse;
import dto.CountryTimeline;
import dto.CountryTimeline.Era;
import dto.CountryTimeline.SystemEvent;
import exception.ApiException;
import model.AirDefense;
import model.AirForces;
import model.Country;
import model.LandForces;
import model.NavalForces;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NavigableMap;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * Veritabanındaki güncel (2026) envanterden 2010-2030 arası her yılı deterministik olarak türetir.
 * Kurallar {@code data/inventory_timeline.json} dosyasındadır; veritabanı hiçbir zaman değiştirilmez.
 */
@Service
public class InventoryTimelineService {

    private static final String DATA_FILE = "/data/inventory_timeline.json";

    /** Yanıttaki alan adlarıyla aynı; sıra da ekrandaki sıradır. */
    static final List<String> CATEGORIES = List.of(
            "mainBattleTanks", "armoredVehicles", "selfPropelledArtillery", "rocketArtillery",
            "fighterAircraft", "attackHelicopters", "ucavAndDrones", "transportAndTanker",
            "aircraftCarriers", "submarines", "destroyersAndFrigates", "corvettesAndPatrol",
            "strategicLongRange", "mediumShortRange", "pointDefenseAndGun");

    record Meta(int minYear, int baseYear, int maxYear, String description, String anchorRules, String disclaimer) {}

    record Score(Map<String, Double> weights, double elasticity, double scaleExponent, double orderedShare, String orderedPattern,
                 double maxRatio) {}

    record LifecycleRule(String match, List<String> categories, Integer serviceStartYear, Integer rampYears,
                         Double factor2010, Double factor2030) {}

    record QualityRule(String match, List<String> categories, double quality) {}

    record CountrySeries(TreeMap<Integer, Integer> personnel, Map<String, Map<String, TreeMap<Integer, Integer>>> systems) {
        Map<String, TreeMap<Integer, Integer>> of(String category) {
            return systems == null ? Map.of() : systems.getOrDefault(category, Map.of());
        }
    }

    record TimelineData(Meta meta, Score score, List<LifecycleRule> lifecycleRules, List<QualityRule> qualityRules,
                        Map<String, CountrySeries> countries) {}

    /** Bir ülkenin tek bir yıldaki envanteri. */
    record Snapshot(int personnel, Map<String, Map<String, Integer>> systems) {}

    private record Ranked(Country country, Snapshot snapshot, double score, int rank, int position) {}

    private static final CountrySeries NO_SERIES = new CountrySeries(null, null);

    private final TimelineData data;
    private final Pattern orderedPattern;
    private final Map<String, Pattern> patterns = new HashMap<>();
    private final Map<String, LifecycleRule> lifecycleCache = new ConcurrentHashMap<>();
    private final Map<String, Double> qualityCache = new ConcurrentHashMap<>();

    public InventoryTimelineService(ObjectMapper objectMapper) {
        try (InputStream input = getClass().getResourceAsStream(DATA_FILE)) {
            if (input == null) throw new IllegalStateException(DATA_FILE + " bulunamadı");
            data = objectMapper.readValue(input, TimelineData.class);
        } catch (IOException ex) {
            throw new IllegalStateException("Zaman çizelgesi verisi okunamadı", ex);
        }
        data.lifecycleRules().forEach(rule -> patterns.computeIfAbsent(rule.match(), Pattern::compile));
        data.qualityRules().forEach(rule -> patterns.computeIfAbsent(rule.match(), Pattern::compile));
        orderedPattern = Pattern.compile(data.score().orderedPattern());
    }

    TimelineData data() {
        return data;
    }

    /** Ülkeleri istenen yılın envanteri, sıralaması ve bir önceki yıla göre değişimleriyle döndürür. */
    public List<CountryResponse> forYear(List<Country> countries, int year) {
        Meta meta = data.meta();
        if (year < meta.minYear() || year > meta.maxYear()) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Yıl " + meta.minYear() + " ile " + meta.maxYear() + " arasında olmalıdır");
        }
        List<Ranked> ranking = rank(countries, year);
        Map<String, Ranked> previous = new HashMap<>();
        if (year > meta.minYear()) {
            rank(countries, year - 1).forEach(entry -> previous.put(entry.country().getId(), entry));
        }
        return ranking.stream()
                .map(entry -> toResponse(entry, previous.get(entry.country().getId()), year))
                .toList();
    }

    Snapshot snapshot(Country country, int year) {
        CountrySeries series = data.countries().getOrDefault(country.getId(), NO_SERIES);
        int baseYear = data.meta().baseYear();
        Map<String, Map<String, Integer>> base = systemsOf(country);
        if (year == baseYear) return new Snapshot(country.getActivePersonnel(), base);

        Map<String, Map<String, Integer>> systems = new LinkedHashMap<>();
        base.forEach((category, models) -> {
            Map<String, Integer> result = new LinkedHashMap<>();
            Map<String, TreeMap<Integer, Integer>> anchors = series.of(category);
            models.forEach((name, count) -> {
                if (count == null || count <= 0) return;
                TreeMap<Integer, Integer> own = anchors.get(name);
                int value = own == null ? byLifecycle(category, name, count, year) : interpolate(withBase(own, count), year);
                if (value > 0) result.put(name, value);
            });
            // 2026'da envanterde olmayan sistemler: emekli olmuşlar ve planlananlar
            anchors.forEach((name, own) -> {
                if (models.containsKey(name)) return;
                int value = interpolate(withBase(own, 0), year);
                if (value > 0) result.put(name, value);
            });
            systems.put(category, result);
        });
        return new Snapshot(personnel(country, series, year), systems);
    }

    /** Aynı ülke 2026'da veritabanındaki sırasındadır; diğer yıllarda güç puanına göre aynı sıra numaraları yeniden dağıtılır. */
    private List<Ranked> rank(List<Country> countries, int year) {
        Comparator<Country> byBaseRank = Comparator.comparingInt(Country::getRank).thenComparing(Country::getId);
        List<Country> baseOrder = countries.stream().sorted(byBaseRank).toList();
        Map<String, Snapshot> snapshots = new HashMap<>();
        Map<String, Double> scores = new HashMap<>();
        for (Country country : baseOrder) {
            Snapshot snapshot = snapshot(country, year);
            snapshots.put(country.getId(), snapshot);
            scores.put(country.getId(), powerScore(country, snapshot, year));
        }
        List<Country> order = year == data.meta().baseYear() ? baseOrder : baseOrder.stream()
                .sorted(Comparator.comparingDouble((Country country) -> scores.get(country.getId())).reversed()
                        .thenComparing(byBaseRank))
                .toList();
        List<Ranked> ranking = new ArrayList<>(order.size());
        for (int i = 0; i < order.size(); i++) {
            Country country = order.get(i);
            ranking.add(new Ranked(country, snapshots.get(country.getId()), scores.get(country.getId()),
                    baseOrder.get(i).getRank(), i));
        }
        return ranking;
    }

    /** 2026 birincisi = 100. Ülkenin 2026 sırasından gelen puan, ağırlıklı envanterinin 2026'ya oranıyla ölçeklenir. */
    private double powerScore(Country country, Snapshot snapshot, int year) {
        Score score = data.score();
        double base = 100 / Math.pow(Math.max(1, country.getRank()), score.scaleExponent());
        if (year == data.meta().baseYear()) return base;
        double reference = weigh(snapshot(country, data.meta().baseYear()), data.meta().baseYear());
        if (reference <= 0) return base;
        // Ordusunu kaybetmiş ülke (ör. Suriye) küçülen 2026 tabanı yüzünden geçmişte olduğundan güçlü görünmesin
        return base * Math.min(score.maxRatio(), Math.pow(weigh(snapshot, year) / reference, score.elasticity()));
    }

    private double weigh(Snapshot snapshot, int year) {
        Map<String, Double> weights = data.score().weights();
        double total = snapshot.personnel() * weights.getOrDefault("personnel", 0.0);
        double orderedShare = orderedShare(year);
        for (Map.Entry<String, Map<String, Integer>> category : snapshot.systems().entrySet()) {
            double weight = weights.getOrDefault(category.getKey(), 0.0);
            for (Map.Entry<String, Integer> model : category.getValue().entrySet()) {
                int count = model.getValue() == null ? 0 : model.getValue();
                double share = orderedPattern.matcher(model.getKey()).find() ? orderedShare : 1;
                total += count * weight * share * quality(category.getKey(), model.getKey());
            }
        }
        return total;
    }

    /** Sipariş/inşa hâlindeki sistemler tam sayılmaz; payları 2030'a kadar teslimatla birlikte 1'e çıkar. */
    private double orderedShare(int year) {
        double share = data.score().orderedShare();
        Meta meta = data.meta();
        if (year <= meta.baseYear()) return share;
        return share + (1 - share) * (year - meta.baseYear()) / (meta.maxYear() - meta.baseYear());
    }

    private double quality(String category, String name) {
        return qualityCache.computeIfAbsent(category + '|' + name, key -> data.qualityRules().stream()
                .filter(rule -> matches(rule.match(), rule.categories(), category, name))
                .findFirst().map(QualityRule::quality).orElse(1.0));
    }

    private int byLifecycle(String category, String name, int count, int year) {
        LifecycleRule rule = lifecycleCache.computeIfAbsent(category + '|' + name, key -> data.lifecycleRules().stream()
                .filter(candidate -> matches(candidate.match(), candidate.categories(), category, name))
                .findFirst().orElse(new LifecycleRule(".", null, null, null, 1.0, 1.0)));
        Meta meta = data.meta();
        double factor;
        if (year > meta.baseYear()) {
            double end = rule.factor2030() == null ? 1 : rule.factor2030();
            factor = 1 + (end - 1) * (year - meta.baseYear()) / (meta.maxYear() - meta.baseYear());
        } else if (rule.serviceStartYear() != null) {
            int start = rule.serviceStartYear();
            if (year < start) return 0;
            int ramp = rule.rampYears() == null ? 0 : rule.rampYears();
            int complete = Math.min(start + ramp, meta.baseYear());
            factor = Math.min(1, (double) (year - start + 1) / (complete - start + 1));
        } else {
            double start = rule.factor2010() == null ? 1 : rule.factor2010();
            factor = 1 + (start - 1) * (meta.baseYear() - year) / (meta.baseYear() - meta.minYear());
        }
        return Math.max(1, (int) Math.round(count * factor));
    }

    private boolean matches(String pattern, List<String> categories, String category, String name) {
        return (categories == null || categories.contains(category)) && patterns.get(pattern).matcher(name).find();
    }

    private int personnel(Country country, CountrySeries series, int year) {
        TreeMap<Integer, Integer> anchors = withBase(series.personnel() == null ? Map.of() : series.personnel(), country.getActivePersonnel());
        // Personelde ilk çapadan öncesi "yok" değil, "aynı" demektir
        return interpolate(anchors, Math.max(year, anchors.firstKey()));
    }

    private TreeMap<Integer, Integer> withBase(Map<Integer, Integer> anchors, int baseCount) {
        TreeMap<Integer, Integer> merged = new TreeMap<>(anchors);
        merged.put(data.meta().baseYear(), baseCount);
        return merged;
    }

    static int interpolate(NavigableMap<Integer, Integer> anchors, int year) {
        Map.Entry<Integer, Integer> left = anchors.floorEntry(year);
        if (left == null) return 0;
        Map.Entry<Integer, Integer> right = anchors.higherEntry(year);
        // 0 çapası hizmete giriş yılına kadar sürer; araya kesirli teslimat uydurulmaz
        if (right == null || left.getKey() == year || left.getValue() == 0) return left.getValue();
        double share = (double) (year - left.getKey()) / (right.getKey() - left.getKey());
        return (int) Math.round(left.getValue() + (right.getValue() - left.getValue()) * share);
    }

    private CountryResponse toResponse(Ranked entry, Ranked previous, int year) {
        Meta meta = data.meta();
        Country country = entry.country();
        Snapshot now = entry.snapshot();
        Map<String, Integer> metrics = metrics(now);

        Map<String, Integer> changes = null;
        Map<String, Map<String, Integer>> systemChanges = null;
        List<SystemEvent> entered = null;
        List<SystemEvent> retired = null;
        if (previous != null) {
            changes = new LinkedHashMap<>();
            Map<String, Integer> before = metrics(previous.snapshot());
            for (Map.Entry<String, Integer> metric : metrics.entrySet()) {
                changes.put(metric.getKey(), metric.getValue() - before.get(metric.getKey()));
            }
            systemChanges = new LinkedHashMap<>();
            entered = new ArrayList<>();
            retired = new ArrayList<>();
            for (String category : CATEGORIES) {
                compare(category, previous.snapshot().systems().get(category), now.systems().get(category),
                        systemChanges, entered, retired);
            }
        }

        CountrySeries series = data.countries().getOrDefault(country.getId(), NO_SERIES);
        int anchored = 0;
        int total = 0;
        for (Map.Entry<String, Map<String, Integer>> category : now.systems().entrySet()) {
            total += category.getValue().size();
            anchored += (int) category.getValue().keySet().stream().filter(series.of(category.getKey())::containsKey).count();
        }

        Era era = year < meta.baseYear() ? Era.HISTORICAL : year == meta.baseYear() ? Era.CURRENT : Era.PROJECTION;
        CountryTimeline timeline = new CountryTimeline(year, era, round(entry.score()),
                previous == null ? null : round(round(entry.score()) - round(previous.score())),
                country.getRank(),
                previous == null ? null : previous.rank(),
                previous == null ? null : previous.position() - entry.position(),
                anchored, total - anchored, metrics, changes, systemChanges, entered, retired);
        return CountryResponse.from(withInventory(country, entry.rank(), now), timeline);
    }

    private static void compare(String category, Map<String, Integer> before, Map<String, Integer> after,
                                Map<String, Map<String, Integer>> systemChanges,
                                List<SystemEvent> entered, List<SystemEvent> retired) {
        Map<String, Integer> differences = new LinkedHashMap<>();
        after.forEach((name, count) -> {
            int old = valueOf(before, name);
            int now = valueOf(after, name);
            if (now != old) differences.put(name, now - old);
            if (old == 0 && now > 0) entered.add(new SystemEvent(category, name, now));
        });
        before.keySet().forEach(name -> {
            int old = valueOf(before, name);
            if (old > 0 && valueOf(after, name) == 0) {
                differences.put(name, -old);
                retired.add(new SystemEvent(category, name, old));
            }
        });
        if (!differences.isEmpty()) systemChanges.put(category, differences);
    }

    private static int valueOf(Map<String, Integer> models, String name) {
        Integer value = models.get(name);
        return value == null ? 0 : value;
    }

    private static Map<String, Integer> metrics(Snapshot snapshot) {
        Map<String, Integer> metrics = new LinkedHashMap<>();
        metrics.put("activePersonnel", snapshot.personnel());
        for (String category : CATEGORIES) {
            metrics.put(category, snapshot.systems().get(category).values().stream()
                    .mapToInt(count -> count == null ? 0 : count).sum());
        }
        return metrics;
    }

    private static double round(double value) {
        return Math.round(value * 10) / 10.0;
    }

    public static Map<String, Map<String, Integer>> systemsOf(Country country) {
        LandForces land = country.getLandForces() == null ? new LandForces() : country.getLandForces();
        AirForces air = country.getAirForces() == null ? new AirForces() : country.getAirForces();
        NavalForces naval = country.getNavalForces() == null ? new NavalForces() : country.getNavalForces();
        AirDefense defense = country.getAirDefense() == null ? new AirDefense() : country.getAirDefense();
        Map<String, Map<String, Integer>> systems = new LinkedHashMap<>();
        put(systems, "mainBattleTanks", land.getMainBattleTanks());
        put(systems, "armoredVehicles", land.getArmoredVehicles());
        put(systems, "selfPropelledArtillery", land.getSelfPropelledArtillery());
        put(systems, "rocketArtillery", land.getRocketArtillery());
        put(systems, "fighterAircraft", air.getFighterAircraft());
        put(systems, "attackHelicopters", air.getAttackHelicopters());
        put(systems, "ucavAndDrones", air.getUcavAndDrones());
        put(systems, "transportAndTanker", air.getTransportAndTanker());
        put(systems, "aircraftCarriers", naval.getAircraftCarriers());
        put(systems, "submarines", naval.getSubmarines());
        put(systems, "destroyersAndFrigates", naval.getDestroyersAndFrigates());
        put(systems, "corvettesAndPatrol", naval.getCorvettesAndPatrol());
        put(systems, "strategicLongRange", defense.getStrategicLongRange());
        put(systems, "mediumShortRange", defense.getMediumShortRange());
        put(systems, "pointDefenseAndGun", defense.getPointDefenseAndGun());
        return systems;
    }

    private static void put(Map<String, Map<String, Integer>> systems, String category, Map<String, Integer> models) {
        systems.put(category, models == null ? Map.of() : models);
    }

    /** Kalıcı {@link Country} nesnesine dokunmadan yılın envanterini taşıyan kopya. */
    private static Country withInventory(Country source, int rank, Snapshot snapshot) {
        Map<String, Map<String, Integer>> systems = snapshot.systems();
        LandForces land = new LandForces();
        land.setMainBattleTanks(systems.get("mainBattleTanks"));
        land.setArmoredVehicles(systems.get("armoredVehicles"));
        land.setSelfPropelledArtillery(systems.get("selfPropelledArtillery"));
        land.setRocketArtillery(systems.get("rocketArtillery"));
        AirForces air = new AirForces();
        air.setFighterAircraft(systems.get("fighterAircraft"));
        air.setAttackHelicopters(systems.get("attackHelicopters"));
        air.setUcavAndDrones(systems.get("ucavAndDrones"));
        air.setTransportAndTanker(systems.get("transportAndTanker"));
        NavalForces naval = new NavalForces();
        naval.setAircraftCarriers(systems.get("aircraftCarriers"));
        naval.setSubmarines(systems.get("submarines"));
        naval.setDestroyersAndFrigates(systems.get("destroyersAndFrigates"));
        naval.setCorvettesAndPatrol(systems.get("corvettesAndPatrol"));
        AirDefense defense = new AirDefense();
        defense.setStrategicLongRange(systems.get("strategicLongRange"));
        defense.setMediumShortRange(systems.get("mediumShortRange"));
        defense.setPointDefenseAndGun(systems.get("pointDefenseAndGun"));

        Country copy = new Country();
        copy.setId(source.getId());
        copy.setRank(rank);
        copy.setName(source.getName());
        copy.setFlagCode(source.getFlagCode());
        copy.setActivePersonnel(snapshot.personnel());
        copy.setLandForces(land);
        copy.setAirForces(air);
        copy.setNavalForces(naval);
        copy.setAirDefense(defense);
        return copy;
    }
}
