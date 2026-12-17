# Valto Quiz

Een live quiz voor een presentatie: deelnemers scannen een QR-code, antwoorden via hun
telefoon op de vraag die op het grote scherm staat, en na elke vraag verschijnt een
real-time tussenstand. Werkt met Supabase (gratis) als real-time datalaag, verder pure
HTML/CSS/JavaScript zonder build-stap.

## Hoe het werkt

- `index.html` + `js/host.js` — het bedieningspaneel (op je eigen laptop/telefoon, niet per
  se geprojecteerd). Bedient de quiz: QR-code tonen, vraag starten, antwoord onthullen,
  tussenstand tonen, volgende vraag. Toont de volledige vraag + antwoorden, puur voor je
  eigen controle.
- `speler.html` + `js/speler.js` — het telefoonscherm voor deelnemers. Naam kiezen uit een
  vaste lijst, en per vraag alleen "Vraag {nummer}" + vier letterknoppen A/B/C/D (geen
  vraagtekst) — handig als de echte vraag/afbeelding al op een ander scherm (bv. een
  Canva-presentatie) te zien is.
- `leaderboard.html` + `js/leaderboard.js` — los scherm voor een 2e beeldscherm/TV: toont
  continu de actuele totaalstand, onafhankelijk van welke vraag er actief is.
- Supabase (Postgres + Realtime) houdt spelers, vragen, antwoorden en de huidige quizfase
  bij; alle schermen abonneren zich hierop zodat ze automatisch meebewegen.

## Opzetten

