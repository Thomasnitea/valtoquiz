# Valto Quiz

Een live quiz voor een presentatie: deelnemers scannen een QR-code, antwoorden via hun
telefoon op de vraag die op het grote scherm staat, en na elke vraag verschijnt een
real-time tussenstand. Werkt met Supabase (gratis) als real-time datalaag, verder pure
HTML/CSS/JavaScript zonder build-stap.

## Hoe het werkt

- `index.html` + `js/host.js` — het bedieningspaneel (op je eigen laptop/telefoon, niet per
  se geprojecteerd). Toont QR-code/start-knop, en daarna per vraag de antwoordopties en een
  teller "X / Y heeft geantwoord", puur voor je eigen controle (de vraagtekst zelf staat al
  in Canva). Geen timer: zodra iedereen heeft geantwoord, gaat de app vanzelf door naar het
  juiste antwoord, dan de tussenstand (max. 4 sec) en de volgende vraag — zie
  [Automatisch verlopen, geen timer per vraag](#automatisch-verlopen-geen-timer-per-vraag).
- `speler.html` + `js/speler.js` — het telefoonscherm voor deelnemers. Naam kiezen uit een
  vaste lijst, en per vraag alleen "Vraag {nummer}" + vier letterknoppen A/B/C/D (geen
  vraagtekst) — handig als de echte vraag/afbeelding al op een ander scherm (bv. een
  Canva-presentatie) te zien is.
- `leaderboard.html` + `js/leaderboard.js` — los scherm voor een 2e beeldscherm/TV: toont
  continu de actuele totaalstand, onafhankelijk van welke vraag er actief is. De score wordt
  pas bijgewerkt zodra een vraag niet meer open staat (iedereen heeft geantwoord) — terwijl
  er nog gestemd wordt, blijft de vorige stand zichtbaar.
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
   `vraag_type` (`mc`, `selectie`, `volgorde` of `ranking`, zie
   [Vraagtypes: selectie, volgorde en ranking](#vraagtypes-selectie-volgorde-en-ranking)), `opties`
   (JSON-array met antwoordopties, bij `mc`), `correct_index` (0-based index van het juiste
   antwoord in `opties`, bij `mc`), `punten`, `is_team_vraag` (`true` voor een teamronde) en
   `team_ronde` (zelfde getal voor alle opeenvolgende vragen van die teamronde, zie
   [Teamrondes](#teamrondes)). `tijdslimiet_sec` staat nog in het schema maar wordt niet meer
   gebruikt — zie [Automatisch verlopen, geen timer per vraag](#automatisch-verlopen-geen-timer-per-vraag).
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
   vraagnummer opent voor stemmen. Daarna hoef je niets meer te klikken: zodra iedereen
   geantwoord heeft, toont de app vanzelf het juiste antwoord en daarna de tussenstand
   (max. 4 sec), en gaat dan automatisch door naar de volgende vraag — blader op dat moment
   zelf door naar de volgende Canva-slide. Zie
   [Automatisch verlopen, geen timer per vraag](#automatisch-verlopen-geen-timer-per-vraag)
   voor de knoppen die je als noodgreep kunt gebruiken.
5. Na de laatste vraag verschijnt de eindstand op `leaderboard.html`.

## Automatisch verlopen, geen timer per vraag

Spelers hebben geen deadline meer per vraag (`speler.html` toont dus ook geen aftel-timer) —
de vraag blijft gewoon open totdat **alle** aangemelde spelers hebben geantwoord. Zodra dat
zo is, verloopt de rest vanzelf, zonder dat jij hoeft te klikken:

1. **Vraag** → zodra iedereen heeft geantwoord: automatisch door naar **juiste antwoord**.
2. **Juiste antwoord** (3 sec) → automatisch door naar **tussenstand**.
3. **Tussenstand** (max. 4 sec) → automatisch door naar de **volgende vraag** (of de
   eindstand, na de laatste vraag).

De knoppen "Onthul antwoord" / "Toon tussenstand" / "Volgende vraag" op `index.html` blijven
gewoon werken als noodgreep — bijvoorbeeld als iemands telefoon vastloopt en diegene nooit
meer antwoordt, klik je gewoon handmatig door zodat de quiz niet vast komt te zitten.

## Teamrondes

Sommige vragen kunnen een **teamronde** zijn: spelers vormen een duo, en als één van de
twee teamgenoten het goede antwoord geeft, krijgen **beiden** de punten.

- **Markeren**: zet `is_team_vraag = true` op die vraag in de `questions`-tabel, én geef alle
  opeenvolgende vragen die bij dezelfde teamronde horen hetzelfde getal in `team_ronde` (bv.
  alle 15 "Wie staat erop?"-vragen krijgen `team_ronde = 1`). Een nieuwe teamronde (een nieuw
  getal) betekent een nieuwe teamgenoot-keuze.
- **Koppelen**: je kiest **één keer per teamronde** (per `team_ronde`-getal) een teamgenoot,
  niet opnieuw bij elke losse vraag binnen die ronde. Zodra de eerste vraag van een nieuwe
  teamronde langskomt en je nog geen teamgenoot hebt gekozen voor déze ronde, toont
  `speler.html` een donker "Kies je teamgenoot"-scherm met een lijst van de andere
  meespelende spelers. Kies je iemand, dan is die koppeling voor beiden meteen vastgelegd en
  blijft die gelden voor alle verdere vragen in dezelfde ronde — de ander schakelt automatisch
  door naar de normale vraag, zonder zelf iets te hoeven doen.
- **Scoren**: zodra het juiste antwoord getoond wordt voor een teamvraag (automatisch, of via
  de noodgreep-knop "Onthul antwoord"), verwerkt de app eerst de teamscores: heeft minstens
  één van de twee teamgenoten het goed, dan krijgen beide spelers de punten van die vraag op
  het leaderboard — ook als de ander zelf niet heeft geantwoord.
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

**Migratie: teamgenoot kiezen per teamronde i.p.v. per losse vraag** (project dat de migratie
hierboven al heeft gedraaid, draait dit er eenmalig bovenop; nieuwe installaties krijgen dit
al via `schema.sql`):

```sql
alter table players drop constraint if exists players_team_koppel_vraag_id_fkey;
alter table players rename column team_koppel_vraag_id to team_koppel_ronde;
alter table questions add column if not exists team_ronde int;

-- Vul team_ronde automatisch in: elke aaneengesloten reeks teamvragen (is_team_vraag = true,
-- op volgorde van "volgorde") krijgt hetzelfde getal.
with genummerd as (
  select id, volgorde, is_team_vraag,
    row_number() over (order by volgorde)
      - row_number() over (partition by is_team_vraag order by volgorde) as blok
  from questions
)
update questions q
set team_ronde = sub.team_ronde
from (
  select id, dense_rank() over (order by blok) as team_ronde
  from genummerd
  where is_team_vraag
) sub
where q.id = sub.id;
```

## Vraagtypes: selectie, volgorde en ranking

Naast gewone meerkeuzevragen (`vraag_type = 'mc'`, het standaard gedrag, **1 punt** per goed
antwoord) kan een vraag ook een **selectie**-, **volgorde**- of **ranking**-vraag zijn. In alle
gevallen toont de telefoon (net als bij `mc`) geen afbeelding/audio — die blijft op je
presentatiescherm staan, de app regelt alleen het antwoorden.

### Selectie — speler wijst 1 tot 4 medespelers aan

Bijvoorbeeld "wie hoor je in dit lied?" of "wie staat er op deze screenshot?". De speler kiest
uit de lijst van **alle** meespelende deelnemers (geen vrij invulveld, dus geen typefouten),
tot maximaal 4 tegelijk.

- `vraag_type = 'selectie'`
- `juiste_namen`: JSON-array met de juiste naam/namen, bv. `["Sven", "Nils"]`
- Scoren: alles-of-niets — **1 punt** als de gekozen namen exact overeenkomen met
  `juiste_namen` (volgorde maakt niet uit), anders 0.

### Volgorde — speler zet vaste items op de juiste volgorde

Bijvoorbeeld een tijdlijn ("zet A, B en C op volgorde", inhoud staat op het scherm). Elk item
krijgt een dropdown (positie 1, 2, 3, ...); de bevestigknop wordt pas actief als elke positie
precies één keer gebruikt is.

- `vraag_type = 'volgorde'`
- `opties`: de vaste items om te ordenen, bv. `["A", "B", "C"]`
- `juiste_volgorde`: JSON-array met de juiste volgorde, bv. `["C", "A", "B"]`
- Scoren: **alles-of-niets** — **1 punt** bij een volledig juiste volgorde, anders 0. Bij een
  teamronde (`is_team_vraag = true`) erft de teamgenoot het punt alleen als de volgorde
  volledig juist is (zelfde regel als "minstens één had het 100% goed" bij andere teamvragen).

### Ranking — speler rangschikt alle meespelende deelnemers

Bijvoorbeeld "rangschik alle spelers van 1 tot 10 op wie het eerst zou trouwen". Zelfde
dropdown-UI als bij `volgorde`, maar de te ordenen items zijn altijd **alle meespelende
deelnemers**, zoals een vaste lijst van namen (die hoeven niet allemaal mee te spelen in de
app — denk aan "rangschik alle Versgezel", ook wie geen telefoon gebruikt) en de puntentelling
is een vaste schaal in plaats van alles-of-niets:

- `vraag_type = 'ranking'`
- `opties`: de namen om te rangschikken, bv. `["Milan", "David", "Jorn", ...]`
- `juiste_volgorde`: JSON-array met de juiste volgorde van namen, van 1e tot laatste
- `punten` wordt genegeerd — de score is een vaste schaal op basis van het aantal juiste
  posities: **volledig juist = 5 punten**, **5 t/m 9 juist = 3 punten**, **minder dan 5 juist =
  0 punten**.

**Let op:** als er tijdens een selectie-, volgorde- of ranking-vraag een nieuwe speler meedoet,
wordt bij andere spelers die nog aan het kiezen zijn het scherm ververst en hun
nog-niet-verzonden keuze gereset (ze kunnen gewoon opnieuw kiezen — er gaat niets verloren,
want er is nog niets verzonden). Voor een informeel event is dat een acceptabel risico;
iedereen is in de praktijk al aangesloten vóórdat de quiz start.

**Migratie voor een al bestaand Supabase-project**: draai dit eenmalig in de SQL Editor
(nieuwe installaties krijgen dit al via `schema.sql`):

```sql
alter table questions add column if not exists vraag_type text not null default 'mc';
alter table questions add constraint questions_vraag_type_check check (vraag_type in ('mc', 'selectie', 'volgorde', 'ranking'));
alter table questions alter column opties drop not null;
alter table questions alter column correct_index drop not null;
alter table questions add column if not exists juiste_namen jsonb;
alter table questions add column if not exists juiste_volgorde jsonb;
alter table questions alter column punten set default 1;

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
