const holesEl = document.getElementById('holes');
const scoreEl = document.getElementById('score');
const timeEl = document.getElementById('time');
const bestEl = document.getElementById('best');
const statusEl = document.getElementById('status');
const startBtn = document.getElementById('start');
const GAME_SECONDS = 30;
let holes = [], score, timeLeft, timers = [], up = -1;
let best = Number(localStorage.getItem('moleBest') || 0);
bestEl.textContent = best;

for (let i = 0; i < 9; i++) {
    const b = document.createElement('button');
    b.className = 'cell';
    b.textContent = '·';
    b.disabled = true;
    b.onclick = () => whack(i);
    holesEl.appendChild(b);
    holes.push(b);
}

function show(i) {
    if (up !== -1) holes[up].textContent = '·';
    up = i;
    holes[i].textContent = '🐹';
}

function popRandom() {
    let i;
    do { i = Math.floor(Math.random() * 9); } while (i === up);
    show(i);
}

function whack(i) {
    if (timeLeft <= 0 || i !== up) return;
    score++;
    scoreEl.textContent = score;
    up = -1;
    holes[i].textContent = '💥';
    setTimeout(() => { if (timeLeft > 0 && up === -1) holes[i].textContent = '·'; }, 150);
    popRandom();
}

function stop() {
    timers.forEach(clearInterval);
    timers = [];
    if (up !== -1) holes[up].textContent = '·';
    up = -1;
    holes.forEach((h) => h.disabled = true);
    startBtn.disabled = false;
    startBtn.textContent = 'Грати знову';
    let msg = `Час вийшов! Очки: ${score}`;
    if (score > best) {
        best = score;
        localStorage.setItem('moleBest', best);
        bestEl.textContent = best;
        msg += ' Новий рекорд!';
    }
    statusEl.textContent = msg;
}

startBtn.onclick = () => {
    score = 0;
    timeLeft = GAME_SECONDS;
    scoreEl.textContent = 0;
    timeEl.textContent = timeLeft;
    statusEl.textContent = '';
    startBtn.disabled = true;
    holes.forEach((h) => { h.disabled = false; h.textContent = '·'; });
    popRandom();
    timers.push(setInterval(() => {
        timeLeft--;
        timeEl.textContent = timeLeft;
        if (timeLeft <= 0) stop();
    }, 1000));
    timers.push(setInterval(() => { if (timeLeft > 0) popRandom(); }, 900));
};
