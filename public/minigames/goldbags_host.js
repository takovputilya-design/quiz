const socket = io();
let goldIndex = null;
let players = [];

socket.emit('minigame_goldbags_host'); // ведущий присоединяется

socket.on('minigame_goldbags_start', (data) => {
  goldIndex = data.goldIndex;
  renderBags();
  document.getElementById('result').textContent = '';
  document.getElementById('players').innerHTML = '';
});

socket.on('minigame_goldbags_update', ({ playersChoices }) => {
  players = playersChoices;
  renderPlayers();
});

socket.on('minigame_goldbags_result', ({ goldIndex, results }) => {
  renderBags(true);
  renderPlayers(results);
  document.getElementById('result').innerHTML = '<b>Раунд окончен!</b>';
});

function renderBags(reveal = false) {
  const bagsDiv = document.getElementById('bags');
  bagsDiv.innerHTML = '';
  for (let i = 0; i < 6; i++) {
    const bag = document.createElement('div');
    bag.className = 'bag';
    bag.innerHTML = '👜';
    if (reveal && i === goldIndex) bag.classList.add('gold');
    bagsDiv.appendChild(bag);
  }
}

function renderPlayers(results = null) {
  const div = document.getElementById('players');
  if (!players || players.length === 0) {
    div.innerHTML = '<i>Нет игроков</i>';
    return;
  }
  div.innerHTML = '<b>Выборы игроков:</b><ul>' +
    players.map(p => {
      let resStr = '';
      if (results && results[p.username]) {
        resStr = results[p.username].win ? ' — <b style="color:green;">Угадал!</b>' : ' — <span style="color:red;">Не угадал</span>';
      }
      return `<li>${p.username}: ${p.choice !== null ? ('Мешочек #' + (p.choice + 1)) : '<i>ещё не выбрал</i>'}${resStr}</li>`;
    }).join('') +
    '</ul>';
}