# Tagesbalance

Web-App fürs iPhone: Supplements abhaken, zweimal täglich Wasser-Check-in, Schritte eintragen und den Menstruationszyklus verfolgen.

**App öffnen:** https://nxnacandor.github.io/tagesbalance-app/

## Aufs iPhone holen
1. Link oben in **Safari** öffnen.
2. **Teilen** → **Zum Home-Bildschirm**.

## Gut zu wissen
- Alle Daten bleiben nur auf dem iPhone (lokaler Speicher). Unter *Einstellungen → Sicherung* lässt sich eine Sicherungsdatei speichern und wiederherstellen.
- Tägliche Erinnerungen laufen über die Apple-App *Erinnerungen* (Anleitung in der App unter *Einstellungen*).
- Die Schritte trägt man aus der Health-App ein; Web-Apps dürfen Health-Daten nicht lesen.
- Die Zyklus-Vorhersage ist eine Schätzung und nicht zur Verhütung geeignet.

## Screenshot-Import

Schritte, Trainings und Aktivkalorien werden mit [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0) direkt im Browser aus einem Screenshot gelesen. Bibliothek und Sprachdaten (Deutsch, Englisch) liegen im Ordner `ocr/`. Das Bild verlässt das Gerät nicht.

## Tipp des Tages

Die Tipps stehen in `tipps/tipps.js`, jeweils mit Quelle. Die Fotos und Videos in `tipps/` wurden verkleinert und ohne Metadaten (z. B. GPS) gespeichert.
