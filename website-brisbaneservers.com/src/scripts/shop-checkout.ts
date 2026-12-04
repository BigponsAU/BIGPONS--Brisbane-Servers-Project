import { resolveNavApiBaseUrl } from '../lib/client-api';
import { formatAud, formatAudIncGst } from '../lib/shop/money';

const STORAGE_KEY = 'bigponsShopQuote';

interface BasketLine {
  id: string;
  qty: number;
  addOnIds: string[];
}

function readBasket(): BasketLine[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { lines?: BasketLine[] };
    if (!parsed || !Array.isArray(parsed.lines)) return [];
    return parsed.lines.filter((line) => line && typeof line.id === 'string');
  } catch {
    return [];
  }
}

function announce(message: string): void {
  const region = document.getElementById('shop-checkout-status');
  if (region) region.textContent = message;
}

function selectedLines(form: HTMLFormElement): BasketLine[] {
  const addOnIds = [...form.querySelectorAll<HTMLInputElement>('input[name="addon"]:checked')].map((input) => input.value);
  return [...form.querySelectorAll<HTMLInputElement>('input[name="item"]:checked')].map((input) => {
    const qtyInput = form.querySelector<HTMLInputElement>(`input[data-shop-qty="${CSS.escape(input.value)}"]`);
    const qty = Number(qtyInput?.value ?? '1');
    return { id: input.value, qty: Number.isInteger(qty) ? qty : 1, addOnIds };
  });
}

function showError(message: string): void {
  const slot = document.getElementById('shop-checkout-address-error');
  if (slot) slot.textContent = message;
  announce(message);
}

async function postJson(path: string, body: unknown): Promise<{ response: Response; payload: Record<string, unknown> }> {
  const response = await fetch(`${resolveNavApiBaseUrl()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { response, payload };
}

function renderSummary(payload: Record<string, unknown>): void {
  const host = document.getElementById('shop-checkout-summary');
  if (!host) return;
  host.replaceChildren();
  const lines = Array.isArray(payload.lines) ? payload.lines : [];
  const list = document.createElement('ul');
  for (const line of lines) {
    if (!line || typeof line !== 'object') continue;
    const record = line as Record<string, unknown>;
    const item = document.createElement('li');
    const cents = typeof record.lineIncGstCents === 'number' ? record.lineIncGstCents : 0;
    item.textContent = `${String(record.name ?? '')} × ${String(record.qty ?? '')}: ${formatAudIncGst(cents)}`;
    list.append(item);
  }
  host.append(list);
  const total = document.createElement('p');
  total.className = 'text-content';
  const totalCents = typeof payload.totalIncGstCents === 'number' ? payload.totalIncGstCents : 0;
  const gstCents = typeof payload.gstCents === 'number' ? payload.gstCents : 0;
  total.textContent = `Total price ${formatAudIncGst(totalCents)}. Total price includes GST of ${formatAud(gstCents)}.`;
  host.append(total);
  if (typeof payload.depositCents === 'number') {
    const deposit = document.createElement('p');
    deposit.className = 'text-content';
    deposit.textContent = `Amount due now ${formatAudIncGst(payload.depositCents)}. ${String(payload.preOrderNotice ?? '')}`;
    host.append(deposit);
  }
  const card = document.getElementById('shop-checkout-card') as HTMLInputElement | null;
  if (card) card.disabled = payload.cardAllowed === false;
}

export function initShopCheckoutPage(): void {
  const form = document.getElementById('shop-checkout-form');
  if (!(form instanceof HTMLFormElement)) return;
  const basket = readBasket();
  for (const line of basket) {
    const input = form.querySelector<HTMLInputElement>(`input[name="item"][value="${CSS.escape(line.id)}"]`);
    if (input) input.checked = true;
  }

  const review = document.getElementById('shop-checkout-review');
  review?.addEventListener('click', async () => {
    showError('');
    const { response, payload } = await postJson('/shop/price-preview', { lines: selectedLines(form) });
    if (!response.ok) {
      showError(typeof payload.error === 'string' ? payload.error : 'Could not price that order.');
      return;
    }
    renderSummary(payload);
    announce('Total updated.');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showError('');
    const data = new FormData(form);
    const rail = String(data.get('paymentRail') ?? 'payid');
    const body = {
      name: String(data.get('name') ?? ''),
      email: String(data.get('email') ?? ''),
      phone: String(data.get('phone') ?? ''),
      address: {
        line1: String(data.get('line1') ?? ''),
        suburb: String(data.get('suburb') ?? ''),
        state: String(data.get('state') ?? ''),
        postcode: String(data.get('postcode') ?? ''),
      },
      paymentRail: rail,
      consent: data.get('consent') === 'yes',
      company: String(data.get('company') ?? ''),
      lines: selectedLines(form),
    };
    const created = await postJson('/shop/orders', body);
    if (!created.response.ok || created.payload.success !== true) {
      showError(typeof created.payload.error === 'string' ? created.payload.error : 'Could not create the order.');
      return;
    }
    if (typeof created.payload.ref !== 'string' || typeof created.payload.token !== 'string') {
      announce('Thanks. No payment has been taken.');
      return;
    }
    if (rail === 'payid') {
      window.location.assign(`/shop/order/${encodeURIComponent(created.payload.ref)}?t=${encodeURIComponent(created.payload.token)}`);
      return;
    }
    const session = await postJson('/shop/checkout-session', {
      ref: created.payload.ref,
      token: created.payload.token,
    });
    if (session.response.ok && typeof session.payload.url === 'string') {
      window.location.assign(session.payload.url);
      return;
    }
    showError(typeof session.payload.error === 'string' ? session.payload.error : 'Card checkout could not be started.');
  });
}
