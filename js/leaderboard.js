(function () {
  const app = document.getElementById('app');
  // Deze spelers starten met een handicap van -5 punten (zie ook js/speler.js en js/host.js).
  const START_HANDICAP = { Sjors: -5, Jorn: -5, Kees: -5, Tim: -5 };
  let supabase = null;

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
        <p>Vul eerst <code>js/config.js</code> in met je Supabase-project-url en anon key.</p>
      </div>
    `);
  }

  async function fetchLeaderboard() {
    const { data: state } = await supabase.from('quiz_state').select('fase, current_question_id').eq('id', 1).single();
    const { data: players } = await supabase.from('players').select('id, naam');
    const { data: answers } = await supabase.from('answers').select('player_id, punten_behaald, question_id');
    const scores = {};
    (players || []).forEach(
      (p) => (scores[p.id] = { naam: p.naam, score: START_HANDICAP[p.naam] || 0 })
    );
    (answers || []).forEach((a) => {
      // Zolang de huidige vraag nog openstaat, de score ervoor nog niet meetellen: pas
      // zichtbaar zodra iedereen heeft geantwoord (fase is dan niet meer 'vraag').
      if (state && state.fase === 'vraag' && a.question_id === state.current_question_id) return;
      if (scores[a.player_id]) scores[a.player_id].score += a.punten_behaald;
    });
    return Object.values(scores).sort((a, b) => b.score - a.score);
  }

  async function renderLeaderboard() {
    const top = await fetchLeaderboard();
    render(`
      <div class="host-scherm leaderboard-scherm">
        <h1>Live tussenstand</h1>
        ${
          top.length === 0
            ? `<p>Nog niemand heeft punten&hellip;</p>`
            : `<ol class="leaderboard-lijst">
                ${top
                  .map(
                    (row, i) =>
                      `<li class="${i === 0 ? 'eerste' : ''}"><span class="naam">${escapeHtml(row.naam)}</span><span class="score">${row.score}</span></li>`
                  )
                  .join('')}
              </ol>`
        }
      </div>
    `);
  }

  function subscribeRealtime() {
    supabase
      .channel('leaderboard_scherm')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'answers' }, renderLeaderboard)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players' }, renderLeaderboard)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'quiz_state' }, renderLeaderboard)
      .subscribe();
  }

  async function init() {
    if (window.QUIZ_NOT_CONFIGURED) {
      renderNotConfigured();
      return;
    }
    supabase = window.getSupabaseClient();
    await renderLeaderboard();
    subscribeRealtime();
  }

  init();
})();
