FROM quay.io/keycloak/keycloak:24.0.4 AS builder
FROM quay.io/keycloak/keycloak:24.0.4
COPY --from=builder /opt/keycloak/ /opt/keycloak/
COPY ./themes/taskboardTheme/ /opt/keycloak/themes/taskboardTheme/
#COPY realm-export.json /opt/keycloak/realm-import/

# Use the JDBC connection URL for PostgreSQL database
ENV KC_DB=postgres
ENV KC_DB_URL=jdbc:postgresql://postgres:5432/postgresdb?useSSL=false
ENV KC_DB_USERNAME=postgresdb
ENV KC_DB_PASSWORD=postgresdb
ENV KC_HOSTNAME=localhost
#ENV KEYCLOAK_IMPORT=/opt/keycloak/realm-import/realm-export.json

ENTRYPOINT ["/opt/keycloak/bin/kc.sh"]