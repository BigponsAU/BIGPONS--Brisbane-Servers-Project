import { bundles } from '../../data/shop/bundles';
import { products } from '../../data/shop/products';
import { isHardwareCategory } from './pricing';
import { isHiddenFromShop, proposedBundlePrice } from './preview-prices';

export interface PreviewCatalogueItem {
  id: string;
  name: string;
  kind: 'product' | 'bundle';
  /** True when the live shop would treat the line as hardware. */
  hardware: boolean;
  /** Bundles with a proposed price can enter the preview basket. Single items stay quote-only. */
  buyable: boolean;
  placeholder: boolean;
}

function productHardware(category: string): boolean {
  return isHardwareCategory(category);
}

export function previewBuyCatalogue(): { items: PreviewCatalogueItem[] } {
  const items: PreviewCatalogueItem[] = [
    ...products
      .filter((product) => !isHiddenFromShop(product.id))
      .map((product) => ({
        id: product.id,
        name: product.name,
        kind: 'product' as const,
        hardware: productHardware(product.category),
        buyable: false,
        placeholder: product.placeholder,
      })),
    ...bundles
      .filter((bundle) => !isHiddenFromShop(bundle.id))
      .map((bundle) => ({
        id: bundle.id,
        name: bundle.name,
        kind: 'bundle' as const,
        hardware: bundle.includes.some((line) => {
          const part = products.find((product) => product.id === line.productId);
          return part ? productHardware(part.category) : false;
        }),
        buyable: proposedBundlePrice(bundle.id)?.proposedPriceIncGst != null,
        placeholder: bundle.placeholder,
      })),
  ];
  return { items };
}

export function previewItem(id: string): PreviewCatalogueItem | undefined {
  return previewBuyCatalogue().items.find((item) => item.id === id);
}
