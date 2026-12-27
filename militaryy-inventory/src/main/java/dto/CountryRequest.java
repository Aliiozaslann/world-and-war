package dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import model.AirDefense;
import model.AirForces;
import model.LandForces;
import model.NavalForces;

public class CountryRequest {
    @NotBlank
    @Size(max = 64)
    @Pattern(regexp = "[A-Za-z0-9-]+", message = "ID yalnızca harf, rakam ve tire içerebilir")
    private String id;

    @Min(0)
    private int rank;

    @NotBlank
    @Size(max = 255)
    private String name;

    @Size(max = 16)
    private String flagCode;

    @Min(0)
    private int activePersonnel;

    private LandForces landForces;
    private AirForces airForces;
    private NavalForces navalForces;
    private AirDefense airDefense;

    public CountryRequest() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public int getRank() { return rank; }
    public void setRank(int rank) { this.rank = rank; }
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
}
