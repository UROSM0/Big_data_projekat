FROM eclipse-temurin:17-jre-jammy@sha256:5a08413e590b6e5a47435cd77447bd965c76317a627dcc9b8239a43db5bde096
RUN useradd --create-home hadoop
WORKDIR /app
COPY target/energy-backend-0.1.0.jar app.jar
USER hadoop
ENTRYPOINT ["java", "-Xmx1536m", "--add-opens=java.base/sun.nio.ch=ALL-UNNAMED", "-jar", "app.jar"]
