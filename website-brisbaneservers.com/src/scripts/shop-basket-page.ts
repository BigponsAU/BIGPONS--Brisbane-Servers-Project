/**
 * Preview basket and checkout. No network, no card charge, no email.
 */
import { formatAud, formatAudIncGst } from '../lib/shop/money';
import { previewTotalForLines, PREVIEW_PRICE_NOTE } from '../lib/shop/preview-total';

const STORAGE_KEY = 'bigponsShopQuote';

interface BasketLine {
  id: string;
  qty: number;
  addOnIds: string[];
}

interface CatalogueItem {
  id: string;
  name: string;
  kind: 'product' | 'bundle';
  hardware: boolean;
  buyable: boolean;
  placeholder: boolean;
}

interface Catalogue {
  items: CatalogueItem[];
}

function readCatalogue(): Catalogue {
  const node = document.getElementById('shop-consumer-catalogue');
  if (!node?.textContent) return { items: [] };
  try {
    const parsed = JSON.parse(node.textContent) as Catalogue;
    if (!parsed || !Array.isArray(parsed.items)) return { items: [] };
    return parsed;
  } catch {
    return { items: [] };
  }
}

function readLines(): BasketLine[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { lines?: BasketLine[] };
    if (!parsed || !Array.isArray(parsed.lines)) return [];
    return parsed.lines
      .filter((line) => line && typeof line.id === 'string')
      .map((line) => ({
        id: line.id,
        qty: clampQty(line.qty),
        addOnIds: Array.isArray(line.addOnIds) ? line.addOnIds.filter((id) => typeof id === 'string') : [],
      }));
  } catch {
    return [];
  }
}

function writeLines(lines: BasketLine[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ lines }));
  } catch {
    /* private mode still shows the current page */
  }
}

function clampQty(value: unknown): number {
  const qty = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(qty) || qty < 1) return 1;
  if (qty > 99) return 99;
  return qty;
}

function itemById(catalogue: Catalogue, id: string): CatalogueItem | undefined {
  return catalogue.items.find((item) => item.id === id);
}

function announce(message: string): void {
  const region = document.getElementById('shop-consumer-status');
  if (region) region.textContent = message;
}

function lineBlocked(item: CatalogueItem | undefined): boolean {
  return !item || !item.buyable;
}

function renderLines(catalogue: Catalogue, lines: BasketLine[]): void {
  const host = document.getElementById('shop-consumer-lines');
  if (!host) return;
  host.replaceChildren();
  const empty = document.getElementById('shop-consumer-empty');
  const totals = document.getElementById('shop-consumer-totals');
  const checkout = document.getElementById('shop-consumer-checkout');
  if (lines.length === 0) {
    if (empty) empty.hidden = false;
    if (totals) totals.hidden = true;
    if (checkout instanceof HTMLAnchorElement) {
      checkout.setAttribute('aria-disabled', 'true');
      checkout.tabIndex = -1;
    }
    return;
  }
  if (empty) empty.hidden = true;
  if (totals) totals.hidden = false;

  const list = document.createElement('ul');
  list.className = 'shop-consumer-lines';
  list.setAttribute('aria-label', 'Items in your basket');
  let blocked = false;
  const pricedInputs: { id: string; name: string; qty: number }[] = [];

  for (const line of lines) {
    const item = itemById(catalogue, line.id);
    const blockedLine = lineBlocked(item);
    if (blockedLine) blocked = true;
    const name = item?.name || 'Quoted item';
    if (!blockedLine) pricedInputs.push({ id: line.id, name, qty: line.qty });

    const row = document.createElement('li');
    row.className = 'shop-consumer-line';

    const title = document.createElement('p');
    title.className = 'text-content';
    title.textContent = blockedLine
      ? `${name}. Delivery for this item is quoted, so it stays on a quote.`
      : `${name}. ${PREVIEW_PRICE_NOTE}`;
    row.append(title);

    if (!blockedLine) {
      const group = document.createElement('div');
      group.className = 'form-group';
      const label = document.createElement('label');
      const inputId = `shop-consumer-qty-${line.id}`;
      label.htmlFor = inputId;
      label.textContent = `Quantity for ${name}`;
      const input = document.createElement('input');
      input.id = inputId;
      input.type = 'number';
      input.min = '1';
      input.max = '99';
      input.inputMode = 'numeric';
      input.value = String(line.qty);
      input.addEventListener('change', () => {
        const next = readLines().map((entry) =>
          entry.id === line.id ? { ...entry, qty: clampQty(input.value) } : entry,
        );
        writeLines(next);
        renderLines(catalogue, next);
        announce(`Quantity for ${name} updated.`);
      });
      group.append(label, input);
      row.append(group);
    }

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn btn-secondary';
    remove.textContent = `Remove ${name}`;
    remove.addEventListener('click', () => {
      const next = readLines().filter((entry) => entry.id !== line.id);
      writeLines(next);
      renderLines(catalogue, next);
      announce(`${name} removed from your basket.`);
    });
    row.append(remove);
    list.append(row);
  }
  host.append(list);

  const total = previewTotalForLines(pricedInputs);
  if (totals) totals.hidden = pricedInputs.length === 0;
  const goods = document.getElementById('shop-consumer-goods');
  const delivery = document.getElementById('shop-consumer-delivery');
  const gst = document.getElementById('shop-consumer-gst');
  const grand = document.getElementById('shop-consumer-total');
  const note = document.getElementById('shop-consumer-note');
  if (goods) goods.textContent = formatAudIncGst(total.goodsIncGstCents);
  if (delivery) delivery.textContent = formatAudIncGst(total.deliveryIncGstCents);
  if (gst) gst.textContent = formatAud(total.gstCents);
  if (grand) grand.textContent = formatAudIncGst(total.totalIncGstCents);
  if (note) note.textContent = total.note;

  if (checkout instanceof HTMLAnchorElement) {
    const closed = blocked || pricedInputs.length === 0;
    checkout.setAttribute('aria-disabled', closed ? 'true' : 'false');
    checkout.tabIndex = closed ? -1 : 0;
  }
}

