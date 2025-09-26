const socket = io();

const joinForm = document.getElementById('joinForm');
const gameArea = document.getElementById('gameArea');
const usernameInput = document.getElementById('username');
const roomInput = document.getElementById('room');
const playersList = document.getElementById('playersList');
const playersTitle = document.getElementById('playersTitle');
const questionBlock = document.getElementById('questionBlock');
const choicesBlock = document.getElementById('choicesBlock');
const openBlock = document.getElementById('openBlock');
const timerBlock = document.getElementById('timerBlock');
const roundInfoBlock = document.getElementById('roundInfoBlock');
const endBlock = document.getElementById('endBlock');
const backToRoomWrapper = document.getElementById('backToRoomWrapper');
const backToRoomBtn = document.getElementById('backToRoomBtn');
const packTitleBlock = document.getElementById('packTitleBlock');

let answered = false;
let myUsername = '';
let myAvatar = '';
let myScore = 0;
let lastQuestionType = 'choice';
let isGameOver = false;

// Получаем логин и аватар из профиля
fetch('/me').then(r => r.json()).then(data => {
  if (data.loggedIn) {
    myUsername = data.username;
    myAvatar = data.avatar;
    if (usernameInput) usernameInput.value = myUsername;
  }
});

joinForm.addEventListener('submit', (e) => {
  e.preventDefault();

  const username = myUsername || usernameInput.value.trim();
  const room = roomInput.value.trim();

  if (!username || !room) return;

  socket.emit('join_room', { username, avatar: myAvatar, roomNumber: room });

  joinForm.style.display = 'none';
  gameArea.style.display = '';
  backToRoomWrapper.style.display = 'none'; // скрыть кнопку при начале игры
  playersList.style.display = '';
  playersTitle.style.display = '';
  isGameOver = false;
});

socket.on('join_error', ({ message }) => {
  alert(message || 'Ошибка подключения к комнате!');
  joinForm.style.display = '';
  gameArea.style.display = 'none';
  backToRoomWrapper.style.display = 'none';
  playersList.style.display = '';
  playersTitle.style.display = '';
  isGameOver = false;
  if (packTitleBlock) packTitleBlock.style.display = "none";
});

socket.on('players_update', ({ players }) => {
  if (!isGameOver) {
    playersList.innerHTML = '';
    players.forEach(p => {
      const li = document.createElement('li');
      li.innerHTML = `<span style="font-size:1.3em;">${p.avatar || '🙂'}</span> ${p.username} — ${p.score} очков`;
      playersList.appendChild(li);
    });
    playersList.style.display = '';
    playersTitle.style.display = '';
  }
});

socket.on('pack_info', ({ name, color, bg }) => {
  if (packTitleBlock) {
    packTitleBlock.textContent = `Пак: ${name}`;
    packTitleBlock.style.color = color || "#3749b6";
    packTitleBlock.style.background = bg || "#eaefff";
    packTitleBlock.style.borderRadius = "8px";
    packTitleBlock.style.padding = "6px 12px";
    packTitleBlock.style.display = "";
  }
});

socket.on('show_question', ({ question, choices, points, questionNumber, totalQuestions, type }) => {
  endBlock.innerHTML = '';
  answered = false;
  lastQuestionType = type || 'choice';
  isGameOver = false;

  timerBlock.innerHTML = '';
  questionBlock.textContent = question + ` (${points} балл${points === 1 ? '' : points < 5 ? 'а' : 'ов'})`;
  choicesBlock.innerHTML = '';
  openBlock.innerHTML = '';
  backToRoomWrapper.style.display = 'none';

  if (type === "open") {
    const input = document.createElement('input');
    input.type = "text";
    input.style = "font-size:1.1em; margin-bottom:10px;";
    input.placeholder = "Ваш ответ";
    input.id = "openAnswerInput";
    openBlock.appendChild(input);
    const btn = document.createElement('button');
    btn.textContent = "Ответить";
    btn.onclick = () => {
      if (!answered) {
        socket.emit('player_answer', { openAnswer: input.value });
        answered = true;
        btn.disabled = true;
        input.disabled = true;
        openBlock.innerHTML = `<div style="font-size:1.2em; color:#3749b6; margin:12px 0 0 0; text-align:center;">Ответ отправлен</div>`;
      }
    };
    openBlock.appendChild(btn);
  } else if (Array.isArray(choices)) {
    choices.forEach((c, idx) => {
      const btn = document.createElement('button');
      btn.textContent = c;
      btn.className = 'choiceBtn';
      btn.onclick = () => {
        if (!answered) {
          socket.emit('player_answer', { answer: idx });
          answered = true;
          btn.style.background = '#ffd4d4';
        }
      };
      choicesBlock.appendChild(btn);
    });
  }

  playersList.style.display = '';
  playersTitle.style.display = '';

  roundInfoBlock.textContent = `Вопрос ${questionNumber} из ${totalQuestions}`;
});

