import { createHash, randomBytes, timingSafeEqual } from 'crypto';

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function newLinkToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('hex');
  return { token, hash: hashToken(token) };
}

/** Constant-time compare of a presented token with the stored hash. */
export function tokenMatches(token: string, expectedHash: string): boolean {
  if (!token || !expectedHash) return false;
  const actual = Buffer.from(hashToken(token));
  const expected = Buffer.from(expectedHash);
  if (actual.length !== expected.length) {
    timingSafeEqual(actual, Buffer.alloc(actual.length));
    return false;
  }
  return timingSafeEqual(actual, expected);
}

export function secretMatches(presented: string, expected: string): boolean {
  const actual = Buffer.from(presented);
  const wanted = Buffer.from(expected);
  if (actual.length !== wanted.length) {
    timingSafeEqual(actual, Buffer.alloc(actual.length));
    return false;
  }
  return timingSafeEqual(actual, wanted);
}
