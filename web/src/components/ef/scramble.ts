// Readouts that settle on open: figures spin and lock in from the left.
// Adapted from the endfield-ui skill's assets/fx.js (wireReadouts / scramble).
const still =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

const running = new WeakMap<HTMLElement, number>();

const stand = (ch: string): string => {
  if (/\d/.test(ch)) return String(Math.floor(Math.random() * 10));
  if (/[A-Za-z]/.test(ch)) {
    return String.fromCharCode((ch < 'a' ? 65 : 97) + Math.floor(Math.random() * 26));
  }
  return ch;
};

const textNodes = (el: HTMLElement): Text[] => {
  const out: Text[] = [];
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) out.push(walk.currentNode as Text);
  return out;
};

function scramble(el: HTMLElement, ms = 600): void {
  if (still?.matches) return;
  const before = running.get(el);
  if (before !== undefined) cancelAnimationFrame(before);

  const nodes = textNodes(el).map((node) => ({ node, final: node.data }));
  const final = nodes.map((entry) => entry.final).join('');
  if (!/[0-9A-Za-z]/.test(final)) return;

  const started = performance.now();
  const step = (now: number) => {
    const done = Math.min(1, (now - started) / ms);
    let locked = Math.floor(done * final.length);
    for (const entry of nodes) {
      const keep = Math.max(0, Math.min(entry.final.length, locked));
      entry.node.data =
        entry.final.slice(0, keep) + [...entry.final.slice(keep)].map(stand).join('');
      locked -= entry.final.length;
    }
    if (done < 1) running.set(el, requestAnimationFrame(step));
    else for (const entry of nodes) entry.node.data = entry.final;
  };
  running.set(el, requestAnimationFrame(step));
}

/** Settle every `[data-fx-load]` under `root`, staggered, whole run under a second. */
export function settleReadouts(root: ParentNode = document): void {
  if (still?.matches) return;
  const load = [...root.querySelectorAll<HTMLElement>('[data-fx-load]')];
  const gap = load.length > 1 ? Math.min(40, 180 / (load.length - 1)) : 0;
  load.forEach((el, index) => {
    window.setTimeout(() => scramble(el), 120 + index * gap);
  });
}
