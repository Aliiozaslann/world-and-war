package model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDate;

@Entity
@Table(name = "arms_deals")
public class ArmsDeal {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "buyer_country", nullable = false, length = 150)
    private String buyerCountry;

    @Column(name = "seller_country", nullable = false, length = 150)
    private String sellerCountry;

    @Column(name = "system_name", nullable = false, length = 200)
    private String systemName;

    @Column(length = 100)
    private String category;

    /** Açıklanmadıysa null. */
    private Integer quantity;

    /** Açıklanmadıysa null. */
    @Column(name = "estimated_value_usd")
    private Long estimatedValueUsd;

    // VARCHAR: H2 yerel enum tipi yerine PostgreSQL ile aynı sütun tipini kullanır
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 32)
    private ArmsDealStatus status;

    @Column(name = "deal_date")
    private LocalDate dealDate;

    @Column(columnDefinition = "TEXT")
    private String notes;

    public ArmsDeal() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getBuyerCountry() { return buyerCountry; }
    public void setBuyerCountry(String buyerCountry) { this.buyerCountry = buyerCountry; }

    public String getSellerCountry() { return sellerCountry; }
    public void setSellerCountry(String sellerCountry) { this.sellerCountry = sellerCountry; }

    public String getSystemName() { return systemName; }
    public void setSystemName(String systemName) { this.systemName = systemName; }

    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }

    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }

    public Long getEstimatedValueUsd() { return estimatedValueUsd; }
    public void setEstimatedValueUsd(Long estimatedValueUsd) { this.estimatedValueUsd = estimatedValueUsd; }

    public ArmsDealStatus getStatus() { return status; }
    public void setStatus(ArmsDealStatus status) { this.status = status; }

    public LocalDate getDealDate() { return dealDate; }
    public void setDealDate(LocalDate dealDate) { this.dealDate = dealDate; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
