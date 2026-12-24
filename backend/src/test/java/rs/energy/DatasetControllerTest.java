package rs.energy;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import rs.energy.controller.DatasetController;
import rs.energy.storage.HdfsStorage;

import java.io.IOException;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(DatasetController.class)
class DatasetControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean HdfsStorage storage;

    @Test
    void unavailableStorageReturnsReadableError() throws Exception {
        when(storage.list()).thenThrow(new IOException("test"));
        mvc.perform(get("/api/datasets"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.message").value("Pristup HDFS-u nije uspeo. Proveri stanje klastera."));
    }

    @Test
    void invalidCsvNeverReachesStorage() throws Exception {
        var file = new MockMultipartFile("file", "test.csv", "text/csv", new byte[0]);
        mvc.perform(multipart("/api/datasets").file(file))
                .andExpect(status().isBadRequest());
        verify(storage, never()).save(any(), any());
    }
}
