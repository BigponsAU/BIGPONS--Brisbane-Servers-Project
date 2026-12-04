import { resolveNavApiBaseUrl } from '../lib/client-api';

function token(): string {
  const input = document.getElementById('shop-admin-token');
  return input instanceof HTMLInputElement ? input.value.trim() : '';
}

function status(message: string): void {
  const node = document.getElementById('shop-admin-status');
  if (node) node.textContent = message;
}

function currentRef(): string {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('ref');
  if (fromQuery) return fromQuery;
  const parts = window.location.pathname.split('/').filter(Boolean);
  const index = parts.lastIndexOf('admin');
  const next = index >= 0 ? parts[index + 1] : '';
  if (!next || next === 'index.html') return '';
  return decodeURIComponent(next);
}

async function api(path: string, method = 'GET', body?: unknown): Promise<{ response: Response; payload: Record<string, unknown>; text: string }> {
  const response = await fetch(`${resolveNavApiBaseUrl()}${path}`, {
    method,
    headers: {
      accept: method === 'GET' && path.includes('export') ? 'text/csv' : 'application/json',
      ...(body ? { 'content-type': 'application/json' } : {}),
      authorization: `Bearer ${token()}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let payload: Record<string, unknown> = {};
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      payload = JSON.parse(text) as Record<string, unknown>;
    } catch {
      payload = {};
    }
  }
  return { response, payload, text };
}

function renderList(orders: unknown[]): void {
  const host = document.getElementById('shop-admin-list');
  if (!host) return;
  host.replaceChildren();
  const list = document.createElement('ul');
  for (const row of orders) {
    if (!row || typeof row !== 'object') continue;
    const record = row as Record<string, unknown>;
    const item = document.createElement('li');
    const flags = [
      record.cardHeld ? 'card held' : '',
      record.dispute ? 'dispute' : '',
      record.supplierPaymentApproaching ? 'supplier payment day approaching' : '',
    ].filter(Boolean).join(', ');
    const link = document.createElement('a');
    link.href = `/shop/admin/?ref=${encodeURIComponent(String(record.ref ?? ''))}`;
    link.textContent = `${String(record.ref ?? '')} ${String(record.state ?? '')} ${String(record.paymentRail ?? '')}${flags ? ` (${flags})` : ''}`;
    item.append(link);
    list.append(item);
  }
  host.append(list);
}

function renderDetail(payload: Record<string, unknown>): void {
  const host = document.getElementById('shop-admin-detail');
  if (!host) return;
  host.replaceChildren();
  const gate = Array.isArray(payload.gate) ? payload.gate : [];
  const list = document.createElement('ul');
  let open = true;
  for (const check of gate) {
    if (!check || typeof check !== 'object') continue;
    const record = check as Record<string, unknown>;
    if (record.pass !== true) open = false;
    const item = document.createElement('li');
    item.textContent = `${record.pass === true ? 'Pass' : 'Fail'}: ${String(record.reason ?? '')}`;
    list.append(item);
  }
  host.append(list);
  const button = document.getElementById('shop-admin-supplier-button');
  if (button instanceof HTMLButtonElement) button.disabled = payload.supplierOrderAllowed !== true || !open;
  const returns = document.getElementById('shop-admin-returns');
  if (returns && Array.isArray(payload.returns)) {
    returns.replaceChildren();
    for (const row of payload.returns) {
      if (!row || typeof row !== 'object') continue;
      const record = row as Record<string, unknown>;
      returns.append(document.createTextNode(`${String(record.id ?? '')}: ${String(record.reason ?? '')} ${String(record.status ?? '')}`));
    }
  }
}

async function loadDetail(ref: string): Promise<void> {
  const result = await api(`/shop/admin/orders/${encodeURIComponent(ref)}`);
  if (!result.response.ok) {
    status(typeof result.payload.error === 'string' ? result.payload.error : 'Could not load the order.');
    return;
  }
  renderDetail(result.payload);
  status(`Loaded ${ref}. State ${String((result.payload.order as { state?: string } | undefined)?.state ?? '')}.`);
}

async function act(action: string, extra: Record<string, unknown>): Promise<void> {
  const ref = currentRef();
  if (!ref) {
    status('Open an order first.');
    return;
  }
  const result = await api(`/shop/admin/orders/${encodeURIComponent(ref)}`, 'POST', { action, ...extra });
  if (!result.response.ok) {
    status(typeof result.payload.error === 'string' ? result.payload.error : 'Could not update the order.');
    if (Array.isArray(result.payload.gate)) renderDetail(result.payload);
    return;
  }
  await loadDetail(ref);
}

function formValue(form: HTMLFormElement, name: string): string {
  const data = new FormData(form);
  return String(data.get(name) ?? '');
}

export function initShopAdminPage(): void {
  const root = document.getElementById('shop-admin-console');
  if (!root) return;
  document.getElementById('shop-admin-load')?.addEventListener('click', async () => {
    const result = await api('/shop/admin/orders');
    if (!result.response.ok) {
      status(typeof result.payload.error === 'string' ? result.payload.error : 'Could not load orders.');
      return;
    }
    renderList(Array.isArray(result.payload.orders) ? result.payload.orders : []);
    const ref = currentRef();
    if (ref) await loadDetail(ref);
    else status('Orders loaded.');
  });

  document.getElementById('shop-admin-funds')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!(form instanceof HTMLFormElement)) return;
    void act('funds_cleared', { at: formValue(form, 'at'), bankReference: formValue(form, 'bankReference') });
  });
  document.getElementById('shop-admin-release')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!(form instanceof HTMLFormElement)) return;
    void act('card_release', { decision: formValue(form, 'decision') });
  });
  document.getElementById('shop-admin-limit')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!(form instanceof HTMLFormElement)) return;
    void act('limit_balance', { balanceCents: Number(formValue(form, 'balanceCents')) });
  });
  document.getElementById('shop-admin-cost')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!(form instanceof HTMLFormElement)) return;
    void act('cost', { costExGstCents: Number(formValue(form, 'costExGstCents')), rechecked: formValue(form, 'rechecked') === 'on' });
  });
  document.getElementById('shop-admin-availability')?.addEventListener('click', () => void act('availability', {}));
  document.getElementById('shop-admin-allocation')?.addEventListener('click', () => void act('allocation', { confirmed: true }));
  document.getElementById('shop-admin-balance')?.addEventListener('click', () => void act('balance_cleared', {}));
  document.getElementById('shop-admin-supplier')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!(form instanceof HTMLFormElement)) return;
    void act('supplier_order_placed', { supplierOrderRef: formValue(form, 'supplierOrderRef'), eta: formValue(form, 'eta') });
  });
  document.getElementById('shop-admin-tracking')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!(form instanceof HTMLFormElement)) return;
    void act('tracking', { carrier: formValue(form, 'carrier'), number: formValue(form, 'number') });
  });
  document.getElementById('shop-admin-delay')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!(form instanceof HTMLFormElement)) return;
    void act('delay_note', { note: formValue(form, 'note'), eta: formValue(form, 'eta') });
  });
  document.getElementById('shop-admin-confirm')?.addEventListener('click', () => void act('supplier_confirmed', {}));
  document.getElementById('shop-admin-dispatch')?.addEventListener('click', () => void act('dispatch', {}));
  document.getElementById('shop-admin-delivered')?.addEventListener('click', () => void act('delivered', {}));
  document.getElementById('shop-admin-refund')?.addEventListener('click', () => void act('refund', {}));
  document.getElementById('shop-admin-close')?.addEventListener('click', () => void act('close', {}));
  document.getElementById('shop-admin-return')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!(form instanceof HTMLFormElement)) return;
    const data = new FormData(form);
    void act('return_update', {
      returnId: formValue(form, 'returnId'),
      rmaNumber: formValue(form, 'rmaNumber'),
      returnShipped: data.get('returnShipped') === 'on',
      creditReceived: data.get('creditReceived') === 'on',
      remedyDone: data.get('remedyDone') === 'on',
      resolve: data.get('resolve') === 'on',
    });
  });
  document.getElementById('shop-admin-export')?.addEventListener('click', async (event) => {
    event.preventDefault();
    const result = await api('/shop/admin/export.csv');
    if (!result.response.ok) {
      status(typeof result.payload.error === 'string' ? result.payload.error : 'Could not export orders.');
      return;
    }
    const blob = new Blob([result.text], { type: 'text/csv' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'shop-orders.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  });
}
