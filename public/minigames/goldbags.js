const socket = io();
let chosen = false;
let pickedIndex = null;

function renderBags() {
  const bagsDiv = document.getElementById('bags');
  bagsDiv.innerHTML = '';
  chosen = false;
  pickedIndex = null;
  document.getElementById('result').textContent = '';
  for (let i = 0; i < 6; i++) {
    const bag = document.createElement('div');
    bag.className = 'bag';
    bag.innerHTML = '👜';
    bag.onclick = () => {
      if (!chosen) {
        chosen = true;
        pickedIndex = i;
        socket.emit('minigame_goldbags_pick', { index: i });
        bag.classList.add('selected');
        document.getElementById('result').textContent = 'Ожидаем результат...';
      }
    };
    bagsDiv.appendChild(bag);
  }
}

socket.emit('minigame_goldbags_join'); // присоединяемся к мини-игре

socket.on('minigame_goldbags_start', () => {
  renderBags();
});

socket.on('minigame_goldbags_result', ({ goldIndex, pickedIndex: userPick, win }) => {
  const bags = document.querySelectorAll('.bag');
  bags.forEach((bag, i) => {
    bag.classList.add('revealed');
    if (i === goldIndex) bag.classList.add('gold');
    if (i === userPick) bag.classList.add('selected');
  });
  document.getElementById('result').innerHTML = win ?
    '<b>Вы нашли золото! +10 баллов</b>' :
    `<b>Увы, золото было в мешочке #${goldIndex + 1}</b>`;
});