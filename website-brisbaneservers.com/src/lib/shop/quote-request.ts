import { getPublicItemById, listPublicAddOns } from '../../data/shop/catalogue';
import { seller, shopPhoneDisplay } from '../../data/shop/policies';
import { siteMailboxes } from '../site-mailboxes';
import { isAuthEmailConfigured, sendAuthEmail } from '../auth-email';
import { getRuntimeEnv } from '../../utils/runtime-env';
import { isValidEmail } from '../../utils/error-handling';

const MAX_NOTES = 4000;
const MAX_NAME = 120;
const MAX_ITEMS = 20;
const MAX_ADD_ONS = 8;

export interface QuoteLineInput {
  id: string;
  qty: number;
  addOnIds: string[];
}

export interface QuoteRequestInput {
  name: string;
  email: string;
  phone: string;
  suburb: string;
  postcode: string;
  notes: string;
  consent: boolean;
  items: QuoteLineInput[];
  sourcePath: string;
  company: string;
}

export interface QuoteEmail {
  to: string;
  subject: string;
  text: string;
}

export type QuoteValidation =
  | { ok: true; spam: true }
  | { ok: true; spam: false; value: QuoteRequestInput }
  | { ok: false; error: string; code: string };

function textField(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, max);
}

function notesField(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n/g, '\n').trim().slice(0, MAX_NOTES);
}

export function shopNotifyEmail(): string {
  const override = getRuntimeEnv('SHOP_NOTIFY_EMAIL');
  if (override && isValidEmail(override)) return override;
  return siteMailboxes.connect;
}

export function validateQuoteRequest(body: unknown): QuoteValidation {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const company = textField(record.company, 200);
  if (company) {
    return { ok: true, spam: true };
  }

  const name = textField(record.name, MAX_NAME);
  if (name.length < 2) {
    return { ok: false, error: 'Please enter your name.', code: 'NAME_REQUIRED' };
  }

  const email = textField(record.email, 200).toLowerCase();
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Please provide a valid email address.', code: 'INVALID_EMAIL' };
  }

  const phone = textField(record.phone, 40);
  if (phone && !/^[0-9+().\s-]{6,40}$/.test(phone)) {
    return { ok: false, error: 'Please check the phone number.', code: 'INVALID_PHONE' };
  }

  const suburb = textField(record.suburb, 120);
  if (suburb.length < 2) {
    return { ok: false, error: 'Please enter the delivery suburb.', code: 'SUBURB_REQUIRED' };
  }

  const postcode = textField(record.postcode, 12);
  if (!/^\d{4}$/.test(postcode)) {
    return { ok: false, error: 'Please enter a four-digit postcode.', code: 'INVALID_POSTCODE' };
  }

  if (record.consent !== true) {
    return { ok: false, error: 'Please confirm the privacy notice.', code: 'CONSENT_REQUIRED' };
  }

  if (!Array.isArray(record.items) || record.items.length === 0) {
    return { ok: false, error: 'Please choose at least one item.', code: 'ITEMS_REQUIRED' };
  }
  if (record.items.length > MAX_ITEMS) {
    return { ok: false, error: 'Please send twenty items or fewer.', code: 'TOO_MANY_ITEMS' };
  }

  const knownAddOns = new Set(listPublicAddOns().map((addOn) => addOn.id));
  const items: QuoteLineInput[] = [];
  for (const raw of record.items) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: 'Please check the items on your quote.', code: 'INVALID_ITEM' };
    }
    const line = raw as Record<string, unknown>;
    const id = textField(line.id, 80);
    const item = getPublicItemById(id);
    if (!item) {
      return { ok: false, error: 'One of the items is not in the catalogue.', code: 'UNKNOWN_ITEM' };
    }
    const qty = typeof line.qty === 'number' ? line.qty : Number(line.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      return { ok: false, error: 'Please use a quantity from 1 to 99.', code: 'INVALID_QTY' };
    }
    const addOnIds = Array.isArray(line.addOnIds) ? line.addOnIds : [];
    if (addOnIds.length > MAX_ADD_ONS) {
      return { ok: false, error: 'Please send fewer add-on services.', code: 'TOO_MANY_ADD_ONS' };
    }
    const cleanedAddOns: string[] = [];
    for (const addOnId of addOnIds) {
      const idText = textField(addOnId, 80);
      if (!idText) continue;
      if (!knownAddOns.has(idText)) {
        return { ok: false, error: 'One of the add-on services is not in the catalogue.', code: 'UNKNOWN_ADD_ON' };
      }
      if (!cleanedAddOns.includes(idText)) cleanedAddOns.push(idText);
    }
    items.push({ id, qty, addOnIds: cleanedAddOns });
  }

  return {
    ok: true,
    spam: false,
    value: {
      name,
      email,
      phone,
      suburb,
      postcode,
      notes: notesField(record.notes),
      consent: true,
      items,
      sourcePath: textField(record.sourcePath, 500),
      company: '',
    },
  };
}

