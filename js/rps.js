const NAMES = { r: 'Камінь', p: 'Папір', s: 'Ножиці' };
const BEATS = { r: 's', p: 'r', s: 'p' };

const $ = (id) => document.getElementById(id);
const roundEl = $('round');
const resultEl = $('result');
const scoreEl = $('score');
const roundsEl = $('rounds');
const soundEl = $('sound');
const resetBtn = $('reset');

let me = 0;
let bot = 0;

function makeTone(freq, ms) {
    const rate = 22050;
    const n = Math.floor(rate * ms / 1000);
    const view = new DataView(new ArrayBuffer(44 + n * 2));
    const str = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); view.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
    view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    str(36, 'data'); view.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
        const env = 1 - i / n;
        const s = Math.sin(2 * Math.PI * freq * i / rate) * 0.3 * env;
        view.setInt16(44 + i * 2, s * 32767, true);
    }
    return URL.createObjectURL(new Blob([view.buffer], { type: 'audio/wav' }));
}

const SOUNDS = {};
try {
    SOUNDS.win = new Audio(makeTone(1320, 160));
    SOUNDS.lose = new Audio(makeTone(180, 260));
    SOUNDS.tie = new Audio(makeTone(520, 120));
} catch (e) {
    console.warn('Звук недоступний', e);
}

function playSound(name) {
    const a = SOUNDS[name];
    if (!soundEl.checked || !a) return;
    a.currentTime = 0;
    a.play().catch(() => {});
}

// ---------- гра ----------
function updateScore() {
    scoreEl.textContent = `Ви: ${me} · Бот: ${bot}`;
}

function checkMatchOver() {
    const target = Number(roundsEl.value);
    const need = Math.ceil(target / 2);
    if (me >= need || bot >= need) {
        const winner = me > bot ? 'Ви перемогли в матчі!' : 'Бот переміг у матчі';
        resultEl.textContent = winner + ' Натисніть «Скинути рахунок».';
        document.querySelectorAll('.choices button').forEach((b) => b.disabled = true);
        return true;
    }
    return false;
}

function play(mine) {
    if (checkMatchOver()) return;

    const keys = Object.keys(NAMES);
    const theirs = keys[Math.floor(Math.random() * keys.length)];
    roundEl.textContent = `${NAMES[mine]} проти ${NAMES[theirs]}`;

    let text;
    if (mine === theirs) {
        text = 'Нічия';
        playSound('tie');
    } else if (BEATS[mine] === theirs) {
        me++;
        text = 'Ви виграли раунд!';
        playSound('win');
    } else {
        bot++;
        text = 'Бот виграв раунд';
        playSound('lose');
    }

    resultEl.textContent = text;
    updateScore();
    checkMatchOver();
}

document.querySelectorAll('.choices button').forEach((btn) => {
    btn.addEventListener('click', () => play(btn.dataset.c));
});

resetBtn.addEventListener('click', () => {
    me = 0;
    bot = 0;
    roundEl.textContent = '';
    resultEl.textContent = '';
    document.querySelectorAll('.choices button').forEach((b) => b.disabled = false);
    updateScore();
});

updateScore();