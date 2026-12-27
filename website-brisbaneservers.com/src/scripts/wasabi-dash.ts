function closeDrawer(card: HTMLElement): void {
  const drawer = card.querySelector<HTMLElement>('[data-wasabi-drawer]');
  if (drawer) {
    drawer.classList.remove('is-open');
    const finish = () => {
      if (!drawer.classList.contains('is-open')) drawer.hidden = true;
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
    else window.setTimeout(finish, 280);
  }
  for (const button of card.querySelectorAll<HTMLButtonElement>('[data-wasabi-info]')) {
    button.setAttribute('aria-expanded', 'false');
    button.classList.remove('is-open');
  }
}

function openDrawer(card: HTMLElement, topic: string): void {
  const drawer = card.querySelector<HTMLElement>('[data-wasabi-drawer]');
  const panel = card.querySelector<HTMLElement>(`[data-wasabi-panel="${topic}"]`);
  if (!drawer || !panel) return;
  drawer.hidden = false;
  for (const item of card.querySelectorAll<HTMLElement>('[data-wasabi-panel]')) {
    item.hidden = item !== panel;
  }
  for (const button of card.querySelectorAll<HTMLButtonElement>('[data-wasabi-info]')) {
    const open = button.dataset.wasabiInfo === topic;
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    button.classList.toggle('is-open', open);
  }
  requestAnimationFrame(() => drawer.classList.add('is-open'));
}

function bindCard(card: HTMLElement): void {
  if (card.dataset.bound === '1') return;
  card.dataset.bound = '1';
  for (const button of card.querySelectorAll<HTMLButtonElement>('[data-wasabi-info]')) {
    button.addEventListener('click', () => {
      const topic = button.dataset.wasabiInfo ?? '';
      if (button.getAttribute('aria-expanded') === 'true') {
        closeDrawer(card);
        return;
      }
      openDrawer(card, topic);
    });
  }
  for (const button of card.querySelectorAll<HTMLButtonElement>('[data-wasabi-dismiss]')) {
    button.addEventListener('click', () => closeDrawer(card));
  }
  card.addEventListener('wasabi-tier-select', () => closeDrawer(card));
}

export function closeWasabiDash(from: HTMLElement): void {
  const card = from.closest<HTMLElement>('[data-wasabi-dash]');
  if (card) closeDrawer(card);
}

export function initWasabiDash(): void {
  const start = () => {
    for (const card of document.querySelectorAll<HTMLElement>('[data-wasabi-dash]')) {
      bindCard(card);
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
}
