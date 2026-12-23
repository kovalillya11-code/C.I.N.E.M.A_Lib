/* 0. параметри */

const KEYS = { books: 'lib_books', visitors: 'lib_visitors', cards: 'lib_cards' };
const charts = {};
const CHART_COLORS = ['#064772', '#0a5d94', '#2d79a8e3', '#297bad', '#2399e2'];

const load = key => JSON.parse(localStorage.getItem(key) || '[]');
const save = (key, list) => localStorage.setItem(key, JSON.stringify(list));
const nextId = list => list.reduce((max, x) => Math.max(max, x.id), 0) + 1;
const nowStamp = () => new Date().toLocaleString('sv-SE');

const isHttpUrl = s => {
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
};

const parseCopies = raw => {
  const s = String(raw).trim().toLowerCase().replace(/\s+/g, ' ').replace(',', '.');
  const m = s.match(/^(\d+(?:\.\d+)?)\s*(тисяч[аиі]?|тис\.?|мільйон[аиів]*|мільйонів|млн\.?|м)?$/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const unit = m[2] || '';
  let mult = 1;
  if (unit.startsWith('тис')) mult = 1000;
  else if (unit.startsWith('мільйон') || unit.startsWith('млн') || unit === 'м') mult = 1000000;
  const value = Math.round(n * mult);
  return Number.isFinite(value) && value >= 0 ? value : null;
};

const formatCopies = n => {
  const num = Number(n) || 0;
  const fmt = v => String(Math.round(v * 10) / 10).replace('.', ',');
  if (num >= 1000000) return `${fmt(num / 1000000)} мільйона`;
  if (num >= 1000) return `${fmt(num / 1000)} тисячі`;
  return String(num);
};

const formatCount = n => {
  const num = Number(n) || 0;
  const abs = Math.abs(num);
  const trim = v => String(Math.round(v * 10) / 10).replace('.', ',');
  if (abs >= 1e6) return `${trim(num / 1e6)} млн`;
  if (abs >= 1e3) return `${trim(num / 1e3)} тис.`;
  return String(num);
};

const ui = {
  bookQ: '', bookSort: 'id', bookGenre: '', bookStatus: '', bookView: 'grid', bookPage: 1,
  visitorQ: '', visitorSort: 'id',
  cardQ: '', cardStatus: '',
  focusId: null
};

const app = () => document.getElementById('app');

/* 1. Допоміжні функції */

const BOOKS_PER_PAGE = 8;
const LOAN_DAYS = 14;

const bookStockKey = b => (b.copies > 0 ? 'in' : 'out');

const emptyNote = text => {
  const p = document.createElement('p');
  p.className = 'empty-note';
  p.textContent = text;
  return p;
};

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

// issuedAt зберігається як поточна дата та час у форматі sv-SE
const parseStamp = s => (s ? new Date(s.replace(' ', 'T')) : null);
const daysBetween = (from, to = new Date()) => Math.floor((to - from) / 86400000);

const clone = id => document.getElementById(id).content.cloneNode(true);

const rowFrom = id => clone(id).firstElementChild;

const q = (root, sel) => root.querySelector(sel);

const setText = (root, sel, text) => { q(root, sel).textContent = text; };

const emptyRow = (colspan, text) => {
  const tr = rowFrom('tpl-empty');
  const td = q(tr, 'td');
  td.colSpan = colspan;
  td.textContent = text;
  return tr;
};

function showErrors(box, messages) {
  box.replaceChildren(...messages.map(msg => {
    const line = document.createElement('div');
    line.textContent = msg;
    return line;
  }));
  box.hidden = false;
}

function setCover(img, url) {
  if (!url || !isHttpUrl(url)) {
    img.hidden = true;
    img.removeAttribute('src');
    return;
  }
  img.onerror = () => { img.hidden = true; };
  img.referrerPolicy = 'no-referrer';
  img.loading = 'lazy';
  img.src = url;
  img.hidden = false;
}

/* 2. Маршрутизація */

function route() {
  document.body.classList.remove('page-leave');
  document.querySelectorAll('.book-popup').forEach(p => p.remove());
  const [page = 'books', action, id] = location.hash.replace(/^#/, '').split('/');
  document.querySelectorAll('nav a').forEach(a =>
    a.classList.toggle('active', a.dataset.page === page));

  const views = { books: booksView, visitors: visitorsView, cards: cardsView, stats: statsView };
  app().replaceChildren((views[page] || booksView)(action, id));
  if (page === 'stats') renderVisitorsChart();

  if (ui.focusId) {
    const el = document.getElementById(ui.focusId);
    if (el) { el.focus(); el.setSelectionRange?.(el.value.length, el.value.length); }
    ui.focusId = null;
  }
}

window.addEventListener('hashchange', route);
route();

/* 3. Книги */

function openBookPreview(book, anchor) {
  document.querySelectorAll('.book-popup').forEach(p => p.remove());

  const pop = document.createElement('div');
  pop.className = 'book-popup';

  const img = document.createElement('img');
  img.className = 'book-popup-img';
  img.alt = book.title;
  img.referrerPolicy = 'no-referrer';
  img.src = book.cover;

  const title = document.createElement('h3');
  title.textContent = book.title;

  const meta = document.createElement('p');
  meta.className = 'book-popup-meta';
  meta.textContent = `${book.author} · ${book.publisher}, ${book.year} · ${book.pages} стор.${book.genre ? ' · ' + book.genre : ''}`;

  const desc = document.createElement('p');
  desc.className = 'book-popup-desc';
  desc.textContent = book.description || 'Опис відсутній';

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'btn-link';
  close.textContent = 'Закрити';

  const dismiss = () => {
    pop.classList.remove('show');
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('click', onDocClick);
    pop.addEventListener('transitionend', () => pop.remove(), { once: true });
  };
  const onKey = e => { if (e.key === 'Escape') dismiss(); };
  const onDocClick = e => {
    if (!pop.contains(e.target) && e.target !== anchor) dismiss();
  };

  close.addEventListener('click', dismiss);
  pop.append(img, title, meta, desc, close);
  document.body.append(pop);

  const r = anchor.getBoundingClientRect();
  const pw = pop.offsetWidth;
  const ph = pop.offsetHeight;
  let left = r.left + window.scrollX - pw - 80;
  if (r.left - pw - 80 < 10) {
    left = r.right + window.scrollX + 80;
  }
  left = Math.max(10 + window.scrollX, left);
  let top = r.top + window.scrollY - 56;
  const maxTop = window.scrollY + window.innerHeight - ph - 10;
  top = Math.max(window.scrollY + 10, Math.min(top, maxTop));
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;

  document.addEventListener('keydown', onKey);
  setTimeout(() => document.addEventListener('click', onDocClick), 0);

  requestAnimationFrame(() => pop.classList.add('show'));
}

function bookRow(b) {
  const tr = rowFrom('tpl-book-row');
  setText(tr, '.c-id', b.id);
  const cover = q(tr, '.c-cover');
  setCover(cover, b.cover);
  cover.addEventListener('click', () => openBookPreview(b, cover));
  setText(tr, '.c-title', b.title);
  setText(tr, '.c-author', b.author);
  setText(tr, '.c-publisher', b.publisher);
  setText(tr, '.c-genre', b.genre || '—');
  setText(tr, '.c-year', b.year);
  setText(tr, '.c-pages', b.pages);
  setText(tr, '.c-copies', formatCopies(b.copies));
  q(tr, '.edit').href = `#books/edit/${b.id}`;
  q(tr, '.del').dataset.deleteBook = b.id;
  return tr;
}

function bookCard(b) {
  const card = clone('tpl-book-card').firstElementChild;
  const cover = q(card, '.bc-cover');

  setCover(q(card, '.bc-bg'), b.cover);
  setCover(q(card, '.bc-img'), b.cover);
  setText(card, '.bc-fallback', b.title.charAt(0).toUpperCase());
  setText(card, '.bc-title', b.title);
  setText(card, '.bc-author', b.author);
  setText(card, '.bc-tag', b.publisher);
  setText(card, '.bc-stock', b.copies > 0 ? `Є: ${formatCopies(b.copies)}` : 'Немає');
  setText(card, '.bc-id', `ID: ${b.id}`);

  cover.addEventListener('click', () => openBookPreview(b, cover));
  q(card, '.edit').href = `#books/edit/${b.id}`;
  q(card, '.del').dataset.deleteBook = b.id;
  return card;
}

function booksView(action, id) {
  if (action === 'new') return bookForm();
  if (action === 'edit') return bookForm(load(KEYS.books).find(b => b.id === Number(id)));

  const frag = clone('tpl-books');
  const all = load(KEYS.books);

  // фільтри та пошук
  const genreSel = q(frag, '#bookGenre');
  [...new Set(all.map(b => b.genre).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'uk'))
    .forEach(g => genreSel.append(new Option(g, g)));
  genreSel.value = ui.bookGenre;
  q(frag, '#bookQ').value = ui.bookQ;
  q(frag, '#bookStatus').value = ui.bookStatus;
  q(frag, '#bookSort').value = ui.bookSort;

  const query = ui.bookQ.trim().toLowerCase();
  const sorters = {
    id: (a, b) => a.id - b.id,
    title: (a, b) => a.title.localeCompare(b.title, 'uk'),
    author: (a, b) => a.author.localeCompare(b.author, 'uk'),
    copies: (a, b) => a.copies - b.copies
  };
  const rows = all
    .filter(b => !query || [b.title, b.author, b.publisher, b.genre].some(v => String(v ?? '').toLowerCase().includes(query)))
    .filter(b => !ui.bookGenre || b.genre === ui.bookGenre)
    .filter(b => !ui.bookStatus || bookStockKey(b) === ui.bookStatus)
    .sort(sorters[ui.bookSort] || sorters.id);

  // пагінація
  const pages = Math.max(1, Math.ceil(rows.length / BOOKS_PER_PAGE));
  ui.bookPage = Math.min(Math.max(1, ui.bookPage), pages);
  const start = (ui.bookPage - 1) * BOOKS_PER_PAGE;
  const pageRows = rows.slice(start, start + BOOKS_PER_PAGE);

  // список
  const isGrid = ui.bookView === 'grid';
  const grid = q(frag, '#bookGrid');
  const listWrap = q(frag, '#bookListWrap');
  const tbody = q(frag, '#bookRows');
  grid.hidden = !isGrid;
  listWrap.hidden = isGrid;
  frag.querySelectorAll('[data-view]').forEach(btn =>
    btn.classList.toggle('active', btn.dataset.view === ui.bookView));

  q(frag, '.books-count').textContent = `Знайдено: ${rows.length}`;

  if (!rows.length) {
    if (isGrid) grid.append(emptyNote('Книг немає'));
    else tbody.append(emptyRow(10, 'Книг немає'));
  }
  for (const b of pageRows) {
    if (isGrid) grid.append(bookCard(b));
    else tbody.append(bookRow(b));
  }

  // пагінатор
  const pager = q(frag, '#bookPager');
  if (rows.length) {
    const info = el('span', 'page-info', `Показано ${start + 1}–${start + pageRows.length} із ${rows.length}`);
    pager.append(info);
  }
  if (pages > 1) {
    for (let p = 1; p <= pages; p++) {
      const btn = el('button', 'page-btn' + (p === ui.bookPage ? ' active' : ''), String(p));
      btn.type = 'button';
      btn.dataset.bookPage = p;
      pager.append(btn);
    }
  }
  return frag;
}

function bookForm(book = {}) {
  const frag = clone('tpl-book-form');
  setText(frag, '.section-title', book.id ? 'Змінити книгу' : 'Нова книга');
  const form = q(frag, 'form');
  form.dataset.form = 'book';
  form.dataset.id = book.id ?? '';
  for (const name of ['title', 'author', 'publisher', 'genre', 'year', 'pages', 'copies', 'description', 'cover']) {
    form.elements[name].value = book[name] ?? '';
  }
  if (book.id) form.elements.copies.value = formatCopies(book.copies);

  const coverInput = form.elements.cover;
  const preview = q(frag, '.cover-preview');
  coverInput.addEventListener('input', () => setCover(preview, coverInput.value.trim()));
  setCover(preview, coverInput.value.trim());
  return frag;
}

/* 4. Відвідувачі */

function visitorsView(action, id) {
  if (action === 'new') return visitorForm();
  if (action === 'edit') return visitorForm(load(KEYS.visitors).find(v => v.id === Number(id)));

  const frag = clone('tpl-visitors');
  q(frag, '#visitorQ').value = ui.visitorQ;
  q(frag, '#visitorSort').value = ui.visitorSort;
  const tbody = q(frag, '#visitorRows');

  const query = ui.visitorQ.trim().toLowerCase();
  const sorters = {
    id: (a, b) => a.id - b.id,
    name: (a, b) => a.name.localeCompare(b.name)
  };
  const rows = load(KEYS.visitors)
    .filter(v => !query || [v.name, v.phone].some(x => String(x).toLowerCase().includes(query)))
    .sort(sorters[ui.visitorSort]);

  if (!rows.length) tbody.append(emptyRow(4, 'Відвідувачів немає'));

  for (const v of rows) {
    const tr = rowFrom('tpl-visitor-row');
    setText(tr, '.c-id', v.id);
    setText(tr, '.c-name', v.name);
    setText(tr, '.c-phone', v.phone);
    q(tr, '.edit').href = `#visitors/edit/${v.id}`;
    tbody.append(tr);
  }
  return frag;
}

function visitorForm(visitor = {}) {
  const frag = clone('tpl-visitor-form');
  setText(frag, '.section-title', visitor.id ? 'Змінити відвідувача' : 'Новий відвідувач');
  const form = q(frag, 'form');
  form.dataset.form = 'visitor';
  form.dataset.id = visitor.id ?? '';
  form.elements.name.value = visitor.name ?? '';
  form.elements.phone.value = visitor.phone ?? '';
  return frag;
}

/* 5. Картки */

function cardsView(action) {
  if (action === 'new') return cardForm();

  const frag = clone('tpl-cards');
  q(frag, '#cardQ').value = ui.cardQ;

  const statusSel = el('select');
  statusSel.id = 'cardStatus';
  statusSel.append(new Option('Усі', ''), new Option('На руках', 'active'), new Option('Повернені', 'returned'));
  statusSel.value = ui.cardStatus;
  q(frag, '.toolbar').append(statusSel);

  const visitors = load(KEYS.visitors);
  const books = load(KEYS.books);
  const all = load(KEYS.cards).map(c => ({
    ...c,
    visitorName: visitors.find(v => v.id === c.visitorId)?.name ?? '—',
    bookTitle: books.find(b => b.id === c.bookId)?.title ?? '—'
  }));
  const onHand = all.filter(c => !c.returnedAt).length;

  const query = ui.cardQ.trim().toLowerCase();
  const rows = all
    .filter(c => !query || c.visitorName.toLowerCase().includes(query))
    .filter(c => !ui.cardStatus || (ui.cardStatus === 'active' ? !c.returnedAt : Boolean(c.returnedAt)));

  q(frag, '.section-title').after(el('p', 'cards-summary', `На руках: ${onHand} · Усього видач: ${all.length}`));

  const tbody = q(frag, '#cardRows');
  if (!rows.length) tbody.append(emptyRow(5, 'Карток немає'));

  for (const c of rows) {
    const tr = rowFrom('tpl-card-row');
    setText(tr, '.c-id', c.id);
    setText(tr, '.c-visitor', c.visitorName);
    setText(tr, '.c-book', c.bookTitle);
    setText(tr, '.c-issued', c.issuedAt);

    const returned = q(tr, '.c-returned');
    const returnBtn = q(tr, '.ret');
    returned.textContent = c.returnedAt || '';
    returned.hidden = !c.returnedAt;
    returnBtn.hidden = Boolean(c.returnedAt);
    returnBtn.dataset.returnCard = c.id;

    q(tr, '.c-visitor').append(
      el('span', c.returnedAt ? 'badge badge-in' : 'badge badge-out', c.returnedAt ? 'Повернено' : 'На руках')
    );

    if (!c.returnedAt) {
      const issued = parseStamp(c.issuedAt);
      if (issued) {
        const days = daysBetween(issued);
        const overdue = days > LOAN_DAYS;
        q(tr, '.c-issued').append(el('small', overdue ? 'days overdue' : 'days', `${days} дн.`));
        if (overdue) tr.classList.add('row-overdue');
      }
    }
    tbody.append(tr);
  }
  return frag;
}

function cardForm() {
  const frag = clone('tpl-card-form');
  const form = q(frag, 'form');
  form.dataset.form = 'card';

  const visitorSelect = form.elements.visitorId;
  visitorSelect.append(new Option('— оберіть —', ''));
  for (const v of load(KEYS.visitors)) visitorSelect.append(new Option(v.name, v.id));

  const bookSelect = form.elements.bookId;
  bookSelect.append(new Option('— оберіть —', ''));
  for (const b of load(KEYS.books).filter(b => b.copies > 0)) {
    bookSelect.append(new Option(`${b.title} (є: ${formatCopies(b.copies)})`, b.id));
  }
  return frag;
}

/* 6. Статистика */

function topBooksCard(top) {
  const card = el('div', 'stat-card');
  card.append(el('h3', 'stat-card-title', '5 найпопулярніших книг'));

  if (!top.length || top.every(r => !r.n)) {
    card.append(el('p', 'empty-note', 'Даних ще немає'));
    return card;
  }

  const max = Math.max(1, ...top.map(r => r.n));
  top.forEach((r, i) => {
    const line = el('div', 'bar-row');
    const track = el('div', 'bar-track');
    const fill = el('div', 'bar-fill');
    fill.style.width = `${(r.n / max) * 100}%`;
    track.append(fill);
    line.append(
      el('span', 'bar-rank', String(i + 1)),
      el('span', 'bar-name', r.title),
      track,
      el('span', 'bar-count', String(r.n))
    );
    card.append(line);
  });
  return card;
}

function kpiGrid(items) {
  const grid = el('div', 'kpi-grid');
  items.forEach(it => {
    const tile = el('div', 'kpi');
    tile.append(el('span', 'kpi-value', String(it.value)), el('span', 'kpi-label', it.label));
    grid.append(tile);
  });
  return grid;
}

function statsView() {
  const frag = clone('tpl-stats');
  const holder = q(frag, '#statBlocks');
  const books = load(KEYS.books);
  const visitors = load(KEYS.visitors);
  const cards = load(KEYS.cards);

  const onHand = cards.filter(c => !c.returnedAt).length;
  const totalCopies = books.reduce((sum, b) => sum + (Number(b.copies) || 0), 0);

  holder.append(kpiGrid([
    { label: 'Книг у каталозі', value: books.length },
    { label: 'Примірників загалом', value: formatCount(totalCopies) },
    { label: 'Зараз на руках', value: onHand },
    { label: 'Відвідувачів', value: visitors.length },
    { label: 'Усього видач', value: cards.length }
  ]));

  const counts = {};
  cards.forEach(c => { counts[c.bookId] = (counts[c.bookId] || 0) + 1; });
  const top = books
    .map(b => ({ title: b.title, n: counts[b.id] || 0 }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 5);

  const row = el('div', 'stats-row');
  row.append(topBooksCard(top), q(frag, '.chart-box'));
  holder.append(row);
  return frag;
}

/* Діаграма відвідувачів */

function renderVisitorsChart() {
  const canvas = document.getElementById('visitorsChart');
  if (!canvas || typeof Chart === 'undefined') return;

  const cards = load(KEYS.cards);
  const visitors = load(KEYS.visitors);

  const counts = {};
  cards.forEach(c => { counts[c.visitorId] = (counts[c.visitorId] || 0) + 1; });

  const top = visitors
    .map(v => ({ name: v.name, n: counts[v.id] || 0 }))
    .filter(v => v.n > 0)
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'uk'))
    .slice(0, 5);

  charts.visitors?.destroy();
  charts.visitors = null;

  if (!top.length) {
    canvas.parentElement.innerHTML = '<p class="section-title">Даних ще немає</p>';
    return;
  }

  // градієнт для діаграми
  const barGradient = ({ chart }) => {
    const { ctx, chartArea } = chart;
    if (!chartArea) return '#0b5180';
    const g = ctx.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
    g.addColorStop(0, '#053150');
    g.addColorStop(1, '#2399e2');
    return g;
  };

  charts.visitors = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: top.map(v => v.name),
      datasets: [{
        label: 'Видач',
        data: top.map(v => v.n),
        backgroundColor: barGradient,
        hoverBackgroundColor: '#2399e2',
        borderRadius: 8,
        barThickness: 22,
        maxBarThickness: 26
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 900, easing: 'easeOutQuart' },
      layout: { padding: { right: 16 } },
      plugins: {
        legend: { display: false },
        title: {
          display: true,
          text: '5 найактивніших відвідувачів',
          color: '#0c6eaa',
          font: { size: 16, weight: 'bold' },
          padding: { bottom: 16 }
        },
        tooltip: {
          backgroundColor: '#0d0d0d',
          borderColor: '#0b5180',
          borderWidth: 1,
          titleColor: '#0c6eaa',
          bodyColor: '#ffffff',
          padding: 10,
          displayColors: false,
          callbacks: { label: ctx => `${ctx.parsed.x} видач` }
        }
      },
      scales: {
        x: {
          beginAtZero: true,
          ticks: { precision: 0, color: '#9ca3af' },
          grid: { color: '#1c1c1c' },
          border: { display: false }
        },
        y: {
          ticks: { color: '#ffffff', font: { size: 13, weight: '600' } },
          grid: { display: false },
          border: { display: false }
        }
      }
    }
  });
}

