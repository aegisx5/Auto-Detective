/**
 * Base adapter class for automotive listing sites.
 * Each site adapter extends this and implements site-specific extraction logic.
 *
 * To add a new site:
 * 1. Create a new file in adapters/ extending SiteAdapter
 * 2. Implement all abstract methods
 * 3. Register it in main.js
 */
class SiteAdapter {
  constructor(name) {
    this.name = name;
  }

  /**
   * Check if the current page URL matches this site.
   * @param {string} url
   * @returns {boolean}
   */
  matches(url) {
    throw new Error('Subclass must implement matches()');
  }

  /**
   * Check if the current page is a vehicle listing detail page.
   * @returns {boolean}
   */
  isListingPage() {
    throw new Error('Subclass must implement isListingPage()');
  }

  /**
   * Check if the current page is a search results page with multiple listings.
   * @returns {boolean}
   */
  isSearchResultsPage() {
    throw new Error('Subclass must implement isSearchResultsPage()');
  }

  /**
   * Extract VIN from the listing page if visible.
   * @returns {string|null} VIN string or null if not found
   */
  extractVin() {
    throw new Error('Subclass must implement extractVin()');
  }

  /**
   * Extract basic vehicle info (year, make, model, trim) from the page.
   * Used as fallback when VIN is not available.
   * @returns {{ year: string, make: string, model: string, trim: string }|null}
   */
  extractVehicleInfo() {
    throw new Error('Subclass must implement extractVehicleInfo()');
  }

  /**
   * Get the DOM element where the overlay should be injected on a detail page.
   * @returns {Element|null}
   */
  getOverlayAnchor() {
    throw new Error('Subclass must implement getOverlayAnchor()');
  }

  /**
   * For search results pages: get all listing card elements.
   * @returns {Element[]}
   */
  getListingCards() {
    return [];
  }

  /**
   * For search results pages: extract VIN or vehicle info from a single listing card.
   * @param {Element} card
   * @returns {{ vin: string|null, info: object|null, anchor: Element }}
   */
  extractFromCard(card) {
    return { vin: null, info: null, anchor: card };
  }

  /**
   * Validate a VIN string (basic check: 17 alphanumeric chars, no I/O/Q).
   * @param {string} vin
   * @returns {boolean}
   */
  static isValidVin(vin) {
    if (!vin || typeof vin !== 'string') return false;
    const cleaned = vin.replace(/[\s-]/g, '').toUpperCase();
    return /^[A-HJ-NPR-Z0-9]{17}$/.test(cleaned);
  }

  /**
   * Clean and normalize a VIN string.
   * @param {string} vin
   * @returns {string}
   */
  static cleanVin(vin) {
    return vin.replace(/[\s-]/g, '').toUpperCase();
  }
}

// Make available globally
if (typeof window !== 'undefined') {
  window.SiteAdapter = SiteAdapter;
}
