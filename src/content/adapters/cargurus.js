/**
 * Site adapter for CarGurus.com
 * Handles VIN extraction and listing detection on CarGurus pages.
 */
class CarGurusAdapter extends SiteAdapter {
  constructor() {
    super('cargurus');
  }

  matches(url) {
    return /cargurus\.com/i.test(url);
  }

  isListingPage() {
    const url = window.location.href;
    // CarGurus detail pages: /Cars/.../listing/ or /inventory/
    return /\/(Cars|inventory)\/.*\/(listing|detail|sp)/i.test(url)
      || /inventorylisting/i.test(url);
  }

  isSearchResultsPage() {
    const url = window.location.href;
    return /\/(Cars|inventory)\//i.test(url) && !this.isListingPage();
  }

  extractVin() {
    // Strategy 1: JSON-LD
    const jsonLd = this._extractFromJsonLd();
    if (jsonLd) return jsonLd;

    // Strategy 2: DOM elements
    const domVin = this._extractFromDom();
    if (domVin) return domVin;

    // Strategy 3: Page text search
    const textVin = this._extractFromText();
    if (textVin) return textVin;

    return null;
  }

  _extractFromJsonLd() {
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const script of scripts) {
      try {
        const data = JSON.parse(script.textContent);
        const items = Array.isArray(data) ? data : [data];
        for (const item of items) {
          if (item.vehicleIdentificationNumber) {
            const vin = item.vehicleIdentificationNumber;
            if (SiteAdapter.isValidVin(vin)) return SiteAdapter.cleanVin(vin);
          }
          if (item.vin) {
            if (SiteAdapter.isValidVin(item.vin)) return SiteAdapter.cleanVin(item.vin);
          }
        }
      } catch (e) {
        // Skip
      }
    }
    return null;
  }

  _extractFromDom() {
    const selectors = [
      '[data-testid="vdp-vin"]',
      '.vin-value',
      '[class*="vin" i]',
      'span[class*="VIN" i]'
    ];

    for (const selector of selectors) {
      try {
        const elements = document.querySelectorAll(selector);
        for (const el of elements) {
          const match = el.textContent.match(/([A-HJ-NPR-Z0-9]{17})/i);
          if (match && SiteAdapter.isValidVin(match[1])) {
            return SiteAdapter.cleanVin(match[1]);
          }
        }
      } catch (e) {
        // Skip
      }
    }
    return null;
  }

  _extractFromText() {
    const containers = document.querySelectorAll('main, [role="main"], .vdp-content');
    const searchIn = containers.length > 0 ? containers : [document.body];

    for (const container of searchIn) {
      const vinLabelPattern = /VIN[:\s]*([A-HJ-NPR-Z0-9]{17})/gi;
      const match = vinLabelPattern.exec(container.textContent);
      if (match && SiteAdapter.isValidVin(match[1])) {
        return SiteAdapter.cleanVin(match[1]);
      }
    }
    return null;
  }

  extractVehicleInfo() {
    // Try JSON-LD
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const script of scripts) {
      try {
        const data = JSON.parse(script.textContent);
        const items = Array.isArray(data) ? data : [data];
        for (const item of items) {
          if (item['@type'] === 'Car' || item['@type'] === 'Vehicle') {
            return {
              year: item.vehicleModelDate || '',
              make: item.brand?.name || item.brand || '',
              model: item.model || '',
              trim: item.vehicleConfiguration || ''
            };
          }
        }
      } catch (e) {
        // Skip
      }
    }

    // Try heading
    const headings = document.querySelectorAll('h1, .listing-title');
    for (const h of headings) {
      const text = h.textContent.trim();
      const match = text.match(/(\d{4})\s+(\w+)\s+(.+)/);
      if (match) {
        return {
          year: match[1],
          make: match[2],
          model: match[3].trim(),
          trim: ''
        };
      }
    }

    return null;
  }

  getOverlayAnchor() {
    const selectors = [
      '.vdp-header',
      '[data-testid="vdp-header"]',
      '.listing-header',
      'h1'
    ];
    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (el) return el;
    }
    return document.body;
  }

  getListingCards() {
    const selectors = [
      '[data-testid="srp-listing"]',
      '.listing-row',
      '.cg-dealFinder-result',
      'article[class*="listing"]'
    ];
    for (const selector of selectors) {
      const cards = document.querySelectorAll(selector);
      if (cards.length > 0) return Array.from(cards);
    }
    return [];
  }

  extractFromCard(card) {
    let vin = null;
    const vinEl = card.querySelector('[class*="vin" i]');
    if (vinEl) {
      const match = vinEl.textContent.match(/([A-HJ-NPR-Z0-9]{17})/i);
      if (match && SiteAdapter.isValidVin(match[1])) {
        vin = SiteAdapter.cleanVin(match[1]);
      }
    }

    let info = null;
    const titleEl = card.querySelector('h2, h3, .listing-title, a[class*="title"]');
    if (titleEl) {
      const text = titleEl.textContent.trim();
      const match = text.match(/(\d{4})\s+(\w+)\s+(.+)/);
      if (match) {
        info = { year: match[1], make: match[2], model: match[3].trim(), trim: '' };
      }
    }

    return { vin, info, anchor: card };
  }
}

if (typeof window !== 'undefined') {
  window.CarGurusAdapter = CarGurusAdapter;
}
