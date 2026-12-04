import type { APIRoute } from 'astro';
import { authRateLimitResponse } from '../../../lib/auth-rate-limit';
import { isShopQuoteEnabled } from '../../../lib/shop/flags';
import { sendQuoteEmails, validateQuoteRequest } from '../../../lib/shop/quote-request';

function json(body: unknown, status: number, extraHeaders?: HeadersInit): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  });
}

export const POST: APIRoute = async ({ request }) => {
  if (!isShopQuoteEnabled()) {
    return json(
      {
        success: false,
        error: 'Quote requests are not open yet. Email connect@brisbaneservers.com.',
        code: 'QUOTE_DISABLED',
      },
      403,
    );
  }

  const limited = authRateLimitResponse(request, 'shop-quote', 8, 15 * 60 * 1000);
  if (limited) return limited;

  try {
    const body = await request.json();
    const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
    const referer = request.headers.get('referer') ?? '';
    if (record && !record.sourcePath && referer) {
      try {
        record.sourcePath = new URL(referer).pathname;
      } catch {
        record.sourcePath = '';
      }
    }

    const parsed = validateQuoteRequest(record ?? body);
    if (!parsed.ok) {
      return json({ success: false, error: parsed.error, code: parsed.code }, 400);
    }
    if (parsed.spam) {
      return json({ success: true, message: 'Thanks. Your quote request was sent. No payment has been taken.' }, 200);
    }

    const delivery = await sendQuoteEmails(parsed.value);
    return json(
      {
        success: true,
        message: 'Thanks. Your quote request was sent. No payment has been taken.',
        deliveryMode: delivery.deliveryMode,
      },
      200,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message === 'CONTACT_EMAIL_NOT_CONFIGURED' || message === 'AUTH_EMAIL_NOT_CONFIGURED') {
      return json(
        {
          success: false,
          error: 'Quote delivery is temporarily unavailable. Email connect@brisbaneservers.com directly.',
          code: 'EMAIL_NOT_CONFIGURED',
        },
        503,
      );
    }
    return json(
      {
        success: false,
        error: 'Could not send your quote request. Please try again or email connect@brisbaneservers.com.',
        code: 'SEND_FAILED',
      },
      500,
    );
  }
};
