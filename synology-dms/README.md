# Dokumentenmanagement auf der Synology (Paperless-ngx)

Vorbereitetes Paket für ein papierloses Archiv auf der eigenen NAS. Alle Dokumente bleiben zu Hause auf der Synology. Bedienen lässt es sich im Browser am PC und am Handy, unterwegs über einen sicheren Zugang (Tailscale).

**Was es kann**
- Texterkennung (OCR) auf Deutsch: Jeder Scan wird durchsuchbar, auch Fotos vom Handy.
- Volltextsuche über alle Dokumente („Kfz-Versicherung 2025“, „Rechnungsnummer 4711“).
- Ordnung über **Korrespondenten** (wer: Finanzamt, AOK, Telekom), **Dokumenttypen** (was: Rechnung, Vertrag, Bescheid) und **Tags** (Themen: Steuer, Auto, Kinder). Nach ein paar Dokumenten schlägt Paperless das selbst vor.
- Eingangsordner auf der NAS: Was dort landet (vom Scanner, PC oder Handy), wird automatisch eingelesen.
- Word-, Excel- und E-Mail-Dateien werden ebenfalls angenommen und in PDF umgewandelt.
- Nächtliche Sicherung in ein offenes Format, das auch ohne Paperless lesbar bleibt.

## Dateien in diesem Ordner

| Datei | Wofür |
|---|---|
| `docker-compose.yml` | Das Projekt für den Container Manager |
| `env.example` | Vorlage für Passwörter und Einstellungen; wird zur Datei `.env` |
| `grundordnung.sh` | Legt einmalig Dokumenttypen und Tags an |
| `backup.sh` | Nächtliche Sicherung für den Aufgabenplaner |

## Voraussetzungen

- Synology mit DSM 7.2 oder neuer und einem Modell, das **Container Manager** unterstützt (meist Plus-Modelle mit Intel- oder AMD-Prozessor, z. B. DS220+, DS224+, DS923+).
- Etwa 2 GB freier Arbeitsspeicher. Bei 2 GB RAM insgesamt läuft es, aber das Einlesen ist langsam; 4 GB oder mehr sind angenehm.

## Einrichtung (ca. 30 Minuten)

### 1. Ordner anlegen
In **File Station**:
1. Im Freigabeordner `docker` (entsteht mit dem Container Manager) den Ordner `paperless` anlegen und darin die leeren Ordner `data`, `media`, `db`, `redis`.
2. Einen neuen Freigabeordner `Dokumente` anlegen (Systemsteuerung → Freigegebener Ordner), darin die Ordner `Eingang` und `Export`.

### 2. Benutzer für die Dateien
Systemsteuerung → Benutzer → Erstellen: Benutzer `paperless` mit Lese-/Schreibrecht auf `docker` und `Dokumente`.
Seine Nummern herausfinden: SSH aktivieren (Systemsteuerung → Terminal & SNMP), dann `ssh admin@NAS-IP` und `id paperless`. Die Werte `uid` und `gid` kommen gleich in die `.env`.
(Wer SSH vermeiden will: `NAS_UID=1026` und `NAS_GID=100` passen oft für den ersten selbst angelegten Benutzer.)

### 3. Dateien kopieren
`docker-compose.yml`, `backup.sh` und `env.example` nach `docker/paperless/` kopieren. `env.example` in `.env` umbenennen und ausfüllen:
- zwei lange Zufallswerte für `DB_PASSWORT` und `GEHEIMSCHLUESSEL` (z. B. aus einem Passwortmanager),
- Name und Passwort für den ersten Benutzer,
- `ADRESSE` = IP der NAS mit `:8010`, z. B. `http://192.168.178.20:8010` (`ADRESSE_UNTERWEGS` kann erstmal so bleiben),
- `NAS_UID` / `NAS_GID` aus Schritt 2.

### 4. Starten
**Container Manager → Projekt → Erstellen**
- Name: `paperless`
- Pfad: `/docker/paperless`
- Quelle: „Vorhandene docker-compose.yml verwenden“
- Fertigstellen. Der erste Start dauert einige Minuten (Herunterladen, Datenbank einrichten).

Danach im Browser `http://NAS-IP:8010` öffnen und anmelden.

### 5. Grundordnung anlegen (optional)
Vom PC aus (Mac/Linux im Terminal, Windows in Git Bash oder per SSH auf der NAS):
```sh
sh grundordnung.sh http://192.168.178.20:8010 admin 'dein-passwort'
```
Das legt Dokumenttypen (Rechnung, Vertrag, Bescheid …) und Tags (Steuer, Versicherung, Auto, Kinder …) an, dazu den Tag **Posteingang**, den jedes neue Dokument bekommt, bis man es geprüft hat. Korrespondenten entstehen am besten nebenbei beim Einsortieren.

