const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const cookieParser = require('cookie-parser');
const fileUpload = require('express-fileupload');

const USERS_FILE = path.join(__dirname, 'users.json');
const QUESTIONS_DIR = path.join(__dirname, 'questions');
const CODES_FILE = path.join(__dirname, 'codes.json');
const PORT = process.env.PORT || 3000;

function hashPass(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}
function loadUsers() {
  if (!fs.existsSync(USERS_FILE)) return [];
  return JSON.parse(fs.readFileSync(USERS_FILE));
}
function saveUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}
function getUserByUsername(username) {
  return loadUsers().find(u => u.username === username);
}
function getUserById(id) {
  return loadUsers().find(u => u.id === id);
}
function genUserId() {
  return crypto.randomBytes(12).toString('hex');
}
function loadCodes() {
  if (!fs.existsSync(CODES_FILE)) return [];
  return JSON.parse(fs.readFileSync(CODES_FILE));
}
function saveCodes(codes) {
  fs.writeFileSync(CODES_FILE, JSON.stringify(codes, null, 2));
}
function shuffleArray(arr) {
  for(let i = arr.length - 1; i > 0; i--){
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// --- Вопросы/комнаты helpers ---
const rooms = {};
function getAvailablePacks() {
  return fs.readdirSync(QUESTIONS_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => {
      const themeMap = {
        harry_potter: { name: 'Гарри Поттер', color: '#673ab7', bg: '#ede7f6' },
        lotr: { name: 'Властелин Колец', color: '#388e3c', bg: '#e8f5e9' }
      };
      const id = f.replace('.json', '');
      return {
        id,
        name: themeMap[id]?.name || id.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
        color: themeMap[id]?.color || '#5566ee',
        bg: themeMap[id]?.bg || '#eaefff'
      };
    });
}
function loadQuestions(packId) {
  const filePath = path.join(QUESTIONS_DIR, packId + '.json');
  if (!fs.existsSync(filePath)) return [];
  return JSON.parse(fs.readFileSync(filePath));
}
function generateRoomId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; ++i) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}
function isAnswerClose(userAnswer, correctAnswer) {
  if (!userAnswer || !correctAnswer) return false;
  const clean = s => (''+s).toLowerCase().replace(/ё/g,'е').replace(/\s+/g,'').trim();
  const ua = clean(userAnswer);
  const ca = clean(correctAnswer);
  if (ua === ca) return true;
  if (Math.abs(ua.length - ca.length) > 2) return false;
  let diff = 0;
  for (let i = 0; i < Math.max(ua.length, ca.length); i++) {
    if (ua[i] !== ca[i]) diff++;
    if (diff > 2) return false;
  }
  return diff <= 2;
}

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
app.use(cookieParser());
app.use(fileUpload());

// --- USERS API ---
app.post('/register', (req, res) => {
  const { username, password, avatar, code } = req.body;
  if (!username || !password || !avatar || !code) {
    return res.json({ success: false, message: 'Заполните все поля!' });
  }
  if (getUserByUsername(username)) {
    return res.json({ success: false, message: 'Никнейм уже занят!' });
  }
  let codes = loadCodes();
  if (!codes.includes(code)) {
    return res.json({ success: false, message: 'Неверный или уже использованный код!' });
  }
  codes = codes.filter(c => c !== code);
  saveCodes(codes);
  const newUser = {
    id: genUserId(),
    username,
    passwordHash: hashPass(password),
    avatar,
    stats: {
      gamesPlayed: 0,
      gamesWon: 0,
      totalScore: 0,
      correctAnswers: 0
    }
  };
  const users = loadUsers();
  users.push(newUser);
  saveUsers(users);
  res.cookie('userId', newUser.id, { httpOnly: true });
  return res.json({ success: true, message: 'Регистрация успешна!' });
});

app.post('/login', (req, res) => {
  const { username, password } = req.body;
  const user = getUserByUsername(username);
  if (!user || user.passwordHash !== hashPass(password)) {
    return res.json({ success: false, message: 'Неверный ник или пароль!' });
  }
  res.cookie('userId', user.id, { httpOnly: true });
  return res.json({ success: true, message: 'Вход успешный!' });
});
app.get('/me', (req, res) => {
  const userId = req.cookies.userId;
  const user = getUserById(userId);
  if (!user) return res.json({ loggedIn: false });
  res.json({
    loggedIn: true,
    username: user.username,
    avatar: user.avatar,
    stats: user.stats
  });
});
app.post('/logout', (req, res) => {
  res.clearCookie('userId');
  res.json({ success: true });
});

app.get('/leaderboard', (req, res) => {
  const users = loadUsers();
  const top = users
    .map(u => ({
      username: u.username,
      avatar: u.avatar,
      gamesPlayed: u.stats.gamesPlayed || 0,
      totalScore: u.stats.totalScore || 0
    }))
    .sort((a, b) => b.totalScore - a.totalScore)
    .slice(0, 20);
  res.json(top);
});

