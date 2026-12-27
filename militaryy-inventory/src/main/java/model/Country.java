package model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "countries")
@JsonIgnoreProperties(ignoreUnknown = true)
public class Country {

    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false)
    private int rank;

    @Column(nullable = false)
    private String name;

    @Column(name = "flag_code", length = 16)
    private String flagCode;

    @Column(name = "active_personnel")
    private int activePersonnel;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "land_forces", columnDefinition = "jsonb")
    private LandForces landForces;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "air_forces", columnDefinition = "jsonb")
    private AirForces airForces;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "naval_forces", columnDefinition = "jsonb")
    private NavalForces navalForces;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "air_defense", columnDefinition = "jsonb")
    private AirDefense airDefense;

    /** countries.json'dan yüklendiğindeki içerik özeti; yönetici panelinden kaydedilen ülkelerde boştur. */
    @JsonIgnore
    @Column(name = "seed_fingerprint", length = 64)
    private String seedFingerprint;

    public Country() {}

    public int getRank() { return rank; }
    public void setRank(int rank) { this.rank = rank; }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getFlagCode() { return flagCode; }
    public void setFlagCode(String flagCode) { this.flagCode = flagCode; }

    public int getActivePersonnel() { return activePersonnel; }
    public void setActivePersonnel(int activePersonnel) { this.activePersonnel = activePersonnel; }

    public LandForces getLandForces() { return landForces; }
    public void setLandForces(LandForces landForces) { this.landForces = landForces; }

    public AirForces getAirForces() { return airForces; }
    public void setAirForces(AirForces airForces) { this.airForces = airForces; }

    public NavalForces getNavalForces() { return navalForces; }
    public void setNavalForces(NavalForces navalForces) { this.navalForces = navalForces; }

    public AirDefense getAirDefense() { return airDefense; }
    public void setAirDefense(AirDefense airDefense) { this.airDefense = airDefense; }

    public String getSeedFingerprint() { return seedFingerprint; }
    public void setSeedFingerprint(String seedFingerprint) { this.seedFingerprint = seedFingerprint; }
}
