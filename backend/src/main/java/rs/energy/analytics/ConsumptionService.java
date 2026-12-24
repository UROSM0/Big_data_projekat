package rs.energy.analytics;

import org.apache.spark.sql.*;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import rs.energy.dto.Consumption;
import rs.energy.dto.Consumption.Reading;
import rs.energy.storage.HdfsStorage;

import java.io.IOException;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;
import java.util.concurrent.Semaphore;

import static org.apache.spark.sql.functions.*;

@Service
public class ConsumptionService {
    private final HdfsStorage storage;
    private final ObjectProvider<SparkSession> session;
    private final Semaphore slot = new Semaphore(1);

    public ConsumptionService(HdfsStorage storage, ObjectProvider<SparkSession> session) {
        this.storage = storage;
        this.session = session;
    }

    public static class Busy extends RuntimeException {}
    public static class Failed extends RuntimeException {
        Failed(Throwable cause) { super(cause); }
    }

    public List<Consumption> compare(String id, Comparison request) throws IOException {
        request.checkBuildings(storage.buildings(id));
        String path = storage.qualifiedPath(id);
        if (!slot.tryAcquire()) throw new Busy();
        try {
            return series(request, aggregate(session.getObject(), path, request));
        } catch (Exception e) {
            throw new Failed(e);
        } finally {
            slot.release();
        }
    }

    private static Column reading(String building) {
        return struct(lit(building).alias("building"), trim(col(building)).alias("raw"));
    }

    private static List<Row> aggregate(SparkSession spark, String path, Comparison request) {
        // CSV već sadrži lokalni kalendarski datum, bez UTC pomaka.
        Dataset<Row> records = spark.read().option("header", "true").option("quote", "").csv(path)
                .filter(substring(col("timestamp"), 1, 10)
                        .between(request.start().toString(), request.end().toString()))
                .select(col("timestamp"), explode(array(reading(request.buildingA()),
                        reading(request.buildingB()))).alias("meter"))
                .select(col("timestamp"), col("meter.building"), col("meter.raw"))
                .filter(col("raw").rlike("^[0-9]{1,12}([.][0-9]{1,20})?$"))
                .withColumn("value", col("raw").cast("decimal(32,20)"));

        // Min i max se poklapaju samo ako sat ima jednu različitu validnu vrednost.
        Dataset<Row> hourly = records.groupBy("timestamp", "building")
                .agg(min("value").alias("low"), max("value").alias("high"))
                .filter(col("low").equalTo(col("high")));
        return hourly.withColumn("period", substring(col("timestamp"), 1, request.monthly() ? 7 : 10))
                .groupBy("period", "building")
                .agg(sum("low").alias("total"), count("low").alias("hours"))
                .collectAsList();
    }

    private record Key(String period, String building) {}

    static List<Consumption> series(Comparison request, List<Row> aggregates) {
        Map<Key, Row> results = new HashMap<>();
        for (Row row : aggregates) {
            results.put(new Key(row.getString(0), row.getString(1)), row);
        }
        List<Consumption> series = new ArrayList<>();
        LocalDate day = request.start();
        while (!day.isAfter(request.end())) {
            YearMonth month = YearMonth.from(day);
            String label = request.monthly() ? month.toString() : day.toString();
            LocalDate last = request.monthly() ? month.atEndOfMonth() : day;
            if (last.isAfter(request.end())) last = request.end();
            int expected = 24 * (last.getDayOfMonth() - day.getDayOfMonth() + 1);
            series.add(new Consumption(label, expected,
                    result(results, label, request.buildingA(), expected),
                    result(results, label, request.buildingB(), expected)));
            day = last.plusDays(1);
        }
        return series;
    }

    private static Reading result(Map<Key, Row> results, String period, String building, int expected) {
        Row row = results.get(new Key(period, building));
        if (row == null) return new Reading(building, null, 0, true);
        long hours = row.getLong(3);
        return new Reading(building, row.getDecimal(2).stripTrailingZeros(), hours, hours < expected);
    }
}
