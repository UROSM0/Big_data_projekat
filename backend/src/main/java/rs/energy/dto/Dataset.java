package rs.energy.dto;

import java.time.Instant;

public record Dataset(String id, String name, long sizeBytes, Instant uploadedAt) {}
