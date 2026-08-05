const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function trapFocus(container: HTMLElement, event: KeyboardEvent) {
  if (event.key !== 'Tab') return;

  const nodes = Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE),
  ).filter(
    (node) =>
      !node.hidden &&
      node.getAttribute('aria-hidden') !== 'true' &&
      node.getClientRects().length > 0,
  );
  const first = nodes.at(0);
  const last = nodes.at(-1);
  if (!first || !last) return;

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}
