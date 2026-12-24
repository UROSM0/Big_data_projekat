package rs.energy.service;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.*;
import java.util.regex.Pattern;

public final class EnergyCsv {
    private static final Pattern ID = Pattern.compile("[A-Za-z0-9_-]{1,100}");
    private static final DateTimeFormatter HOUR = DateTimeFormatter
            .ofPattern("uuuu-MM-dd HH:mm:ss").withResolverStyle(ResolverStyle.STRICT);

    private EnergyCsv() {}

    public static List<String> buildings(InputStream input) throws IOException {
        try (var reader = reader(input)) {
            return header(reader);
        }
    }

    public static void validate(InputStream input) throws IOException {
        try (var reader = reader(input)) {
            int width = header(reader).size() + 1;
            int number = 1;
            String line;
            while ((line = readLine(reader)) != null) {
                number++;
                String[] fields = line.split(",", -1);
                if (fields.length != width) {
                    throw new IllegalArgumentException("Pogrešan broj kolona u redu " + number + ".");
                }
                try {
                    LocalDateTime time = LocalDateTime.parse(fields[0], HOUR);
                    if (time.getMinute() != 0 || time.getSecond() != 0 || fields[0].length() != 19) {
                        throw new IllegalArgumentException("Očekuje se pun sat u redu " + number + ".");
                    }
                } catch (DateTimeParseException e) {
                    throw new IllegalArgumentException("Neispravna vremenska oznaka u redu " + number + ".");
                }
            }
            if (number == 1) throw new IllegalArgumentException("CSV nema redova sa merenjima.");
        }
    }

    private static BufferedReader reader(InputStream input) {
        return new BufferedReader(new InputStreamReader(input, StandardCharsets.UTF_8.newDecoder()));
    }

    private static List<String> header(BufferedReader reader) throws IOException {
        String line = readLine(reader);
        if (line == null) throw new IllegalArgumentException("CSV je prazan.");
        String[] fields = line.replaceFirst("^\\uFEFF", "").split(",", -1);
        if (!fields[0].equals("timestamp") || fields.length < 3 || fields.length > 2001) {
            throw new IllegalArgumentException("Prva kolona mora biti timestamp, uz 2 do 2000 zgrada.");
        }
        Set<String> names = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        names.add("timestamp");
        for (int i = 1; i < fields.length; i++) {
            if (!ID.matcher(fields[i]).matches() || !names.add(fields[i])) {
                throw new IllegalArgumentException("Neispravan ili ponovljen ID zgrade u koloni " + (i + 1) + ".");
            }
        }
        return List.copyOf(Arrays.asList(fields).subList(1, fields.length));
    }

    // Ograničenje važi i za neispravan fajl bez ijednog preloma reda.
    private static String readLine(BufferedReader reader) throws IOException {
        StringBuilder line = new StringBuilder();
        int ch;
        while ((ch = reader.read()) != -1 && ch != '\n') {
            if (line.length() >= 65536 || ch == '"' || (ch < 32 && ch != '\r')) {
                throw new IllegalArgumentException("Očekuje se CSV bez navodnika, do 65536 znakova po redu.");
            }
            if (ch == '\r') {
                if (reader.read() != '\n') throw new IllegalArgumentException("Neispravan kraj reda.");
                break;
            }
            line.append((char) ch);
        }
        return ch == -1 && line.isEmpty() ? null : line.toString();
    }
}
