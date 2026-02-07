/**
 * Site adapter for Autotrader.com
 * Handles VIN extraction and listing detection on Autotrader pages.
 */
class AutotraderAdapter extends SiteAdapter {
  constructor() {
    super('autotrader');
  }

  matches(url) {
    return /autotrader\.com/i.test(url);
  }

  isListingPage() {
    // Autotrader listing detail URLs use several path formats:
    //   /cars-for-sale/vehicledetails/...
    //   /cars-for-sale/vehicle/769168463
    //   /cars-for-sale/listing/...
    // The key indicator is a numeric ID at the end of the path.
    const url = window.location.href;
    return /\/cars-for-sale\/(vehicledetails|vehicle|listing)\//i.test(url);
  }

  isSearchResultsPage() {
    const url = window.location.href;
    return /\/cars-for-sale\/(all-cars|searchresults|used-cars|new-cars|keysearch)/i.test(url)
      && !this.isListingPage();
  }

  extractVin() {
    // Strategy 1: Look for VIN in structured data (JSON-LD)
    const jsonLd = this._extractFromJsonLd();
    if (jsonLd) return jsonLd;

    // Strategy 2: Look for VIN in common DOM locations
    const domVin = this._extractFromDom();
    if (domVin) return domVin;

    // Strategy 3: Look for VIN pattern anywhere in page text
    const textVin = this._extractFromText();
    if (textVin) return textVin;

    return null;
  }

