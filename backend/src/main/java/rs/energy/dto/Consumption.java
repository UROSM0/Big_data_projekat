package rs.energy.dto;

import java.math.BigDecimal;

public record Consumption(String period, int expectedHours, Reading first, Reading second) {
    public record Reading(String building, BigDecimal kWh, long validHours, boolean incomplete) {}
}
