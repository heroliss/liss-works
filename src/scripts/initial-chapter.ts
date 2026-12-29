// The static galleries above a deep link collapse into tabs when their modules
// load. Reapply the initial fragment once, without stealing a reader's scroll.
export function alignInitialChapter(
  mounted: Promise<unknown>, signal: AbortSignal, page: Window = window,
) {
  const { document, location } = page;
  if (!location.hash || signal.aborted) return;
  const navigation = page.performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (navigation && navigation.type !== 'navigate') return;
  const hash = location.hash;
  const chapter = document.getElementById(hash.slice(1));
  if (!chapter?.matches('.home-chapter')) return;

  const pending = new AbortController();
  const cancel = () => pending.abort();
  signal.addEventListener('abort', cancel, { once: true, signal: pending.signal });
  for (const event of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'hashchange', 'popstate']) {
    page.addEventListener(event, cancel, { once: true, passive: true, signal: pending.signal });
  }
  void mounted.then(() => {
    if (pending.signal.aborted) return;
    page.requestAnimationFrame(() => {
      if (pending.signal.aborted) return;
      cancel();
      if (!chapter.isConnected || location.hash !== hash) return;
      const { top } = chapter.getBoundingClientRect();
      if (top < 0 || top > page.innerHeight / 2) {
        chapter.scrollIntoView({ behavior: 'instant', block: 'start' });
      }
    });
  }, cancel);
}
