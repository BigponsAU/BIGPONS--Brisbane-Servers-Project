/**
 * Quote basket for shop pages. Stores item ids, quantities, and add-on ids only.
 */
import { resolveNavApiBaseUrl } from '../lib/client-api';

const STORAGE_KEY = 'bigponsShopQuote';

interface BasketLine {
  id: string;
  qty: number;
  addOnIds: string[];
}

interface BasketState {
  lines: BasketLine[];
}

function emptyState(): BasketState {
  return { lines: [] };
}

function readState(): BasketState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as BasketState;
    if (!parsed || !Array.isArray(parsed.lines)) return emptyState();
    return {
      lines: parsed.lines
        .filter((line) => line && typeof line.id === 'string')
        .map((line) => ({
          id: line.id,
          qty: Number.isInteger(line.qty) ? line.qty : 1,
          addOnIds: Array.isArray(line.addOnIds) ? line.addOnIds.filter((id) => typeof id === 'string') : [],
        })),
    };
  } catch {
    return emptyState();
  }
}

function writeState(state: BasketState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ lines: state.lines }));
  } catch {
    /* private mode and blocked storage still leave the form usable */
  }
}

function itemInputs(form: HTMLFormElement): HTMLInputElement[] {
  return [...form.querySelectorAll<HTMLInputElement>('input[name="item"]')];
}

function addOnInputs(form: HTMLFormElement): HTMLInputElement[] {
  return [...form.querySelectorAll<HTMLInputElement>('input[name="addon"]')];
}

function qtyInput(form: HTMLFormElement, id: string): HTMLInputElement | null {
  return form.querySelector<HTMLInputElement>(`input[data-shop-qty="${CSS.escape(id)}"]`);
}

function announce(message: string): void {
  const region = document.getElementById('shop-basket-status');
  if (region) region.textContent = message;
}

function renderList(form: HTMLFormElement): void {
  const host = document.getElementById('shop-basket-list');
  if (!host) return;
  host.replaceChildren();
  const selected = itemInputs(form).filter((input) => input.checked);
  if (selected.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'text-content';
    empty.textContent = 'No items selected yet.';
    host.append(empty);
    return;
  }
  const list = document.createElement('ul');
  list.setAttribute('aria-label', 'Items on this quote');
  for (const input of selected) {
    const line = document.createElement('li');
    const name = input.dataset.shopItem || input.value;
    const qty = qtyInput(form, input.value);
    line.textContent = `${name}, quantity ${qty?.value || '1'}. `;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn btn-secondary';
    remove.textContent = `Remove ${name}`;
    remove.addEventListener('click', () => {
      input.checked = false;
      persist(form);
      announce(`${name} removed from your quote.`);
    });
    line.append(remove);
    list.append(line);
  }
  host.append(list);
}

function persist(form: HTMLFormElement): void {
  const addOnIds = addOnInputs(form)
    .filter((input) => input.checked)
    .map((input) => input.value);
  const lines: BasketLine[] = itemInputs(form)
    .filter((input) => input.checked)
    .map((input) => {
      const qty = Number(qtyInput(form, input.value)?.value || '1');
      return {
        id: input.value,
        qty: Number.isInteger(qty) && qty > 0 ? qty : 1,
        addOnIds,
      };
    });
  writeState({ lines });
  renderList(form);
}

function applyState(form: HTMLFormElement, state: BasketState): void {
  const byId = new Map(state.lines.map((line) => [line.id, line]));
  for (const input of itemInputs(form)) {
    const line = byId.get(input.value);
    input.checked = Boolean(line);
    const qty = qtyInput(form, input.value);
    if (qty && line) qty.value = String(line.qty);
  }
  const addOnIds = new Set(state.lines.flatMap((line) => line.addOnIds));
  for (const input of addOnInputs(form)) {
    input.checked = addOnIds.has(input.value);
  }
  renderList(form);
}

function mergeQuery(state: BasketState): { state: BasketState; addedName: string | null } {
  const params = new URLSearchParams(window.location.search);
  const add = params.get('add');
  const addon = params.get('addon');
  if (!add && !addon) return { state, addedName: null };
  const lines = state.lines.map((line) => ({ ...line, addOnIds: [...line.addOnIds] }));
  let addedName: string | null = null;
  if (add) {
    const existing = lines.find((line) => line.id === add);
    if (existing) {
      if (addon && !existing.addOnIds.includes(addon)) existing.addOnIds.push(addon);
    } else {
      lines.push({ id: add, qty: 1, addOnIds: addon ? [addon] : [] });
    }
    addedName = add;
  } else if (addon) {
    const host = lines[0];
    if (host && !host.addOnIds.includes(addon)) host.addOnIds.push(addon);
  }
  return { state: { lines }, addedName };
}

