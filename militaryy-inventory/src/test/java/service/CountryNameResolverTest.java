package service;

import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CountryNameResolverTest {

    @Test
    void differentSpellingsResolveToTheSameCountry() {
        for (String name : new String[]{"turkey", "Türkiye", "TURKIYE", "TR", "tur", " türkiye "}) {
            assertEquals(Set.of("tr"), CountryNameResolver.codes(name), name);
        }
        for (String name : new String[]{"usa", "ABD", "US", "Amerika Birleşik Devletleri", "United States"}) {
            assertEquals(Set.of("us"), CountryNameResolver.codes(name), name);
        }
        for (String name : new String[]{"uk", "İngiltere", "Birleşik Krallık (İngiltere)", "GB"}) {
            assertEquals(Set.of("gb"), CountryNameResolver.codes(name), name);
        }
        assertEquals(Set.of("kr"), CountryNameResolver.codes("south-korea"));
        assertEquals(Set.of("tw"), CountryNameResolver.codes("Tayvan (Çin Cumhuriyeti)"));
        assertEquals(Set.of("cd"), CountryNameResolver.codes("dr-congo"));
    }

    @Test
    void jointSellersMatchEitherSideAndCompaniesMatchNobody() {
        assertEquals(Set.of("fr", "it"), CountryNameResolver.codes("Fransa / İtalya"));
        assertTrue(CountryNameResolver.matches("italy", "Fransa / İtalya"));
        assertTrue(CountryNameResolver.codes("Airbus (Avrupa)").isEmpty());
        assertFalse(CountryNameResolver.matches("FR", "Airbus (Avrupa)"));
        assertTrue(CountryNameResolver.matches("airbus (avrupa)", "Airbus (Avrupa)"));
    }
}
