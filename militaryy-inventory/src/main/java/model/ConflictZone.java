package model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;

@Entity
@Table(name = "conflict_zones")
public class ConflictZone {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(nullable = false, length = 100)
    private String region;

    @Column(nullable = false, length = 500)
    private String parties;

    // VARCHAR: H2 yerel enum tipi yerine PostgreSQL ile aynı sütun tipini kullanır
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 32)
    private ConflictStatus status;

    @Column(name = "frontline_summary", columnDefinition = "TEXT")
    private String frontlineSummary;

    @Column(name = "last_updated", nullable = false)
    private LocalDateTime lastUpdated;

    @Column(name = "casualty_estimate_note", columnDefinition = "TEXT")
    private String casualtyEstimateNote;

    /** Başlangıç tarihi ve tarihsel arka plan. */
    @Column(name = "start_info", columnDefinition = "TEXT")
    private String startInfo;

    /** Jeopolitik, tarihsel, ekonomik ve askerî kök nedenler. */
    @Column(name = "root_causes", columnDefinition = "TEXT")
    private String rootCauses;

    /** Kısa ve orta vadeli öngörü. */
    @Column(columnDefinition = "TEXT")
    private String outlook;

    private Double latitude;
    private Double longitude;

    public ConflictZone() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getRegion() { return region; }
    public void setRegion(String region) { this.region = region; }

    public String getParties() { return parties; }
    public void setParties(String parties) { this.parties = parties; }

    public ConflictStatus getStatus() { return status; }
    public void setStatus(ConflictStatus status) { this.status = status; }

    public String getFrontlineSummary() { return frontlineSummary; }
    public void setFrontlineSummary(String frontlineSummary) { this.frontlineSummary = frontlineSummary; }

    public LocalDateTime getLastUpdated() { return lastUpdated; }
    public void setLastUpdated(LocalDateTime lastUpdated) { this.lastUpdated = lastUpdated; }

    public String getCasualtyEstimateNote() { return casualtyEstimateNote; }
    public void setCasualtyEstimateNote(String casualtyEstimateNote) { this.casualtyEstimateNote = casualtyEstimateNote; }

    public String getStartInfo() { return startInfo; }
    public void setStartInfo(String startInfo) { this.startInfo = startInfo; }

    public String getRootCauses() { return rootCauses; }
    public void setRootCauses(String rootCauses) { this.rootCauses = rootCauses; }

    public String getOutlook() { return outlook; }
    public void setOutlook(String outlook) { this.outlook = outlook; }

    public Double getLatitude() { return latitude; }
    public void setLatitude(Double latitude) { this.latitude = latitude; }

    public Double getLongitude() { return longitude; }
    public void setLongitude(Double longitude) { this.longitude = longitude; }
}
