'use strict';

/* Player side: connects to the host (via the relay or WebRTC, see net.js) and turns
   the phone into a Kahoot-style controller. */

const player = {
  link: null, name: '', qIndex: 0, ticker: null, gameOver: false,
};

function playerShowJoinForm(pin) {
  playerTeardown();
  showSub('view-play', 'play-join');
  $('#p-pin').value = (pin || '').replace(/\D/g, '').slice(0, 6);
  $('#p-name').value = $('#p-name').value || '';
  $('#p-join-err').textContent = '';
  setCleanup(playerTeardown);
  ($('#p-pin').value ? $('#p-name') : $('#p-pin')).focus();
}

function playerTeardown() {
  clearInterval(player.ticker);
  if (player.link) { player.link.close(); player.link = null; }
  player.gameOver = false;
  $('#view-play').querySelectorAll('.psub').forEach(s => s.classList.remove('active'));
}

function playerJoin() {
  const pin = $('#p-pin').value.replace(/\D/g, '');
  const name = $('#p-name').value.trim();
  const errEl = $('#p-join-err');
  if (pin.length !== 6) { errEl.textContent = 'The game PIN is 6 digits.'; return; }
  if (!name) { errEl.textContent = 'Pick a nickname!'; return; }
  errEl.textContent = '';
  $('#p-join').disabled = true;

  player.name = name;

  const fail = msg => {
    playerTeardown();
    showSub('view-play', 'play-join');
    $('#p-join').disabled = false;
    errEl.textContent = msg;
  };

  player.link = openPlayerLink(pin, {
    onOpen: () => player.link && player.link.send({ t: 'join', name }),
    onData: d => playerOnMessage(d),
    onFail: msg => fail(msg),
    onDrop: msg => {
      if (player.gameOver) return;
      player.gameOver = true;
      $('#pd-msg').textContent = msg;
      showSub('view-play', 'play-dropped');
    },
  });
}

function playerOnMessage(d) {
  if (!d || typeof d !== 'object') return;
  switch (d.t) {
    case 'welcome':
      $('#p-join').disabled = false;
      $('#pw-name').textContent = d.name;
      showSub('view-play', 'play-wait');
      $('#play-wait .muted').textContent = d.inGame
        ? 'Game in progress — you join at the next question!'
        : 'See your name on the big screen? Waiting for the host to start…';
      break;

    case 'q': {
      player.qIndex = d.i;
      $('#pq-progress').textContent = `${d.i + 1} / ${d.n}`;
      $('#pq-text').textContent = d.text;
      $('#pq-grid').innerHTML = d.answers.map((a, k) => `
        <button class="answer-tile c${k}" data-c="${k}">
          <span class="shape">${SHAPES[k]}</span><span class="atext" dir="auto">${esc(a)}</span>
        </button>`).join('');
      const endAt = Date.now() + d.secs * 1000;
      clearInterval(player.ticker);
      const tick = () => {
        const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
        $('#pq-timer').textContent = left;
        if (left <= 0) clearInterval(player.ticker);
      };
      tick();
      player.ticker = setInterval(tick, 250);
      showSub('view-play', 'play-question');
      break;
    }

    case 'reveal': {
      clearInterval(player.ticker);
      const box = $('#play-result');
      box.classList.remove('good', 'bad');
      box.classList.add(d.gotIt ? 'good' : 'bad');
      $('#pr-verdict').textContent = d.gotIt ? 'Correct! ✔' : (d.answered ? 'Wrong ✘' : 'Too slow ⌛');
      $('#pr-points').textContent = '+' + d.points;
      $('#pr-streak').textContent = d.streak >= 2 ? `🔥 Answer streak: ${d.streak}` : '';
      $('#pr-rank').textContent = `You're in ${ordinal(d.rank)} place of ${d.total}`;
      showSub('view-play', 'play-result');
      break;
    }

    case 'end': {
      player.gameOver = true;
      const medal = d.rank === 1 ? '🥇' : d.rank === 2 ? '🥈' : d.rank === 3 ? '🥉' : '🎉';
      $('#pe-medal').textContent = medal;
      $('#pe-rank').textContent = `${ordinal(d.rank)} place, ${player.name}!`;
      $('#pe-score').textContent = `Final score: ${d.score} points`;
      showSub('view-play', 'play-end');
      break;
    }

    case 'kick':
      player.gameOver = true;
      $('#pd-msg').textContent = d.reason || 'You were removed from the game.';
      showSub('view-play', 'play-dropped');
      break;
  }
}

function initPlayerEvents() {
  $('#p-join').addEventListener('click', playerJoin);
  $('#p-name').addEventListener('keydown', e => { if (e.key === 'Enter') playerJoin(); });

  $('#pq-grid').addEventListener('click', e => {
    const btn = e.target.closest('button[data-c]');
    if (!btn || !player.link || !player.link.ready) return;
    player.link.send({ t: 'a', i: player.qIndex, c: +btn.dataset.c });
    showSub('view-play', 'play-answered');
  });
}