/* 7. Події */

document.addEventListener('input', e => {
  if (e.target.id === 'bookQ') { ui.bookQ = e.target.value; ui.bookPage = 1; ui.focusId = 'bookQ'; route(); }
  if (e.target.id === 'visitorQ') { ui.visitorQ = e.target.value; ui.focusId = 'visitorQ'; route(); }
  if (e.target.id === 'cardQ') { ui.cardQ = e.target.value; ui.focusId = 'cardQ'; route(); }
});

document.addEventListener('change', e => {
  const id = e.target.id;
  if (id === 'bookSort') ui.bookSort = e.target.value;
  if (id === 'bookGenre') ui.bookGenre = e.target.value;
  if (id === 'bookStatus') ui.bookStatus = e.target.value;
  if (['bookSort', 'bookGenre', 'bookStatus'].includes(id)) { ui.bookPage = 1; route(); }
  if (id === 'visitorSort') { ui.visitorSort = e.target.value; route(); }
  if (id === 'cardStatus') { ui.cardStatus = e.target.value; route(); }
});

document.addEventListener('click', e => {
  const del = e.target.closest('[data-delete-book]');
  if (del) {
    const id = Number(del.dataset.deleteBook);
    if (confirm('Видалити книгу?')) {
      save(KEYS.books, load(KEYS.books).filter(b => b.id !== id));
      route();
    }
  }

  const ret = e.target.closest('[data-return-card]');
  if (ret) {
    const id = Number(ret.dataset.returnCard);
    const cards = load(KEYS.cards);
    const card = cards.find(c => c.id === id);
    if (card && !card.returnedAt) {
      card.returnedAt = nowStamp();
      save(KEYS.cards, cards);
      const books = load(KEYS.books);
      const book = books.find(b => b.id === card.bookId);
      if (book) { book.copies += 1; save(KEYS.books, books); }
      route();
    }
  }

  const view = e.target.closest('[data-view]');
  if (view) { ui.bookView = view.dataset.view; route(); }

  const page = e.target.closest('[data-book-page]');
  if (page) {
    ui.bookPage = Number(page.dataset.bookPage);
    route();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
});

document.addEventListener('submit', e => {
  const form = e.target;
  if (!form.dataset.form) return;
  e.preventDefault();

  const errorsBox = form.querySelector('.errors');
  const fd = Object.fromEntries(new FormData(form));
  const errors = [];
  const isInt = v => /^\d+$/.test(String(v).trim());
  const id = Number(form.dataset.id) || null;

  if (form.dataset.form === 'book') {
    ['title', 'author', 'publisher', 'year', 'pages', 'copies'].forEach(f => {
      if (!String(fd[f] ?? '').trim()) errors.push(`Поле «${f}» є обов'язковим`);
    });
    ['year', 'pages'].forEach(f => {
      if (fd[f] && !isInt(fd[f])) errors.push(`Поле «${f}» має бути невід'ємним цілим числом`);
    });
    const copies = parseCopies(fd.copies);
    if (fd.copies && copies === null) {
      errors.push('Кількість примірників: введіть число, наприклад 300, 2 тисячі або 5,5 мільйона');
    }
    const cover = (fd.cover || '').trim();
    if (cover && !isHttpUrl(cover)) errors.push('Посилання на зображення має починатися з http:// або https://');
    if (errors.length) return showErrors(errorsBox, errors);

    const books = load(KEYS.books);
    const data = {
      title: fd.title.trim(), author: fd.author.trim(), publisher: fd.publisher.trim(),
      genre: (fd.genre || '').trim(),
      year: Number(fd.year), pages: Number(fd.pages), copies,
      description: (fd.description || '').trim(),
      cover
    };
    if (id) Object.assign(books.find(b => b.id === id), data);
    else books.push({ id: nextId(books), ...data });
    save(KEYS.books, books);
    location.hash = '#books';
  }

  if (form.dataset.form === 'visitor') {
    if (!fd.name.trim()) errors.push("ПІБ є обов'язковим");
    if (!fd.phone.trim()) errors.push("Телефон є обов'язковим");
    else if (!/^[0-9 -]+$/.test(fd.phone.trim())) errors.push('У телефоні дозволені лише цифри, пробіл і тире');
    if (errors.length) return showErrors(errorsBox, errors);

    const visitors = load(KEYS.visitors);
    const data = { name: fd.name.trim(), phone: fd.phone.trim() };
    if (id) Object.assign(visitors.find(v => v.id === id), data);
    else visitors.push({ id: nextId(visitors), ...data });
    save(KEYS.visitors, visitors);
    location.hash = '#visitors';
  }

  if (form.dataset.form === 'card') {
    const visitorId = Number(fd.visitorId);
    const bookId = Number(fd.bookId);
    if (!visitorId) errors.push('Оберіть відвідувача');
    if (!bookId) errors.push('Оберіть книгу');
    if (errors.length) return showErrors(errorsBox, errors);

    const books = load(KEYS.books);
    const book = books.find(b => b.id === bookId);
    if (!book || book.copies < 1) return showErrors(errorsBox, ['Цієї книги немає в наявності']);

    book.copies -= 1;
    save(KEYS.books, books);
    const cards = load(KEYS.cards);
    cards.push({ id: nextId(cards), visitorId, bookId, issuedAt: nowStamp(), returnedAt: '' });
    save(KEYS.cards, cards);
    location.hash = '#cards';
  }
});