function consumeAdd(catalogue: Catalogue): void {
  const params = new URLSearchParams(window.location.search);
  const add = params.get('add');
  if (!add) return;
  const item = itemById(catalogue, add);
  if (!item || !item.buyable) {
    announce('Delivery for that item is quoted, so it was not added.');
  } else {
    const lines = readLines();
    const existing = lines.find((line) => line.id === add);
    if (existing) existing.qty = clampQty(existing.qty + 1);
    else lines.push({ id: add, qty: 1, addOnIds: [] });
    writeLines(lines);
    announce(`${item.name} added to your basket.`);
  }
  params.delete('add');
  const next = params.toString();
  const path = `${window.location.pathname}${next ? `?${next}` : ''}${window.location.hash}`;
  window.history.replaceState({}, '', path);
}

function basketHasHardware(catalogue: Catalogue, lines: BasketLine[]): boolean {
  return lines.some((line) => itemById(catalogue, line.id)?.hardware === true);
}

function fixedLines(catalogue: Catalogue, lines: BasketLine[]): BasketLine[] {
  return lines.filter((line) => itemById(catalogue, line.id)?.buyable === true);
}

function railDetail(hardware: boolean, rail: string): string {
  if (rail === 'stripe_card' && hardware) {
    return 'The live shop does not take a card for hardware. Hardware is paid by PayID. This preview does not contact Stripe and does not charge a card.';
  }
  if (rail === 'stripe_card') {
    return "The live shop takes a card on Stripe's secure page for software and licences. This preview does not contact Stripe and does not charge a card.";
  }
  if (hardware) {
    return 'The live shop takes hardware by PayID. This preview does not show a PayID and does not ask for a transfer.';
  }
  return 'Software and licences are paid by card in the live shop. This preview does not show a PayID.';
}

function syncRail(catalogue: Catalogue): void {
  const lines = readLines();
  const hardware = basketHasHardware(catalogue, lines);
  const card = document.getElementById('shop-consumer-card');
  const payid = document.getElementById('shop-consumer-payid');
  const detail = document.getElementById('shop-consumer-rail-detail');
  const root = document.getElementById('shop-consumer');
  const touched = root?.dataset.railTouched === 'yes';
  if (!touched) {
    if (card instanceof HTMLInputElement) card.checked = !hardware;
    if (payid instanceof HTMLInputElement) payid.checked = hardware;
  }
  const selected = payid instanceof HTMLInputElement && payid.checked ? 'payid' : 'stripe_card';
  if (detail) detail.textContent = railDetail(hardware, selected);
}

function setFieldError(id: string, message: string): void {
  const error = document.getElementById(id);
  const input = document.getElementById(id.replace(/-error$/, ''));
  if (error) error.textContent = message;
  if (input) input.setAttribute('aria-invalid', message ? 'true' : 'false');
}

function clearErrors(): void {
  for (const id of [
    'shop-consumer-name-error',
    'shop-consumer-email-error',
    'shop-consumer-phone-error',
    'shop-consumer-address-error',
    'shop-consumer-consent-error',
  ]) {
    setFieldError(id, '');
  }
}

