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

export const preOrder: PolicyBlock = {
  id: 'pre-order',
  tbd: false,
  text: 'PRE-ORDER: this item is not in stock. Estimated dispatch date: [date] (an estimate from our supplier, not a guarantee). We will tell you promptly if that date changes. If we cannot supply by the estimated date or within a reasonable time, you may cancel and we will refund every dollar you have paid, including any deposit, within 10 business days. Your consumer guarantee rights are not affected.',
};

export const delivery: PolicyBlock = {
  id: 'delivery',
  tbd: true,
  text: 'Dispatch and arrival windows are confirmed on the quote before you accept. Metro freight is either included or quoted at that point.',
};

export const seller: PolicyBlock = {
  id: 'seller',
  tbd: false,
  text: "Matthew Pons O'Donnell trading as BIGPONS, ABN 93 297 393 962",
};

export const policyBlocks: PolicyBlock[] = [consumerGuarantees, preOrder, delivery, seller];
