(() => {
  const reader = document.querySelector('[data-book-reader]');
  if (!reader || typeof HTMLDialogElement === 'undefined') return;
  const leaves = [...reader.querySelectorAll('[data-leaf]')];
  const targets = new Map(leaves.map((leaf, i) => [leaf.getAttribute('aria-labelledby'), i]));
  const headings = leaves.map(leaf => document.getElementById(leaf.getAttribute('aria-labelledby')));
  const notes = reader.querySelector('[data-reader-notes]');
  const dialog = document.querySelector('#reader-footnote');
  const title = dialog.querySelector('h2');
  const noteText = dialog.querySelector('[data-note-text]');
  const toolbar = document.querySelector('[data-reader-toolbar]');
  const positions = [...document.querySelectorAll('[data-position]')];
  const previous = [...document.querySelectorAll('[data-turn="-1"]')];
  const next = [...document.querySelectorAll('[data-turn="1"]')];
  const pagers = [...document.querySelectorAll('[data-section-pager]')];
  const modes = [...document.querySelectorAll('[data-mode]')];
  const interactive = 'a,button,input,select,textarea,[contenteditable],dialog';
  let book = false, current = 0, trigger = null, start = null;

  function positionFromHash(hash) {
    const id = hash.slice(1);
    if (targets.has(id)) return targets.get(id);
    const el = document.getElementById(id);
    const ref = el?.querySelector('a[href^="#ref-"]')?.hash;
    const marker = ref ? document.getElementById(ref.slice(1)) : el;
    return marker ? targets.get(marker.closest('[data-leaf]')?.getAttribute('aria-labelledby')) : undefined;
  }

  function render() {
    reader.dataset.mode = book ? 'book' : 'all';
    leaves.forEach((leaf, i) => { leaf.hidden = book && i !== current; });
    notes.hidden = book;
    pagers.forEach(el => { el.hidden = !book; });
    modes.forEach(el => { el.setAttribute('aria-pressed', String((el.dataset.mode === 'book') === book)); });
    positions.forEach(el => { el.textContent = `§${current + 1} / ${leaves.length}`; });
    previous.forEach(el => { el.disabled = current === 0; });
    next.forEach(el => { el.disabled = current === leaves.length - 1; });
  }

  function reveal(el, focus = false) {
    if (!el) return;
    if (focus) el.focus({preventScroll: true});
    el.scrollIntoView({block: 'start'});
  }

  function revealSection(index, focus = false) {
    const heading = headings[index];
    if (!heading) return;
    if (focus) heading.focus({preventScroll: true});
    reveal(book ? leaves[index] : heading);
  }

  function openNote(id, initiator = null) {
    const entry = document.getElementById(id);
    if (!entry || !notes.contains(entry)) return false;
    trigger = initiator;
    title.textContent = `NPNF 편집자 각주 ${id.slice(5)}`;
    noteText.textContent = entry.querySelector('[data-note-content]').textContent;
    if (!dialog.open) dialog.showModal();
    return true;
  }

  function fromURL() {
    const url = new URL(location.href);
    book = url.searchParams.get('view') === 'book';
    const requested = Number(url.searchParams.get('section')) - 1;
    current = positionFromHash(url.hash) ?? (Number.isInteger(requested) && requested >= 0 && requested < leaves.length ? requested : 0);
    render();
    if (book && url.hash.startsWith('#note-')) {
      revealSection(current);
      openNote(url.hash.slice(1), document.getElementById('ref-' + url.hash.slice(6))?.querySelector('a'));
    } else if (book && (!url.hash || targets.has(url.hash.slice(1)))) {
      revealSection(current);
    } else if (url.hash) {
      reveal(document.getElementById(url.hash.slice(1)));
    }
  }

  function go(index, toBook) {
    if (!leaves[index]) return;
    const move = book && toBook && index !== current ? (index > current ? 'forward' : 'back') : '';
    const url = new URL(location.href);
    if (toBook) {
      url.searchParams.set('view', 'book');
      url.searchParams.set('section', index + 1);
    } else {
      url.searchParams.delete('view');
      url.searchParams.delete('section');
    }
    url.hash = headings[index].id;
    if (url.href !== location.href) history.pushState(null, '', url);
    current = index;
    book = toBook;
    render();
    if (move && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      leaves[current].getAnimations?.().forEach(animation => animation.cancel());
      leaves[current].animate?.(
        [{transform: `translateX(${move === 'forward' ? '12px' : '-12px'})`, opacity: 0.6}, {transform: 'none', opacity: 1}],
        {duration: 160, easing: 'ease-out'},
      );
    }
    revealSection(current, true);
  }

  toolbar.hidden = false;
  fromURL();
  addEventListener('hashchange', fromURL);
  addEventListener('popstate', fromURL);
  document.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
    const mode = event.target.closest('button[data-mode]');
    if (mode) {
      const toBook = mode.dataset.mode === 'book';
      if (toBook === book) return;
      const anchored = positionFromHash(location.hash);
      const visible = leaves.findLastIndex(leaf => leaf.getBoundingClientRect().top <= Math.min(180, innerHeight * .27));
      go(toBook ? (visible >= 0 ? visible : anchored ?? 0) : current, toBook);
      return;
    }
    const turn = event.target.closest('button[data-turn]');
    if (turn && book) { go(current + Number(turn.dataset.turn), true); return; }
    if (!book) return;
    const a = event.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.hash.slice(1);
    if (targets.has(id)) {
      event.preventDefault();
      go(targets.get(id), true);
    } else if (id.startsWith('note-') && openNote(id, a)) {
      event.preventDefault();
    }
  });
  dialog.addEventListener('close', () => {
    if (location.hash.startsWith('#note-') && book) {
      const url = new URL(location.href);
      url.hash = headings[current].id;
      history.replaceState(null, '', url);
    }
    trigger?.focus({preventScroll: true});
    trigger = null;
  });
  document.addEventListener('keydown', event => {
    if (!book || dialog.open || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target.closest?.(interactive)) return;
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step && leaves[current + step]) { event.preventDefault(); go(current + step, true); }
  });
  reader.addEventListener('touchstart', event => {
    const point = event.touches[0];
    start = book && !dialog.open && event.touches.length === 1 && !event.target.closest?.(interactive) ? [point.clientX, point.clientY] : null;
  }, {passive: true});
  reader.addEventListener('touchend', event => {
    const origin = start;
    start = null;
    if (!book || !origin || event.changedTouches.length !== 1 || getSelection()?.toString()) return;
    const point = event.changedTouches[0];
    const dx = point.clientX - origin[0], dy = point.clientY - origin[1];
    if (Math.abs(dx) >= 65 && Math.abs(dx) > Math.abs(dy) * 1.6) go(current + (dx < 0 ? 1 : -1), true);
  }, {passive: true});
  reader.addEventListener('touchcancel', () => { start = null; }, {passive: true});
})();
