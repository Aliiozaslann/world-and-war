package dto;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import model.ArmsDeal;

import java.util.List;

/** Bir ülkenin alıcı veya satıcı olduğu tedarik kayıtları ve özetleri. */
public record CountryArmsDeals(
        String country,
        String countryCode,
        int year,
        Integer firstRecordYear,
        Integer lastRecordYear,
        Stats imports,
        Stats exports,
        List<Entry> deals) {

    /** DOMESTIC: alıcı ve satıcı aynı ülke; alımlar arasında sayılır. */
    public enum Direction { IMPORT, EXPORT, DOMESTIC }

    /**
     * {@code estimatedValueUsd} yalnızca imzalanmış (teslim edilen veya sözleşmesi süren) kayıtları toplar;
     * müzakeredekiler {@code negotiationValueUsd} alanındadır.
     */
    public record Stats(
            int total,
            int signed,
            int delivered,
            int contracted,
            int negotiation,
            int testing,
            int inForce,
            long estimatedValueUsd,
            long negotiationValueUsd,
            int undisclosedValueCount) {}

    /** {@code inForce}: seçilen yıl veya öncesinde imzalanmış ya da teslim edilmiş. */
    public record Entry(Direction direction, boolean inForce, @JsonUnwrapped ArmsDeal deal) {}
}
