import { listPublicItems } from '../../data/shop/catalogue';
import { CATALOGUE_PROMPTS, type CatalogueSearchBundle, type CatalogueSearchProduct } from './catalogue-search';
import { listCatalogueProducts, publicCatalogueProduct } from './catalogue-model';

export interface PublicCatalogueIndex {
  products: CatalogueSearchProduct[];
  bundles: CatalogueSearchBundle[];
  prompts: string[];
}

export function publicCatalogueIndex(): PublicCatalogueIndex {
  return {
    products: listCatalogueProducts().map(publicCatalogueProduct),
    bundles: listPublicItems()
      .filter((item) => item.kind === 'bundle')
      .map((item) => ({
        id: item.id,
        slug: item.slug,
        name: item.name,
        summary: item.summary,
        href: `/shop/${item.slug}`,
        included: item.included,
      })),
    prompts: CATALOGUE_PROMPTS,
  };
}
