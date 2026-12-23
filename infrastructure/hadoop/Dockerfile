FROM apache/hadoop:3.4.1@sha256:69ffa97339aff768c4e6120c3fb27aa04c121402b1c8158408a5fb5be586a30e
USER root
RUN mkdir /data && chown hadoop:users /data
COPY core-site.xml hdfs-site.xml /opt/hadoop/etc/hadoop/
COPY start.sh check.sh /opt/hadoop/
USER hadoop
ENTRYPOINT ["bash", "/opt/hadoop/start.sh"]
