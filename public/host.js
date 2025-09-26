const socket = io();

const packSelect = document.getElementById('packSelect');
const timeSelect = document.getElementById('timeSelect');
const createRoomBtn = document.getElementById('createRoomBtn');
const createBlock = document.getElementById('createBlock');
const roomBlock = document.getElementById('roomBlock');
const createMessage = document.getElementById('createMessage');
const hostRoomCode = document.getElementById('hostRoomCode');
const playersList = document.getElementById('playersList');
const startGameBtn = document.getElementById('startGameBtn');
const pauseGameBtn = document.getElementById('pauseGameBtn');
const hostGameArea = document.getElementById('hostGameArea');
const hostTimerBlock = document.getElementById('hostTimerBlock');

let myRoomCode = '';
let totalQuestions = 0;
let isPaused = false;

let lastChoices = [];
let lastQuestionType = 'choice';

socket.emit('get_packs');
socket.on('packs_list', packs => {
  packSelect.innerHTML = '';
  packs.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    packSelect.appendChild(opt);
  });
});

createRoomBtn.onclick = () => {
  const packId = packSelect.value;
  const timePerQ = +timeSelect.value;
  if (!packId) return;
  socket.emit('host_create_room', { packId, timePerQ });
};

socket.on('room_created', ({ roomId }) => {
  createBlock.style.display = 'none';
  roomBlock.style.display = '';
  hostRoomCode.textContent = roomId;
  myRoomCode = roomId;
  socket.emit('host_join', { roomNumber: roomId });
  startGameBtn.style.display = '';
  pauseGameBtn.style.display = 'none';
  startGameBtn.disabled = false;
});

socket.on('players_update', ({ players }) => {
  playersList.innerHTML = '';
  players.forEach(p => {
    const li = document.createElement('li');
    li.innerHTML = `<span style="font-size:1.3em;">${p.avatar || '🙂'}</span> ${p.username} — ${p.score} очков`;
    playersList.appendChild(li);
  });
});

startGameBtn.onclick = () => {
  if (myRoomCode) {
    socket.emit('host_start_game', { roomNumber: myRoomCode });
    startGameBtn.style.display = 'none';
    pauseGameBtn.style.display = '';
    pauseGameBtn.textContent = 'Пауза';
    isPaused = false;
  }
};

pauseGameBtn.onclick = () => {
  if (!myRoomCode) return;
  if (!isPaused) {
    socket.emit('host_pause', { roomNumber: myRoomCode });
    pauseGameBtn.textContent = 'Продолжить';
    isPaused = true;
  } else {
    socket.emit('host_resume', { roomNumber: myRoomCode });
    pauseGameBtn.textContent = 'Пауза';
    isPaused = false;
  }
};

let lastSeconds = null;

socket.on('show_question', ({ question, choices, points, questionNumber, totalQuestions: tq, type }) => {
  totalQuestions = tq;
  lastChoices = choices || [];
  lastQuestionType = type || 'choice';

  let html = `<div style="padding:12px 0 0 0; font-size:1.3em;"><b>Вопрос ${questionNumber} из ${tq}:</b> ${question}</div>`;
  if (type === "open") {
    html += `<div style="font-size:1.1em; margin-top:10px;"><i>Открытый вопрос (ответ вводят игроки)</i></div>`;
  } else if (Array.isArray(choices)) {
    html += `<div class="answers-area" id="hostChoicesBlock">`;
    choices.forEach((c, idx) => {
      html += `<button class="answer-btn-preview" id="hostChoiceBtn-${idx}" disabled>${c}</button>`;
    });
    html += `</div>`;
  }
  html += `<div style="margin-top:14px;"><b>Баллов: </b>${points}</div>`;
  hostGameArea.innerHTML = html;
  hostTimerBlock.innerHTML = '';
  lastSeconds = null;
  hostTimerBlock.className = 'timer-block';
  startGameBtn.style.display = 'none';
  pauseGameBtn.style.display = '';
  isPaused = false;
  pauseGameBtn.textContent = 'Пауза';
});

socket.on('timer_update', (seconds) => {
  if (lastSeconds === seconds) return;
  lastSeconds = seconds;

  let timerHtml = `<span style="font-size:1.35em;">⏰</span>`;
  if (seconds > 0) {
    if (seconds <= 3) {
      hostTimerBlock.classList.add('timer-red', 'timer-shake');
    } else {
      hostTimerBlock.classList.remove('timer-red', 'timer-shake');
    }
    timerHtml += `<span>${seconds} сек.</span>`;
  } else {
    hostTimerBlock.classList.remove('timer-red', 'timer-shake');
    timerHtml = '';
  }
  hostTimerBlock.innerHTML = timerHtml;
});

socket.on('show_answer', ({ correctIndex, correctAnswer, type, playerAnswers, choices }) => {
  let html = '';
  
  // Для открытых вопросов показываем правильный ответ текстом
  if (type === "open") {
    html += `<div style="margin:12px 0 10px 0;"><b>Правильный ответ:</b> ${correctAnswer}</div>`;
  }
  
  // Для закрытых вопросов подсвечиваем правильную кнопку
  if (type !== "open" && typeof correctIndex === "number" && choices && choices.length) {
    // Подсветить правильную кнопку зеленым
    const btn = document.getElementById(`hostChoiceBtn-${correctIndex}`);
    if (btn) {
      btn.classList.add('correct');
      btn.style.background = '#d4ffdb';
      btn.style.borderColor = '#91e0a4';
    }
  }

  html += '<h3>Ответы игроков:</h3><ul>';
  playerAnswers.forEach(p => {
    let mark = p.correct ? '✅' : '❌';
    html += `<li><span style="font-size:1.3em;">${p.avatar}</span> ${p.username}: `;
    if (type === "open") {
      html += `<b>${p.answer || '(нет ответа)'}</b> `;
      if (p.correct) html += `<span style="color:green;">верно</span>`;
      else html += `<span style="color:red;">неверно</span>`;
      if (!p.correct && correctAnswer) html += ` (правильный: ${correctAnswer})`;
    } else {
      html += `<b>${typeof p.answer === 'number' ? p.answer + 1 : '(нет ответа)'}</b> ${mark}`;
    }
    html += `</li>`;
  });
  html += '</ul>';
  hostGameArea.innerHTML += html;
  hostTimerBlock.innerHTML = '';
  hostTimerBlock.classList.remove('timer-red', 'timer-shake');
});

socket.on('game_over', ({ leaderboard, answersStats }) => {
  let html = `<h2>Игра окончена!</h2><h3>Лидерборд:</h3><ol>`;
  leaderboard.forEach(p => {
    html += `<li><span style="font-size:1.3em;">${p.avatar}</span> ${p.username} — <b>${p.score} очков</b></li>`;
  });
  html += `</ol><h4>Правильных ответов:</h4><ul>`;
  answersStats.forEach(s => {
    const user = leaderboard.find(l => l.id === s.id);
    if (user) html += `<li>${user.username}: ${s.correctCount}</li>`;
  });
  html += `</ul>`;
  hostGameArea.innerHTML = html;
  hostTimerBlock.innerHTML = '';
  hostTimerBlock.classList.remove('timer-red', 'timer-shake');
  pauseGameBtn.style.display = 'none';
  startGameBtn.style.display = '';
  startGameBtn.disabled = false;
});

socket.on('pause_state', ({ paused }) => {
  isPaused = paused;
  pauseGameBtn.textContent = paused ? 'Продолжить' : 'Пауза';
});