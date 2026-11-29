# Taschen-Dex

Ein inoffizielles Pokémon-Fanlexikon fürs Handy. Es läuft **komplett offline**: Die Liste aller 1025 Pokémon, die Detailseiten, deine Sammlung und die Kamera-Erkennung funktionieren ohne Internet. Die App verbindet sich nur, wenn du sie zum ersten Mal einrichtest oder unter „Sammlung → Nach Updates suchen“ tippst.

## Auf dem Handy installieren

1. Öffne den Link zur App im Browser (Android: Chrome, iPhone: Safari).
2. Tippe auf **„Jetzt herunterladen“**. Die App lädt einmalig etwa 240 MB, am besten im WLAN.
3. Lege die App auf den Startbildschirm:
   - **Android (Chrome):** Menü ⋮ → „App installieren“ oder „Zum Startbildschirm hinzufügen“
   - **iPhone (Safari):** Teilen-Knopf → „Zum Home-Bildschirm“
4. Ab jetzt die App über das Symbol öffnen. Sie funktioniert auch im Flugmodus.

## Android-App (z. B. Fire-Tablet, Kinderprofil)

Die App gibt es auch als Android-App, in der alles schon eingebaut ist: **https://github.com/koerkens/taschen-dex/releases/latest** → `taschen-dex.apk`.

1. Am Tablet im **Elternprofil**: Einstellungen → Sicherheit & Datenschutz → „Apps aus unbekannten Quellen“ für Silk erlauben.
2. Den Link oben im Silk-Browser öffnen, `taschen-dex.apk` herunterladen und installieren (rund 240 MB, am besten im WLAN).
3. Für das Kind freigeben: Einstellungen → Profile & Familienbibliothek → Kind → „Inhalte hinzufügen“ → Apps → Taschen-Dex.
4. Beim ersten Öffnen die Kamera erlauben.

Gebaut wird die App automatisch von GitHub Actions (`.github/workflows/apk.yml`, Capacitor-Hülle in `apk/`), sobald ein Tag `apk-…` hochgeladen wird. `apk/debug.keystore` ist ein bewusst öffentlicher Schlüssel, damit neue Versionen über die alte installiert werden können.

## So funktioniert die Erkennung

Die App enthält das Bilderkennungsmodell CLIP (ViT-B/16, quantisiert, rund 85 MB). Es läuft direkt im Browser über ONNX Runtime Web. Für jedes Pokémon sind Vergleichswerte aus mehreren Bildern und aus seinem Namen gespeichert. Dein Foto wird damit verglichen, und die App schlägt die drei ähnlichsten Pokémon vor. Du tippst auf das richtige. Fotos und Funde bleiben auf dem Handy (IndexedDB).

## KI-Suche

Im Suchfeld kann man Pokémon beschreiben, z. B. „gelbe Maus mit roten Backen“. Dafür läuft ein deutschsprachiges Textmodell (clip-ViT-B-32-multilingual-v1, auf deutschen Wortschatz gekürzt, quantisiert, rund 67 MB) lokal. Es vergleicht die Beschreibung mit Bildern und den deutschen Pokédex-Texten. Dazu kommt eine Stichwortsuche über Farbe, Typ, Kategorie und Beschreibungen.

## Professor-Stimme

Der Professor spricht mit einer eingebauten Stimme: Piper TTS mit der Stimme „Thorsten“ (medium, Datensatz CC0, https://github.com/thorstenMueller/Thorsten-Voice). Die Laute erzeugt espeak-ng (GPL-3.0, über piper-phonemize als WebAssembly, auf deutsche Daten gekürzt). Alles läuft offline in `tts-worker.js`. Unter Sammlung lässt sich stattdessen die Stimme des Handys wählen.

## Updates veröffentlichen

1. Dateien ändern.
2. `python3 build-files.py 1.0.1 "Was ist neu"` ausführen. Das erzeugt `files.json` mit neuer Versionsnummer.
3. Alles hochladen (commit + push). In der App erscheint das Update, sobald man „Nach Updates suchen“ tippt. Geladen werden nur geänderte Dateien.

## Quellen

- Pokémon-Daten und Bilder: [PokéAPI](https://pokeapi.co) (Daten und Sprites)
- Erkennungsmodell: OpenAI CLIP, ONNX-Fassung von Xenova (Hugging Face)
- ONNX Runtime Web (MIT-Lizenz, siehe `vendor/`)
- Sprachausgabe: Piper (MIT), Stimme Thorsten (CC0), espeak-ng (GPL-3.0)

Inoffizielles Fan-Projekt. Pokémon und alle zugehörigen Namen und Bilder gehören Nintendo, Game Freak und The Pokémon Company. Dieses Projekt ist nicht mit ihnen verbunden.
