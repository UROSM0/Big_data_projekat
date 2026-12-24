package rs.energy.controller;

import org.apache.hadoop.fs.FileAlreadyExistsException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import java.io.*;
import java.nio.charset.CharacterCodingException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import rs.energy.analytics.ConsumptionService;

@RestControllerAdvice
public class ApiErrors {
    private static final Logger log = LoggerFactory.getLogger(ApiErrors.class);
    public record ErrorMessage(String message) {}

    @ExceptionHandler(MissingServletRequestParameterException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    ErrorMessage missingParameter(MissingServletRequestParameterException e) {
        return new ErrorMessage("Nedostaje parametar " + e.getParameterName() + ".");
    }

    @ExceptionHandler(ConsumptionService.Busy.class)
    @ResponseStatus(HttpStatus.TOO_MANY_REQUESTS)
    ErrorMessage busy() {
        return new ErrorMessage("Analiza je u toku. Pokušaj ponovo za nekoliko sekundi.");
    }

    @ExceptionHandler(ConsumptionService.Failed.class)
    @ResponseStatus(HttpStatus.INTERNAL_SERVER_ERROR)
    ErrorMessage analysis(ConsumptionService.Failed e) {
        log.error("Spark SQL", e);
        return new ErrorMessage("Spark obrada nije uspela. Proveri dostupnost podataka i log backenda.");
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    ErrorMessage invalid(IllegalArgumentException e) {
        return new ErrorMessage(e.getMessage());
    }

    @ExceptionHandler(CharacterCodingException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    ErrorMessage encoding() {
        return new ErrorMessage("CSV mora biti u UTF-8 kodiranju.");
    }

    @ExceptionHandler({MissingServletRequestPartException.class, MultipartException.class})
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    ErrorMessage missingPart() {
        return new ErrorMessage("Pošalji CSV u multipart polju file.");
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    @ResponseStatus(HttpStatus.PAYLOAD_TOO_LARGE)
    ErrorMessage tooLarge() {
        return new ErrorMessage("Datoteka sme imati najviše 32 MiB.");
    }

    @ExceptionHandler(FileAlreadyExistsException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    ErrorMessage duplicate() {
        return new ErrorMessage("Datoteka sa tim nazivom već postoji u HDFS-u.");
    }

    @ExceptionHandler(FileNotFoundException.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    ErrorMessage missing() {
        return new ErrorMessage("Datoteka nije pronađena.");
    }

    @ExceptionHandler(IOException.class)
    @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    ErrorMessage unavailable(IOException e) {
        log.warn("HDFS I/O", e);
        return new ErrorMessage("Pristup HDFS-u nije uspeo. Proveri stanje klastera.");
    }
}
