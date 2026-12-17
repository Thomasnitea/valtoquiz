(function () {
  const STORAGE_KEY = 'valtoQuizPlayer';
  const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
  // Vaste spelerslijst voor dit event: spelers kiezen hun naam i.p.v. die in te typen.
  const SPELERS_LIJST = ['Kars', 'Nils', 'Sjors', 'Sven', 'Milan', 'Jorn', 'Tim', 'Kees'];
  // Deze spelers starten met een handicap van -5 punten.
  const START_HANDICAP = { Sjors: -5, Jorn: -5, Kees: -5, Tim: -5 };
  const app = document.getElementById('app');

  let supabase = null;
  let player = null; // { id, naam }
  let quizState = null; // { fase, current_question_id, question_started_at }
  let question = null; // currently active question row
  let myAnswer = null; // answer row for the current question, if any
  let countdownTimer = null;

  function loadStoredPlayer() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function storePlayer(p) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  }

  function render(html) {
    app.innerHTML = html;
  }

  function renderNotConfigured() {
    render(`
      <div class="card">
        <h1>Nog niet ingesteld</h1>
        <p>Vul eerst <code>js/config.js</code> in met je Supabase-project-url en anon key.</p>
      </div>
    `);
  }

  async function renderJoinForm(errorMsg) {
    const { data: bestaande } = await supabase.from('players').select('naam');
    const bezetteNamen = new Set((bestaande || []).map((p) => p.naam));
    const beschikbaar = SPELERS_LIJST.filter((naam) => !bezetteNamen.has(naam));

    render(`
      <div class="card">
        <h1>Doe mee met de quiz</h1>
        ${
          beschikbaar.length
            ? `<p>Kies je naam</p>
               <div class="spelerslijst">
                 ${beschikbaar
                   .map((naam) => `<button class="speler-knop" data-naam="${escapeHtml(naam)}">${escapeHtml(naam)}</button>`)
                   .join('')}
               </div>`
            : `<p>Alle spelers hebben zich al aangemeld.</p>`
        }
        ${errorMsg ? `<p class="error">${errorMsg}</p>` : ''}
      </div>
    `);
    document.querySelectorAll('.speler-knop').forEach((btn) => {
      btn.addEventListener('click', () => kiesSpeler(btn.dataset.naam));
    });
  }

  async function kiesSpeler(naam) {
    const { data, error } = await supabase.from('players').insert({ naam }).select().single();
    if (error) {
      renderJoinForm('Die naam is net al gekozen door iemand anders, kies een andere.');
      return;
    }
    player = { id: data.id, naam: data.naam };
    storePlayer(player);
    await refreshAndRender();
  }

  function renderWachten() {
    render(`
      <div class="card">
        <h1>Welkom, ${escapeHtml(player.naam)}!</h1>
        <p>Je doet mee. Wacht tot de presentator de quiz start&hellip;</p>
      </div>
    `);
  }

  async function renderTeamSelectie() {
    clearCountdown();
    const anderen = await fetchOtherPlayers();
    render(`
      <div class="card team-selectie">
        <p class="vraag-nummer">Vraag ${question.volgorde} &mdash; Teamronde!</p>
        <h1>Kies je teamgenoot</h1>
        <div class="team-lijst">
          ${anderen
            .map((p) => `<button class="team-knop" data-id="${p.id}">${escapeHtml(p.naam)}</button>`)
            .join('')}
        </div>
      </div>
    `);
    document.querySelectorAll('.team-knop').forEach((btn) => {
      btn.addEventListener('click', () => kiesTeamgenoot(btn.dataset.id));
    });
  }

  async function renderSelectieVraag() {
    clearCountdown();
    const MAX = 4;
    const spelers = await fetchAllPlayers();
    const gekozen = new Set();

    function huidigeHtml() {
      return `
        <div class="card">
          <p class="vraag-nummer">Vraag ${question.volgorde}</p>
          <p id="countdown" class="countdown"></p>
          <p class="instructie">Kies wie je bedoelt (max ${MAX})</p>
          <div class="selectie-lijst">
            ${spelers
              .map(
                (p) =>
                  `<button type="button" class="selectie-knop ${gekozen.has(p.id) ? 'gekozen' : ''}" data-id="${p.id}" ${
                    !gekozen.has(p.id) && gekozen.size >= MAX ? 'disabled' : ''
                  }>${escapeHtml(p.naam)}</button>`
              )
              .join('')}
          </div>
          <button id="submit-selectie-btn" ${gekozen.size === 0 ? 'disabled' : ''}>Bevestig keuze</button>
        </div>
      `;
    }

    function rerender() {
      render(huidigeHtml());
      document.querySelectorAll('.selectie-knop').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.id;
          if (gekozen.has(id)) gekozen.delete(id);
          else if (gekozen.size < MAX) gekozen.add(id);
          rerender();
        });
      });
      document.getElementById('submit-selectie-btn').addEventListener('click', () => {
        const namen = spelers.filter((p) => gekozen.has(p.id)).map((p) => p.naam);
        submitSelectie(namen);
      });
      startCountdown();
    }

    rerender();
  }

  async function renderVolgordeVraag() {
    clearCountdown();
    const items =
      question.opties && question.opties.length ? question.opties : (await fetchAllPlayers()).map((p) => p.naam);
    const posities = new Array(items.length).fill(null); // 1-based positie per item-index

    function isCompleet() {
      return posities.every((p) => p !== null);
    }

    function huidigeHtml() {
      return `
        <div class="card">
          <p class="vraag-nummer">Vraag ${question.volgorde}</p>
          <p id="countdown" class="countdown"></p>
          <p class="instructie">Zet op de juiste volgorde</p>
          <div class="volgorde-lijst">
            ${items
              .map((item, i) => {
                const opties = items
                  .map((_, pos) => {
                    const posNum = pos + 1;
                    const genomenDoorAnder = posities.some((p, j) => j !== i && p === posNum);
                    return `<option value="${posNum}" ${posities[i] === posNum ? 'selected' : ''} ${
                      genomenDoorAnder ? 'disabled' : ''
                    }>${posNum}</option>`;
                  })
                  .join('');
                return `
                  <div class="volgorde-item">
                    <span class="volgorde-label">${escapeHtml(item)}</span>
                    <select data-index="${i}">
                      <option value="">-</option>
                      ${opties}
                    </select>
                  </div>`;
              })
              .join('')}
          </div>
          <button id="submit-volgorde-btn" ${isCompleet() ? '' : 'disabled'}>Bevestig volgorde</button>
        </div>
      `;
    }

    function rerender() {
      render(huidigeHtml());
      document.querySelectorAll('.volgorde-lijst select').forEach((sel) => {
        sel.addEventListener('change', () => {
          const i = Number(sel.dataset.index);
          posities[i] = sel.value ? Number(sel.value) : null;
          rerender();
        });
      });
      document.getElementById('submit-volgorde-btn').addEventListener('click', () => {
        const volgorde = new Array(items.length);
        posities.forEach((pos, i) => {
          volgorde[pos - 1] = items[i];
        });
        submitVolgorde(volgorde);
      });
      startCountdown();
    }

    rerender();
  }

  function renderVraag() {
    clearCountdown();
    const opties = question.opties;
    render(`
      <div class="card">
        <p class="vraag-nummer">Vraag ${question.volgorde}</p>
        <p id="countdown" class="countdown"></p>
        <div class="opties">
          ${opties
            .map(
              (optie, i) =>
                `<button class="optie-knop optie-${i}" data-index="${i}">${LETTERS[i]}</button>`
            )
            .join('')}
        </div>
      </div>
    `);
    document.querySelectorAll('.optie-knop').forEach((btn) => {
      btn.addEventListener('click', () => submitAnswer(Number(btn.dataset.index)));
    });
    startCountdown();
  }

  function renderVerzonden() {
    clearCountdown();
    render(`
      <div class="card">
        <h1>Antwoord verzonden!</h1>
        <p>Wachten tot iedereen heeft geantwoord&hellip;</p>
      </div>
    `);
  }

  function renderTijdOm() {
    clearCountdown();
    render(`
      <div class="card">
        <h1>Tijd is om</h1>
        <p>Je hebt niet op tijd geantwoord. Wachten op de presentator&hellip;</p>
      </div>
    `);
  }

  function renderOnthulling() {
    clearCountdown();
    let juisteAntwoordHtml;
    if (question.vraag_type === 'selectie') {
      const namen = Array.isArray(question.juiste_namen) ? question.juiste_namen : [];
      juisteAntwoordHtml = `Juist antwoord: <strong>${escapeHtml(namen.join(', '))}</strong>`;
    } else if (question.vraag_type === 'volgorde') {
      const volgorde = Array.isArray(question.juiste_volgorde) ? question.juiste_volgorde : [];
      juisteAntwoordHtml = `Juiste volgorde: <strong>${escapeHtml(volgorde.join(' → '))}</strong>`;
    } else {
      juisteAntwoordHtml = `Juiste antwoord: <strong>${LETTERS[question.correct_index]}</strong>`;
    }

    let feedback;
    if (!myAnswer) {
      feedback = `<p class="feedback fout">Je hebt niet geantwoord.</p>`;
    } else if (myAnswer.is_correct) {
      feedback = `<p class="feedback goed">Goed zo! +${myAnswer.punten_behaald} punten</p>`;
    } else if (myAnswer.punten_behaald > 0) {
      feedback = `<p class="feedback deels">Deels goed! +${myAnswer.punten_behaald} punten</p>`;
    } else {
      feedback = `<p class="feedback fout">Helaas, dat was niet goed.</p>`;
    }
    render(`
      <div class="card">
        <p class="vraag-nummer">Vraag ${question.volgorde}</p>
        <p class="correct-antwoord">${juisteAntwoordHtml}</p>
        ${feedback}
      </div>
    `);
  }

  async function renderLeaderboard() {
    const top = await fetchLeaderboard(10);
    render(`
      <div class="card">
        <h1>Tussenstand</h1>
        <ol class="leaderboard">
          ${top
            .map(
              (row) =>
                `<li class="${row.player_id === player.id ? 'eigen-score' : ''}">
                  <span class="naam">${escapeHtml(row.naam)}</span>
                  <span class="score">${row.score}</span>
                </li>`
            )
            .join('')}
        </ol>
      </div>
    `);
  }

  function renderKlaar() {
    render(`
      <div class="card">
        <h1>Bedankt voor het meespelen!</h1>
        <p>De quiz is afgelopen.</p>
      </div>
    `);
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function clearCountdown() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }

  function startCountdown() {
    clearCountdown();
    const el = document.getElementById('countdown');
    if (!el || !quizState.question_started_at || !question) return;
    const deadline =
      new Date(quizState.question_started_at).getTime() + question.tijdslimiet_sec * 1000;
    function tick() {
      const remaining = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      el.textContent = remaining + 's';
      if (remaining <= 0) clearCountdown();
    }
    tick();
    countdownTimer = setInterval(tick, 250);
  }

  async function fetchOtherPlayers() {
    const { data } = await supabase.from('players').select('id, naam').neq('id', player.id);
    return data || [];
  }

  async function fetchAllPlayers() {
    const { data } = await supabase.from('players').select('id, naam');
    return data || [];
  }

  async function kiesTeamgenoot(teamgenootId) {
    await supabase
      .from('players')
      .update({ teamgenoot_id: teamgenootId, team_koppel_vraag_id: question.id })
      .eq('id', player.id);
    await supabase
      .from('players')
      .update({ teamgenoot_id: player.id, team_koppel_vraag_id: question.id })
      .eq('id', teamgenootId);
    player.teamgenoot_id = teamgenootId;
    player.team_koppel_vraag_id = question.id;
    renderCurrentState();
  }

  async function submitAnswer(index) {
    if (myAnswer) return; // al geantwoord
    const isCorrect = index === question.correct_index;
    const punten = isCorrect ? question.punten : 0;
    const { data, error } = await supabase
      .from('answers')
      .insert({
        player_id: player.id,
        question_id: question.id,
        gekozen_index: index,
        is_correct: isCorrect,
        punten_behaald: punten,
      })
      .select()
      .single();
    if (!error) {
      myAnswer = data;
      renderVerzonden();
    }
  }

  async function submitSelectie(namen) {
    if (myAnswer) return; // al geantwoord
    const juist = Array.isArray(question.juiste_namen) ? question.juiste_namen : [];
    const gekozenSet = new Set(namen);
    const juistSet = new Set(juist);
    const isCorrect =
      gekozenSet.size === juistSet.size && [...gekozenSet].every((naam) => juistSet.has(naam));
    const punten = isCorrect ? question.punten : 0;
    const { data, error } = await supabase
      .from('answers')
      .insert({
        player_id: player.id,
        question_id: question.id,
        gekozen_namen: namen,
        is_correct: isCorrect,
        punten_behaald: punten,
      })
      .select()
      .single();
    if (!error) {
      myAnswer = data;
      renderVerzonden();
    }
  }

  async function submitVolgorde(volgorde) {
    if (myAnswer) return; // al geantwoord
    const juist = Array.isArray(question.juiste_volgorde) ? question.juiste_volgorde : [];
    const aantalJuist = volgorde.reduce((acc, item, i) => acc + (item === juist[i] ? 1 : 0), 0);
    const isCorrect = juist.length > 0 && aantalJuist === juist.length;
    const punten = juist.length > 0 ? Math.round((question.punten * aantalJuist) / juist.length) : 0;
    const { data, error } = await supabase
      .from('answers')
      .insert({
        player_id: player.id,
        question_id: question.id,
        gekozen_volgorde: volgorde,
        is_correct: isCorrect,
        punten_behaald: punten,
      })
      .select()
      .single();
    if (!error) {
      myAnswer = data;
      renderVerzonden();
    }
  }

  async function fetchLeaderboard(limit) {
    const { data: players } = await supabase.from('players').select('id, naam');
    const { data: answers } = await supabase.from('answers').select('player_id, punten_behaald');
    const scores = {};
    (players || []).forEach(
      (p) => (scores[p.id] = { player_id: p.id, naam: p.naam, score: START_HANDICAP[p.naam] || 0 })
    );
    (answers || []).forEach((a) => {
      if (scores[a.player_id]) scores[a.player_id].score += a.punten_behaald;
    });
    return Object.values(scores)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  async function fetchQuestion(id) {
    const { data } = await supabase.from('questions').select('*').eq('id', id).single();
    return data;
  }

  async function fetchMyAnswer(questionId) {
    const { data } = await supabase
      .from('answers')
      .select('*')
      .eq('player_id', player.id)
      .eq('question_id', questionId)
      .maybeSingle();
    return data || null;
  }

  async function refreshOwnPlayer() {
    if (!player) return;
    const { data } = await supabase
      .from('players')
      .select('teamgenoot_id, team_koppel_vraag_id')
      .eq('id', player.id)
      .maybeSingle();
    if (data) {
      player.teamgenoot_id = data.teamgenoot_id;
      player.team_koppel_vraag_id = data.team_koppel_vraag_id;
    }
  }

  async function refreshAndRender() {
    const { data: state } = await supabase.from('quiz_state').select('*').eq('id', 1).single();
    quizState = state;

    if (quizState.current_question_id) {
      question = await fetchQuestion(quizState.current_question_id);
      myAnswer = player ? await fetchMyAnswer(quizState.current_question_id) : null;
    } else {
      question = null;
      myAnswer = null;
    }

    await refreshOwnPlayer();
    renderCurrentState();
  }

  function renderCurrentState() {
    if (!player) return renderJoinForm();
    switch (quizState.fase) {
      case 'wachten':
        return renderWachten();
      case 'vraag': {
        if (question.is_team_vraag && player.team_koppel_vraag_id !== question.id) {
          return renderTeamSelectie();
        }
        const deadlinePassed =
          quizState.question_started_at &&
          Date.now() >
            new Date(quizState.question_started_at).getTime() + question.tijdslimiet_sec * 1000;
        if (myAnswer) return renderVerzonden();
        if (deadlinePassed) return renderTijdOm();
        if (question.vraag_type === 'selectie') return renderSelectieVraag();
        if (question.vraag_type === 'volgorde') return renderVolgordeVraag();
        return renderVraag();
      }
      case 'onthulling':
        return renderOnthulling();
      case 'leaderboard':
        return renderLeaderboard();
      case 'klaar':
        return renderKlaar();
      default:
        return renderWachten();
    }
  }

  function subscribeRealtime() {
    supabase
      .channel('quiz_state_speler')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'quiz_state' },
        async () => {
          await refreshAndRender();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'players' },
        async () => {
          // Bv. een teamgenoot die ons zojuist koppelde voor de huidige teamronde.
          await refreshAndRender();
        }
      )
      .subscribe();
  }

  async function init() {
    if (window.QUIZ_NOT_CONFIGURED) {
      renderNotConfigured();
      return;
    }
    supabase = window.getSupabaseClient();
    player = loadStoredPlayer();
    await refreshAndRender();
    subscribeRealtime();
  }

  init();
})();
