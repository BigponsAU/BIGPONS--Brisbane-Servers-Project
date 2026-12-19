import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/auth-email', () => ({
  sendAuthEmail: vi.fn(async () => ({ deliveryMode: 'log' })),
  isAuthEmailConfigured: () => true,
}));

import { sendAuthEmail } from '../src/lib/auth-email';
import { products } from '../src/data/shop/products';
import { siteMailboxes } from '../src/lib/site-mailboxes';
import { buildQuoteEmails, validateQuoteRequest } from '../src/lib/shop/quote-request';
import { POST } from '../src/pages/_api/shop/quote-request';

const sendAuthEmailMock = vi.mocked(sendAuthEmail);

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    phone: '0400 000 000',
    suburb: 'Brisbane',
    postcode: '4000',
    notes: 'Please quote the example switch.',
    consent: true,
    items: [{ id: 'ubiquiti-u7-pro', qty: 1, addOnIds: [] }],
    sourcePath: '/shop/quote',
    company: '',
    ...overrides,
  };
}

function postQuote(body: unknown, ip = '203.0.113.10') {
  return POST({
    request: new Request('https://brisbaneservers.com/api/shop/quote-request', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': ip,
      },
      body: JSON.stringify(body),
    }),
  } as Parameters<typeof POST>[0]);
}

describe('quote validation', () => {
  it('accepts a known catalogue item', () => {
    const parsed = validateQuoteRequest(validBody());
    expect(parsed.ok).toBe(true);
    if (parsed.ok && !parsed.spam) {
      expect(parsed.value.items[0]?.id).toBe('ubiquiti-u7-pro');
    }
  });

  it('rejects an unknown item id', () => {
    const parsed = validateQuoteRequest(validBody({ items: [{ id: 'not-a-real-sku', qty: 1, addOnIds: [] }] }));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.code).toBe('UNKNOWN_ITEM');
  });

  it('rejects an unknown add-on id', () => {
    const parsed = validateQuoteRequest(
      validBody({ items: [{ id: 'office-network-essential', qty: 1, addOnIds: ['not-a-service'] }] }),
    );
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.code).toBe('UNKNOWN_ADD_ON');
  });

  it('rejects a missing email and a short postcode', () => {
    const email = validateQuoteRequest(validBody({ email: 'not-an-email' }));
    expect(email.ok).toBe(false);
    const postcode = validateQuoteRequest(validBody({ postcode: '400' }));
    expect(postcode.ok).toBe(false);
  });
});

describe('quote email', () => {
  it('uses a Shop quote subject, the connect mailbox, and no price or supplier stock code', () => {
    const parsed = validateQuoteRequest(validBody());
    if (!parsed.ok || parsed.spam) throw new Error('expected a valid quote');
    const emails = buildQuoteEmails(parsed.value);
    const combined = `${emails.notify.subject}\n${emails.notify.text}\n${emails.customer.subject}\n${emails.customer.text}`;
    expect(emails.notify.subject.startsWith('Shop quote:')).toBe(true);
    expect(emails.notify.to).toBe(siteMailboxes.connect);
    expect(emails.customer.text).toContain('Ubiquiti UniFi U7 Pro Wi-Fi 7 access point');
    expect(emails.customer.text).toContain('No payment has been taken.');
    expect(emails.customer.text).toContain('within 2 business days');
    expect(emails.customer.text).toContain('0490 478 864');
    expect(emails.customer.text).not.toContain('No payment is taken here');
    expect(combined).not.toMatch(/\$\d/);
    expect(combined).not.toContain(products[0]?.supplier?.stockCode ?? 'NO-STOCK-CODE');
    expect(combined).not.toMatch(/dealerex|rrpex|stockCode/i);
  });

  it('honours SHOP_NOTIFY_EMAIL when it is a valid address', () => {
    process.env.SHOP_NOTIFY_EMAIL = 'quotes@example.com';
    const parsed = validateQuoteRequest(validBody());
    if (!parsed.ok || parsed.spam) throw new Error('expected a valid quote');
    expect(buildQuoteEmails(parsed.value).notify.to).toBe('quotes@example.com');
    delete process.env.SHOP_NOTIFY_EMAIL;
  });
});

describe('quote request route', () => {
  beforeEach(() => {
    process.env.PUBLIC_SHOP_QUOTE_ENABLED = '1';
    delete process.env.SHOP_NOTIFY_EMAIL;
    sendAuthEmailMock.mockClear();
  });

  it('rejects the request when quotes are disabled', async () => {
    delete process.env.PUBLIC_SHOP_QUOTE_ENABLED;
    const response = await postQuote(validBody(), '203.0.113.20');
    expect(response.status).toBe(403);
    expect(sendAuthEmailMock).not.toHaveBeenCalled();
  });

  it('treats a filled honeypot as a quiet success and does not email', async () => {
    const response = await postQuote(validBody({ company: 'https://spam.example' }), '203.0.113.21');
    expect(response.status).toBe(200);
    expect(sendAuthEmailMock).not.toHaveBeenCalled();
  });

  it('sends the notify and customer messages for a valid request', async () => {
    const response = await postQuote(validBody(), '203.0.113.22');
    expect(response.status).toBe(200);
    expect(sendAuthEmailMock).toHaveBeenCalledTimes(2);
    const first = sendAuthEmailMock.mock.calls[0]?.[0];
    expect(first?.subject.startsWith('Shop quote:')).toBe(true);
    expect(first?.to).toBe(siteMailboxes.connect);
    expect(first?.text).not.toMatch(/\$\d/);
  });

  it('rate limits the ninth request from the same address', async () => {
    const ip = '203.0.113.23';
    for (let i = 0; i < 8; i += 1) {
      const response = await postQuote(validBody(), ip);
      expect(response.status).toBe(200);
    }
    const limited = await postQuote(validBody(), ip);
    expect(limited.status).toBe(429);
  });
});
