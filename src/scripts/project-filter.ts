import { archiveLocation, matchesProject, searchKey, searchTerms } from '../lib/project-search';

// Wait for each visible preview. Its letterbox fill reuses the actual responsive image
// instead of triggering an extra request for every card below the fold.
document.querySelectorAll<HTMLImageElement>('[data-adaptive-cover] img').forEach(image => {
  const syncBackdrop = () => {
    if (!image.naturalWidth || !image.currentSrc) return;
    image.closest<HTMLElement>('[data-adaptive-cover]')?.style.setProperty('--shot', `url(${JSON.stringify(image.currentSrc)})`);
  };
  image.addEventListener('load', syncBackdrop);
  if (image.complete) syncBackdrop();
});

const search = document.querySelector<HTMLInputElement>('#project-search');
const tag = document.querySelector<HTMLSelectElement>('#tag-filter');
const atlas = document.querySelector<HTMLElement>('[data-project-atlas]');
if (search && tag && atlas) {
  const buttons = Array.from(atlas.querySelectorAll<HTMLButtonElement>('[data-group-filter]'));
  const cards = Array.from(atlas.querySelectorAll<HTMLElement>('[data-project-card]'), card => ({
    card,
    text: searchKey(card.dataset.search ?? ''),
    tags: (card.dataset.tags ?? '').split('|').map(searchKey),
    group: card.dataset.group ?? '',
    featured: card.dataset.featured === 'true',
  }));
  const counter = atlas.querySelector('[data-result-count]')!;
  const empty = atlas.querySelector<HTMLElement>('[data-empty]')!;
  const emptyHelp = atlas.querySelector('[data-empty-help]')!;
  const barReset = atlas.querySelector<HTMLButtonElement>('#atlas-filters [data-reset-filters]')!;
  const relax = atlas.querySelector<HTMLButtonElement>('[data-relax-filter]')!;
  const jump = atlas.querySelector<HTMLButtonElement>('[data-show-results]')!;
  const randomButtons = atlas.querySelectorAll<HTMLButtonElement>('[data-atlas-random], [data-table-random]');
  const params = new URLSearchParams(location.search);
  const initialGroup = params.get('group') ?? 'all';
  let group = buttons.some(button => button.dataset.groupFilter === initialGroup) ? initialGroup : 'all';
  let lastRandomSlug = '';
  let visible: HTMLElement[] = [];
  search.value = params.get('q') ?? '';
  const requestedTag = searchKey(params.get('tag') ?? '');
  tag.value = Array.from(tag.options).find(option => searchKey(option.value) === requestedTag)?.value ?? '';

  let composing = false;
  const update = (replaceUrl = true) => {
    const terms = searchTerms(search.value);
    const activeTag = searchKey(tag.value);
    const filtered = group !== 'all' || Boolean(activeTag) || terms.length > 0;
    visible = [];
    for (const item of cards) {
      const matches = matchesProject(item, terms, group, activeTag);
      item.card.hidden = !matches;
      if (matches) visible.push(item.card);
    }
    const count = visible.length;
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.groupFilter === group)));
    const prefix = group === 'featured' && !activeTag && !terms.length ? '重点项目' : '显示';
    counter.textContent = filtered ? `${prefix} ${count} / ${cards.length} 个工程` : `共 ${count} 个工程`;
    barReset.hidden = !filtered;
    jump.hidden = !filtered || !count;
    randomButtons.forEach(button => { button.disabled = !count; });
    empty.hidden = count > 0;
    if (!count) {
      const alternatives = terms.length && cards.filter(item => matchesProject(item, terms, 'all', '')).length;
      relax.hidden = !alternatives;
      emptyHelp.textContent = alternatives
        ? `在所有分类和技术中，有 ${alternatives} 个工程符合这些关键词。`
        : '可以少用一个关键词，或清除筛选后查看全部工程。';
    }
    atlas.dataset.filtered = String(filtered);
    atlas.toggleAttribute('data-single-result', count === 1);
    atlas.querySelectorAll<HTMLElement>('[data-atlas-group]').forEach(section => {
      const size = section.querySelectorAll('[data-project-card]:not([hidden])').length;
      section.hidden = size === 0;
      const label = section.querySelector('[data-atlas-group-count]');
      if (label) label.textContent = `${size} 个工程`;
    });
    window.dispatchEvent(new CustomEvent('portfolio:atlas-filter', { detail: { count, group } }));
    if (replaceUrl) {
      const next = archiveLocation(location.href, group, tag.value, search.value);
      if (next !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', next);
    }
  };

  const focusResult = (item?: HTMLElement) => {
    if (!item) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    item.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth', block: 'center' });
    item.querySelector<HTMLAnchorElement>('[data-atlas-project-link]')?.focus({ preventScroll: true });
    if (!reduced) {
      item.dataset.pulse = 'true';
      window.setTimeout(() => { delete item.dataset.pulse; }, 1800);
    }
  };
  const reset = (keepQuery: boolean) => {
    group = 'all';
    tag.value = '';
    if (!keepQuery) search.value = '';
    update();
    if (keepQuery) focusResult(visible[0]);
    else search.focus();
  };

  search.addEventListener('input', event => { if (!(event as InputEvent).isComposing) update(); });
  search.addEventListener('compositionstart', () => { composing = true; });
  search.addEventListener('compositionend', () => {
    update();
    // Some IMEs dispatch compositionend just before the Enter key that confirmed the text.
    requestAnimationFrame(() => { composing = false; });
  });
  search.addEventListener('keydown', event => {
    if (event.isComposing || composing) return;
    if (event.key === 'Escape' && search.value) {
      event.preventDefault();
      search.value = '';
      update();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (visible.length) focusResult(visible[0]);
      else if (!relax.hidden) relax.focus();
      else search.select();
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return;
    const target = event.target as HTMLElement | null;
    if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return;
    event.preventDefault();
    search.focus();
    search.select();
  });
  tag.addEventListener('change', () => update());
  buttons.forEach(button => button.addEventListener('click', () => {
    group = button.dataset.groupFilter ?? 'all';
    update();
  }));
  jump.addEventListener('click', () => focusResult(visible[0]));
  atlas.querySelector('[data-atlas-random]')?.addEventListener('click', () => {
    const pool = visible.length > 1 ? visible.filter(card => card.dataset.atlasItem !== lastRandomSlug) : visible;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    if (!chosen) return;
    lastRandomSlug = chosen.dataset.atlasItem ?? '';
    focusResult(chosen);
  });
  relax.addEventListener('click', () => reset(true));
  atlas.querySelectorAll('[data-reset-filters]').forEach(button => button.addEventListener('click', () => reset(false)));
  update(false);

  // A shared query opens at the matches. Let history restoration and explicit fragments win.
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (atlas.dataset.filtered === 'true' && !location.hash && navigation?.type === 'navigate') {
    requestAnimationFrame(() => {
      if (window.scrollY === 0) atlas.querySelector('#atlas-filters')?.scrollIntoView({ behavior: 'instant' });
    });
  }
}
