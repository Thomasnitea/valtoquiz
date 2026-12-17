-- Valto Quiz - Supabase schema
-- Plak dit in de Supabase SQL Editor (Project -> SQL Editor -> New query) en klik "Run".

-- Spelers die meedoen
create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  naam text not null unique, -- spelers kiezen hun naam uit een vaste lijst, zie js/speler.js
  created_at timestamptz not null default now(),
  -- Teamronde-koppeling: je kiest één keer een teamgenoot per teamronde (zie
  -- questions.team_ronde), niet opnieuw bij elke losse vraag binnen die ronde.
  teamgenoot_id uuid references players(id),
  team_koppel_ronde int
);

-- Quizvragen
create table if not exists questions (
  id serial primary key,
  volgorde int not null,
  tekst text not null,
  -- "mc" (meerkeuze, standaard), "selectie" (1-4 spelers aanwijzen), "volgorde" (vaste items
  -- rangschikken, alles-of-niets) of "ranking" (vaste namenlijst rangschikken, schaal-scoring)
  -- -- zie "Vraagtypes: selectie, volgorde en ranking" in de README.
  vraag_type text not null default 'mc' check (vraag_type in ('mc', 'selectie', 'volgorde', 'ranking')),
  opties jsonb,                -- mc: bv. ["Optie A", "Optie B", "Optie C", "Optie D"]
                                -- volgorde/ranking: vaste items om te ordenen, bv. ["A", "B", "C"]
                                -- of een namenlijst
  correct_index int,           -- mc: index (0-based) in "opties" van het juiste antwoord
  juiste_namen jsonb,          -- selectie: array met de juiste naam/namen, bv. ["Sven", "Nils"]
  juiste_volgorde jsonb,       -- volgorde/ranking: de juiste volgorde als array, bv. ["C", "A", "B"]
  punten int not null default 1,
  tijdslimiet_sec int not null default 20,
  is_team_vraag boolean not null default false, -- true = teamronde (score voor beiden bij 1 goed antwoord)
  -- Groepeert opeenvolgende teamvragen die bij dezelfde teamronde horen (bv. alle 15
  -- "Wie staat erop?"-vragen delen hetzelfde getal): spelers kiezen hun teamgenoot maar
  -- één keer per team_ronde, niet opnieuw bij elke vraag. Leeg/null voor niet-teamvragen.
  team_ronde int
);

-- Antwoorden van spelers
create table if not exists answers (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players(id) on delete cascade,
  question_id int not null references questions(id) on delete cascade,
  gekozen_index int, -- mc: mag leeg zijn: teamgenoot kan score "erven" zonder zelf te antwoorden
  gekozen_namen jsonb,    -- selectie: door de speler gekozen naam/namen
  gekozen_volgorde jsonb, -- volgorde: door de speler ingediende volgorde
  is_correct boolean not null,
  punten_behaald int not null default 0,
  answered_at timestamptz not null default now(),
  unique (player_id, question_id)
);

-- Eén rij die de huidige fase van de quiz bijhoudt; alle schermen abonneren hierop
create table if not exists quiz_state (
  id int primary key default 1,
  fase text not null default 'wachten', -- wachten | vraag | onthulling | leaderboard | klaar
  current_question_id int references questions(id),
  question_started_at timestamptz,
  constraint single_row check (id = 1)
);
insert into quiz_state (id, fase) values (1, 'wachten')
  on conflict (id) do nothing;

-- Realtime inschakelen voor de tabellen die live moeten updaten
alter publication supabase_realtime add table quiz_state;
alter publication supabase_realtime add table answers;
alter publication supabase_realtime add table players;

-- Row Level Security: voor een eenmalig, informeel event laten we de anon-sleutel
-- lezen/schrijven toe op alle tabellen (geen inloggen nodig). Let op: dit betekent
-- dat een technisch onderlegde deelnemer in theorie data zou kunnen manipuleren
-- via de browserconsole. Voor een vriendengroep/teamuitje is dat een acceptabel risico.
alter table players enable row level security;
alter table questions enable row level security;
alter table answers enable row level security;
alter table quiz_state enable row level security;

create policy "anon kan alles lezen - players" on players for select using (true);
create policy "anon kan spelers aanmaken" on players for insert with check (true);
create policy "anon kan spelers updaten (team)" on players for update using (true);

create policy "anon kan alles lezen - questions" on questions for select using (true);

create policy "anon kan alles lezen - answers" on answers for select using (true);
create policy "anon kan antwoorden insturen" on answers for insert with check (true);
create policy "anon kan antwoorden updaten (team)" on answers for update using (true);

create policy "anon kan alles lezen - quiz_state" on quiz_state for select using (true);
create policy "anon kan quiz_state aanpassen" on quiz_state for update using (true);

-- Voorbeeldvragen (pas aan of vul aan naar wens)
-- Een goed antwoord is 1 punt waard (uitzondering: "ranking", zie hieronder).
insert into questions (volgorde, tekst, vraag_type, opties, correct_index, punten, tijdslimiet_sec, is_team_vraag, team_ronde) values
  (1, 'Wat is de hoofdstad van Nederland?', 'mc', '["Rotterdam", "Amsterdam", "Utrecht", "Den Haag"]', 1, 1, 20, false, null),
  (2, 'In welk jaar is CKV Valto opgericht?', 'mc', '["1920", "1935", "1950", "1965"]', 1, 1, 20, false, null),
  (3, 'Hoeveel spelers staan er bij korfbal per team op het veld?', 'mc', '["6", "8", "11", "7"]', 1, 1, 20, true, 1)
on conflict do nothing;

-- Voorbeeld van een "selectie"-vraag (speler wijst 1-4 medespelers aan): vul "juiste_namen"
-- met de namen zoals ze straks bij het aanmelden worden ingevuld.
insert into questions (volgorde, tekst, vraag_type, juiste_namen, punten, tijdslimiet_sec, is_team_vraag) values
  (4, 'Voorbeeld: wie hoor je in dit lied?', 'selectie', '["Naam 1"]', 1, 20, false)
on conflict do nothing;

-- Voorbeeld van een "volgorde"-vraag met vaste items (A/B/C, inhoud staat op het scherm):
-- alleen een volledig juiste volgorde levert punten op (alles-of-niets).
insert into questions (volgorde, tekst, vraag_type, opties, juiste_volgorde, punten, tijdslimiet_sec, is_team_vraag, team_ronde) values
  (5, 'Voorbeeld: zet A, B en C op de juiste volgorde', 'volgorde', '["A", "B", "C"]', '["C", "A", "B"]', 1, 20, true, 2)
on conflict do nothing;

-- Voorbeeld van een "ranking"-vraag (vaste namenlijst rangschikken): "punten" wordt genegeerd
-- -- de scoring is een vaste schaal: alles goed = 5 punten, 5-9 goed = 3 punten, minder dan 5
-- goed = 0 punten.
insert into questions (volgorde, tekst, vraag_type, opties, juiste_volgorde, tijdslimiet_sec, is_team_vraag) values
  (6, 'Voorbeeld: rangschik iedereen op volgorde', 'ranking', '["Naam 1", "Naam 2", "Naam 3"]', '["Naam 3", "Naam 1", "Naam 2"]', 30, false)
on conflict do nothing;
