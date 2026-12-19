import { bundles } from '../../data/shop/bundles';
import { products } from '../../data/shop/products';
import { isHardwareCategory } from './pricing';

export interface PreviewCatalogueItem {
  id: string;
  name: string;
  kind: 'product' | 'bundle';
  /** True when the live shop would treat the line as hardware. */
  hardware: boolean;
  /** Fixed placeholder price in the preview. Quoted delivery stays on a quote. */
  buyable: boolean;
  placeholder: boolean;
}

function productHardware(category: string): boolean {
  return isHardwareCategory(category);
}

export function previewBuyCatalogue(): { items: PreviewCatalogueItem[] } {
  const items: PreviewCatalogueItem[] = [
    ...products.map((product) => ({
      id: product.id,
      name: product.name,
      kind: 'product' as const,
      hardware: productHardware(product.category),
      buyable: product.freight !== 'quoted',
      placeholder: product.placeholder,
    })),
    ...bundles.map((bundle) => ({
      id: bundle.id,
      name: bundle.name,
      kind: 'bundle' as const,
      hardware: bundle.includes.some((line) => {
        const part = products.find((product) => product.id === line.productId);
        return part ? productHardware(part.category) : false;
      }),
      buyable: true,
      placeholder: bundle.placeholder,
    })),
  ];
  return { items };
}

export function previewItem(id: string): PreviewCatalogueItem | undefined {
  return previewBuyCatalogue().items.find((item) => item.id === id);
}
