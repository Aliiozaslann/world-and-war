package dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class WeaponSpecRequest {
    @NotBlank
    @Size(max = 150)
    private String modelName;
    @Size(max = 2048)
    private String model3dUrl;
    @Size(max = 2048)
    private String imageUrl;
    @Size(max = 100)
    private String category;
    @Size(max = 100)
    private String origin;
    @Size(max = 100)
    private String speed;
    @Size(max = 100)
    private String range;
    @Size(max = 5000)
    private String armament;
    @Size(max = 10000)
    private String description;

    public WeaponSpecRequest() {}
    public String getModelName() { return modelName; }
    public void setModelName(String modelName) { this.modelName = modelName; }
    public String getModel3dUrl() { return model3dUrl; }
    public void setModel3dUrl(String model3dUrl) { this.model3dUrl = model3dUrl; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getOrigin() { return origin; }
    public void setOrigin(String origin) { this.origin = origin; }
    public String getSpeed() { return speed; }
    public void setSpeed(String speed) { this.speed = speed; }
    public String getRange() { return range; }
    public void setRange(String range) { this.range = range; }
    public String getArmament() { return armament; }
    public void setArmament(String armament) { this.armament = armament; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
}
