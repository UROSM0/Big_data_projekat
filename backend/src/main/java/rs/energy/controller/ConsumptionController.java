package rs.energy.controller;

import org.springframework.web.bind.annotation.*;
import rs.energy.analytics.Comparison;
import rs.energy.analytics.ConsumptionService;
import rs.energy.dto.Consumption;

import java.io.IOException;
import java.util.List;

@RestController
@RequestMapping("/api/datasets")
public class ConsumptionController {
    private final ConsumptionService service;

    public ConsumptionController(ConsumptionService service) {
        this.service = service;
    }

    @GetMapping("/{id}/consumption")
    public List<Consumption> compare(@PathVariable String id, @RequestParam String buildingA,
                                     @RequestParam String buildingB, @RequestParam String start,
                                     @RequestParam String end, @RequestParam String aggregation) throws IOException {
        return service.compare(id, new Comparison(buildingA, buildingB,
                Comparison.date(start), Comparison.date(end), aggregation));
    }
}
