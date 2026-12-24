package rs.energy.controller;

import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import rs.energy.dto.Dataset;
import rs.energy.service.EnergyCsv;
import rs.energy.storage.HdfsStorage;

import java.io.IOException;
import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/datasets")
public class DatasetController {
    private final HdfsStorage storage;

    public DatasetController(HdfsStorage storage) {
        this.storage = storage;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public Dataset upload(@RequestParam("file") MultipartFile file) throws IOException {
        String name = file.getOriginalFilename();
        storage.path(name);
        String type = file.getContentType();
        if (type != null && !Set.of("text/csv", "application/csv", "application/vnd.ms-excel",
                "text/plain", "application/octet-stream").contains(type.split(";", 2)[0].trim())) {
            throw new IllegalArgumentException("Izaberi CSV datoteku.");
        }
        EnergyCsv.validate(file.getInputStream());
        try (var input = file.getInputStream()) {
            return storage.save(name, input);
        }
    }

    @GetMapping
    public List<Dataset> datasets() throws IOException {
        return storage.list();
    }

    @GetMapping("/{id}/buildings")
    public List<String> buildings(@PathVariable String id) throws IOException {
        return storage.buildings(id);
    }
}
