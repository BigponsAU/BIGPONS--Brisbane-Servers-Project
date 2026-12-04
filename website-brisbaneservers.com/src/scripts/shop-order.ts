import { resolveNavApiBaseUrl } from '../lib/client-api';
import { formatAud, formatAudIncGst } from '../lib/shop/money';

function orderRef(): string {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('ref');
  if (fromQuery) return fromQuery;
  const parts = window.location.pathname.split('/').filter(Boolean);
  const index = parts.lastIndexOf('order');
  const next = index >= 0 ? parts[index + 1] : '';
  if (!next || next === 'index.html') return '';
  return decodeURIComponent(next);
}

function paragraph(text: string): HTMLParagraphElement {
  const node = document.createElement('p');
  node.className = 'text-content';
  node.textContent = text;
  return node;
}

export function renderCustomerOrder(host: HTMLElement, order: Record<string, unknown>): void {
  host.replaceChildren();
  host.append(paragraph(`Order reference ${String(order.ref ?? '')}`));
  const list = document.createElement('ul');
  const lines = Array.isArray(order.lines) ? order.lines : [];
  for (const line of lines) {
    if (!line || typeof line !== 'object') continue;
    const record = line as Record<string, unknown>;
    const item = document.createElement('li');
    const cents = typeof record.lineIncGstCents === 'number' ? record.lineIncGstCents : 0;
    item.textContent = `${String(record.name ?? '')} × ${String(record.qty ?? '')}: ${formatAudIncGst(cents)}`;
    list.append(item);
  }
  host.append(list);
  const total = typeof order.totalIncGstCents === 'number' ? order.totalIncGstCents : 0;
  const gst = typeof order.gstCents === 'number' ? order.gstCents : 0;
  host.append(paragraph(`Total price ${formatAudIncGst(total)}. Total price includes GST of ${formatAud(gst)}.`));
  host.append(paragraph(String(order.nextStep ?? '')));
  host.append(paragraph(String(order.availabilityText ?? '')));
  if (order.preOrderNotice) host.append(paragraph(String(order.preOrderNotice)));
  if (order.payid && typeof order.payid === 'object') {
    const payid = order.payid as Record<string, unknown>;
    if (payid.payid) {
      host.append(paragraph(`PayID ${String(payid.payid)}`));
      if (payid.displayName) host.append(paragraph(`PayID name ${String(payid.displayName)}`));
    } else {
      host.append(paragraph('PayID details are not configured. We will email them.'));
    }
    const due = typeof payid.amountDueCents === 'number' ? payid.amountDueCents : 0;
    host.append(paragraph(`Amount ${formatAudIncGst(due)}`));
    host.append(paragraph(`Payment reference ${String(payid.reference ?? order.ref ?? '')}`));
    if (payid.bsb && payid.account) {
      host.append(paragraph(`BSB ${String(payid.bsb)}. Account ${String(payid.account)}.`));
    }
  }
  if (Array.isArray(order.timeline)) {
    const timeline = document.createElement('ol');
    for (const step of order.timeline) {
      if (!step || typeof step !== 'object') continue;
      const record = step as Record<string, unknown>;
      const when = record.at ? ` ${String(record.at)}` : '';
      itemLabel(timeline, `${record.reached ? 'Done' : 'Not yet'}: ${String(record.label ?? '')}${when}`);
    }
    host.append(timeline);
  }
  if (order.tracking && typeof order.tracking === 'object') {
    const tracking = order.tracking as Record<string, unknown>;
    host.append(paragraph(`Carrier ${String(tracking.carrier ?? '')}. Tracking number ${String(tracking.number ?? '')}.`));
  }
  if (order.deliveryEstimate) host.append(paragraph(String(order.deliveryEstimate)));
  if (order.delayMessage) host.append(paragraph(String(order.delayMessage)));
  host.append(paragraph(String(order.contactLine ?? '')));
  host.append(paragraph('This is not a tax invoice.'));
}

function itemLabel(list: HTMLOListElement, text: string): void {
  const item = document.createElement('li');
  item.textContent = text;
  list.append(item);
}

export function initShopReturnForm(readIdentity: () => { ref: string; token: string; email: string }): void {
  const form = document.getElementById('shop-return-form');
  if (!(form instanceof HTMLFormElement)) return;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const status = document.getElementById('shop-return-status');
    if (!status) return;
    const identity = readIdentity();
    const data = new FormData(form);
    status.textContent = 'Sending the request.';
    try {
      const response = await fetch(`${resolveNavApiBaseUrl()}/shop/returns`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          ref: identity.ref,
          token: identity.token,
          email: identity.email,
          reason: String(data.get('reason') ?? ''),
          description: String(data.get('description') ?? ''),
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
      status.textContent = response.ok
        ? (payload.message || 'We have your request.')
        : (payload.error || 'We could not send that request.');
    } catch {
      status.textContent = 'We could not send that request.';
    }
  });
}

export function initShopOrderPage(): void {
  initShopReturnForm(() => ({
    ref: orderRef(),
    token: new URLSearchParams(window.location.search).get('t') ?? '',
    email: '',
  }));
  const status = document.getElementById('shop-order-status');
  const host = document.getElementById('shop-order-body');
  if (!status || !host) return;
  const ref = orderRef();
  const token = new URLSearchParams(window.location.search).get('t') ?? '';
  if (!ref || !token) {
    status.textContent = 'Open the private link from your order email.';
    return;
  }
  const url = `${resolveNavApiBaseUrl()}/shop/orders/${encodeURIComponent(ref)}?t=${encodeURIComponent(token)}`;
  fetch(url, { headers: { accept: 'application/json' } })
    .then(async (response) => {
      const payload = (await response.json().catch(() => ({}))) as { order?: Record<string, unknown>; error?: string };
      if (!response.ok || !payload.order) {
        status.textContent = payload.error || 'We could not find that order.';
        return;
      }
      const order = payload.order;
      status.textContent = String(order.paymentStatus ?? '');
      renderCustomerOrder(host, order);
    })
    .catch(() => {
      status.textContent = 'We could not load that order.';
    });
}
