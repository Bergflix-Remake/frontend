# Reihenfolge der Sammlungen

Auf der Startseite stehen veröffentlichte Sammlungen mit kleinerer `position`
weiter oben. Bei gleicher Position entscheidet die numerische ID. Sammlungen
ohne Position folgen danach. Solange keine Sammlung eine Position hat,
bleibt die bisherige Reihenfolge aus Strapi erhalten.

## Reihenfolge in Strapi pflegen

1. In Strapi beim Inhaltstyp **Collection** das optionale Ganzzahlfeld
   `position` anlegen und im Content Manager anzeigen.
2. Im Content Manager die Positionen eintragen, zum Beispiel `10`, `20`,
   `30`. Mit den Abständen lässt sich später eine Sammlung dazwischen
   einfügen, etwa mit `15`.
3. Die Änderungen veröffentlichen und die Reihenfolge auf der Startseite
   prüfen. Unveröffentlichte Änderungen bleiben in Strapi.

Die Position wird im Content Manager manuell eingetragen. Falls später
Bedienelemente zum Verschieben gewünscht sind, gehören sie in Strapi Admin.
Die Startseite liest alle Seiten der veröffentlichten Sammlungen über
`GET /api/collections`; dafür ist kein zusätzlicher Endpunkt nötig.

## Bestehende Reihenfolge übernehmen

1. Vor dem ersten Eintragen von Positionen die aktuelle Reihenfolge der
   veröffentlichten Sammlungen festhalten. Dazu die `documentId`s aus der
   bisherigen API-Reihenfolge über alle Seiten erfassen.
2. Die Positionen entsprechend dieser Liste eintragen (`10`, `20`, `30`, …).
   Vor dem Veröffentlichen prüfen, dass dabei keine anderen Entwurfsänderungen
   versehentlich online gehen.
3. Die Positionen in einem gemeinsamen Zeitfenster veröffentlichen und
   prüfen, ob die Startseite der ursprünglichen Reihenfolge entspricht.
   Während der Umstellung können Sammlungen ohne Position vorübergehend
   weiter unten stehen.