### 6. Sicherung einrichten
DSM → Systemsteuerung → **Aufgabenplaner** → Erstellen → Geplante Aufgabe → Benutzerdefiniertes Skript
- Benutzer: `root`, Zeitplan: täglich 02:30
- Befehl: `sh /volume1/docker/paperless/backup.sh`

Dann mit **Hyper Backup** den Ordner `Dokumente/Export` (und am besten `docker/paperless`) auf eine USB-Platte oder in die Cloud sichern. Die NAS allein ist keine Sicherung.

## Bedienung

### Am PC
- Im Browser `http://NAS-IP:8010` öffnen, Dateien einfach ins Fenster ziehen.
- Oder im Explorer/Finder die Freigabe `\\NAS-IP\Dokumente\Eingang` verbinden und Dateien hineinlegen.
- **Unterordner werden zu Tags:** Eine Datei in `Eingang\Steuer\` bekommt automatisch den Tag „Steuer“.

### Am Handy
- **Browser:** `http://NAS-IP:8010` öffnen und zum Startbildschirm hinzufügen. Die Oberfläche passt sich dem Handy an: suchen, ansehen, Tags vergeben, hochladen.
- **App (bequemer zum Scannen):** Im App Store / Play Store nach „Paperless-ngx“ suchen. Bekannte Apps sind z. B. *Swift Paperless* (iPhone) und *Paperless Mobile* (Android). Darin die Adresse und die Zugangsdaten eintragen. Mit der Kamera scannen, die App lädt das Dokument direkt hoch.
- **Ohne eigene App:** Mit der eingebauten Scan-Funktion des Handys (iPhone: Dateien-App → „Dokumente scannen“; Android: Google Drive → Scannen) ein PDF erstellen und über **Synology Drive** oder **DS file** in `Dokumente/Eingang` teilen.

### Vom Scanner
Viele Netzwerkscanner können per „Scan to Folder“ (SMB) direkt in `\\NAS-IP\Dokumente\Eingang` speichern. Dann reicht ein Knopfdruck am Gerät.

### Arbeitsweise, die sich bewährt
1. Alles in den Eingang werfen, nicht vorsortieren.
2. Einmal pro Woche in Paperless den Filter **Posteingang** öffnen, Korrespondent, Typ und Tags prüfen, dann den Tag „Posteingang“ entfernen.
3. Paperless lernt aus diesen Korrekturen und sortiert neue Dokumente zunehmend selbst richtig.
4. Papier, das man nicht im Original braucht, kann danach weg. Originale aufheben bei Urkunden, Zeugnissen, notariellen Verträgen und allem, wo ein Amt das Original verlangt.

## Zugriff von unterwegs

Empfehlung: **Tailscale** (kostenlos für den Privatgebrauch), ohne Portfreigabe am Router.
1. Im **Paketzentrum** der Synology „Tailscale“ installieren und anmelden.
2. Die Tailscale-App auf Handy und PC installieren und mit demselben Konto anmelden.
3. In der `.env` unter `ADRESSE_UNTERWEGS` den Tailscale-Namen der NAS eintragen, z. B. `http://diskstation:8010` (steht in der Tailscale-App), und das Projekt neu starten.
4. Paperless ist dann von überall unter dieser Adresse erreichbar, als wäre man zu Hause.

Alternative für Fortgeschrittene: DDNS + Let's-Encrypt-Zertifikat + Reverse Proxy in DSM (Systemsteuerung → Anmeldeportal → Erweitert → Reverse Proxy) auf Port 8010, dann `ADRESSE` auf die https-Adresse setzen. `ADRESSE_UNTERWEGS` entsprechend anpassen. Damit hängt das Archiv offen im Internet; nur mit starkem Passwort und Zwei-Faktor-Anmeldung (in Paperless unter Profil einschaltbar). QuickConnect funktioniert für Paperless nicht.

## Pflege

- **Updates:** Container Manager → Projekt `paperless` → Aktion → Erstellen (lädt neue Images). Vorher prüfen, dass die nächtliche Sicherung läuft.
- **Weitere Familienmitglieder:** In Paperless unter Einstellungen → Benutzer & Gruppen anlegen. Pro Dokument lässt sich festlegen, wer es sehen darf.
- **E-Mail-Postfach einbinden (später):** Einstellungen → E-Mail: Paperless kann Anhänge aus einem Postfach-Ordner (z. B. „Rechnungen“) automatisch abholen.