  _extractFromJsonLd() {
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const script of scripts) {
      try {
        const data = JSON.parse(script.textContent);
        const vin = this._findVinInObject(data);
        if (vin && SiteAdapter.isValidVin(vin)) {
          return SiteAdapter.cleanVin(vin);
        }
      } catch (e) {
        // Skip invalid JSON
      }
    }
    return null;
  }

  _findVinInObject(obj) {
    if (!obj || typeof obj !== 'object') return null;
    // Check common VIN field names
    for (const key of ['vin', 'VIN', 'vehicleIdentificationNumber']) {
      if (obj[key] && typeof obj[key] === 'string') return obj[key];
    }
    // Check nested objects/arrays
    if (Array.isArray(obj)) {
      for (const item of obj) {
        const found = this._findVinInObject(item);
        if (found) return found;
      }
    } else {
      for (const val of Object.values(obj)) {
        if (typeof val === 'object') {
          const found = this._findVinInObject(val);
          if (found) return found;
        }
      }
    }
    return null;
  }

  _extractFromDom() {
    // Look for VIN in common Autotrader DOM patterns
    const selectors = [
      // VIN displayed in vehicle details section
      '[data-cmp="vinDisplay"]',
      '[data-testid="vin"]',
      '.vin-value',
      '.vehicle-vin',
      // Generic patterns
      '[class*="vin" i]',
      '[data-qa*="vin" i]',
      '[id*="vin" i]'
    ];

    for (const selector of selectors) {
      try {
        const elements = document.querySelectorAll(selector);
        for (const el of elements) {
          const text = el.textContent.trim();
          // Extract VIN pattern from text
          const match = text.match(/\b([A-HJ-NPR-Z0-9]{17})\b/i);
          if (match && SiteAdapter.isValidVin(match[1])) {
            return SiteAdapter.cleanVin(match[1]);
          }
        }
      } catch (e) {
        // Skip invalid selectors
      }
    }

    // Also check for VIN label followed by value
    const allText = document.querySelectorAll('span, div, td, dd, li, p');
    for (const el of allText) {
      const text = el.textContent.trim();
      if (/^VIN[:：\s]/i.test(text)) {
        const match = text.match(/([A-HJ-NPR-Z0-9]{17})/i);
        if (match && SiteAdapter.isValidVin(match[1])) {
          return SiteAdapter.cleanVin(match[1]);
        }
      }
    }

    return null;
  }

  _extractFromText() {
    // Last resort: scan visible text for VIN patterns
    // Focus on the main content area to avoid false positives
    const containers = document.querySelectorAll(
      'main, [role="main"], .vehicle-info, .listing-details, #vehicle-details'
    );
    const searchIn = containers.length > 0 ? containers : [document.body];

    for (const container of searchIn) {
      const text = container.textContent;
      // Look for "VIN" label near a 17-char code
      const vinLabelPattern = /VIN[:\s]*([A-HJ-NPR-Z0-9]{17})/gi;
      const match = vinLabelPattern.exec(text);
      if (match && SiteAdapter.isValidVin(match[1])) {
        return SiteAdapter.cleanVin(match[1]);
      }
    }
    return null;
  }

  extractVehicleInfo() {
    // Strategy 1: Extract from JSON-LD structured data
    const jsonLdInfo = this._vehicleInfoFromJsonLd();
    if (jsonLdInfo) return jsonLdInfo;

    // Strategy 2: Extract from page title / heading
    const headingInfo = this._vehicleInfoFromHeading();
    if (headingInfo) return headingInfo;

    // Strategy 3: Extract from URL
    const urlInfo = this._vehicleInfoFromUrl();
    if (urlInfo) return urlInfo;

    return null;
  }

  _vehicleInfoFromJsonLd() {
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const script of scripts) {
      try {
        const data = JSON.parse(script.textContent);
        const items = Array.isArray(data) ? data : [data];
        for (const item of items) {
          if (item['@type'] === 'Car' || item['@type'] === 'Vehicle' || item['@type'] === 'Product') {
            return {
              year: item.vehicleModelDate || item.productionDate || '',
              make: item.brand?.name || item.manufacturer?.name || item.brand || '',
              model: item.model || item.name || '',
              trim: item.vehicleConfiguration || ''
            };
          }
        }
      } catch (e) {
        // Skip
      }
    }
    return null;
  }

  _vehicleInfoFromHeading() {
    // Autotrader typically has headings like "2023 Tesla Model 3 Long Range"
    const headings = document.querySelectorAll(
      'h1, [data-cmp="heading"], .listing-title, .vehicle-title'
    );
    for (const h of headings) {
      const text = h.textContent.trim();
      const match = text.match(/(\d{4})\s+(\w+)\s+(.+)/);
      if (match) {
        const [, year, make, rest] = match;
        const yearNum = parseInt(year);
        if (yearNum >= 1980 && yearNum <= 2030) {
          // Try to split rest into model + trim
          const parts = rest.trim().split(/\s+/);
          const model = parts.slice(0, 2).join(' ');
          const trim = parts.slice(2).join(' ');
          return { year, make, model, trim };
        }
      }
    }
    return null;
  }

  _vehicleInfoFromUrl() {
    const url = window.location.href;
    // Autotrader URLs often contain year-make-model
    const match = url.match(/(\d{4})[_-](\w+)[_-]([\w-]+)/);
    if (match) {
      return {
        year: match[1],
        make: match[2].replace(/[_-]/g, ' '),
        model: match[3].replace(/[_-]/g, ' '),
        trim: ''
      };
    }
    return null;
  }

  getOverlayAnchor() {
    // Try common Autotrader container elements for the vehicle detail header area
    const selectors = [
      '[data-cmp="vehicleDetailHeader"]',
      '.vehicle-info-header',
      '.listing-header',
      '[data-testid="vehicle-header"]',
      // Fallback to first major heading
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
      '[data-cmp="inventoryListing"]',
      '.inventory-listing',
      '[data-testid="listing-card"]',
      '.vehicle-card'
    ];

    for (const selector of selectors) {
      const cards = document.querySelectorAll(selector);
      if (cards.length > 0) return Array.from(cards);
    }
    return [];
  }

  extractFromCard(card) {
    // Try to get VIN from the card
    let vin = null;
    const vinEl = card.querySelector('[class*="vin" i], [data-qa*="vin" i]');
    if (vinEl) {
      const match = vinEl.textContent.match(/([A-HJ-NPR-Z0-9]{17})/i);
      if (match && SiteAdapter.isValidVin(match[1])) {
        vin = SiteAdapter.cleanVin(match[1]);
      }
    }

    // Try to get vehicle info from card heading
    let info = null;
    const titleEl = card.querySelector('h2, h3, .vehicle-title, [data-cmp="vehicleTitle"]');
    if (titleEl) {
      const text = titleEl.textContent.trim();
      const match = text.match(/(\d{4})\s+(\w+)\s+(.+)/);
      if (match) {
        info = {
          year: match[1],
          make: match[2],
          model: match[3].trim(),
          trim: ''
        };
      }
    }

    return { vin, info, anchor: card };
  }
}

if (typeof window !== 'undefined') {
  window.AutotraderAdapter = AutotraderAdapter;
}
