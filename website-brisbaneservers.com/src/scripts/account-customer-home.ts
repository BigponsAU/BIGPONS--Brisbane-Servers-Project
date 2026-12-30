import { workspaceFetch } from '../lib/client-api';
import { hasWorkspaceAccess } from '../lib/workspace-access';
import { getPortalRuntime } from './account-workspace-runtime';

export interface CustomerHomeUser {
  email?: string;
  emailVerified?: boolean;
  role?: string;
  workspaceEnabled?: boolean;
}

interface AccountOrderItem {
  name?: string;
  qty?: number;
}

interface AccountOrderSummary {
  ref?: string;
  status?: string;
  placedAt?: string;
  expectedDelivery?: string | null;
  actualDelivery?: string | null;
  items?: AccountOrderItem[];
  totalIncGstCents?: number;
}

function formatAud(cents: number): string {
  return (cents / 100).toLocaleString('en-AU', { style: 'currency', currency: 'AUD' });
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
}

function deliveryLine(order: AccountOrderSummary): string {
  if (order.actualDelivery) {
    return `Delivered ${formatDate(order.actualDelivery)}`;
  }
  if (order.status === 'Delivered') {
    return 'Delivered';
  }
  if (order.expectedDelivery) {
    return `Expected delivery: ${order.expectedDelivery}`;
  }
  return 'Delivery date not set yet';
}

function renderOrders(orders: AccountOrderSummary[], unavailable: boolean): void {
  const host = document.getElementById('account-customer-orders');
  if (!host) return;
  host.replaceChildren();

  if (unavailable) {
    const note = document.createElement('p');
    note.className = 'account-customer-home__empty';
    note.textContent = 'Orders could not be loaded right now. Your account is still signed in.';
    host.append(note);
    return;
  }

  if (!orders.length) {
    const note = document.createElement('p');
    note.className = 'account-customer-home__empty';
    note.textContent = 'No orders are listed for this account yet.';
    host.append(note);
    return;
  }

  for (const order of orders) {
    const card = document.createElement('article');
    card.className = 'account-customer-home__order';

    const top = document.createElement('div');
    top.className = 'account-customer-home__order-top';

    const ref = document.createElement('h3');
    ref.className = 'account-customer-home__order-ref';
    ref.textContent = order.ref || 'Order';

    const status = document.createElement('p');
    status.className = 'account-customer-home__order-status';
    status.textContent = order.status || 'Order received';

    top.append(ref, status);

    const delivery = document.createElement('p');
    delivery.className = 'account-customer-home__order-delivery';
    delivery.textContent = deliveryLine(order);

    const meta = document.createElement('p');
    meta.className = 'account-customer-home__order-meta';
    const placed = order.placedAt ? `Placed ${formatDate(order.placedAt)}` : '';
    const total =
      typeof order.totalIncGstCents === 'number' ? `Total ${formatAud(order.totalIncGstCents)} including GST` : '';
    meta.textContent = [placed, total].filter(Boolean).join(' · ');

    const items = document.createElement('ul');
    items.className = 'account-customer-home__order-items';
    for (const item of order.items ?? []) {
      const li = document.createElement('li');
      const qty = item.qty && item.qty > 1 ? ` × ${item.qty}` : '';
      li.textContent = `${item.name || 'Item'}${qty}`;
      items.append(li);
    }

    card.append(top, delivery, meta);
    if (items.childElementCount) card.append(items);
    host.append(card);
  }
}

export function fillCustomerHomeDetails(user: CustomerHomeUser): void {
  const emailEl = document.getElementById('account-customer-email');
  const verifiedEl = document.getElementById('account-customer-verified');
  if (emailEl) emailEl.textContent = user.email || '—';
  if (verifiedEl) {
    verifiedEl.textContent = user.emailVerified === false ? 'Not verified yet' : 'Verified';
  }

  const workspaceBtn = document.getElementById('account-customer-open-workspace') as HTMLButtonElement | null;
  const contributorBtn = document.getElementById('account-customer-open-contributor') as HTMLButtonElement | null;
  const workspace = hasWorkspaceAccess(user);
  if (workspaceBtn) workspaceBtn.hidden = !workspace;
  if (contributorBtn) contributorBtn.hidden = workspace;
}

export async function loadCustomerHomeOrders(): Promise<void> {
  const host = document.getElementById('account-customer-orders');
  if (host) {
    host.replaceChildren();
    const loading = document.createElement('p');
    loading.className = 'account-customer-home__empty';
    loading.textContent = 'Loading orders…';
    host.append(loading);
  }

  const rt = getPortalRuntime();
  try {
    const response = await workspaceFetch(`${rt.voiceApiUrl}/shop/my-orders`);
    if (response.status === 401) {
      renderOrders([], true);
      return;
    }
    if (!response.ok) {
      renderOrders([], false);
      return;
    }
    const data = (await response.json().catch(() => ({}))) as {
      success?: boolean;
      orders?: AccountOrderSummary[];
      ordersUnavailable?: boolean;
      account?: { email?: string; emailVerified?: boolean };
    };
    if (data.account?.email) {
      const emailEl = document.getElementById('account-customer-email');
      const verifiedEl = document.getElementById('account-customer-verified');
      if (emailEl) emailEl.textContent = data.account.email;
      if (verifiedEl) {
        verifiedEl.textContent = data.account.emailVerified === false ? 'Not verified yet' : 'Verified';
      }
    }
    renderOrders(Array.isArray(data.orders) ? data.orders : [], Boolean(data.ordersUnavailable));
  } catch {
    renderOrders([], true);
  }
}
