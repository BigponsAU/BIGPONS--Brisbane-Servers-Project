import type { FeedRow } from '../engine/types';

export const SHOP_CATEGORIES = [
  'Networking',
  'Storage',
  'Business Notebooks',
  'Software and Licensing',
  'Bundles',
] as const;

export type ShopCategoryName = (typeof SHOP_CATEGORIES)[number];

const BRAND_TIER_1 = new Set([
  'UBIQUITI', 'TPLINK', 'NETGEAR', 'CISCO', 'HPE', 'EATON', 'APC',
  'QNAP', 'SEAGATE', 'SAMSUNG', 'LACIE', 'LENOVO', 'HP', 'DELL',
  'MICROSOFT', 'ADOBE', 'VEEAM', 'LOGITECH', 'ASUS', 'BIGPONS',
]);
const BRAND_TIER_2 = new Set([
  'RUCKUS', 'REYEE', 'RUIJIE', 'DLINK', 'SONICWALL', 'POWERSHIEL',
  'ASUSTOR', 'ADATA', 'TOSHIBA', 'DYNABOOK', 'TREND MICR', 'HUNTRESS',
  'AVEPOINT', 'CHECKPOINT', 'YEALINK', 'JABRA', 'POLY', 'LG', 'INSTA360',
  'JUNIPER', 'EXTREME',
]);

const PRICE_BANDS: Record<ShopCategoryName, [number, number, number, number, number, number]> = {
  Networking: [80, 1400, 40, 2800, 25, 6000],
  Storage: [90, 1600, 45, 3200, 25, 7000],
  'Business Notebooks': [1100, 3200, 750, 4500, 500, 7500],
  'Software and Licensing': [30, 900, 15, 2200, 8, 5000],
  Bundles: [400, 4500, 200, 7500, 150, 12000],
};

const RE_RESTRICTED_LIC =
  /\b(EDU|EDUC|EDUCATION|ACADEMIC|K-12|HED|CAMPUS|CLASSROOM|FACULTY|STUDENT|SCHOOL|GOV|GOVT|GOVERNMENT|CHARITY|NFP|NON-?PROFIT|EES|A1|A3|A5)\b/i;
const RE_TRAINING_SERVICE =
  /\b(TRAINING|COURSE|WORKSHOP|CERTIFICATION|EXAM|BOOTCAMP|CLASSROOM|INSTRUCTOR|STAGING SERVICE|INSTALLATION SERVICE|PREVENTIVE MAINT|ONSITE SERVICE|PROFESSIONAL SERVICE|MIGRATION SUPPORT|LABS)\b/i;
const RE_WARRANTY =
  /\b(CARE PACK|CAREPACK|WARRANTY|EXTENDED SERVICE|SMARTNET|PROSUPPORT|KEEP YOUR DRIVE|ACCIDENTAL DAMAGE|NBD ONSITE|POST WARRANTY|SUPPORT CONTRACT|HARDWARE SUPPORT|SERVICE PLAN|WTY EXTENSION|YR SUPPORT ONLY)\b/i;
const RE_PROMO_JUNK =
  /(01BONUS|01BLENDER|\+ ?BONUS|\bVOUCHER\b|\bCOLES\b|\bMYER\b|GIFT CARD|MASTERCARD|\$\d+ ?MC\b|NUTRIBULLET|\bBLENDER\b|COFFEE MACHINE|ESPRESSO|AIRFRYER|\bYETI\b|\bCLEARANCE\b|\bEX-?DEMO\b|\bDEMO UNIT\b|\bREFURB|\bEND OF LIFE\b|\bEOL\b|\bDISCONTINUED\b|\bSAMPLE\b|FREE .* WITH|& ?BONUS|PRO SUPPORT UPG|FOR \$\d+)/i;
