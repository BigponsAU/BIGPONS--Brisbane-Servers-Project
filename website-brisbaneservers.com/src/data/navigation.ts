import { caseStudies } from './case-studies';
import { projectPurposeNav } from './brisbane-servers-project-objective';
import { categories } from './shop/categories';
import { isShopBuyPreview } from '../lib/shop/flags';

const shopCategoryLabels: Record<string, string> = {
  networking: 'Networking',
  storage: 'Storage',
  'business-notebooks': 'Business Notebooks',
  'software-and-licensing': 'Software and Licensing',
};

const projectPurposeGroup = {
  title: projectPurposeNav.groupTitle,
  items: [
    projectPurposeNav.programPage,
    projectPurposeNav.inferenceHub,
    projectPurposeNav.contribute,
  ],
};

export interface NavItem {
  label: string;
  href: string;
  children?: NavItem[];
  /** Multi-column panel (desktop) */
  groups?: NavGroup[];
  /** Exact path only. Use when this href is a prefix of a sibling link. */
  match?: 'exact';
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export function navHrefIsActive(href: string, currentPath: string, match?: 'exact'): boolean {
  const pathOnly = href.split('#')[0] || href;
  const current = currentPath.split('#')[0] || currentPath;
  if (match === 'exact') return current === pathOnly;
  if (pathOnly === '/' && current === '/') return true;
  if (pathOnly !== '/' && current.startsWith(pathOnly)) return true;
  return false;
}

export function navItemIsActive(item: NavItem, currentPath: string): boolean {
  if (navHrefIsActive(item.href, currentPath, item.match)) return true;
  if (item.href === '/projects' && currentPath.startsWith('/case-studies')) return true;
  const nested = [...(item.children ?? []), ...(item.groups?.flatMap((g) => g.items) ?? [])];
  return nested.some((child) => {
    const childPath = child.href.split('#')[0] || child.href;
    /* Portal framework lives at /account but is not the About section — don't light up About */
    if (item.href === '/about' && childPath === '/account') return false;
    return navHrefIsActive(child.href, currentPath, child.match);
  });
}

/** Dropdown toggle highlight only — not cross-links in mega menus (e.g. /resources under Projects). */
export function navDropdownToggleIsActive(item: NavItem, currentPath: string): boolean {
  const pathOnly = item.href.split('#')[0] || item.href;
  if (pathOnly === '/' && currentPath === '/') return true;
  if (pathOnly !== '/' && currentPath.startsWith(pathOnly)) return true;
  if (item.href === '/projects' && currentPath.startsWith('/case-studies')) return true;
  return false;
}

export const navigation: NavItem[] = [
  {
    label: 'Home',
    href: '/',
  },
  {
    label: 'Resources',
    href: '/resources',
    groups: [
      {
        title: 'Start here',
        items: [
          { label: 'All resources', href: '/resources' },
        ],
      },
      projectPurposeGroup,
      {
        title: 'Industry hubs',
        items: [
          { label: 'Professional Services', href: '/resources/professional-services' },
          { label: 'Retail & E-commerce', href: '/resources/retail' },
          { label: 'Healthcare & Medical Practices', href: '/resources/healthcare' },
          { label: 'Hospitality & Tourism', href: '/resources/hospitality' },
          { label: 'Construction & Trades', href: '/resources/construction' },
          { label: 'Finance & Accounting', href: '/resources/finance' },
          { label: 'Manufacturing & Production', href: '/resources/manufacturing' },
        ],
      },
    ],
  },
  {
    label: 'Projects',
    href: '/projects',
    groups: [
      projectPurposeGroup,
      {
        title: 'Delivery',
        items: [
          { label: 'Projects overview', href: '/projects' },
          { label: 'All case studies', href: '/case-studies' },
        ],
      },
      {
        title: 'Case studies',
        items: caseStudies.map((study) => ({
          label: study.navLabel ?? study.cardTitle,
          href: `/case-studies/${study.slug}`,
        })),
      },
    ],
  },
  {
    label: 'Services',
    href: '/services',
  },
  {
    label: 'Shop',
    href: '/shop',
    children: [
      { label: 'Shop home', href: '/shop', match: 'exact' },
      ...categories.map((category) => ({
        label: shopCategoryLabels[category.slug] ?? category.name,
        href: `/shop/category/${category.slug}`,
      })),
      { label: 'Bundles', href: '/shop/bundles' },
      ...(isShopBuyPreview() ? [{ label: 'Basket', href: '/shop/basket' }] : []),
      { label: 'Request a quote', href: '/shop/quote' },
    ],
  },
  {
    label: 'About',
    href: '/about',
    groups: [
      projectPurposeGroup,
      {
        title: 'About Brisbane Servers',
        items: [
          { label: 'About us', href: '/about' },
          { label: 'Corrections welcome', href: '/about#corrections-welcome' },
        ],
      },
      {
        title: 'Workspace standards',
        items: [
          { label: 'Portal voice framework', href: '/account#portal-voice-framework' },
        ],
      },
    ],
  },
  {
    label: 'Sign in',
    href: '/account',
  },
];
