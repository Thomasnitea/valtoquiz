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
- `speler.html` + `js/speler.js` — het telefoonscherm voor deelnemers. Naam invullen, en per
  vraag alleen "Vraag {nummer}" + vier letterknoppen A/B/C/D (geen vraagtekst) — handig als
  de echte vraag/afbeelding al op een ander scherm (bv. een Canva-presentatie) te zien is.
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
   `opties` (JSON-array met antwoordopties), `correct_index` (0-based index van het juiste
   antwoord in `opties`), `punten`, `tijdslimiet_sec`, `is_team_vraag` (`true` voor een
   teamronde, zie [Teamrondes](#teamrondes)).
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

## Bekende beperkingen

Dit is bewust simpel gehouden voor een eenmalig, informeel event:

- **Geen inloggen/accounts** — deelnemers hoeven alleen een naam in te vullen.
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
