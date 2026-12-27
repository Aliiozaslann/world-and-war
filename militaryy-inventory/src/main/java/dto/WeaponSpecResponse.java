package dto;

import model.WeaponSpec;

public record WeaponSpecResponse(
        String modelName,
        String model3dUrl,
        String imageUrl,
        String category,
        String origin,
        String speed,
        String range,
        String armament,
        String description) {

    public static WeaponSpecResponse from(WeaponSpec spec) {
        return new WeaponSpecResponse(spec.getModelName(), spec.getModel3dUrl(), spec.getImageUrl(),
                spec.getCategory(), spec.getOrigin(), spec.getSpeed(), spec.getRange(),
                spec.getArmament(), spec.getDescription());
    }
}
