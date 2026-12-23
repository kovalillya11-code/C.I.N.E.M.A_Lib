const field = document.getElementById('field');
const hint = document.getElementById('hint');
const lastEl = document.getElementById('last');
const bestEl = document.getElementById('best');
const statusEl = document.getElementById('status');
const startBtn = document.getElementById('start');
let best = Number(localStorage.getItem('lightBest') || 0);
let state = 'idle', timer = null, greenAt = 0;
if (best) bestEl.textContent = best;

function setColor(bg, text) {
    field.style.background = bg;
    hint.textContent = text;
}

startBtn.onclick = () => {
    if (state === 'wait') return;
    state = 'wait';
    startBtn.disabled = true;
    statusEl.textContent = '';
    setColor('#7f1d1d', 'Червоний… чекайте зеленого');
    timer = setTimeout(() => {
        state = 'go';
        greenAt = performance.now();
        setColor('#14532d', 'КЛІК!');
    }, 1500 + Math.random() * 3000);
};

field.addEventListener('click', () => {
    if (state === 'wait') {
        clearTimeout(timer);
        state = 'idle';
        setColor('', 'Зарано! Натисніть «Старт» ще раз');
        statusEl.textContent = 'Ви натиснули раніше за зелений.';
        startBtn.disabled = false;
    } else if (state === 'go') {
        const ms = Math.round(performance.now() - greenAt);
        state = 'idle';
        lastEl.textContent = ms;
        if (!best || ms < best) {
            best = ms;
            localStorage.setItem('lightBest', best);
            bestEl.textContent = best;
            statusEl.textContent = 'Новий рекорд!';
        }
        setColor('', 'Натисніть «Старт» для нової спроби');
        startBtn.disabled = false;
    }
});
