const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const boardEl = document.getElementById('board');
const statusEl = document.getElementById('status');
const strikeEl = document.getElementById('strike');
const btns = [];
let cells, shown, over;

for (let i = 0; i < 9; i++) {
    const b = document.createElement('button');
    b.className = 'cell';
    b.addEventListener('click', () => play(i));
    boardEl.appendChild(b);
    btns.push(b);
}

function markHtml(v) {
    if (v === 'X') {
        return `<span class="mark x"><svg viewBox="0 0 100 100">
            <line class="draw" x1="22" y1="22" x2="78" y2="78" pathLength="1"/>
            <line class="draw" x1="78" y1="22" x2="22" y2="78" pathLength="1" style="animation-delay:.25s"/>
        </svg></span>`;
    }
    return `<span class="mark o"><svg viewBox="0 0 100 100">
        <circle class="draw" cx="50" cy="50" r="32" pathLength="1"/>
    </svg></span>`;
}

function cellCenter(i) {
    return { x: (i % 3) * 108 + 50, y: Math.floor(i / 3) * 108 + 50 };
}

function winningLine() {
    for (const [a, b, c] of LINES) {
        if (cells[a] && cells[a] === cells[b] && cells[a] === cells[c]) return [a, b, c];
    }
    return null;
}

function drawStrike(line) {
    const p1 = cellCenter(line[0]);
    const p2 = cellCenter(line[2]);
    strikeEl.innerHTML = '';
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    el.setAttribute('x1', p1.x);
    el.setAttribute('y1', p1.y);
    el.setAttribute('x2', p2.x);
    el.setAttribute('y2', p2.y);
    el.setAttribute('pathLength', '1');
    strikeEl.appendChild(el);
    requestAnimationFrame(() => el.classList.add('draw'));
}

function winner(c) {
    for (const [a, b, d] of LINES) if (c[a] && c[a] === c[b] && c[a] === c[d]) return c[a];
    return c.includes('') ? null : 'draw';
}

// Оновлює тільки ті клітинки, де з'явився новий знак, щоб анімація не перезапускалась
function render() {
    cells.forEach((v, i) => {
        const b = btns[i];
        if (v !== shown[i]) {
            shown[i] = v;
            b.innerHTML = v ? markHtml(v) : '';
        }
        b.disabled = !!v || over;
    });
}

function finish(w) {
    over = true;
    const line = winningLine();
    if (line) drawStrike(line);
    statusEl.textContent = w === 'draw' ? 'Нічия!' : w === 'X' ? 'Ви перемогли!' : 'Бот переміг';
    render();
}

function play(i) {
    if (over || cells[i]) return;
    cells[i] = 'X';
    let w = winner(cells);
    if (w) { render(); return finish(w); }
    cells[bestMove()] = 'O';
    w = winner(cells);
    render();
    if (w) finish(w);
    else statusEl.textContent = 'Ваш хід';
}

function bestMove() {
    const free = cells.map((v, i) => v ? null : i).filter(i => i !== null);
    for (const p of ['O', 'X']) {
        for (const i of free) {
            const t = [...cells];
            t[i] = p;
            if (LINES.some(([a, b, c]) => t[a] && t[a] === t[b] && t[a] === t[c])) return i;
        }
    }
    if (!cells[4]) return 4;
    return free[Math.floor(Math.random() * free.length)];
}

function reset() {
    cells = Array(9).fill('');
    shown = Array(9).fill('');
    over = false;
    strikeEl.innerHTML = '';
    btns.forEach((b) => b.innerHTML = '');
    statusEl.textContent = 'Ваш хід';
    render();
}

document.getElementById('reset').onclick = reset;
reset();