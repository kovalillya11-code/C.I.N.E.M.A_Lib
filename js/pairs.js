const EMOJI = ['🍎', '🍌', '🍇', '🍓', '🥝', '🍒', '🍑', '🍍'];
const board = document.getElementById('board');
const statusEl = document.getElementById('status');
const movesEl = document.getElementById('moves');
let deck, first, lock, moves, found;

function flip(card, i) {
    if (lock || card.classList.contains('open') || card.classList.contains('done')) return;
    card.textContent = deck[i];
    card.classList.add('open');
    if (first === null) { first = { el: card, i }; return; }

    moves++;
    movesEl.textContent = moves;
    lock = true;
    const a = first;
    first = null;

    if (deck[a.i] === deck[i]) {
        a.el.classList.replace('open', 'done');
        card.classList.add('done');
        found++;
        lock = false;
        if (found === EMOJI.length) statusEl.textContent = `Перемога за ${moves} ходів!`;
    } else {
        setTimeout(() => {
            a.el.textContent = card.textContent = '?';
            a.el.classList.remove('open');
            card.classList.remove('open');
            lock = false;
        }, 700);
    }
}

function reset() {
    deck = [...EMOJI, ...EMOJI].sort(() => Math.random() - 0.5);
    board.innerHTML = '';
    deck.forEach((_, i) => {
        const c = document.createElement('button');
        c.className = 'cell';
        c.textContent = '?';
        c.onclick = () => flip(c, i);
        board.appendChild(c);
    });
    first = null; lock = false; moves = 0; found = 0;
    movesEl.textContent = 0;
    statusEl.textContent = '';
}

document.getElementById('reset').onclick = reset;
reset();
