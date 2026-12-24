package rs.energy.analytics;

import org.apache.spark.sql.RowFactory;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static rs.energy.analytics.Comparison.date;

class ConsumptionTest {
    @Test
    void fillsMissingDaysAndKeepsZero() {
        var query = new Comparison("A", "B", date("2016-02-28"), date("2016-03-01"), "daily");
        var result = ConsumptionService.series(query, List.of(
                RowFactory.create("2016-03-01", "B", BigDecimal.ONE, 24L),
                RowFactory.create("2016-02-28", "A", BigDecimal.ZERO, 1L)));
        assertEquals(3, result.size());
        assertEquals(BigDecimal.ZERO, result.get(0).first().kWh());
        assertTrue(result.get(0).first().incomplete());
        assertEquals("2016-02-29", result.get(1).period());
        assertNull(result.get(1).second().kWh());
        assertEquals(0, result.get(1).second().validHours());
        assertFalse(result.get(2).second().incomplete());
    }

    @Test
    void countsOnlySelectedDaysAcrossLeapFebruary() {
        var query = new Comparison("A", "B", date("2016-01-31"), date("2016-03-02"), "monthly");
        var result = ConsumptionService.series(query, List.of());
        assertEquals(24, result.get(0).expectedHours());
        assertEquals(696, result.get(1).expectedHours());
        assertEquals(48, result.get(2).expectedHours());
    }

    @ParameterizedTest
    @ValueSource(strings = {"2017-02-29", "31.01.2016", "2016-13-01", "2016-01-01Z"})
    void invalidDates(String value) {
        assertThrows(IllegalArgumentException.class, () -> date(value));
    }

    @Test
    void validatesParameters() {
        var start = date("2016-01-01");
        var end = date("2017-12-31");
        var valid = new Comparison("A", "B", start, end, "daily");
        assertThrows(IllegalArgumentException.class, () -> valid.checkBuildings(List.of("A", "C")));
        assertThrows(IllegalArgumentException.class, () -> new Comparison("A", "A", start, end, "daily"));
        assertThrows(IllegalArgumentException.class, () -> new Comparison("A", "B", end, start, "daily"));
        assertThrows(IllegalArgumentException.class, () -> new Comparison("A", "B", start, end.plusDays(1), "daily"));
        assertThrows(IllegalArgumentException.class, () -> new Comparison("A", "B", start, end, "weekly"));
    }
}
