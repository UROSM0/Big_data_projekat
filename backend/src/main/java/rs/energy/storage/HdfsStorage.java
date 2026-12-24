package rs.energy.storage;

import org.apache.hadoop.conf.Configuration;
import org.apache.hadoop.fs.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import rs.energy.dto.Dataset;
import rs.energy.service.EnergyCsv;

import java.io.*;
import java.net.URI;
import java.time.Instant;
import java.util.*;
import java.util.regex.Pattern;

@Component
public class HdfsStorage {
    private static final Pattern NAME = Pattern.compile("[A-Za-z0-9][A-Za-z0-9_-]{0,119}\\.[cC][sS][vV]");
    private final URI uri;
    private final Path directory;

    public HdfsStorage(@Value("${app.hdfs.uri}") URI uri,
                       @Value("${app.hdfs.directory}") String directory) {
        if (!"hdfs".equals(uri.getScheme()) || !directory.startsWith("/")) {
            throw new IllegalArgumentException("Proveri konfiguraciju HDFS-a.");
        }
        this.uri = uri;
        this.directory = new Path(directory);
    }

    private FileSystem connect() throws IOException {
        Configuration conf = new Configuration();
        conf.setBoolean("dfs.client.use.datanode.hostname", true);
        conf.setInt("ipc.client.connect.max.retries", 1);
        conf.setInt("ipc.client.connect.max.retries.on.timeouts", 1);
        conf.setInt("ipc.client.connect.timeout", 3000);
        conf.setInt("dfs.client.socket-timeout", 10000);
        return FileSystem.newInstance(uri, conf);
    }

    public Path path(String id) {
        if (id == null || !NAME.matcher(id).matches()) {
            throw new IllegalArgumentException("Koristi naziv .csv sa slovima A-Z, ciframa, crticom ili donjom crtom.");
        }
        return new Path(directory, id);
    }

    public String qualifiedPath(String id) {
        return path(id).makeQualified(uri, directory).toString();
    }

    public List<Dataset> list() throws IOException {
        try (FileSystem fs = connect()) {
            if (!fs.exists(directory)) return List.of();
            return Arrays.stream(fs.listStatus(directory))
                    .filter(f -> f.isFile() && NAME.matcher(f.getPath().getName()).matches())
                    .map(HdfsStorage::metadata)
                    .sorted(Comparator.comparing(Dataset::uploadedAt).reversed())
                    .toList();
        }
    }

    public List<String> buildings(String id) throws IOException {
        Path file = path(id);
        try (FileSystem fs = connect(); var stream = fs.open(file)) {
            return EnergyCsv.buildings(stream);
        }
    }

    public Dataset save(String name, InputStream input) throws IOException {
        Path target = path(name);
        Path temp = new Path(directory, ".upload-" + UUID.randomUUID());
        try (FileSystem fs = connect()) {
            fs.mkdirs(directory);
            if (fs.exists(target)) throw new FileAlreadyExistsException(name);
            boolean published = false;
            try {
                try (var out = fs.create(temp, false)) {
                    input.transferTo(out);
                }
                // Tek zatvorena datoteka dobija javno ime. HDFS rename ne prepisuje postojeći CSV.
                if (!fs.rename(temp, target)) {
                    if (fs.exists(target)) throw new FileAlreadyExistsException(name);
                    throw new IOException("HDFS rename failed");
                }
                published = true;
                return metadata(fs.getFileStatus(target));
            } finally {
                if (!published) fs.delete(temp, false);
            }
        }
    }

    private static Dataset metadata(FileStatus file) {
        String name = file.getPath().getName();
        return new Dataset(name, name, file.getLen(), Instant.ofEpochMilli(file.getModificationTime()));
    }
}
