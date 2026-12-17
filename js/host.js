(function () {
  const app = document.getElementById('app');
  // Deze spelers starten met een handicap van -5 punten (zie ook js/speler.js).
  const START_HANDICAP = { Sjors: -5, Jorn: -5, Kees: -5, Tim: -5 };
  let supabase = null;
  let quizState = null;
  let questions = []; // alle vragen, gesorteerd op volgorde
  let question = null; // huidige vraag
  let players = [];
  let answersForQuestion = [];

  function render(html) {
    app.innerHTML = html;
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function renderNotConfigured() {
    render(`
      <div class="card">
        <h1>Nog niet ingesteld</h1>
        <p>Vul eerst <code>js/config.js</code> in met je Supabase-project-url en anon key, en voer <code>supabase/schema.sql</code> uit in de Supabase SQL editor.</p>
      </div>
    `);
  }

  function joinUrl() {
    return new URL('speler.html', window.location.href).href;
  }

  function renderWachten() {
    const url = joinUrl();
    const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${encodeURIComponent(url)}`;
    render(`
      <div class="host-scherm wachten">
        <h1>Scan de QR-code om mee te doen</h1>
        <img class="qr" src="${qrSrc}" alt="QR-code om mee te doen" />
        <p class="join-link">${escapeHtml(url)}</p>
        <p class="spelers-teller">${players.length} speler(s) meegedaan</p>
        <button id="start-btn" ${players.length === 0 ? 'disabled' : ''}>Start quiz</button>
      </div>
    `);
    document.getElementById('start-btn').addEventListener('click', startQuiz);
  }

  function teamBadge() {
    return question.is_team_vraag ? `<p class="team-badge">Teamronde</p>` : '';
  }

  const TYPE_LABELS = { selectie: 'Selectie', volgorde: 'Volgorde' };

  function typeBadge() {
    const label = TYPE_LABELS[question.vraag_type];
    return label ? `<p class="type-badge">${label}</p>` : '';
  }

  function optiesHtml() {
    if (question.vraag_type === 'selectie') {
      return `<p class="vraag-uitleg">Spelers kiezen max. 4 namen uit alle deelnemers.</p>`;
    }
    if (question.vraag_type === 'volgorde') {
      if (question.opties && question.opties.length) {
        return `<ul class="opties-lijst">${question.opties.map((o) => `<li>${escapeHtml(o)}</li>`).join('')}</ul>`;
      }
      return `<p class="vraag-uitleg">Spelers rangschikken alle deelnemers (${players.length}).</p>`;
    }
    return `<ul class="opties-lijst">${question.opties.map((o) => `<li>${escapeHtml(o)}</li>`).join('')}</ul>`;
  }

  function juisteAntwoordHtml() {
    if (question.vraag_type === 'selectie') {
      const namen = Array.isArray(question.juiste_namen) ? question.juiste_namen : [];
      return escapeHtml(namen.join(', '));
    }
    if (question.vraag_type === 'volgorde') {
      const volgorde = Array.isArray(question.juiste_volgorde) ? question.juiste_volgorde : [];
      return escapeHtml(volgorde.join(' → '));
    }
    return escapeHtml(question.opties[question.correct_index]);
  }

  function renderVraag() {
    const aantalGeantwoord = answersForQuestion.length;
    render(`
      <div class="host-scherm vraag">
        <p class="vraag-nummer">Vraag ${question.volgorde} / ${questions.length}</p>
        ${teamBadge()}
        ${typeBadge()}
        <h1>${escapeHtml(question.tekst)}</h1>
        ${optiesHtml()}
        <p id="countdown" class="countdown"></p>
        <p class="teller">${aantalGeantwoord} / ${players.length} heeft geantwoord</p>
        <button id="onthul-btn">Onthul antwoord</button>
      </div>
    `);
    document.getElementById('onthul-btn').addEventListener('click', onthulAntwoord);
    startCountdown();
  }

  function renderOnthulling() {
    const aantalGoed = answersForQuestion.filter((a) => a.is_correct).length;
    render(`
      <div class="host-scherm onthulling">
        ${teamBadge()}
        ${typeBadge()}
        <h1>${escapeHtml(question.tekst)}</h1>
        <p class="correct-antwoord">Juiste antwoord: <strong>${juisteAntwoordHtml()}</strong></p>
        <p class="teller">${aantalGoed} / ${answersForQuestion.length} had het goed</p>
        <button id="leaderboard-btn">Toon tussenstand</button>
      </div>
    `);
    document.getElementById('leaderboard-btn').addEventListener('click', toonLeaderboard);
  }

  async function renderLeaderboard() {
    const top = await fetchLeaderboard(10);
    const isLaatsteVraag = question.volgorde >= questions.length;
    render(`
      <div class="host-scherm leaderboard">
        <h1>Tussenstand</h1>
        <ol class="leaderboard-lijst">
          ${top
            .map((row) => `<li><span class="naam">${escapeHtml(row.naam)}</span><span class="score">${row.score}</span></li>`)
            .join('')}
        </ol>
        <button id="volgende-btn">${isLaatsteVraag ? 'Quiz afronden' : 'Volgende vraag'}</button>
      </div>
    `);
    document.getElementById('volgende-btn').addEventListener('click', volgendeVraagOfKlaar);
  }

  async function renderKlaar() {
    const top = await fetchLeaderboard(10);
    render(`
      <div class="host-scherm klaar">
        <h1>Eindstand</h1>
        <ol class="leaderboard-lijst">
          ${top
            .map((row) => `<li><span class="naam">${escapeHtml(row.naam)}</span><span class="score">${row.score}</span></li>`)
            .join('')}
        </ol>
        <button id="reset-btn">Nieuwe quiz starten</button>
      </div>
    `);
    document.getElementById('reset-btn').addEventListener('click', resetQuiz);
  }

  let countdownTimer = null;
  function clearCountdown() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }
  function startCountdown() {
    clearCountdown();
    const el = document.getElementById('countdown');
    if (!el || !quizState.question_started_at) return;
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

  async function fetchLeaderboard(limit) {
    const { data: answers } = await supabase.from('answers').select('player_id, punten_behaald');
    const scores = {};
    players.forEach(
      (p) => (scores[p.id] = { player_id: p.id, naam: p.naam, score: START_HANDICAP[p.naam] || 0 })
    );
    (answers || []).forEach((a) => {
      if (scores[a.player_id]) scores[a.player_id].score += a.punten_behaald;
    });
    return Object.values(scores)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  async function startQuiz() {
    const eerste = questions[0];
    await supabase
      .from('quiz_state')
      .update({
        fase: 'vraag',
        current_question_id: eerste.id,
        question_started_at: new Date().toISOString(),
      })
      .eq('id', 1);
  }

  async function onthulAntwoord() {
    if (question.is_team_vraag) {
      await verwerkTeamScores(question);
    }
    await supabase.from('quiz_state').update({ fase: 'onthulling' }).eq('id', 1);
  }

  async function toonLeaderboard() {
    await supabase.from('quiz_state').update({ fase: 'leaderboard' }).eq('id', 1);
  }

  async function volgendeVraagOfKlaar() {
    const volgende = questions.find((q) => q.volgorde === question.volgorde + 1);
    if (volgende) {
      await supabase
        .from('quiz_state')
        .update({
          fase: 'vraag',
          current_question_id: volgende.id,
          question_started_at: new Date().toISOString(),
        })
        .eq('id', 1);
    } else {
      await supabase.from('quiz_state').update({ fase: 'klaar' }).eq('id', 1);
    }
  }

  async function resetQuiz() {
    if (!confirm('Weet je zeker dat je een nieuwe quiz wilt starten? Dit wist geen spelers/scores, maar begint opnieuw bij de lobby.')) return;
    await supabase
      .from('quiz_state')
      .update({ fase: 'wachten', current_question_id: null, question_started_at: null })
      .eq('id', 1);
  }

  async function loadQuestions() {
    const { data } = await supabase.from('questions').select('*').order('volgorde');
    questions = data || [];
  }

  async function loadPlayers() {
    const { data } = await supabase
      .from('players')
      .select('id, naam, teamgenoot_id, team_koppel_vraag_id')
      .order('created_at');
    players = data || [];
  }

  async function verwerkTeamScores(q) {
    const { data: antwoorden } = await supabase.from('answers').select('*').eq('question_id', q.id);
    const antwoordPerSpeler = {};
    (antwoorden || []).forEach((a) => (antwoordPerSpeler[a.player_id] = a));

    const verwerkt = new Set();
    for (const speler of players) {
      if (verwerkt.has(speler.id)) continue;
      if (speler.team_koppel_vraag_id !== q.id || !speler.teamgenoot_id) continue;
      const partnerId = speler.teamgenoot_id;
      verwerkt.add(speler.id);
      verwerkt.add(partnerId);

      const eigenAntwoord = antwoordPerSpeler[speler.id];
      const partnerAntwoord = antwoordPerSpeler[partnerId];
      const teamGoed = (eigenAntwoord && eigenAntwoord.is_correct) || (partnerAntwoord && partnerAntwoord.is_correct);
      if (!teamGoed) continue;

      for (const [id, bestaand] of [
        [speler.id, eigenAntwoord],
        [partnerId, partnerAntwoord],
      ]) {
        if (bestaand) {
          if (!bestaand.is_correct) {
            await supabase
              .from('answers')
              .update({ is_correct: true, punten_behaald: q.punten })
              .eq('id', bestaand.id);
          }
        } else {
          await supabase.from('answers').insert({
            player_id: id,
            question_id: q.id,
            gekozen_index: null,
            is_correct: true,
            punten_behaald: q.punten,
          });
        }
      }
    }
  }

  async function loadAnswersForQuestion(questionId) {
    if (!questionId) {
      answersForQuestion = [];
      return;
    }
    const { data } = await supabase.from('answers').select('*').eq('question_id', questionId);
    answersForQuestion = data || [];
  }

  async function refreshAndRender() {
    const { data: state } = await supabase.from('quiz_state').select('*').eq('id', 1).single();
    quizState = state;
    await loadPlayers();

    if (quizState.current_question_id) {
      question = questions.find((q) => q.id === quizState.current_question_id) || null;
      await loadAnswersForQuestion(quizState.current_question_id);
    } else {
      question = null;
      answersForQuestion = [];
    }

    renderCurrentState();
  }

  function renderCurrentState() {
    switch (quizState.fase) {
      case 'wachten':
        return renderWachten();
      case 'vraag':
        return renderVraag();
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
      .channel('host_updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'quiz_state' }, refreshAndRender)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players' }, refreshAndRender)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'answers' }, refreshAndRender)
      .subscribe();
  }

  async function init() {
    if (window.QUIZ_NOT_CONFIGURED) {
      renderNotConfigured();
      return;
    }
    supabase = window.getSupabaseClient();
    await loadQuestions();
    await refreshAndRender();
    subscribeRealtime();
  }

  init();
})();
