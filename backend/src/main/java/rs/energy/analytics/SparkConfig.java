package rs.energy.analytics;

import org.apache.spark.sql.SparkSession;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;

@Configuration
public class SparkConfig {
    @Bean(destroyMethod = "stop")
    @Lazy
    SparkSession sparkSession() {
        SparkSession spark = SparkSession.builder()
                .appName("EnergyConsumption")
                .master("local[2]")
                .config("spark.driver.host", "127.0.0.1")
                .config("spark.driver.bindAddress", "127.0.0.1")
                .config("spark.ui.enabled", "false")
                .config("spark.sql.shuffle.partitions", "2")
                .config("spark.sql.session.timeZone", "UTC")
                .config("spark.sql.warehouse.dir", "file:///tmp/spark-warehouse")
                .config("spark.hadoop.dfs.client.use.datanode.hostname", "true")
                .config("spark.hadoop.ipc.client.connect.max.retries", "1")
                .config("spark.hadoop.dfs.client.socket-timeout", "10000")
                .getOrCreate();
        spark.sparkContext().setLogLevel("WARN");
        return spark;
    }
}
