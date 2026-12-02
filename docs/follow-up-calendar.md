# Follow-up-Kalender

Der vorhandene Kalender im Angebotsmanager bleibt unabhängig von Angeboten nutzbar.
Terminkarten bieten zusätzlich die unabhängig gespeicherten Ergebnisse
„Nicht erschienen“, „Verschiebung gewünscht“ und „Sale“. Es ist jeweils genau ein
Ergebnis möglich; erneutes Anklicken entfernt es. Der partielle PATCH überträgt
nur `outcome_status`, niemals Terminzeiten oder den bisherigen Bearbeitungsstatus.
Eine Verschiebungsanfrage verschiebt keinen Termin und Sale bucht keine BWS.
Die Ergebnisaktionen sind im Bearbeitungsdialog unter „Terminergebnis“ erreichbar.
Die Wochenübersicht bezieht sich auf Montag bis Sonntag der ausgewählten Woche
(Europe/Berlin). Sie zählt sämtliche zugänglichen Termine, unabhängig von Suche
und Terminartfilter. Follow-ups sind grün, Telefontermine gelb; bestehende Termine
ohne ausdrücklich zugewiesene Art bleiben neutral und zählen zur Gesamtzahl.
Neue Termine erhalten die im Formular sichtbare, änderbare Art.

`FollowUpSearch` durchsucht über `/api/follow-ups/search` alle zeitlich zugänglichen
Termine, einschließlich Vergangenheit und Zukunft. Kundenname, Bezeichnung,
Angebot/Sparte, Kontakte, Notizen und Terminart sind suchbar. Suchbegriff,
Terminart und inklusive Datumsgrenzen sind kombinierbar. Ein Treffer öffnet die
betreffende Woche und das bestehende Bearbeitungsformular, ohne Daten zu ändern.

Die Suche verwendet die bestehende Anmeldung und Row Level Security. Es werden
höchstens 50 Ergebnisse je Seite plus ein weiterer Datensatz zur Ermittlung von
`hasMore` geladen. Stabile Sortierung: Beginn und ID. Literale, korrekt gequotete
Suchmuster verhindern die Interpretation von Nutzereingaben als Filterausdruck.
Datumsgrenzen werden an Berliner Mitternacht umgerechnet, auch beim Zeitwechsel.

Clientseitig: 300 ms Suchverzögerung, Abbruch veralteter Anfragen, höchstens 30
zwischengespeicherte Ergebnisseiten im Speicher der Komponente, 60 Sekunden
Gültigkeit. Speichern/Löschen und ausdrückliches Suchen verwerfen den Cache;
Rückkehr zum Fenster aktualisiert aktive Suchen ereignisgesteuert. Kein Polling
und keine dauerhafte Ablage von Kundendaten im Browser-Speicher.

Vor Veröffentlichung `202611110001_follow_up_appointment_types.sql` anwenden.
Für die Ergebnisaktionen anschließend `202611130001_follow_up_outcome.sql` anwenden.
Die Migration ergänzt ausschließlich eine nullable, eingeschränkte Textspalte.
Sie klassifiziert keine Bestandsdaten und ändert keine Rechte oder Policies.

Prüfung: `tests/follow-ups.test.ts` (Validierung, Suchmaskierung, Datumsgrenzen,
Migration und Rechte) sowie `tests/e2e/calendar-regressions.spec.ts` (Desktop und
Smartphone: Ansichten, Typfilter, globale Suche, Terminänderungen, bestehende
Zeitdarstellung und Anfrage-Reihenfolge).

Kompakte Darstellung (16.11.2026): Der Kalender wird gemeinsam für alle Konten
im Angebotsmanager eingebunden, einschließlich Steven. Er ist kein eigener
Bestandteil der Übersichtsseite. Die Darstellung ist seit dem 02.12.2026 auf
1.440 px Breite begrenzt. Die Wochenansicht zeigt höchstens 70 vh beziehungsweise
700 px Höhe (Smartphone: 65 vh) und bleibt
für sämtliche Stunden vertikal sowie für weitere Tage horizontal scrollbar.
Das Stundenraster beträgt seit dem 02.12.2026 44 px; Terminflächen berücksichtigen
weiterhin lange Kundennamen und Ergebnisstatus bei der Kollisionsberechnung. Monats- und
Listenansichten sind ebenfalls in der Höhe begrenzt. Persönliche Einstellungen,
Termindaten, Zugriffsrechte und ereignisgesteuerte Aktualisierung bleiben erhalten.

BWS-Tracking (02.12.2026): `offer_bws` speichert den optionalen ursprünglichen
Angebotswert, `realized_bws` den tatsächlichen Abschlusswert. Beide sind
`numeric(12,2)`, nicht negativ und höchstens 999.999.999 BWS. Deutsche Eingaben
wie `1.250,50` werden vor dem Speichern validiert. Bestehende NULL-Werte zählen
als 0; Bestandsdaten werden nicht nachträglich umgeschrieben.

Die beiden KPI-Kacheln verwenden sämtliche bereits geladenen, autorisierten
Termine der ausgewählten Berliner Montag-bis-Sonntag-Woche, zugeordnet nach
Terminbeginn. Suche und Terminartfilter beeinflussen diese Summen nicht.
Offene und verschobene Termine liefern ihre ursprünglichen BWS zu „Mögliche
BWS“, erledigte Termine ausschließlich ihre tatsächlichen BWS zu „BWS umgesetzt“.
Es gibt keine zusätzliche Summenabfrage, gespeicherte Summe oder automatische
Buchung in `sales_entries`.

Im Bearbeitungsdialog fragt Status „Erledigt“ den tatsächlichen Wert ab und
schlägt den Angebotswert vor. 0 BWS ist zulässig.
Auf offenen Terminkarten übernimmt „Angebot abgeschlossen“ den ursprünglichen
Angebotswert direkt als tatsächliche BWS. Desktop: sichtbar bei Hover/Tastaturfokus;
Touch: direkt sichtbar. Der PATCH enthält nur Status und tatsächliche BWS.
Beim Abschluss, bei Änderungen eines abgeschlossenen Termins und beim Wiederöffnen bleibt der ursprüngliche
Angebotswert unverändert. Ein Angebotswert muss deshalb vor dem Abschluss
gespeichert werden. Nach Wiederöffnung kann er erneut separat bearbeitet werden.
Wiederöffnen entfernt den tatsächlichen Wert und stellt die möglichen BWS wieder
her. Die Summen werden aus dem aktuellen Zustand statt aus Buchungsdifferenzen
berechnet und können deshalb nicht durch wiederholtes Abschließen doppelt zählen.

Vor Freischaltung `20261202150441_follow_up_bws.sql` anwenden. Die additive
Migration ergänzt Spalten, Werteprüfungen und einen Trigger für atomare
Abschlussübergänge. Bestehende RLS-Policies und Tabellenrechte bleiben erhalten.
Die neue Triggerfunktion erhält keine direkt ausführbaren Clientrechte.

Gezielte BWS-Prüfungen: `tests/follow-up-bws.test.ts` (Parser, Wochen-/Jahres-/
Zeitwechsel, Abschlussinvarianten und Datenbankmigration) sowie
`tests/e2e/follow-up-bws.spec.ts` (Desktop/Smartphone, CRUD, Abschluss/Wiederöffnung,
Filterunabhängigkeit und Laden gespeicherter Werte über die API-Testdatenhaltung).
