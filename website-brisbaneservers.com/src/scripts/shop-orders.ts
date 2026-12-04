import { resolveNavApiBaseUrl } from '../lib/client-api';
import { initShopReturnForm, renderCustomerOrder } from './shop-order';

function inputValue(id: string): string {
  const field = document.getElementById(id);
  return field instanceof HTMLInputElement ? field.value : '';
}

export function initShopOrdersPage(): void {
  initShopReturnForm(() => ({
    ref: inputValue('shop-orders-ref'),
    token: '',
    email: inputValue('shop-orders-email'),
  }));
  const form = document.getElementById('shop-orders-lookup');
  if (!(form instanceof HTMLFormElement)) return;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const status = document.getElementById('shop-orders-status');
    const host = document.getElementById('shop-orders-body');
    if (!status || !host) return;
    const data = new FormData(form);
    status.textContent = 'Looking up the order.';
    host.replaceChildren();
    try {
      const response = await fetch(`${resolveNavApiBaseUrl()}/shop/order-lookup`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          ref: String(data.get('ref') ?? ''),
          email: String(data.get('email') ?? ''),
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { order?: Record<string, unknown>; error?: string };
      if (!response.ok || !payload.order) {
        status.textContent = payload.error || 'We could not find that order.';
        return;
      }
      status.textContent = String(payload.order.paymentStatus ?? 'Order found.');
      renderCustomerOrder(host, payload.order);
    } catch {
      status.textContent = 'We could not look up that order.';
    }
  });
}
