export interface PolicyBlock {
  id: string;
  text: string;
  /** True while the wording is not yet approved for publication. */
  tbd: boolean;
}

export const consumerGuarantees: PolicyBlock = {
  id: 'consumer-guarantees',
  tbd: false,
  text: 'Our goods come with guarantees that cannot be excluded under the Australian Consumer Law. You are entitled to a replacement or refund for a major failure and compensation for any other reasonably foreseeable loss or damage. You are also entitled to have the goods repaired or replaced if the goods fail to be of acceptable quality and the failure does not amount to a major failure.',
};

/** Policy-page wording. Item pages use preOrderItemBanner when a date is known. */
export const preOrder: PolicyBlock = {
  id: 'pre-order',
  tbd: false,
  text: 'PRE-ORDER: an item marked as a pre-order is not in stock. We show an estimated dispatch date from our supplier. It is an estimate, not a promise. We will tell you promptly if that date changes. If we cannot supply by the estimated date or within a reasonable time, you may cancel and we will refund every dollar you have paid, including any deposit, within 10 business days. Your consumer guarantee rights are not affected.',
};

export function preOrderItemBanner(estimatedDispatch: string): string {
  const when = estimatedDispatch.trim();
  if (!when) return preOrder.text;
  return `PRE-ORDER: this item is not in stock. Estimated dispatch: ${when}. This date is an estimate from our supplier, not a promise. You can cancel for a full refund, including any deposit, before we place the order, or if we cannot supply. See Pre-orders.`;
}

export const delivery: PolicyBlock = {
  id: 'delivery',
  tbd: false,
  text: 'Goods are sent straight from our supplier to you, on a BIGPONS delivery docket. Your quote shows the delivery cost and an estimated window before you accept it.',
};

export const seller: PolicyBlock = {
  id: 'seller',
  tbd: false,
  text: "Matthew Pons O'Donnell trading as BIGPONS, ABN 93 297 393 962",
};

export const shopPhoneDisplay = '0490 478 864';

export const shopContactLine = `Email: connect@brisbaneservers.com. Phone: ${shopPhoneDisplay}.`;

export const quoteReplyTime: PolicyBlock = {
  id: 'quote-reply-time',
  tbd: false,
  text: 'We reply within 2 business days.',
};

export const changeOfMind: PolicyBlock = {
  id: 'change-of-mind',
  tbd: false,
  text: 'You can cancel for a full refund before we place the order with our supplier. After that, we do not give refunds if you have simply changed your mind. This does not limit your rights if goods are faulty.',
};

export const deliveryEstimates: PolicyBlock = {
  id: 'delivery-estimates',
  tbd: false,
  text: 'For items in stock, delivery within the Brisbane metro area is usually 2 to 5 business days after your payment has cleared. Other areas, and freight items, are shown on your quote. An estimate is not a promise.',
};

/** Kept for the live-shop check. Not shown on the public terms page. */
export const goodsTermsReview: PolicyBlock = {
  id: 'goods-terms-review',
  tbd: false,
  text: 'Matthew approved these goods terms for publication on 4 December 2026 and chose to proceed without a separate lawyer review. The public page does not describe them as a draft.',
};

export const contactDetailsReview: PolicyBlock = {
  id: 'contact-details',
  tbd: false,
  text: shopContactLine,
};

export const policyBlocks: PolicyBlock[] = [
  consumerGuarantees,
  preOrder,
  delivery,
  seller,
  quoteReplyTime,
  changeOfMind,
  deliveryEstimates,
  goodsTermsReview,
  contactDetailsReview,
];
