package model;

import jakarta.persistence.*;

@Entity
@Table(name = "weapon_specs")
public class WeaponSpec {

    @Id
    @Column(name = "model_name", length = 150)
    private String modelName;

    @Column(name = "model_3d_url", columnDefinition = "TEXT")
    private String model3dUrl;

    @Column(columnDefinition = "TEXT")
    private String imageUrl;

    private String category;
    private String origin;
    private String speed;
    private String range;

    @Column(columnDefinition = "TEXT")
    private String armament;

    @Column(columnDefinition = "TEXT")
    private String description;

    public WeaponSpec() {}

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