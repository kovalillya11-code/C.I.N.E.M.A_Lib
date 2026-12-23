const WORDS = ['КОТ', 'ДІМ', 'ЛІС', 'ВОДА', 'КНИГА', 'СОНЦЕ', 'ШКОЛА', 'МОРЕ', 'ГОРА', 'ВІТЕР', 'ЯБЛУКО', 'КОМП'];
const ALPHA = 'АБВГДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ'.split('');
const wordEl = document.getElementById('word');
const missEl = document.getElementById('miss');
const statusEl = document.getElementById('status');
const keysEl = document.getElementById('keys');
const MAX = 6;
let secret, guessed, misses;

ALPHA.forEach((ch) => {
    const b = document.createElement('button');
    b.className = 'key';
    b.textContent = ch;
    b.onclick = () => guess(ch, b);
    keysEl.appendChild(b);
});

function render() {
    wordEl.textContent = [...secret].map((c) => (guessed.has(c) ? c : '_')).join(' ');
    missEl.textContent = misses;
}

function lockKeys() {
    keysEl.querySelectorAll('button').forEach((b) => b.disabled = true);
}

function guess(ch, btn) {
    btn.disabled = true;
    if (secret.includes(ch)) guessed.add(ch);
    else misses++;
    render();
    if (misses >= MAX) {
        wordEl.textContent = secret.split('').join(' ');
        statusEl.textContent = 'Програли. Слово: ' + secret;
        lockKeys();
    } else if ([...secret].every((c) => guessed.has(c))) {
        statusEl.textContent = 'Перемога!';
        lockKeys();
    } else {
        statusEl.textContent = '';
    }
}

function reset() {
    secret = WORDS[Math.floor(Math.random() * WORDS.length)];
    guessed = new Set();
    misses = 0;
    statusEl.textContent = '';
    keysEl.querySelectorAll('button').forEach((b) => b.disabled = false);
    render();
}

document.getElementById('reset').onclick = reset;
reset();