function renderSummary(catalogue: Catalogue): void {
  const host = document.getElementById('shop-consumer-summary');
  if (!host) return;
  host.replaceChildren();
  const lines = fixedLines(catalogue, readLines());
  if (lines.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'text-content';
    empty.textContent = 'Your basket is empty.';
    host.append(empty);
    return;
  }
  const named = lines.map((line) => ({
    id: line.id,
    name: itemById(catalogue, line.id)?.name || 'Quoted item',
    qty: line.qty,
  }));
  const total = previewTotalForLines(named);
  const list = document.createElement('ul');
  for (const line of total.lines) {
    const item = document.createElement('li');
    item.textContent = `${line.name}, quantity ${line.qty}: ${formatAudIncGst(line.lineIncGstCents)}. ${PREVIEW_PRICE_NOTE}`;
    list.append(item);
  }
  host.append(list);
  const goods = document.createElement('p');
  goods.className = 'text-content';
  goods.textContent = `Items ${formatAudIncGst(total.goodsIncGstCents)}. Delivery ${formatAudIncGst(total.deliveryIncGstCents)}.`;
  const gst = document.createElement('p');
  gst.className = 'text-content';
  gst.textContent = `GST in the total ${formatAud(total.gstCents)}. Total ${formatAudIncGst(total.totalIncGstCents)}. ${total.note}`;
  host.append(goods, gst);
}

function showResult(message: string): void {
  const form = document.getElementById('shop-consumer-form');
  const result = document.getElementById('shop-consumer-result');
  const body = document.getElementById('shop-consumer-result-body');
  if (form) form.hidden = true;
  if (result) result.hidden = false;
  if (body) body.textContent = message;
  announce(message);
  result?.focus();
}

function previewReference(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');
  return `PV-${hex}`;
}

function bootBasket(): void {
  const catalogue = readCatalogue();
  consumeAdd(catalogue);
  renderLines(catalogue, readLines());
}

function bootCheckout(): void {
  const catalogue = readCatalogue();
  const form = document.getElementById('shop-consumer-form');
  if (!(form instanceof HTMLFormElement)) return;
  renderSummary(catalogue);
  syncRail(catalogue);
  for (const id of ['shop-consumer-card', 'shop-consumer-payid']) {
    document.getElementById(id)?.addEventListener('change', () => {
      const root = document.getElementById('shop-consumer');
      if (root) root.dataset.railTouched = 'yes';
      syncRail(catalogue);
    });
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearErrors();
    const lines = readLines();
    const fixed = fixedLines(catalogue, lines);
    if (lines.length === 0 || fixed.length === 0 || fixed.length !== lines.length) {
      showResult('This basket is not ready. Remove quoted items, or add a fixed-price example, then return here. No payment was taken.');
      return;
    }
    const data = new FormData(form);
    if (String(data.get('company') ?? '').trim()) {
      showResult('Thanks. No payment was taken.');
      return;
    }
    const name = String(data.get('name') ?? '').trim();
    const email = String(data.get('email') ?? '').trim();
    const phone = String(data.get('phone') ?? '').trim();
    const line1 = String(data.get('line1') ?? '').trim();
    const suburb = String(data.get('suburb') ?? '').trim();
    const state = String(data.get('state') ?? '').trim().toUpperCase();
    const postcode = String(data.get('postcode') ?? '').trim();
    const states = new Set(['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA']);
    let invalid = false;
    if (name.length < 2) {
      setFieldError('shop-consumer-name-error', 'Please enter your name.');
      invalid = true;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError('shop-consumer-email-error', 'Please provide a valid email address.');
      invalid = true;
    }
    if (!/^[0-9+().\s-]{6,40}$/.test(phone)) {
      setFieldError('shop-consumer-phone-error', 'Please check the phone number.');
      invalid = true;
    }
    if (line1.length < 3 || suburb.length < 2 || !states.has(state) || !/^[0-9]{4}$/.test(postcode)) {
      setFieldError('shop-consumer-address-error', 'Please enter an Australian delivery address.');
      invalid = true;
    }
    if (data.get('consent') !== 'yes') {
      setFieldError('shop-consumer-consent-error', 'Please confirm you have read the shop terms.');
      invalid = true;
    }
    if (invalid) {
      announce('Please check the form.');
      return;
    }

    const rail = String(data.get('paymentRail') ?? 'stripe_card');
    const hardware = basketHasHardware(catalogue, fixed);
    const named = fixed.map((line) => ({
      id: line.id,
      name: itemById(catalogue, line.id)?.name || 'Quoted item',
      qty: line.qty,
    }));
    const total = previewTotalForLines(named);
    const liveRefusal =
      rail === 'stripe_card' && hardware
        ? ' The live shop would refuse a card for this hardware basket and would ask for PayID instead.'
        : rail === 'payid' && !hardware
          ? ' The live shop would take this basket by card, not PayID.'
          : '';
    const ref = previewReference();
    showResult(
      `Preview ${ref}. Total ${formatAudIncGst(total.totalIncGstCents)}. ${total.note} No payment was taken. No email was sent. Nothing was ordered from the supplier.${liveRefusal} BIGPONS orders from the supplier only after your payment has cleared. A card confirmation on its own is not cleared funds. This preview did not clear a payment.`,
    );
  });
}

export function initShopConsumerPage(): void {
  const root = document.getElementById('shop-consumer');
  if (!root) return;
  if (root.dataset.shopConsumer === 'basket') bootBasket();
  if (root.dataset.shopConsumer === 'checkout') bootCheckout();
}
