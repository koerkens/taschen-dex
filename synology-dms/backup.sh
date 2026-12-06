#!/bin/sh
# Nächtliche Sicherung aller Dokumente samt Tags, Korrespondenten und Notizen
# nach /volume1/Dokumente/Export (offenes Format, auch ohne Paperless lesbar).
# Einrichten: DSM → Systemsteuerung → Aufgabenplaner → Erstellen → Geplante Aufgabe →
#   Benutzerdefiniertes Skript, Benutzer: root, täglich 02:30, Befehl:
#   sh /volume1/docker/paperless/backup.sh
# Den Ordner Export danach mit Hyper Backup auf eine externe Platte oder in die Cloud sichern.
set -e
docker exec paperless document_exporter /usr/src/paperless/export --delete --no-progress-bar