app.get('/admin/users', (req,res)=>{
  const users = loadUsers();
  res.json(users.map(u=>({
    username: u.username,
    avatar: u.avatar,
    stats: u.stats
  })));
});
app.post('/admin/useredit', (req,res)=>{
  const { oldUsername, username, avatar, stats } = req.body;
  if(!oldUsername || !username || !avatar || !stats) return res.json({success:false, message:'Плохие данные'});
  const users = loadUsers();
  const user = users.find(u=>u.username===oldUsername);
  if(!user) return res.json({success:false, message:'Пользователь не найден'});
  user.username = username;
  user.avatar = avatar;
  user.stats = stats;
  saveUsers(users);
  res.json({success:true});
});

// --- Загрузка пака вопросов ---
app.post('/admin/uploadpack', (req,res)=>{
  if(!req.files?.pack || !req.body.packName)
    return res.json({success:false, message:'Файл и имя обязательны!'});

  let packName = req.body.packName.replace(/[^a-zA-Z0-9_\-]/g,'').toLowerCase();
  if(!packName) return res.json({success:false, message:'Некорректное имя пака!'});

  try {
    const content = JSON.parse(req.files.pack.data.toString());
    if (!Array.isArray(content)) throw "Не массив";
  } catch(e) {
    return res.json({success:false, message:'Ошибка: Это не валидный JSON массив вопросов!'});
  }

  const savePath = path.join(QUESTIONS_DIR, packName + '.json');
  req.files.pack.mv(savePath, err => {
    if(err) return res.json({success:false, message:'Ошибка загрузки: '+err});
    res.json({success:true, message:'Пак успешно загружен!'});
  });
});

