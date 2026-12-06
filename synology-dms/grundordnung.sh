#!/bin/sh
# Legt eine erste Ordnung in Paperless an: Dokumenttypen und Tags.
# Einmal ausführen, sobald Paperless läuft (vom PC, Mac oder per SSH auf der NAS):
#   sh grundordnung.sh http://192.168.178.20:8010 admin 'dein-passwort'
# Doppelte Namen meldet Paperless als Fehler; das schadet nicht.
# Alles lässt sich später in der Oberfläche umbenennen, löschen oder ergänzen.
set -u
URL="${1:?Adresse fehlt}"; NUTZER="${2:?Benutzer fehlt}"; PASS="${3:?Passwort fehlt}"

anlegen() {  # $1 = api-Pfad, $2 = Name, $3 = weitere Felder (optional)
  code=$(curl -s -o /dev/null -w '%{http_code}' -u "$NUTZER:$PASS" \
    -H 'Content-Type: application/json' -X POST "$URL/api/$1/" \
    --data "{\"name\": \"$2\", \"matching_algorithm\": 6${3:-}}")
  echo "$1: $2 → $code"
}

for t in Rechnung Vertrag Kontoauszug Gehaltsabrechnung Bescheid Versicherungspolice \
         Arztbrief Rezept Zeugnis Urkunde Garantie Kaufbeleg Brief Anleitung; do
  anlegen document_types "$t"
done

# Jedes neue Dokument bekommt diesen Tag, bis man es angesehen und einsortiert hat
anlegen tags "Posteingang" ', "is_inbox_tag": true, "color": "#e8590c"'

for t in Steuer Versicherung Wohnung Auto Gesundheit Arbeit Bank Kinder Schule \
         Behörde Handy-Internet Strom-Gas Haushalt "Wichtig" "Zu erledigen" "Aufbewahren 10 Jahre"; do
  anlegen tags "$t"
done
