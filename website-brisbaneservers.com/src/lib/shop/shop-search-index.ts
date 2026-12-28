import { categories } from '../../data/shop/categories';
import { publicCatalogueIndex } from './catalogue-index';

export interface ShopSearchCategory {
  slug: string;
  name: string;
  sentence: string;
  href: string;
}

export interface ShopSearchBrand {
  name: string;
  href: string;
}

export interface ShopSearchIndex {
  products: ReturnType<typeof publicCatalogueIndex>['products'];
  bundles: ReturnType<typeof publicCatalogueIndex>['bundles'];
  categories: ShopSearchCategory[];
  brands: ShopSearchBrand[];
  prompts: string[];
}

export function shopSearchIndex(): ShopSearchIndex {
  const catalogue = publicCatalogueIndex();
  const brands = [...new Set(catalogue.products.map((product) => product.brand).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({
      name,
      href: `/shop/search?q=${encodeURIComponent(name)}`,
    }));

  return {
    products: catalogue.products,
    bundles: catalogue.bundles,
    categories: categories.map((category) => ({
      slug: category.slug,
      name: category.name,
      sentence: category.sentence,
      href: `/shop/category/${category.slug}`,
    })),
    brands,
    prompts: ['4-bay NAS', 'office wifi', 'ransomware backup', 'UPS', ...catalogue.prompts],
  };
}
