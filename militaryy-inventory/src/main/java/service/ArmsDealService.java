package service;

import dto.ArmsDealRequest;
import dto.CountryArmsDeals;
import dto.CountryArmsDeals.Direction;
import dto.CountryArmsDeals.Entry;
import dto.CountryArmsDeals.Stats;
import exception.ApiException;
import model.ArmsDeal;
import model.ArmsDealStatus;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import repository.ArmsDealRepository;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.IntSummaryStatistics;
import java.util.List;

@Service
public class ArmsDealService {

    // Sıralama Java'da: tarihi olmayan kayıtlar her iki veritabanında da sonda kalsın
    private static final Comparator<ArmsDeal> NEWEST_FIRST =
            Comparator.comparing(ArmsDeal::getDealDate, Comparator.nullsLast(Comparator.reverseOrder()));

    private final ArmsDealRepository repository;

    public ArmsDealService(ArmsDealRepository repository) {
        this.repository = repository;
    }

    /** {@code country} alıcı veya satıcı ile, Türkçe/İngilizce ad ya da ISO kodu fark etmeden eşleşir; {@code buyer}/{@code seller} tek tarafı süzer. */
    @Transactional(readOnly = true)
    public List<ArmsDeal> search(ArmsDealStatus status, String category, String country, String buyer, String seller, String query) {
        return repository.findAll(Sort.by("id")).stream()
                .filter(deal -> status == null || deal.getStatus() == status)
                .filter(deal -> SearchText.anyEquals(category, deal.getCategory()))
                .filter(deal -> CountryNameResolver.matches(country, deal.getBuyerCountry())
                        || CountryNameResolver.matches(country, deal.getSellerCountry()))
                .filter(deal -> SearchText.anyEquals(buyer, deal.getBuyerCountry()))
                .filter(deal -> SearchText.anyEquals(seller, deal.getSellerCountry()))
                .filter(deal -> SearchText.anyContains(query, deal.getSystemName(), deal.getBuyerCountry(),
                        deal.getSellerCountry(), deal.getCategory(), deal.getNotes()))
                .sorted(NEWEST_FIRST)
                .toList();
    }

    /** Ülkenin alım ve ihracat kayıtları; {@code year} yalnızca {@code inForce} işaretini belirler, kayıt elemez. */
    @Transactional(readOnly = true)
    public CountryArmsDeals forCountry(String country, int year) {
        if (country == null || country.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Ülke belirtilmelidir");
        }
        List<ArmsDeal> all = search(null, null, null, null, null, null);
        List<Entry> entries = new ArrayList<>();
        for (ArmsDeal deal : all) {
            boolean buyer = CountryNameResolver.matches(country, deal.getBuyerCountry());
            boolean seller = CountryNameResolver.matches(country, deal.getSellerCountry());
            if (!buyer && !seller) continue;
            Direction direction = buyer && seller ? Direction.DOMESTIC : buyer ? Direction.IMPORT : Direction.EXPORT;
            entries.add(new Entry(direction, isSigned(deal) && deal.getDealDate() != null && deal.getDealDate().getYear() <= year, deal));
        }
        // Kapsam tüm kayıtların kapsamıdır: tek kaydı olan ülkede "2025-2025" yanıltıcı olurdu
        IntSummaryStatistics years = all.stream().filter(deal -> deal.getDealDate() != null)
                .mapToInt(deal -> deal.getDealDate().getYear()).summaryStatistics();
        return new CountryArmsDeals(country.trim(),
                CountryNameResolver.codes(country).stream().findFirst().orElse(null), year,
                years.getCount() == 0 ? null : years.getMin(), years.getCount() == 0 ? null : years.getMax(),
                stats(entries.stream().filter(entry -> entry.direction() != Direction.EXPORT).toList()),
                stats(entries.stream().filter(entry -> entry.direction() == Direction.EXPORT).toList()),
                entries);
    }

    private static boolean isSigned(ArmsDeal deal) {
        return deal.getStatus() == ArmsDealStatus.CONTRACTED || deal.getStatus() == ArmsDealStatus.DELIVERED;
    }

    private static Stats stats(List<Entry> entries) {
        int delivered = 0, contracted = 0, negotiation = 0, testing = 0, inForce = 0, undisclosed = 0;
        long value = 0, negotiationValue = 0;
        for (Entry entry : entries) {
            ArmsDeal deal = entry.deal();
            switch (deal.getStatus()) {
                case DELIVERED -> delivered++;
                case CONTRACTED -> contracted++;
                case IN_NEGOTIATION -> negotiation++;
                case TESTING -> testing++;
            }
            if (entry.inForce()) inForce++;
            Long estimated = deal.getEstimatedValueUsd();
            if (estimated == null) undisclosed++;
            else if (isSigned(deal)) value += estimated;
            else if (deal.getStatus() == ArmsDealStatus.IN_NEGOTIATION) negotiationValue += estimated;
        }
        return new Stats(entries.size(), delivered + contracted, delivered, contracted, negotiation, testing,
                inForce, value, negotiationValue, undisclosed);
    }

    @Transactional(readOnly = true)
    public ArmsDeal get(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Silah alımı kaydı bulunamadı"));
    }

    @Transactional
    public ArmsDeal create(ArmsDealRequest request) {
        return repository.save(apply(new ArmsDeal(), request));
    }

    @Transactional
    public ArmsDeal update(Long id, ArmsDealRequest request) {
        return repository.save(apply(get(id), request));
    }

    @Transactional
    public void delete(Long id) {
        repository.delete(get(id));
    }

    private ArmsDeal apply(ArmsDeal deal, ArmsDealRequest request) {
        deal.setBuyerCountry(request.buyerCountry().trim());
        deal.setSellerCountry(request.sellerCountry().trim());
        deal.setSystemName(request.systemName().trim());
        deal.setCategory(SearchText.trimToNull(request.category()));
        deal.setQuantity(request.quantity());
        deal.setEstimatedValueUsd(request.estimatedValueUsd());
        deal.setStatus(request.status());
        deal.setDealDate(request.dealDate());
        deal.setNotes(SearchText.trimToNull(request.notes()));
        return deal;
    }
}
