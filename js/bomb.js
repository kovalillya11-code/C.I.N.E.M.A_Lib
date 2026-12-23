const ROUND_BASE_TENTHS = 50;
const ROUND_MIN_TENTHS = 20;
const ROUND_STEP_TENTHS = 3;
const BUTTON_BASE_MS = 1500;
const BUTTON_MIN_MS = 500;
const BUTTON_STEP_MS = 200;
const RECORD_KEY = 'bombRecord';
const LAST_KEY = 'bombLast';

const BURST_COLORS = {
  explosion: ['#ff8a00', '#ff5c5c', '#ffd166', '#ffffff'],
  confetti: ['#0c6eaa', '#38bdf8', '#86efac', '#ffd166', '#ffffff'],
  fuse: ['#ffd166', '#ffffff'],
};

const bombEl = document.getElementById('bomb');
const iconEl = bombEl.querySelector('.bomb-icon');
const sparksEl = document.getElementById('sparks');
const timerEl = document.getElementById('timer');
const fuseEl = document.getElementById('fuse');
const roundEl = document.getElementById('round');
const recordEl = document.getElementById('record');
const recordStatEl = document.getElementById('record-stat');
const fieldEl = document.getElementById('field');
const flashEl = document.getElementById('flash');
const defuseBtn = document.getElementById('defuse-btn');
const defuseLifeEl = document.getElementById('defuse-life');
const messageEl = document.getElementById('message');
const startBtn = document.getElementById('start-btn');

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const motionOK = () => !reduceMotion.matches;

let completed = 0;
let remaining = ROUND_BASE_TENTHS;
let roundTotal = ROUND_BASE_TENTHS;
let buttonLife = BUTTON_BASE_MS;
let playing = false;

let bombInterval = null;
let showTimeout = null;
let hideTimeout = null;
let nextRoundTimeout = null;

function roundTenths(index) {
  return Math.max(ROUND_MIN_TENTHS, ROUND_BASE_TENTHS - index * ROUND_STEP_TENTHS);
}

function buttonLifeMs(index) {
  return Math.max(BUTTON_MIN_MS, BUTTON_BASE_MS - index * BUTTON_STEP_MS);
}

function clearAllTimers() {
  clearInterval(bombInterval);
  clearTimeout(showTimeout);
  clearTimeout(hideTimeout);
  clearTimeout(nextRoundTimeout);
  bombInterval = null;
  showTimeout = null;
  hideTimeout = null;
  nextRoundTimeout = null;
}

function restartAnimation(node, className) {
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
}

function burst(type, count) {
  if (!motionOK()) return;

  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const reach = type === 'explosion'
      ? 90 + Math.random() * 130
      : type === 'confetti'
        ? 60 + Math.random() * 90
        : 20 + Math.random() * 30;

    const particle = document.createElement('span');
    particle.className = `spark spark--${type}`;
    particle.style.setProperty('--dx', `${Math.cos(angle) * reach}px`);
    particle.style.setProperty('--dy', `${Math.sin(angle) * reach}px`);
    particle.style.setProperty('--color', BURST_COLORS[type][i % BURST_COLORS[type].length]);
    particle.addEventListener('animationend', () => particle.remove());
    sparksEl.appendChild(particle);
  }
}

function flash(type) {
  if (!motionOK()) return;
  restartAnimation(flashEl, type === 'danger' ? 'flash--danger' : 'flash--success');
}

function renderTimer() {
  const left = Math.max(0, remaining);
  timerEl.textContent = (left / 10).toFixed(1);
  fuseEl.style.transform = `scaleX(${left / roundTotal})`;

  bombEl.classList.toggle('danger', left <= 20 && left > 10);
  bombEl.classList.toggle('critical', left <= 10);
}

function placeDefuseButton() {
  let left;
  let top;
  do {
    left = 12 + Math.random() * 76;
    top = 14 + Math.random() * 62;
  } while (Math.abs(left - 50) < 22 && Math.abs(top - 45) < 25);

  defuseBtn.style.left = `${left}%`;
  defuseBtn.style.top = `${top}%`;
}

function hideDefuseButton() {
  defuseBtn.hidden = true;
}

function loadRecord() {
  return Number(localStorage.getItem(RECORD_KEY)) || 0;
}

function saveRecord(score) {
  if (score > loadRecord()) {
    localStorage.setItem(RECORD_KEY, String(score));
  }
  localStorage.setItem(LAST_KEY, String(score));
}

function renderRecord() {
  recordEl.textContent = loadRecord();
}

function tick() {
  remaining -= 1;
  renderTimer();

  if (remaining % 10 === 0) restartAnimation(timerEl, 'pop');
  if (remaining > 0 && remaining <= 30 && remaining % 2 === 0) burst('fuse', 2);
  if (remaining <= 0) explode();
}

function showButton() {
  placeDefuseButton();
  defuseBtn.hidden = false;

  defuseLifeEl.style.animation = 'none';
  void defuseLifeEl.offsetWidth;
  defuseLifeEl.style.animation = `lifeShrink ${buttonLife}ms linear forwards`;

  hideTimeout = setTimeout(explode, buttonLife);
}

function startRound() {
  clearAllTimers();
  playing = true;

  remaining = roundTenths(completed);
  roundTotal = remaining;
  buttonLife = buttonLifeMs(completed);

  iconEl.textContent = '💣';
  bombEl.classList.remove('boom', 'defused', 'danger', 'critical');
  recordStatEl.classList.remove('record-new');
  messageEl.textContent = '';

  roundEl.textContent = completed + 1;
  restartAnimation(roundEl, 'bump');

  hideDefuseButton();
  renderTimer();

  bombInterval = setInterval(tick, 100);

  const latestShow = remaining * 100 - buttonLife - 300;
  const maxDelay = Math.min(3000, Math.max(1000, latestShow));
  const delay = 1000 + Math.random() * (maxDelay - 1000);
  showTimeout = setTimeout(showButton, delay);
}

function defuse() {
  if (!playing) return;

  clearAllTimers();
  playing = false;
  hideDefuseButton();

  completed += 1;
  iconEl.textContent = '✅';
  bombEl.classList.remove('danger', 'critical');
  bombEl.classList.add('defused');
  messageEl.textContent = '✅ Розміновано!';

  burst('confetti', 22);
  flash('success');

  nextRoundTimeout = setTimeout(startRound, 1000);
}

function explode() {
  clearAllTimers();
  playing = false;
  hideDefuseButton();

  const previous = loadRecord();
  saveRecord(completed);
  renderRecord();
  const isNewRecord = completed > 0 && completed > previous;

  iconEl.textContent = '💥';
  bombEl.classList.remove('danger', 'critical', 'defused');
  bombEl.classList.add('boom');

  if (motionOK()) restartAnimation(fieldEl, 'shake');
  burst('explosion', 26);
  flash('danger');

  messageEl.textContent = isNewRecord
    ? `💥 Вибух! Новий рекорд: ${completed}`
    : `💥 Вибух! Розміновано раундів: ${completed}`;

  if (isNewRecord) recordStatEl.classList.add('record-new');
  startBtn.textContent = 'Грати знову';
}

startBtn.addEventListener('click', () => {
  clearAllTimers();
  completed = 0;
  startRound();
});

defuseBtn.addEventListener('click', defuse);

remaining = ROUND_BASE_TENTHS;
roundTotal = ROUND_BASE_TENTHS;
renderTimer();
renderRecord();