const RE_SPARE_PART =
  /\b(PATCH CABLE|PATCH CORD|ETHERNET CABLE|POWER CORD|C13 TO C14|C14 TO|MOUNTING BRACKET|WALL MOUNT|POLE MOUNT|CEILING MOUNT|RACK MOUNT KIT|RAIL KIT|FACEPLATE|BEZEL|CADDY|TRAY|FAN MODULE|POWER SUPPLY MODULE|PSU MODULE|TRANSCEIVER|SFP\+ MODULE|QSFP|OPTICAL MODULE|DAC CABLE|ATTENUATOR|ANTENNA ONLY|LIGHTNING ARRESTOR|REPLACEMENT BATTERY|BATTERY CARTRIDGE|SCREEN PROTECTOR|PRIVACY FILTER|CARRY CASE|BACKPACK|SLEEVE|STYLUS|PEN TIP|AC ADAPTER|POWER ADAPTER|CHARGER|KEYBOARD & MOUSE|KEYBOARD AND MOUSE|WIRELESS MOUSE|USB-C HUB|DOCKING STATION|SCREW|CAGE NUT|BLANKING PANEL|TONER|INK CARTRIDGE|DRUM UNIT|PAPER ROLL|LABEL TAPE|FILAMENT)\b/i;

export interface RankedCandidate {
  shopCategory: ShopCategoryName;
  subcategory: string;
  brand: string;
  title: string;
  score: number;
  stockScore: number;
  dedupKey: string;
}

function num(value: number | null | undefined): number {
  return value ?? 0;
}

