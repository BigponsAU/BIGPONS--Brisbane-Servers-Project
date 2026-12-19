import { describe, expect, it } from 'vitest';
import { navHrefIsActive, navigation } from '../src/data/navigation';
import { isShopBuyPreview } from '../src/lib/shop/flags';

describe('shop navigation', () => {
  const shop = navigation.find((item) => item.label === 'Shop');
  const basket = isShopBuyPreview()
    ? [{ label: 'Basket', href: '/shop/basket' }]
    : [];

  it('lists the catalogue, bundles, and the quote form', () => {
    expect(shop?.href).toBe('/shop');
    expect(shop?.children?.map((child) => child.label)).toEqual([
      'Shop home',
      'Networking',
      'Storage',
      'Business Notebooks',
      'Software and Licensing',
      'Bundles',
      ...basket.map((item) => item.label),
      'Request a quote',
    ]);
    expect(shop?.children?.map((child) => child.href)).toEqual([
      '/shop',
      '/shop/category/networking',
      '/shop/category/storage',
      '/shop/category/business-notebooks',
      '/shop/category/software-and-licensing',
      '/shop/bundles',
      ...basket.map((item) => item.href),
      '/shop/quote',
    ]);
  });

  it('highlights shop home only on the shop page itself', () => {
    expect(navHrefIsActive('/shop', '/shop', 'exact')).toBe(true);
    expect(navHrefIsActive('/shop', '/shop/quote', 'exact')).toBe(false);
    expect(navHrefIsActive('/shop/category/storage', '/shop/category/storage')).toBe(true);
    expect(navHrefIsActive('/shop/category/storage', '/shop/bundles')).toBe(false);
  });
});