socket.on('timer_update', (seconds) => {
  timerBlock.className = "player-timer";
  if (seconds > 0) {
    let colorClass = "";
    if (seconds <= 3) colorClass = " player-timer-red";
    timerBlock.className += colorClass;
    timerBlock.innerHTML = `<span class="timer-icon">⏰</span><span>${seconds}</span>`;
  } else {
    timerBlock.innerHTML = '';
  }
});

socket.on('show_answer', ({ correctIndex, correctAnswer, type, playerAnswers, nextIn }) => {
  if (type === "open") {
    openBlock.innerHTML = '';
    let html = `<div style="margin:12px 0 10px 0;"><b>Правильный ответ:</b> ${correctAnswer}</div>`;
    html += `<ul>`;
    playerAnswers.forEach(pa => {
      html += `<li><span style="font-size:1.2em;">${pa.avatar}</span> ${pa.username}: `;
      html += pa.answer ? `<b>${pa.answer}</b>` : '<i>(нет ответа)</i>';
      html += pa.correct ? ' <span style="color:green;">верно</span>' : ' <span style="color:red;">неверно</span>';
      html += `</li>`;
    });
    html += `</ul>`;
    choicesBlock.innerHTML = html;
  } else {
    Array.from(choicesBlock.children).forEach((btn, idx) => {
      btn.disabled = true;
      btn.classList.remove('correct', 'incorrect');
      if (idx === correctIndex) {
        btn.classList.add('correct');
      } else {
        btn.classList.add('incorrect');
      }
    });
  }
  timerBlock.className = "player-timer";
  timerBlock.innerHTML = `<span>Следующий вопрос через ${nextIn} сек.</span>`;
});

socket.on('game_over', ({ score, place, total, leaderboard }) => {
  isGameOver = true;
  questionBlock.textContent = 'Игра окончена!';
  choicesBlock.innerHTML = '';
  openBlock.innerHTML = '';
  timerBlock.innerHTML = '';
  roundInfoBlock.innerHTML = '';
  endBlock.innerHTML = `
    <h2>Ваш результат: ${score} очков</h2>
    <h3>Вы заняли ${place} место из ${total}</h3>
    <h3>Лидерборд:</h3>
    <ol>
      ${leaderboard.map((p, idx) => `<li${idx === 0 ? ' style="font-weight: bold; color: #0077ff;"' : ''}><span style="font-size:1.3em;">${p.avatar || '🙂'}</span> ${p.username}: ${p.score}</li>`).join('')}
    </ol>
  `;
  backToRoomWrapper.style.display = '';
  playersList.style.display = 'none';
  playersTitle.style.display = 'none';
});

if (backToRoomBtn) {
  backToRoomBtn.onclick = (e) => {
    e.preventDefault();
    questionBlock.textContent = '';
    choicesBlock.innerHTML = '';
    openBlock.innerHTML = '';
    timerBlock.innerHTML = '';
    roundInfoBlock.innerHTML = '';
    endBlock.innerHTML = '';
    playersList.innerHTML = '';
    gameArea.style.display = 'none';
    joinForm.style.display = '';
    roomInput.value = '';
    backToRoomWrapper.style.display = 'none';
    playersList.style.display = '';
    playersTitle.style.display = '';
    isGameOver = false;
    if (packTitleBlock) packTitleBlock.style.display = "none";
  };
}