export function classifyFeedRow(row: FeedRow): { category: ShopCategoryName; subcategory: string } | { excluded: string } {
  const status = row.status.trim().toUpperCase();
  const type = row.type.trim();
  const prim = row.primaryCategory.trim().toUpperCase();
  const sec = row.secondaryCategory.trim().toUpperCase();
  const vendor = row.vendor.trim().toUpperCase();
  const stockCode = row.stockCode.trim().toUpperCase();
  const desc = row.description.trim();
  const descU = desc.toUpperCase();
  const rrp = num(row.listEx);
  const dealer = num(row.tradeEx);
  const stock = num(row.stockAvailable);

  if (status !== 'A') return { excluded: 'inactive_or_temp_status' };
  if (type === 'SpecialItem') return { excluded: 'special_order_item' };
  if (dealer <= 0 || rrp <= 0) return { excluded: 'missing_or_zero_price' };
  if (prim === 'SERVICES' || vendor === 'LUMIFY' || ['TRAINING', 'SERVICES', 'STAGING SERVICES', 'PROFESSIONAL SERVICE', 'INSTALLATION SERVICE', 'MIGRATION'].includes(sec)) {
    return { excluded: 'training_or_services' };
  }
  if (RE_TRAINING_SERVICE.test(descU)) return { excluded: 'training_or_services' };
  if (prim === 'WARRANTY' || sec.includes('WARRANTY') || sec === 'MAINTENANCE' || sec === 'POST WARRANTY') {
    return { excluded: 'warranty_or_maintenance' };
  }
  if (RE_WARRANTY.test(descU) && type !== 'BundledItem') return { excluded: 'warranty_or_maintenance' };
  if (['CLEARANCE', 'CLEARANCES', 'SAMPLE', 'PROMO'].includes(sec) || RE_PROMO_JUNK.test(descU) || stockCode.startsWith('01BONUS') || stockCode.startsWith('01BLENDER')) {
    return { excluded: 'clearance_eol_or_reseller_promo' };
  }
  if (['RESERVED INSTANCES', 'NCE ACADEMIC', 'OPEN VALUE GOVT', 'OV ACADEMIC', 'OV CHARITY', 'NCE CHARITY', 'ACADEMIC', 'GOVERNMENT', 'OV SUBSCRIPTION EES', 'OV SUBSCRIPTION GOVT', 'PERPETUAL CHARITY'].includes(sec)) {
    return { excluded: 'restricted_or_enterprise_licensing' };
  }
  if (prim === 'SOFTWARE' && RE_RESTRICTED_LIC.test(descU)) return { excluded: 'restricted_or_enterprise_licensing' };
  if (['CONSUMABLES', 'BAGS AND CASES', 'RACKS'].includes(prim)) return { excluded: 'out_of_scope_category' };
  if (['CABLES', 'COPPER ETHERNET CABL', 'OPTIONS', 'OPTION', 'ACCESSORIES', 'MODULES', 'SPARE', 'SPARES & ACCESSORIES', 'REPLACEMENT BATTERY', 'BRACKETS', 'ADAPTERS', 'RACK OPTIONS', 'NOTEBOOK-OPTIONS'].includes(sec)) {
    if (!((prim === 'STORAGE' || prim === 'COMPONENTS') && /\b(SSD|NVME|IRONWOLF|EXOS|SKYHAWK|HARD DRIVE|HDD)\b/.test(descU) && !RE_SPARE_PART.test(descU))) {
      return { excluded: 'spare_part_cable_or_accessory' };
    }
  }
  if (RE_SPARE_PART.test(descU) && type !== 'BundledItem') return { excluded: 'spare_part_cable_or_accessory' };

  const bulkCarton = /\b(10X BUNDLE|BUNDLE10|BUNDLE 10|20 UNITS|10 UNITS|10 UNIT|50 PACK|25 PACK|10-PACK|10 PACK)\b/.test(descU);
  const bundleCandidate = type === 'BundledItem' || /\b(BUNDLE|STARTER KIT|ROOM KIT|2-?PACK|3-?PACK|5-?PACK|MULTI-?PACK)\b/.test(descU);
  if (bundleCandidate && !bulkCarton && prim !== 'SOFTWARE') {
    if (stock > 0 && stock < 100000 && rrp >= 150 && rrp <= 12000) {
      if ((prim === 'STORAGE' || prim === 'STORAGE MEDIA') && /\b(NAS|QNAP|ASUSTOR)\b/.test(descU)) {
        return { category: 'Bundles', subcategory: 'nas-storage-bundles' };
      }
      if (prim === 'NETWORKING' && /\b(DECO|MESH|WI-?FI|AP\b|ACCESS POINT|SWITCH|ROUTER|UNIFI|OMADA|KIT)\b/.test(descU)) {
        return { category: 'Bundles', subcategory: 'networking-and-wifi-packs' };
      }
      if ((prim === 'NOTEBOOKS' || prim === 'DESKTOPS') && /(\+|MONITOR|DOCK|HEADSET|BUNDLE|KIT)/.test(descU)) {
        return { category: 'Bundles', subcategory: 'workstation-and-laptop-bundles' };
      }
      if ((prim === 'VIDEO CONFERENCING' || prim === 'COMMUNICATIONS') && /\b(ROOM|KIT|MEETUP|RALLY|THINKSMART|MTR|TEAMS|WEBCAM|BUNDLE)\b/.test(descU)) {
        return { category: 'Bundles', subcategory: 'meeting-room-kits' };
      }
      if (prim === 'UPS' && /\b(UPS|BUNDLE|KIT)\b/.test(descU)) {
        return { category: 'Bundles', subcategory: 'power-and-infrastructure-bundles' };
      }
    }
    if (type === 'BundledItem') return { excluded: 'internal_or_out_of_scope_bundle' };
  }

  if (prim === 'NETWORKING') {
    if (stock >= 100000 || ['LICENSES', 'SOFTWARE', 'ENDPOINT SECURITY'].includes(sec)) {
      if (/\b(CYBERSECURE|SECURITY|FIREWALL|PROTECT)\b/.test(descU) && !/\b(RENEW|UPGRADE|SUPPORT|SMARTNET|ENTERPRISE|UXI|E-STU|SENSOR|ZEBRA|1000|5000)\b/.test(descU) && rrp >= 20 && rrp <= 2500) {
        return { category: 'Software and Licensing', subcategory: 'endpoint-and-network-security' };
      }
      return { excluded: 'enterprise_network_license_or_virtual' };
    }
    if (stock <= 0) return { excluded: 'out_of_stock_hardware' };
    if (rrp < 25 || rrp > 6000) return { excluded: 'outside_smb_price_range' };
    if (sec === 'IP PHONES' || /\b(IP PHONE|DESK PHONE|HANDSET|CONFERENCE PHONE)\b/.test(descU)) {
      return { excluded: 'out_of_scope_category' };
    }
    if (['ACCESS POINTS', 'WIRELESS'].includes(sec) || /\b(ACCESS POINT|WI-?FI ?[567]|WIFI ?[567]|MESH|DECO|U7-|U6-|EAP\d|AP\d{3}|INDOOR AP|OUTDOOR AP)\b/.test(descU)) {
      return { category: 'Networking', subcategory: 'access-points' };
    }
    if (['MANAGED SWITCH', 'SWITCHES', 'UNMANAGED SWITCH', 'WEB MANAGED SWITCHES', 'NEXUS'].includes(sec) || /\b(SWITCH|USW-|TL-SG|SG\d{4}|GS\d{3}|POE\+? SWITCH)\b/.test(descU)) {
      if (sec.includes('NEXUS') || descU.includes('CHASSIS') || descU.includes('LINE CARD')) {
        return { excluded: 'enterprise_datacentre_hardware' };
      }
      return { category: 'Networking', subcategory: 'switches' };
    }
    if (['ROUTER', 'ROUTERS', 'SECURITY APPLIANCES', 'SECURITY'].includes(sec) || /\b(ROUTER|GATEWAY|DREAM MACHINE|UDM-|UCG-|UXG-|FIREWALL|MODEM|4G LTE|5G ROUTER|OMADA.*GATEWAY)\b/.test(descU)) {
      return { category: 'Networking', subcategory: 'gateways-and-routers' };
    }
    return { excluded: 'unclassified_networking_part' };
  }

  if (prim === 'UPS') {
    if (stock <= 0 || stock >= 100000) return { excluded: 'out_of_stock_hardware' };
    if (rrp < 60 || rrp > 5500) return { excluded: 'outside_smb_price_range' };
    if (['MANAGEMENT', 'PDU', 'RACKS', 'BYPASS SWITCHES', 'INDUSTRIAL UPS', 'ENTERPRISE UPS'].includes(sec)) {
      return { excluded: 'enterprise_or_ups_accessory' };
    }
    if (/\b(UPS|VA|KVA|BACK-UPS|SMART-UPS|EASY UPS|5S|5P|5PX|5E|9SX|9PX|CENTURION|DEFENDER)\b/.test(descU)) {
      return { category: 'Networking', subcategory: 'power-protection' };
    }
    return { excluded: 'ups_accessory' };
  }

  if (['STORAGE', 'STORAGE MEDIA', 'COMPONENTS'].includes(prim)) {
    if (stock <= 0 || stock >= 100000) return { excluded: 'out_of_stock_hardware' };
    if (['TAPE', 'LTO', 'LTO CASE', 'SAN', 'BLADE', 'CTO', 'D2D', 'MEMORY', 'GPU', 'COOLING', 'PC CHASSIS', 'POWER SUPPLY', 'CHARGING CABINET', 'MICE & KEYBOARDS', 'GRAPHICS CARD', 'GAMING ACCESSORIES', 'TABLETS', 'POWER'].includes(sec)) {
      return { excluded: 'out_of_scope_or_enterprise_storage' };
    }
    if (/\b(LTO-?\d|TAPE DRIVE|TAPE CARTRIDGE|FIBRE CHANNEL|SAN ARRAY|STORAGE ARRAY)\b/.test(descU)) {
      return { excluded: 'out_of_scope_or_enterprise_storage' };
    }
    if (rrp < 25 || rrp > 7000) return { excluded: 'outside_smb_price_range' };
    if (['PORTABLE HDD', 'USB DRIVES'].includes(sec) || /\b(PORTABLE SSD|PORTABLE HDD|EXTERNAL HARD DRIVE|EXTERNAL SSD|RUGGED|CANVIO|SHIELD|T7|T9|ONE TOUCH|EXPANSION PORTABLE)\b/.test(descU)) {
      return { category: 'Storage', subcategory: 'portable-storage' };
    }
    if (['INTERNAL HDD', 'INTERNAL SSD'].includes(sec) || (/\b(IRONWOLF|EXOS|SKYHAWK|BARRACUDA|NVME|M\.2 SSD|SATA SSD|990 PRO|980 PRO|870 EVO|INTERNAL SSD|INTERNAL HDD|HARD DRIVE)\b/.test(descU) && !/\b(BAY NAS|NAS ENCLOSURE|TS-\d{3}|TVS-|AS\d{4}T|DISKSTATION)\b/.test(descU))) {
      return { category: 'Storage', subcategory: 'nas-and-internal-drives' };
    }
    if (sec === 'NAS' || /\b(BAY NAS|NAS ENCLOSURE|TS-\d{3}|TVS-|AS\d{4}T|DISKSTATION|RACKSTATION|\bNAS\b)\b/.test(descU)) {
      return { category: 'Storage', subcategory: 'nas' };
    }
    return { excluded: 'out_of_scope_component' };
  }

  if (prim === 'NOTEBOOKS') {
    if (stock <= 0 || stock >= 100000) return { excluded: 'out_of_stock_hardware' };
    if (rrp < 500 || rrp > 7500) return { excluded: 'outside_smb_price_range' };
    const laptop = /\b(THINKPAD|THINKBOOK|ELITEBOOK|PROBOOK|ZBOOK|LATITUDE|VOSTRO|PRECISION|SURFACE LAPTOP|SURFACE PRO|TECRA|PORTEGE|NOTEBOOK|LAPTOP|BOOK|U5-|U7-|U9-|I5-|I7-|I9-|RYZEN|R5-|R7-|SNAPDRAGON|CORE ULTRA|13\.3"|14"|15\.6"|16")\b/.test(descU);
    if (!laptop) return { excluded: 'misfiled_notebook_accessory' };
    if (/\b(2-?IN-?1|2IN1|X360|YOGA|SURFACE PRO|DETACHABLE|FLIP|CONVERTIBLE)\b/.test(descU)) {
      return { category: 'Business Notebooks', subcategory: '2-in-1-and-detachable' };
    }
    if (['13 INCH', '13.3 INCH'].includes(sec) || /\b(13"|13\.3"|13\.5"|13\.8"|X13|X30)\b/.test(descU)) {
      return { category: 'Business Notebooks', subcategory: '13-inch' };
    }
    if (['15 INCH', '16 INCH', '18 INCH'].includes(sec) || /\b(15"|15\.6"|16"|T16|E16|L16|P16|A60|A65|460|660|860)\b/.test(descU)) {
      return { category: 'Business Notebooks', subcategory: '15-to-16-inch' };
    }
    return { category: 'Business Notebooks', subcategory: '14-inch' };
  }

  if (prim === 'SOFTWARE') {
    if (rrp < 8 || rrp > 5000) return { excluded: 'outside_smb_price_range' };
    if (['MSP', 'UPGRADE', 'MAINTENANCE', 'ENTERPRISE', 'SERVICES', 'MIGRATION'].includes(sec)) {
      return { excluded: 'enterprise_or_msp_software' };
    }
    if (/\b(RENEW|RENEWAL|UPGRADE|TRUE-?UP|ADD-?ON|ADDITIONAL|STEP-?UP|SASTU|OLV|NOLVL|ADD PROD|LSA|SA ONLY|1000 TIER|10000 TIER|100000 TIER|500[-]999|1000\+|ENTERPRISE|DATACENTER|SQL SERVER ENTERPRISE|EXCHANGE SERVER)\b/.test(descU)) {
      return { excluded: 'renewal_addon_or_enterprise_tier' };
    }
    if (vendor === 'MICROSOFT' && /\b(365|OFFICE|WINDOWS 11|WINDOWS PRO|TEAMS|VISIO|PROJECT|COPILOT|DEFENDER)\b/.test(descU)) {
      return { category: 'Software and Licensing', subcategory: 'productivity-and-os' };
    }
    if (vendor === 'ADOBE' && /\b(CREATIVE CLOUD|ACROBAT|PHOTOSHOP|ILLUSTRATOR|PREMIERE|INDESIGN|SIGN)\b/.test(descU)) {
      return { category: 'Software and Licensing', subcategory: 'creative-and-document' };
    }
    if (vendor === 'VEEAM' || vendor === 'AVEPOINT' || sec === 'CLOUD BACKUP') {
      return { category: 'Software and Licensing', subcategory: 'backup-and-cloud' };
    }
    if (vendor === 'TREND MICR' || vendor === 'HUNTRESS' || vendor === 'CHECKPOINT' || sec === 'SECURITY') {
      if (/\b(101-|251-|501-|1001-|2001-|5001-|500 TIER|1000 TIER)\b/.test(descU)) {
        return { excluded: 'enterprise_seat_tier' };
      }
      return { category: 'Software and Licensing', subcategory: 'endpoint-and-network-security' };
    }
    return { excluded: 'niche_or_enterprise_software' };
  }

  return { excluded: 'out_of_scope_category' };
}

export function scoreFeedRow(
  row: FeedRow,
  category: ShopCategoryName,
  weeklyCodes: Set<string> = new Set(),
): { score: number; stockScore: number } {
  const stock = num(row.stockAvailable);
  const rrp = num(row.listEx);
  const dealer = num(row.tradeEx);
  const vendor = row.vendor.trim().toUpperCase();
  const desc = row.description.trim();
  const descU = desc.toUpperCase();
  const stockCode = row.stockCode.trim().toUpperCase();

  let stockScore = 0;
  if (stock >= 100000) stockScore = 16;
  else if (stock >= 50) stockScore = 20;
  else if (stock >= 20) stockScore = 17;
  else if (stock >= 10) stockScore = 14;
  else if (stock >= 5) stockScore = 10;
  else if (stock >= 1) stockScore = 5;

  const weekly = weeklyCodes.has(stockCode) ? 10 : 0;
  const brand = BRAND_TIER_1.has(vendor) ? 20 : BRAND_TIER_2.has(vendor) ? 14 : 8;
  const [swMin, swMax, adjMin, adjMax, hMin, hMax] = PRICE_BANDS[category];
  let priceFit = 0;
  if (rrp >= swMin && rrp <= swMax) priceFit = 15;
  else if (rrp >= adjMin && rrp <= adjMax) priceFit = 10;
  else if (rrp >= hMin && rrp <= hMax) priceFit = 5;

  const margin = rrp > 0 ? (rrp - dealer) / rrp : 0;
  let marginScore = 0;
  if (margin >= 0.25) marginScore = 15;
  else if (margin >= 0.2) marginScore = 12;
  else if (margin >= 0.15) marginScore = 9;
  else if (margin >= 0.1) marginScore = 6;
  else if (margin >= 0.05) marginScore = 3;

  const specHits = (descU.match(/\b(WI-?FI ?[67]|POE\+?|GBE|10G|2\.5G|PORT|BAY|TB|GB|SSD|NVME|SATA|13\.3"|14"|15\.6"|16"|WUXGA|FHD|OLED|WIN11|W11P|PRO|VA|KVA|1YR|3YR|12M|1Y|2-PACK|3-PACK)\b/g) ?? []).length;
  let clarity = Math.min(7, specHits * 2);
  if (desc.length >= 28 && desc.length <= 135) clarity += 3;
  else if (desc.length >= 18) clarity += 1.5;
  clarity = Math.min(10, clarity);

  let fit = 4;
  if (category === 'Networking' && /\b(WI-?FI ?7|WIFI ?7|BE\d{4}|U7-|POE\+?|2\.5G|10G|CLOUD GATEWAY|UDM-|OMADA|DECO|SMART-UPS|5S|5P|5PX)\b/.test(descU)) fit += 4;
  if (category === 'Storage' && /\b(2-?BAY|4-?BAY|IRONWOLF|NVME|990 PRO|T7|T9|RUGGED|2\.5GBE|TS-\d{3}|AS\d{4})\b/.test(descU)) fit += 4;
  if (category === 'Business Notebooks') {
    if (/\b(THINKPAD|ELITEBOOK|PROBOOK|LATITUDE|SURFACE|CORE ULTRA|U5-|U7-|RYZEN)\b/.test(descU)) fit += 2;
    if (/\b(16GB|32GB|64GB)\b/.test(descU) && /\b(512GB|1TB|2TB)\b/.test(descU)) fit += 2;
  }
  if (category === 'Software and Licensing' && /\b(365 BUSINESS|ACROBAT PRO|CREATIVE CLOUD|DATA CLOUD MS 365|WINDOWS 11 PRO|CYBERSECURE|EDR|1Y|12M)\b/.test(descU)) fit += 4;
  if (category === 'Bundles' && /\b(NAS|WI-?FI ?7|DECO|MEETUP|RALLY|THINKPAD|PROBOOK|ELITEBOOK|MONITOR|DOCK)\b/.test(descU)) fit += 4;
  fit = Math.min(10, fit);

  return {
    score: Math.round((stockScore + weekly + brand + priceFit + marginScore + clarity + fit) * 10) / 10,
    stockScore,
  };
}

export function dedupKey(category: string, vendor: string, title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/\b(1-25|26-50|51-100|10-25|1-10|new|normal|commercial|anz|au)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 7)
    .join(' ');
  return `${category}|${vendor}|${cleaned}`;
}

export function candidateFromRow(row: FeedRow, weeklyCodes?: Set<string>): RankedCandidate | null {
  const classified = classifyFeedRow(row);
  if ('excluded' in classified) return null;
  const brand = row.vendor.trim() || 'Unknown';
  const title = row.description.trim().slice(0, 160);
  const scored = scoreFeedRow(row, classified.category, weeklyCodes);
  return {
    shopCategory: classified.category,
    subcategory: classified.subcategory,
    brand,
    title,
    score: scored.score,
    stockScore: scored.stockScore,
    dedupKey: dedupKey(classified.category, row.vendor.trim().toUpperCase(), title),
  };
}
