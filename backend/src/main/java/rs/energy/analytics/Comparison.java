package rs.energy.analytics;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.List;

public record Comparison(String buildingA, String buildingB, LocalDate start, LocalDate end, String aggregation) {
    public Comparison {
        if (buildingA.isBlank() || buildingB.isBlank() || buildingA.equals(buildingB)) {
            throw new IllegalArgumentException("Izaberi dve različite zgrade.");
        }
        if (!aggregation.equals("daily") && !aggregation.equals("monthly")) {
            throw new IllegalArgumentException("Agregacija mora biti daily ili monthly.");
        }
        if (start.isAfter(end) || ChronoUnit.DAYS.between(start, end) >= 731) {
            throw new IllegalArgumentException("Period mora biti hronološki i obuhvatiti najviše 731 dan.");
        }
    }

    public static LocalDate date(String text) {
        try {
            if (text.length() == 10) return LocalDate.parse(text);
        } catch (DateTimeParseException ignored) {
            // Isti odgovor za nepostojeći datum i pogrešan format.
        }
        throw new IllegalArgumentException("Unesi ispravan datum u formatu yyyy-MM-dd.");
    }

    public void checkBuildings(List<String> names) {
        if (!names.contains(buildingA) || !names.contains(buildingB)) {
            throw new IllegalArgumentException("Izabrane zgrade moraju postojati u zaglavlju datoteke.");
        }
    }

    public boolean monthly() {
        return aggregation.equals("monthly");
    }
}