export function describeQuoteLine(line: QuoteLineInput): string {
  const item = getPublicItemById(line.id);
  const name = item?.name ?? line.id;
  const addOnNames = line.addOnIds
    .map((id) => listPublicAddOns().find((addOn) => addOn.id === id)?.name)
    .filter((label): label is string => Boolean(label));
  const extra = addOnNames.length ? `; optional: ${addOnNames.join(', ')}` : '';
  return `${name}, quantity ${line.qty}${extra}`;
}

export function buildQuoteEmails(value: QuoteRequestInput): { notify: QuoteEmail; customer: QuoteEmail } {
  const lines = value.items.map((line) => `- ${describeQuoteLine(line)}`);
  const notifyText = [
    `Shop quote request`,
    `Name: ${value.name}`,
    `Email: ${value.email}`,
    value.phone ? `Phone: ${value.phone}` : '',
    `Suburb: ${value.suburb}`,
    `Postcode: ${value.postcode}`,
    value.sourcePath ? `Page: ${value.sourcePath}` : '',
    '',
    'Items:',
    ...lines,
    '',
    value.notes ? `Notes:\n${value.notes}` : 'Notes: (none)',
    '',
    'No payment has been taken.',
  ]
    .filter((line) => line !== '')
    .join('\n');

  const customerText = [
    `Hello ${value.name},`,
    '',
    'We have your quote request. No payment has been taken.',
    '',
    'Items:',
    ...lines,
    '',
    'We reply within 2 business days with one total price including GST and delivery.',
    '',
    `Contact: ${siteMailboxes.connect}`,
    `Phone: ${shopPhoneDisplay}`,
    seller.text,
  ].join('\n');

  const subjectName = value.name.replace(/[^\p{L}\p{N} .'-]/gu, '').trim() || 'request';
  return {
    notify: {
      to: shopNotifyEmail(),
      subject: `Shop quote: ${subjectName}`.slice(0, 180),
      text: notifyText,
    },
    customer: {
      to: value.email,
      subject: 'Shop quote: we have your request',
      text: customerText,
    },
  };
}

function asHtml(text: string): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<pre style="font-family:ui-monospace,Consolas,monospace;white-space:pre-wrap">${escaped}</pre>`;
}

export async function sendQuoteEmails(value: QuoteRequestInput): Promise<{ deliveryMode: string }> {
  if (!isAuthEmailConfigured()) {
    throw new Error('CONTACT_EMAIL_NOT_CONFIGURED');
  }
  const emails = buildQuoteEmails(value);
  const notify = await sendAuthEmail({
    to: emails.notify.to,
    replyTo: value.email,
    subject: emails.notify.subject,
    text: emails.notify.text,
    html: asHtml(emails.notify.text),
  });
  await sendAuthEmail({
    to: emails.customer.to,
    replyTo: siteMailboxes.connect,
    subject: emails.customer.subject,
    text: emails.customer.text,
    html: asHtml(emails.customer.text),
  });
  return { deliveryMode: notify.deliveryMode };
}
