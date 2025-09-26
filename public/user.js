document.addEventListener('DOMContentLoaded', () => {
  // --- Регистрация ---
  const regForm = document.getElementById('registerForm');
  const regAvatar = document.getElementById('regAvatar');
  regForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('regUsername').value.trim();
    const password = document.getElementById('regPassword').value;
    const avatar = regAvatar.value;
    const code = document.getElementById('regCode')?.value?.trim();
    const res = await fetch('/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, avatar, code })
    });
    const data = await res.json();
    document.getElementById('registerMessage').textContent = data.message;
    if (data.success) setTimeout(() => window.location = "login.html", 1000);
  });

  // --- Вход ---
  const loginForm = document.getElementById('loginForm');
  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;
    const res = await fetch('/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    document.getElementById('loginMessage').textContent = data.message;
    if (data.success) setTimeout(() => window.location = "index.html", 500);
  });

  // --- Профиль ---
  const profileBlock = document.getElementById('profileBlock');
  if (profileBlock) {
    fetch('/me').then(r => r.json()).then(data => {
      if (!data.loggedIn) {
        profileBlock.innerHTML = '<p>Вы не вошли! <a href="login.html">Войти</a></p>';
        document.getElementById('logoutBtn').style.display = "none";
        return;
      }
      profileBlock.innerHTML = `
        <div style="font-size:2.5em">${data.avatar}</div>
        <div style="font-size:1.25em;font-weight:700">${data.username}</div>
        <div style="margin-top:14px">
          <b>Игры сыграно:</b> ${data.stats.gamesPlayed || 0}<br>
          <b>Побед:</b> ${data.stats.gamesWon || 0}<br>
          <b>Всего очков:</b> ${data.stats.totalScore || 0}<br>
          <b>Средний счет:</b> ${data.stats.gamesPlayed ? Math.round(data.stats.totalScore/data.stats.gamesPlayed) : 0}<br>
          <b>Правильных ответов:</b> ${data.stats.correctAnswers || 0}
        </div>
      `;
    });
    document.getElementById('logoutBtn').onclick = async () => {
      await fetch('/logout', { method: 'POST' });
      window.location = "login.html";
    };
  }

  // --- User Info (на главной) ---
  const userInfo = document.getElementById('userInfo');
  const usernameInput = document.getElementById('username');
  const joinForm = document.getElementById('joinForm');
  const logoutLink = document.getElementById('logoutLink');
  const logoutBtnLink = document.getElementById('logoutBtnLink');
  if (userInfo && usernameInput) {
    fetch('/me').then(r => r.json()).then(data => {
      if (!data.loggedIn) {
        userInfo.innerHTML = '<a href="login.html">Войти</a> или <a href="register.html">Зарегистрироваться</a>';
        joinForm.style.display = "none";
        logoutLink.style.display = "none";
      } else {
        userInfo.innerHTML = `<span style="font-size:2em;">${data.avatar}</span> <span style="font-weight:700;">${data.username}</span>`;
        usernameInput.value = data.username;
        joinForm.style.display = "";
        usernameInput.readOnly = true;
        logoutLink.style.display = "";
      }
    });
    if (logoutBtnLink) {
      logoutBtnLink.onclick = async () => {
        await fetch('/logout', { method: 'POST' });
        window.location = "login.html";
      }
    }
  }
});