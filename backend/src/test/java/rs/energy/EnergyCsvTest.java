package rs.energy;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import rs.energy.service.EnergyCsv;
import rs.energy.storage.HdfsStorage;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class EnergyCsvTest {
    private ByteArrayInputStream csv(String text) {
        return new ByteArrayInputStream(text.getBytes(StandardCharsets.UTF_8));
    }

    @Test
    void acceptsMissingInvalidAndDuplicateReadingsForLaterAnalysis() throws IOException {
        String data = "\uFEFFtimestamp,A,B\r\n2016-02-29 10:00:00,0,\r\n2016-02-29 10:00:00,0,abc";
        EnergyCsv.validate(csv(data));
        assertEquals(List.of("A", "B"), EnergyCsv.buildings(csv(data)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "timestamp,A,B", "timestamp,A\n1,2", "timestamp,A,a\n2016-01-01 00:00:00,1,2",
            "time,A,B\n2016-01-01 00:00:00,1,2", "timestamp,A,B\n2016-01-01 00:00:00,1",
            "timestamp,A,B\n2017-02-29 00:00:00,1,2", "timestamp,A,B\n2016-02-01 00:01:00,1,2"})
    void rejectsMalformedCsv(String data) {
        assertThrows(IllegalArgumentException.class, () -> EnergyCsv.validate(csv(data)));
    }

    @Test
    void boundsRowLength() {
        assertThrows(IllegalArgumentException.class, () -> EnergyCsv.validate(csv("x".repeat(65537))));
    }

    @ParameterizedTest
    @ValueSource(strings = {"../a.csv", "hdfs://other/a.csv", "/data/a.csv", "C:\\x.csv", "x.txt", ".upload.csv"})
    void rejectsUnsafeNames(String id) {
        var storage = new HdfsStorage(URI.create("hdfs://namenode:8020"), "/energy/datasets");
        assertThrows(IllegalArgumentException.class, () -> storage.path(id));
    }
}
