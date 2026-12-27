import { describe, expect, it } from 'vitest';
import { formatHeadingCopy } from '../src/lib/copy-style';
import { buildSierpinskiSatelliteMarkup } from '../src/lib/sierpinski-satellite';

describe('formatHeadingCopy', () => {
  it('uses sentence case for section and card titles', () => {
    expect(formatHeadingCopy('Our core services')).toBe('Our core services');
    expect(formatHeadingCopy('Web development and digital presence')).toBe(
      'Web development and digital presence',
    );
    expect(formatHeadingCopy('Web Development And Digital Presence')).toBe(
      'Web development and digital presence',
    );
    expect(formatHeadingCopy('IT consulting and ongoing support')).toBe(
      'IT consulting and ongoing support',
    );
    expect(formatHeadingCopy('Client management systems')).toBe('Client management systems');
    expect(formatHeadingCopy('Client Management Systems')).toBe('Client management systems');
  });

  it('keeps acronyms, brands, and proper nouns', () => {
    expect(formatHeadingCopy('POS integration')).toBe('POS integration');
    expect(formatHeadingCopy('Inventory & POS systems')).toBe('Inventory & POS systems');
    expect(formatHeadingCopy('Why choose Brisbane Servers')).toBe('Why choose Brisbane Servers');
    expect(formatHeadingCopy('The challenge Australian businesses face')).toBe(
      'The challenge Australian businesses face',
    );
    expect(formatHeadingCopy('One Moment In Brisbane’s History')).toBe(
      'One moment in Brisbane’s history',
    );
    expect(formatHeadingCopy('PayID manual grant')).toBe('PayID manual grant');
    expect(formatHeadingCopy('A BIGPONS project')).toBe('A BIGPONS project');
    expect(formatHeadingCopy('Low-touch Sydney storage')).toBe('Low-touch Sydney storage');
    expect(formatHeadingCopy('BIGPONS · Access to truth in technology')).toBe(
      'BIGPONS · Access to truth in technology',
    );
  });

  it('keeps e-commerce hyphenation sensible', () => {
    expect(formatHeadingCopy('E-Commerce Integration')).toBe('E-commerce integration');
    expect(formatHeadingCopy('Retail & E-commerce')).toBe('Retail & e-commerce');
    expect(formatHeadingCopy('Customer Systems For Retail & E-Commerce')).toBe(
      'Customer systems for retail & e-commerce',
    );
    expect(formatHeadingCopy('Retail: inventory and e-commerce integration')).toBe(
      'Retail: inventory and e-commerce integration',
    );
  });

  it('keeps catalogue product names and is idempotent', () => {
    expect(formatHeadingCopy('Ubiquiti UniFi U7 Pro Wi-Fi 7 access point')).toBe(
      'Ubiquiti UniFi U7 Pro Wi-Fi 7 access point',
    );
    expect(formatHeadingCopy('Fixed-Price Bundles')).toBe('Fixed-price bundles');
    expect(formatHeadingCopy('How Ordering Works')).toBe('How ordering works');
    expect(formatHeadingCopy('AI Boost')).toBe('AI Boost');
    expect(formatHeadingCopy('Continue with AI Boost')).toBe('Continue with AI Boost');
    expect(formatHeadingCopy('Cloud Backup (Wasabi)')).toBe('Cloud backup (Wasabi)');
    const samples = [
      'Access to truth in technology',
      'Hardware and software, quoted',
      'Professional services: decisions grounded in sector context',
      'Small-office network pack (Essential, installed)',
      'Brisbane 2032 and the network the city must build',
    ];
    for (const sample of samples) {
      expect(formatHeadingCopy(formatHeadingCopy(sample))).toBe(formatHeadingCopy(sample));
    }
  });
});

describe('hero satellite marks', () => {
  it('renders compact filled icons instead of stroke glyphs', () => {
    const markup = buildSierpinskiSatelliteMarkup();
    expect(markup.nodes).toContain('class="satellite-node-icon"');
    expect(markup.nodes).toContain('fill="#fff"');
    expect(markup.nodes).not.toContain('stroke-width="1.75"');
    expect(markup.nodes).not.toContain('foreignObject');
  });
});
