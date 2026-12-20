# Lokale verschlüsselte Sicherung und Zusammenführung

Die Datei `.golfbag` ist ein JSON-Umschlag für den vollständigen persönlichen
Golfbag-Sicherungsstand inklusive vorhandener GPS-Sicherung. Der separat
installierte OpenGC-Katalog ist kein Teil der persönlichen Datensicherung.
Verschlüsselung und Dateiverarbeitung finden lokal und offline statt
(Web Crypto in einem sicheren Browserkontext). Ein langes, einzigartiges
Passwort ist erforderlich. Ohne Passwort kann Golfbag die Datei nicht
wiederherstellen. Unverschlüsselte frühere JSON-Sicherungen bleiben nutzbar.

## Format 1

- `format: golfbag-encrypted-backup`, `version: 1`.
- `cipher: AES-256-GCM`, 128-Bit-Authentifizierungstag am Ende des Chiffrats.
- `kdf: PBKDF2-SHA256`, `iterations: 600000`. Passwort ist die unveränderte
  UTF-8-Eingabe; je Export 16 zufällige Salt-Bytes.
- `iv`: je Export 12 zufällige Bytes; `salt`, `iv`, `payload` sind Base64.
- Authentifizierte Zusatzdaten: UTF-8 von
  `["golfbag-encrypted-backup",1,"AES-256-GCM","PBKDF2-SHA256",600000]`.
- Klartext: UTF-8 JSON der Golfbag-Sicherung. Kein erzwungenes JSON-Layout.
  Begrenzung derzeit 32 MiB Klartext. Nicht unterstützte Formatversionen
  werden abgelehnt. Verschlüsselte Dateien sind kein Schutz für den
  entsperrten App-Speicher oder bereits separat exportierte Klartextdaten.

Implementierung verwendet ausschließlich die Web-Crypto-Primitiven des
Browsers. Technische Referenzen:
[OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html),
[Web Crypto AES-GCM parameters](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams).

## Zusammenführung

Die Dateivorschau schreibt nichts. Einträge werden als neu, identisch,
abweichend oder mehrdeutig dargestellt. Keine Zeile ist im Voraus aktiviert;
abweichende Daten werden nur nach expliziter Wahl von »Aus Sicherung
übernehmen« ersetzt. Unbekannte Bereiche, laufende Runden, Profil-ID und
offizieller Handicapwert werden bei der Zusammenführung nicht ersetzt.
Persönliche Bereiche werden nur bei gleicher Profil-ID zusammengeführt.
Eine vollständige Wiederherstellung bleibt eine getrennte, ausdrücklich
bestätigte Option für Profilumzüge und leere Geräte. Unabhängig erstellte
Profile werden nie automatisch als identisch behandelt.

Einträge mit widersprüchlichen Identitäten werden nicht übernommen.
Runden ohne gemeinsame ID werden anhand konservativer Platz-/Datums-/
Spielerinformationen verglichen; einige legitime gleichzeitige Einträge
können eine manuelle Prüfung erfordern. Platz- und GPS-Importe durchlaufen
zusätzlich die App-Schemavalidierung. GPS-Datensätze werden auf Platzebene
verglichen und nur bei ausdrücklich gewähltem Konflikt ersetzt.

»Rückgängig« steht in derselben geöffneten Ansicht zur Verfügung, solange
seit dem Zusammenführen keine weiteren Daten geändert wurden. Für eine
längerfristig verfügbare Sicherung vor dem Zusammenführen empfiehlt sich
der verschlüsselte Export. Eine erzeugte Sicherungsdatei sollte an einem
sicheren, vom Gerät unabhängigen Ort aufbewahrt werden.