1. **Supabase-project aanmaken**: ga naar [supabase.com](https://supabase.com), maak een
   gratis account/project aan.
2. **Schema aanmaken**: open in het Supabase dashboard "SQL Editor" → "New query", plak de
   inhoud van [`supabase/schema.sql`](supabase/schema.sql) en klik "Run". Dit maakt de
   tabellen, zet Realtime aan, en vult drie voorbeeldvragen in.
3. **Eigen vragen invullen**: pas de `insert into questions (...)` sectie onderaan
   `supabase/schema.sql` aan naar je eigen vragen, of voeg later rijen toe via de
   Supabase Table Editor (tabel `questions`). Velden: `volgorde` (1, 2, 3, ...), `tekst`,
   `vraag_type` (`mc`, `selectie` of `volgorde`, zie
   [Vraagtypes: selectie en volgorde](#vraagtypes-selectie-en-volgorde)), `opties`
   (JSON-array met antwoordopties, bij `mc`), `correct_index` (0-based index van het juiste
   antwoord in `opties`, bij `mc`), `punten`, `tijdslimiet_sec`, `is_team_vraag` (`true` voor
   een teamronde, zie [Teamrondes](#teamrondes)).
4. **API-sleutels invullen**: ga naar Project Settings → API in Supabase, kopieer de
   "Project URL" en de "anon public" key naar [`js/config.js`](js/config.js).
5. **Lokaal testen**: open dit project in Claude Code / VS Code en start de dev-server
   (`.claude/launch.json` → `valto-quiz`, draait op `http://localhost:8766`), of dubbelklik
   `dev/serve.ps1`. Open `index.html` (host) en `speler.html` (speler) in aparte
   browservensters om de hele flow te testen.
6. **Deployen**: upload de map naar [Vercel](https://vercel.com) of
   [Netlify](https://netlify.com) (sleep de map in hun dashboard, of koppel een git-repo) —
   het is een statische site, geen build-commando nodig.

## Gebruiken naast een Canva-presentatie (aanbevolen werkwijze)

Canva blijft de visuele waarheid (vraagtekst, afbeeldingen); deze app regelt alleen het
stemmen, scoren en het leaderboard. Rolverdeling:

- **Canva (hoofdscherm/beamer)** — toont de echte vraag + afbeelding, genummerd "Vraag 1",
  "Vraag 2", enz. Jij bladert hier doorheen zoals altijd.
- **`leaderboard.html` (2e scherm/TV)** — toont continu de live totaalstand.
- **`index.html` (jouw bedieningspaneel)** — op je eigen telefoon of een niet-geprojecteerd
  venster. Niet voor het publiek.
- **`speler.html` (telefoons van deelnemers)** — toont alleen "Vraag {nummer}" + A/B/C/D.

**Belangrijk:** het vraagnummer in Supabase (`questions.volgorde`) moet 1-op-1 overeenkomen
met het vraagnummer dat je in Canva toont, zodat "Vraag 3" op het Canva-scherm en op de
telefoon altijd hetzelfde zijn.

**Tip — QR-code op een Canva-slide:** de join-link verandert niet, dus genereer 'm één keer
en zet 'm als afbeelding in je eerste Canva-slide, dan hoef je `index.html` nooit aan het
publiek te laten zien:
`https://api.qrserver.com/v1/create-qr-code/?size=600x600&data=<je-live-url>/speler.html`
(vervang `<je-live-url>` door bv. `https://valtoquiz.vercel.app`).

**Tijdens het event:**

1. Open `index.html` zelf (niet geprojecteerd) en `leaderboard.html` op het 2e scherm.
2. Laat deelnemers de QR-code (vanaf de Canva-slide) scannen en hun naam invullen.
3. Klik "Start quiz" op je eigen apparaat zodra iedereen is aangesloten.
4. Per vraag: toon de vraag op Canva, klik "Start quiz"/"Volgende vraag" zodat dat
   vraagnummer opent voor stemmen → wacht tot iedereen geantwoord heeft (of de tijd om is)
   → "Onthul antwoord" → "Toon tussenstand" → volgende Canva-slide + "Volgende vraag".
5. Na de laatste vraag verschijnt de eindstand op `leaderboard.html`.

## Teamrondes

Sommige vragen kunnen een **teamronde** zijn: spelers vormen een duo, en als één van de
twee teamgenoten het goede antwoord geeft, krijgen **beiden** de punten.

- **Markeren**: zet `is_team_vraag = true` op die vraag in de `questions`-tabel.
- **Koppelen**: je kiest per teamronde opnieuw een teamgenoot (geen vaste partner voor het
  hele event). Zodra zo'n vraag langskomt en je nog geen teamgenoot hebt gekozen vóór déze
  vraag, toont `speler.html` een donker "Kies je teamgenoot"-scherm met een lijst van de
  andere meespelende spelers. Kies je iemand, dan is die koppeling voor beiden meteen
  vastgelegd — de ander schakelt automatisch door naar de normale vraag, zonder zelf iets
  te hoeven doen.
- **Scoren**: zodra je op "Onthul antwoord" klikt voor een teamvraag, verwerkt de app eerst
  de teamscores: heeft minstens één van de twee teamgenoten het goed, dan krijgen beide
  spelers de punten van die vraag op het leaderboard — ook als de ander zelf niet (op tijd)
  heeft geantwoord.
- **Bewust simpel**: wie als eerste een teamgenoot kiest "wint" de koppeling voor beiden
  (geen bevestiging nodig van de ander), en er wordt niet voorkomen dat iemand per ongeluk
  dubbel gekoppeld wordt. Voor een informeel event is dat een acceptabel risico.

**Migratie voor een al bestaand Supabase-project**: draai dit eenmalig in de SQL Editor
(nieuwe installaties krijgen dit al via `schema.sql`):

```sql
alter table questions add column if not exists is_team_vraag boolean not null default false;
alter table players add column if not exists teamgenoot_id uuid references players(id);
alter table players add column if not exists team_koppel_vraag_id int references questions(id);
alter table answers alter column gekozen_index drop not null;

create policy "anon kan spelers updaten (team)" on players for update using (true);
create policy "anon kan antwoorden updaten (team)" on answers for update using (true);
```

## Vraagtypes: selectie en volgorde

Naast gewone meerkeuzevragen (`vraag_type = 'mc'`, het standaard gedrag) kan een vraag ook
een **selectie**- of **volgorde**-vraag zijn. In beide gevallen toont de telefoon (net als bij
`mc`) geen afbeelding/audio — die blijft op je presentatiescherm staan, de app regelt alleen
het antwoorden.

### Selectie — speler wijst 1 tot 4 medespelers aan

Bijvoorbeeld "wie hoor je in dit lied?" of "wie staat er op deze screenshot?". De speler kiest
uit de lijst van **alle** meespelende deelnemers (geen vrij invulveld, dus geen typefouten),
tot maximaal 4 tegelijk.

- `vraag_type = 'selectie'`
- `juiste_namen`: JSON-array met de juiste naam/namen, bv. `["Sven", "Nils"]`
- Scoren: alles-of-niets — alleen de volle punten als de gekozen namen exact overeenkomen met
  `juiste_namen` (volgorde maakt niet uit).

### Volgorde — speler zet items op de juiste volgorde

Bijvoorbeeld een tijdlijn ("zet A, B en C op volgorde") of een ranking ("rangschik alle
spelers"). Elk item krijgt een dropdown (positie 1, 2, 3, ...); de bevestigknop wordt pas
actief als elke positie precies één keer gebruikt is.

- `vraag_type = 'volgorde'`
- `opties`: vaste items om te ordenen (bv. `["A", "B", "C"]`) — laat dit leeg/`null` om in
  plaats daarvan **alle meespelende deelnemers** te laten rangschikken (voor een
  "rank de spelers"-vraag); de spelerslijst hoeft dan niet vooraf bekend te zijn.
- `juiste_volgorde`: JSON-array met de juiste volgorde, bv. `["C", "A", "B"]` of een geordende
  namenlijst.
- Scoren: **deelpunten** naar rato van het aantal juiste posities (`punten × aantal_juist /
  aantal_items`, afgerond) — zo levert een bijna-goede ranking van bijvoorbeeld 10 spelers nog
  iets op. Bij een teamronde (`is_team_vraag = true`) erft de teamgenoot alleen de volle punten
  als de volgorde **volledig** juist is (zelfde regel als "minstens één had het 100% goed" bij
  andere teamvragen).

**Let op:** als er tijdens een selectie- of volgordevraag een nieuwe speler meedoet, wordt bij
andere spelers die nog aan het kiezen zijn het scherm ververst en hun nog-niet-verzonden keuze
gereset (ze kunnen gewoon opnieuw kiezen — er gaat niets verloren, want er is nog niets
verzonden). Voor een informeel event is dat een acceptabel risico; iedereen is in de praktijk
al aangesloten vóórdat de quiz start.

**Migratie voor een al bestaand Supabase-project**: draai dit eenmalig in de SQL Editor
(nieuwe installaties krijgen dit al via `schema.sql`):

```sql
alter table questions add column if not exists vraag_type text not null default 'mc';
alter table questions add constraint questions_vraag_type_check check (vraag_type in ('mc', 'selectie', 'volgorde'));
alter table questions alter column opties drop not null;
alter table questions alter column correct_index drop not null;
alter table questions add column if not exists juiste_namen jsonb;
alter table questions add column if not exists juiste_volgorde jsonb;

alter table answers add column if not exists gekozen_namen jsonb;
alter table answers add column if not exists gekozen_volgorde jsonb;
```

## Vaste spelerslijst en startscore

Voor dit event kiezen deelnemers hun naam uit een vaste lijst op `speler.html` in plaats van
die zelf in te typen — voorkomt typefouten/dubbele namen. Daarnaast starten een paar spelers
met een handicap (bv. omdat ze al eens hebben meegedaan).

Beide staan hardcoded in de code (bewust geen database-tabel, want dit is per event anders):

- `js/speler.js`: `SPELERS_LIJST` (de namen waaruit gekozen kan worden; een naam verdwijnt
  uit de lijst zodra iemand 'm gekozen heeft — `players.naam` heeft een `unique`-constraint
  als extra vangnet tegen twee mensen die tegelijk dezelfde naam kiezen).
- `js/speler.js` én `js/host.js`: `START_HANDICAP` (naam → startpunten, bv. `{ Sjors: -5 }`) —
  pas dit object in **beide** bestanden aan voor een volgend event, anders klopt de
  tussenstand niet meer op alle schermen.

**Migratie voor een al bestaand Supabase-project**: draai dit eenmalig in de SQL Editor
(nieuwe installaties krijgen dit al via `schema.sql`) — dit kan alleen als er nog geen twee
spelers met dezelfde naam zijn aangemeld:

```sql
alter table players add constraint players_naam_key unique (naam);
```

## Bekende beperkingen

Dit is bewust simpel gehouden voor een eenmalig, informeel event:

- **Geen inloggen/accounts** — deelnemers hoeven alleen hun naam uit de lijst te kiezen.
- **Geen bescherming tegen handige deelnemers**: omdat er geen eigen backend is, zou een
  technisch onderlegde deelnemer in theorie via de browserconsole het juiste antwoord
  kunnen opvragen of een score kunnen vervalsen. Voor een vriendengroep/teamuitje is dat
  een acceptabel risico; voor een wedstrijd met prijzengeld zou je dit verder moeten
  afschermen (bv. met een Supabase Edge Function die de score serverside berekent).
- **Eén quiz tegelijk** — er is geen ondersteuning voor meerdere gelijktijdige
  quizrooms/sessies; voor een volgend event zet je gewoon de `quiz_state`-rij en de
  antwoorden/spelers terug naar een beginstand (of maak een nieuw Supabase-project).
- **Gratis Supabase-project pauzeert bij inactiviteit**: na ongeveer een week zonder
  gebruik zet Supabase een gratis project automatisch op pauze (de app werkt dan niet
  meer, en de URL lijkt zelfs niet meer te bestaan). Log vóór een event even in op
  [supabase.com/dashboard](https://supabase.com/dashboard) en klik "Restore"/"Resume" als
  je dit ziet — URL en keys blijven hetzelfde.