function showMessage(form: HTMLFormElement, message: string, type: 'success' | 'error'): void {
  form.querySelector('.form-message')?.remove();
  const node = document.createElement('div');
  node.className = `form-message form-message-${type}`;
  node.textContent = message;
  node.setAttribute('role', 'alert');
  node.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
  form.append(node);
}

function setFieldError(id: string, message: string): void {
  const error = document.getElementById(id);
  const inputId = id.replace(/-error$/, '');
  const input = document.getElementById(inputId);
  if (error) error.textContent = message;
  if (input) input.setAttribute('aria-invalid', message ? 'true' : 'false');
}

function clearErrors(): void {
  for (const id of [
    'shop-quote-name-error',
    'shop-quote-email-error',
    'shop-quote-phone-error',
    'shop-quote-suburb-error',
    'shop-quote-postcode-error',
    'shop-quote-consent-error',
  ]) {
    setFieldError(id, '');
  }
}

async function submitQuote(form: HTMLFormElement): Promise<void> {
  clearErrors();
  const data = new FormData(form);
  const items = itemInputs(form)
    .filter((input) => input.checked)
    .map((input) => ({
      id: input.value,
      qty: Number(qtyInput(form, input.value)?.value || '1'),
      addOnIds: addOnInputs(form)
        .filter((addOn) => addOn.checked)
        .map((addOn) => addOn.value),
    }));

  if (items.length === 0) {
    showMessage(form, 'Please choose at least one item.', 'error');
    itemInputs(form)[0]?.focus();
    return;
  }

  const email = String(data.get('email') ?? '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setFieldError('shop-quote-email-error', 'Please provide a valid email address.');
    document.getElementById('shop-quote-email')?.focus();
    return;
  }

  const payload = {
    name: String(data.get('name') ?? ''),
    email,
    phone: String(data.get('phone') ?? ''),
    suburb: String(data.get('suburb') ?? ''),
    postcode: String(data.get('postcode') ?? ''),
    notes: String(data.get('notes') ?? ''),
    consent: data.get('consent') === 'yes',
    items,
    sourcePath: window.location.pathname,
    company: String(data.get('company') ?? ''),
  };

  const button = form.querySelector('button[type="submit"]');
  const label = button?.querySelector('span');
  if (button instanceof HTMLButtonElement) button.disabled = true;
  if (label) label.textContent = 'Sending…';

  try {
    const apiBase = resolveNavApiBaseUrl();
    const response = await fetch(`${apiBase}/shop/quote-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = (await response.json().catch(() => ({}))) as { success?: boolean; error?: string; message?: string };
    if (response.ok && body.success) {
      writeState(emptyState());
      applyState(form, emptyState());
      showMessage(
        form,
        body.message || 'Thanks. Your quote request was sent. No payment has been taken.',
        'success',
      );
      announce('Quote request sent. No payment has been taken.');
      if (label) label.textContent = 'Quote request sent';
      return;
    }
    showMessage(form, body.error || 'Could not send your quote request. Email connect@brisbaneservers.com.', 'error');
  } catch {
    showMessage(form, 'Could not send your quote request. Email connect@brisbaneservers.com.', 'error');
  }

  if (button instanceof HTMLButtonElement) button.disabled = false;
  if (label) label.textContent = 'Request a quote';
}

function boot(): void {
  const form = document.getElementById('shop-quote-form');
  if (!(form instanceof HTMLFormElement)) return;

  const merged = mergeQuery(readState());
  applyState(form, merged.state);
  writeState(merged.state);
  if (merged.addedName) {
    const input = itemInputs(form).find((item) => item.value === merged.addedName);
    const name = input?.dataset.shopItem || merged.addedName;
    if (input?.checked) announce(`${name} added to your quote.`);
  }

  const onEdit = () => persist(form);
  for (const input of [...itemInputs(form), ...addOnInputs(form)]) {
    input.addEventListener('change', () => {
      const name = input.dataset.shopItem || input.dataset.shopAddon || input.value;
      persist(form);
      if (input.checked) announce(`${name} added to your quote.`);
      else announce(`${name} removed from your quote.`);
    });
  }
  for (const input of itemInputs(form)) {
    qtyInput(form, input.value)?.addEventListener('change', onEdit);
  }

  form.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      void submitQuote(form);
    },
    true,
  );
}

export function initShopQuotePage(): void {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}
