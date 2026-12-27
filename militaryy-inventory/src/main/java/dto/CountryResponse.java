package dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import model.AirDefense;
import model.AirForces;
import model.Country;
import model.LandForces;
import model.NavalForces;

public record CountryResponse(
        String id,
        int rank,
        String name,
        String flagCode,
        int activePersonnel,
        LandForces landForces,
        AirForces airForces,
        NavalForces navalForces,
        AirDefense airDefense,
        @JsonInclude(JsonInclude.Include.NON_NULL) CountryTimeline timeline) {

    public static CountryResponse from(Country country) {
        return from(country, null);
    }

    /** {@code timeline} yalnızca yıl istendiğinde doldurulur; yılsız yanıtın biçimi değişmez. */
    public static CountryResponse from(Country country, CountryTimeline timeline) {
        return new CountryResponse(country.getId(), country.getRank(), country.getName(), country.getFlagCode(),
                country.getActivePersonnel(), country.getLandForces(), country.getAirForces(),
                country.getNavalForces(), country.getAirDefense(), timeline);
    }
}