// --- GAME LOGIC ---
io.on('connection', (socket) => {
  socket.on('get_packs', () => {
    socket.emit('packs_list', getAvailablePacks());
  });
  socket.on('host_create_room', ({ packId, timePerQ = 15 }) => {
    if (!packId) {
      socket.emit('room_error', { message: 'Не выбран пак!' });
      return;
    }
    let roomId;
    do { roomId = generateRoomId(); } while (rooms[roomId]);
    const packMeta = getAvailablePacks().find(p => p.id === packId);
    rooms[roomId] = {
      players: [],
      host: socket.id,
      currentQuestion: null,
      questionIndex: 0,
      answers: [],
      answersHistory: [],
      timer: null,
      timePerQ: timePerQ,
      lastSecondsLeft: undefined,
      questionPack: shuffleArray(loadQuestions(packId)),
      packId,
      packMeta,
      inProgress: false
    };
    socket.emit('room_created', { roomId, packName: packMeta.name, packColor: packMeta.color, packBg: packMeta.bg });
  });

  socket.on('host_join', ({ roomNumber }) => {
    if (!rooms[roomNumber]) return;
    rooms[roomNumber].host = socket.id;
    socket.join(roomNumber);
    socket.emit('pack_info', {
      name: rooms[roomNumber].packMeta?.name,
      color: rooms[roomNumber].packMeta?.color,
      bg: rooms[roomNumber].packMeta?.bg
    });
    updateRoomPlayers(roomNumber);
  });

  socket.on('join_room', ({ username, avatar, roomNumber }) => {
    if (!rooms[roomNumber]) {
      socket.emit('join_error', { message: 'Комната не найдена!' });
      return;
    }
    let user = getUserByUsername(username);
    let avatarStr = (user && user.avatar) ? user.avatar : "😀";
    if (rooms[roomNumber].players.find(p => p.username === username)) {
      socket.emit('join_error', { message: 'Этот ник уже в комнате!' });
      return;
    }
    if (!rooms[roomNumber].players.find(p => p.id === socket.id)) {
      rooms[roomNumber].players.push({
        id: socket.id,
        username,
        avatar: avatarStr,
        score: 0
      });
    }
    socket.join(roomNumber);
    socket.emit('joined_room', { roomNumber, username });
    const packMeta = rooms[roomNumber]?.packMeta;
    if (packMeta) {
      socket.emit('pack_info', {
        name: packMeta.name,
        color: packMeta.color,
        bg: packMeta.bg
      });
    }
    updateRoomPlayers(roomNumber);
  });

  socket.on('host_start_game', ({ roomNumber }) => {
    if (rooms[roomNumber] && !rooms[roomNumber].inProgress) {
      rooms[roomNumber].inProgress = true;
      rooms[roomNumber].questionIndex = 0;
      rooms[roomNumber].answersHistory = [];
      rooms[roomNumber].players.forEach(p => p.score = 0);
      startNextQuestion(roomNumber);
    }
  });

  socket.on('host_pause', ({ roomNumber }) => {
    const room = rooms[roomNumber];
    if (room && room.timer) {
      clearInterval(room.timer);
      room.timer = null;
      io.to(roomNumber).emit('pause_state', { paused: true });
    }
  });

  socket.on('host_resume', ({ roomNumber }) => {
    const room = rooms[roomNumber];
    if (room && !room.timer && room.inProgress && room.currentQuestion) {
      let secondsLeft = room.lastSecondsLeft || 15;
      io.to(roomNumber).emit('pause_state', { paused: false });
      room.timer = setInterval(() => {
        secondsLeft--;
        room.lastSecondsLeft = secondsLeft;
        io.to(roomNumber).emit('timer_update', secondsLeft);
        if (secondsLeft <= 0) {
          clearInterval(room.timer);
          room.timer = null;
          showAnswer(roomNumber);
        }
      }, 1000);
    }
  });

  socket.on('player_answer', ({ answer, openAnswer }) => {
    let roomNumber = null;
    for (const rn in rooms) {
      if (rooms[rn].players.find(p => p.id === socket.id)) {
        roomNumber = rn;
        break;
      }
    }
    if (!roomNumber) return;
    const room = rooms[roomNumber];
    if (!room.inProgress || !room.currentQuestion) return;
    if (room.answers.find(a => a.playerId === socket.id)) return;
    let correct = false;
    if (room.currentQuestion.type === "open") {
      correct = isAnswerClose(openAnswer, room.currentQuestion.answer);
    } else {
      correct = answer === room.currentQuestion.correct;
    }
    if (correct) {
      const player = room.players.find(p => p.id === socket.id);
      if (player) player.score += room.currentQuestion.points || 1;
    }
    room.answers.push({ playerId: socket.id, answer, openAnswer, correct });
  });

  socket.on('disconnect', () => {
    for (let roomNumber in rooms) {
      rooms[roomNumber].players = rooms[roomNumber].players.filter(p => p.id !== socket.id);
      if (rooms[roomNumber].host === socket.id) {
        rooms[roomNumber].host = null;
        io.to(roomNumber).emit('host_left');
      }
      updateRoomPlayers(roomNumber);
    }

    // --- MINI-GAME Gold Bags disconnect ---
    delete goldbagsGame.players[socket.id];
    if (goldbagsGame.host === socket.id) goldbagsGame.host = null;
  });

  function updateRoomPlayers(roomNumber) {
    if (!rooms[roomNumber]) return;
    const players = rooms[roomNumber].players.map(p => ({
      username: p.username,
      avatar: p.avatar,
      score: p.score,
      id: p.id
    }));
    io.to(roomNumber).emit('players_update', { players });
  }

  function startNextQuestion(roomNumber) {
    const room = rooms[roomNumber];
    if (!room) return;
    if (room.questionIndex >= room.questionPack.length) {
      room.inProgress = false;
      const playerResults = room.players
        .map(p => ({ username: p.username, avatar: p.avatar, score: p.score, id: p.id }))
        .sort((a, b) => b.score - a.score);

      const answersStats = room.players.map(p => {
        let correctCount = 0;
        room.answersHistory.forEach(arr => {
          const ans = arr.find(x => x.playerId === p.id);
          if (ans && ans.correct) correctCount++;
        });
        return { id: p.id, correctCount };
      });

      room.players.forEach((player, idx) => {
        const sorted = playerResults;
        const place = sorted.findIndex(p => p.id === player.id) + 1;
        const total = sorted.length;
        io.to(player.id).emit('game_over', {
          score: player.score,
          place,
          total,
          leaderboard: sorted.map(p => ({ username: p.username, avatar: p.avatar, score: p.score }))
        });
        updateUserStats(player.username, player.score, place === 1, answersStats.find(s => s.id === player.id)?.correctCount || 0);
      });
      if (room.host) {
        io.to(room.host).emit('game_over', {
          leaderboard: playerResults.map(p => ({ username: p.username, avatar: p.avatar, score: p.score, id: p.id })),
          answersStats
        });
      }
      return;
    }
    room.currentQuestion = room.questionPack[room.questionIndex];
    room.answers = [];
    let secondsLeft = room.timePerQ || 15;
    room.lastSecondsLeft = secondsLeft;
    io.to(roomNumber).emit('show_question', {
      question: room.currentQuestion.question,
      choices: room.currentQuestion.choices,
      points: room.currentQuestion.points || 1,
      questionNumber: room.questionIndex + 1,
      totalQuestions: room.questionPack.length,
      type: room.currentQuestion.type || "choice"
    });
    io.to(roomNumber).emit('timer_update', secondsLeft);

    room.timer = setInterval(() => {
      secondsLeft--;
      room.lastSecondsLeft = secondsLeft;
      io.to(roomNumber).emit('timer_update', secondsLeft);
      if (secondsLeft <= 0) {
        clearInterval(room.timer);
        room.timer = null;
        showAnswer(roomNumber);
      }
    }, 1000);
  }

  function showAnswer(roomNumber) {
    const room = rooms[roomNumber];
    if (!room) return;
    room.answersHistory = room.answersHistory || [];
    room.answersHistory.push([...room.answers]);
    const playerAnswers = room.players.map(p => {
      const a = room.answers.find(x => x.playerId === p.id);
      return {
        username: p.username,
        avatar: p.avatar,
        answer: a ? (room.currentQuestion.type === "open" ? a.openAnswer : a.answer) : null,
        correct: a ? a.correct : false,
        id: p.id
      };
    });
    io.to(roomNumber).emit('show_answer', {
      correctIndex: room.currentQuestion.correct,
      correctAnswer: room.currentQuestion.answer,
      choices: room.currentQuestion.choices,
      type: room.currentQuestion.type || "choice",
      playerAnswers,
      nextIn: 4
    });
    updateRoomPlayers(roomNumber);
    setTimeout(() => {
      room.questionIndex++;
      startNextQuestion(roomNumber);
    }, 4000);
  }

  function updateUserStats(username, score, won = false, correctCount = 0) {
    const users = loadUsers();
    const user = users.find(u => u.username === username);
    if (user) {
      user.stats.gamesPlayed = (user.stats.gamesPlayed || 0) + 1;
      user.stats.totalScore = (user.stats.totalScore || 0) + score;
      if (won) user.stats.gamesWon = (user.stats.gamesWon || 0) + 1;
      user.stats.correctAnswers = (user.stats.correctAnswers || 0) + correctCount;
      saveUsers(users);
    }
  }

  /* ---- MINI-GAME: Gold Bags ---- */
  // Простая реализация для одной комнаты мини-игры (можно адаптировать под мульти-комнаты)
  if (!global.goldbagsGame) global.goldbagsGame = {
    goldIndex: null,
    started: false,
    players: {}, // socket.id -> { username, choice, win }
    host: null
  };
  const goldbagsGame = global.goldbagsGame;

  // --- MINI-GAME для игроков ---
  socket.on('minigame_goldbags_join', () => {
    goldbagsGame.players[socket.id] = { username: 'Игрок_' + socket.id.slice(-4), choice: null, win: false };
    socket.emit('minigame_goldbags_start');
    if (goldbagsGame.host) {
      io.to(goldbagsGame.host).emit('minigame_goldbags_update', {
        playersChoices: Object.values(goldbagsGame.players)
      });
    }
  });

  // --- MINI-GAME для ведущего ---
  socket.on('minigame_goldbags_host', () => {
    goldbagsGame.host = socket.id;
    // Запускаем раунд
    goldbagsGame.goldIndex = Math.floor(Math.random() * 6);
    goldbagsGame.started = true;
    Object.keys(goldbagsGame.players).forEach(id => {
      goldbagsGame.players[id].choice = null;
      goldbagsGame.players[id].win = false;
    });
    socket.emit('minigame_goldbags_start', { goldIndex: goldbagsGame.goldIndex });
    io.emit('minigame_goldbags_start');
  });

  socket.on('minigame_goldbags_pick', ({ index }) => {
    if (!goldbagsGame.started) return;
    if (!goldbagsGame.players[socket.id]) return;
    goldbagsGame.players[socket.id].choice = index;
    if (goldbagsGame.host)
      io.to(goldbagsGame.host).emit('minigame_goldbags_update', {
        playersChoices: Object.values(goldbagsGame.players)
      });
    // Проверяем, все ли игроки выбрали
    const allPicked = Object.values(goldbagsGame.players).filter(p => p.choice === null).length === 0;
    if (allPicked) {
      endGoldbagsRound();
    }
  });

  function endGoldbagsRound() {
    const results = {};
    Object.keys(goldbagsGame.players).forEach(id => {
      const p = goldbagsGame.players[id];
      p.win = p.choice === goldbagsGame.goldIndex;
      results[p.username] = { win: p.win, pickedIndex: p.choice };
      // Можно начислять баллы в основной системе, если надо
      // Например, updateUserStats(p.username, p.win ? 10 : 0, false, 0);
    });
    // Отправляем результаты игрокам
    Object.keys(goldbagsGame.players).forEach(id => {
      const p = goldbagsGame.players[id];
      io.to(id).emit('minigame_goldbags_result', {
        goldIndex: goldbagsGame.goldIndex,
        pickedIndex: p.choice,
        win: p.win
      });
    });
    // Отправляем результаты ведущему
    if (goldbagsGame.host)
      io.to(goldbagsGame.host).emit('minigame_goldbags_result', {
        goldIndex: goldbagsGame.goldIndex,
        results
      });
    goldbagsGame.started = false;
  }
});

server.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});