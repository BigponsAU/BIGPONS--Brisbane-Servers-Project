/**
 * Light copy helpers for chrome and headings.
 *
 * Site copy policy:
 * - Page titles, section titles, card titles, navigation, and other labels: sentence case.
 *   Capitalise the first word. Leave the rest lowercase except proper nouns, brand names,
 *   and acronyms (BIGPONS, Brisbane Servers, Brisbane, Australian, Google, IT, POS, PayID).
 * - "E-commerce" stays hyphenated: capital E only when it starts the label.
 * - Product names stay as authored (Example Metro Switch, AI Boost, Cool Finance).
 * - Hero subtitles and body copy stay as authored. Do not force case in CSS.
 * - True kickers (section numbers, status badges) may use `.text-kicker`.
 *
 * SemanticText parent headings run through formatHeadingCopy.
 */
import { billingOffer } from '../data/billing-offer';
import { clientSites } from '../data/client-sites';
import { bundles } from '../data/shop/bundles';
import { products } from '../data/shop/products';
import { services } from '../data/shop/services';

const PROPER_NOUNS: Record<string, string> = {
  bigpons: 'BIGPONS',
  brisbane: 'Brisbane',
  australia: 'Australia',
  australian: 'Australian',
  google: 'Google',
  microsoft: 'Microsoft',
  payid: 'PayID',
  linkedin: 'LinkedIn',
  facebook: 'Facebook',
  stripe: 'Stripe',
  markov: 'Markov',
  windows: 'Windows',
  queensland: 'Queensland',
  sydney: 'Sydney',
  ctrl: 'Ctrl',
  wasabi: 'Wasabi',
};

/** Multi-word names whose internal capitals must survive sentence case. */
function preservePhrases(): string[] {
  const phrases = [
    'Brisbane Servers',
    'Brisbane 2032',
    'Access to truth in technology',
    ...products.flatMap((product) => [product.name, product.brand]),
    ...bundles.map((bundle) => bundle.name),
    ...services.map((service) => service.name),
    ...clientSites.map((site) => site.name),
    billingOffer.boost.name,
  ];
  const seen = new Set<string>();
  return phrases
    .map((phrase) => phrase.trim())
    .filter((phrase) => phrase.includes(' '))
    .filter((phrase) => {
      const key = phrase.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.length - a.length);
}

const PRESERVE_PHRASES = preservePhrases();

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function slotToken(index: number): string {
  return `\uE000${'\uE002'.repeat(index)}\uE001`;
}

function protectSlots(text: string): { text: string; slots: string[] } {
  const slots: string[] = [];
  let working = text;

  for (const phrase of PRESERVE_PHRASES) {
    const pattern = new RegExp(`\\b${escapeRegExp(phrase)}\\b`, 'gi');
    working = working.replace(pattern, () => {
      const token = slotToken(slots.length);
      slots.push(phrase);
      return token;
    });
  }

  working = working.replace(/\b[Ee]-[Cc]ommerce\b/g, (match, offset: number, source: string) => {
    const before = source.slice(0, offset);
    const atStart = !/[A-Za-z0-9\uE000]/.test(before);
    const token = slotToken(slots.length);
    slots.push(atStart ? 'E-commerce' : 'e-commerce');
    return token;
  });

  return { text: working, slots };
}

function sentenceCaseWord(token: string, isFirst: boolean): string {
  if (/^\d+$/.test(token)) return token;

  const possessive = token.match(/^([A-Za-z0-9]+)(['’][A-Za-z]+)$/);
  if (possessive) {
    const stem = possessive[1];
    const suffix = possessive[2];
    if (/[A-Z]/.test(suffix.slice(1))) return token;
    return `${sentenceCaseWord(stem, isFirst)}${suffix.toLowerCase()}`;
  }

  if (/^[A-Z0-9]{2,}$/.test(token) && /[A-Z]/.test(token)) return token;

  if (token.length === 1 && /[A-Za-z]/.test(token)) {
    if (isFirst) return token.toUpperCase();
    if (token === 'I') return 'I';
    if (token === token.toUpperCase() && token !== 'A') return token;
    return token.toLowerCase();
  }

  if (/[A-Z]/.test(token.slice(1))) return token;

  const proper = PROPER_NOUNS[token.toLowerCase()];
  if (proper) return proper;

  const lower = token.toLowerCase();
  if (!isFirst) return lower;
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/**
 * Sentence case for headings, navigation, buttons, and other short labels.
 * Preserves acronyms, proper nouns, brand names, and catalogue product names.
 */
export function formatHeadingCopy(text: string): string {
  if (!text?.trim()) return text;

  const { text: protectedText, slots } = protectSlots(text);
  let isFirst = true;

  return protectedText.replace(
    /\uE000\uE002*\uE001|[A-Za-z0-9]+(?:['’][A-Za-z]+)?/g,
    (token) => {
      if (token.startsWith('\uE000')) {
        const index = (token.match(/\uE002/g) ?? []).length;
        isFirst = false;
        return slots[index] ?? token;
      }
      const cased = sentenceCaseWord(token, isFirst);
      isFirst = false;
      return cased;
    },
  );
}

/**
 * Eyebrows / kickers: light normalisation only (no forced uppercase via CSS).
 */
export function formatEyebrowCopy(text: string): string {
  if (!text?.trim()) return text;
  return text.trim().replace(/\s*&\s*/g, ' · ');
}
