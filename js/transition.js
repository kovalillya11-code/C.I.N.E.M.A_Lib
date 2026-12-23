const PAGE_LEAVE_MS = 350;

document.querySelectorAll('a[href]').forEach((link) => {
  link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    if (link.target === '_blank') return;

    event.preventDefault();
    document.body.classList.add('page-leave');

    setTimeout(() => {
      window.location.href = link.href;
    }, PAGE_LEAVE_MS);
  });
});

window.addEventListener('pageshow', () => {
  document.body.classList.remove('page-leave');
});