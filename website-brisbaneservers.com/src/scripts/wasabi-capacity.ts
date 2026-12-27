import { wasabiQuoteIntent, wasabiTierById } from '../data/shop/wasabi-capacity';
import { closeWasabiDash } from './wasabi-dash';

function applyTier(root: HTMLElement, button: HTMLButtonElement): void {
  const tierId = button.dataset.wasabiTier ?? '';
  for (const pill of root.querySelectorAll<HTMLButtonElement>('[data-wasabi-tier]')) {
    const active = pill === button;
    pill.classList.toggle('is-active', active);
    pill.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  const fit = root.querySelector<HTMLElement>('[data-wasabi-fit]');
  if (fit) fit.textContent = button.dataset.fit ?? '';
  const cta = root.querySelector<HTMLAnchorElement>('[data-wasabi-cta]');
  if (cta) {
    cta.textContent = button.dataset.cta ?? cta.textContent;
    if (button.dataset.href) cta.href = button.dataset.href;
  }
  root.dataset.selectedTier = tierId;
  closeWasabiDash(root);
}

function bootPicker(root: HTMLElement): void {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-wasabi-tier]')];
  for (const button of buttons) {
    button.addEventListener('click', () => applyTier(root, button));
  }
}

function showQuoteIntent(): void {
  const host = document.querySelector<HTMLElement>('[data-wasabi-quote-intent]');
  if (!host) return;
  const params = new URLSearchParams(window.location.search);
  if (params.get('add') !== 'wasabi-cloud-vault-1tb' || !params.get('capacity')) {
    host.hidden = true;
    return;
  }
  const tier = wasabiTierById(params.get('capacity'));
  host.hidden = false;
  host.textContent = wasabiQuoteIntent(tier.id, params.get('bundle'));
}

export function initWasabiCapacity(): void {
  const start = () => {
    for (const root of document.querySelectorAll<HTMLElement>('[data-wasabi-capacity]')) {
      bootPicker(root);
    }
    showQuoteIntent();
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
}
