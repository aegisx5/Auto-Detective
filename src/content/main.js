/**
 * Main content script entry point for Auto Detective.
 * Coordinates site detection, VIN extraction, API decoding, and overlay injection.
 */
(() => {
  const ADAPTERS = [
    new AutotraderAdapter(),
    new CarGurusAdapter()
  ];

  let currentAdapter = null;

  /**
   * Detect which site adapter matches the current page.
   */
  function detectSite() {
    const url = window.location.href;
    for (const adapter of ADAPTERS) {
      if (adapter.matches(url)) {
        return adapter;
      }
    }
    return null;
  }

  /**
   * Send a message to the background service worker to decode a VIN.
   */
  function decodeVin(vin) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ type: 'DECODE_VIN', vin }, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (response && response.success) {
          resolve(response.data);
        } else {
          reject(new Error(response?.error || 'Unknown decode error'));
        }
      });
    });
  }

  /**
   * Process a single listing: extract VIN, decode, analyze, scan for lemon, overlay.
   * @param {object} opts
   * @param {string|null} opts.vin
   * @param {object|null} opts.vehicleInfo
   * @param {Element} opts.anchor
   * @param {object|null} [opts.lemonResult] - Pre-computed lemon scan result
   * @param {boolean} [opts.showLemonAlert] - Whether to show the modal alert
   */
  async function processListing({ vin, vehicleInfo, anchor, lemonResult = null, showLemonAlert = false }) {
    // Show lemon alert immediately if we have results (don't wait for VIN decode)
    if (showLemonAlert && lemonResult && lemonResult.found) {
      Overlay.showAlert(lemonResult);
    }

    if (!vin && !vehicleInfo) {
      return;
    }

    // If no VIN but we know it's a Tesla, we can show limited info
    if (!vin) {
      if (vehicleInfo && /tesla/i.test(vehicleInfo.make)) {
        Overlay.showError(anchor, 'VIN not found on page. Use the popup to enter VIN manually for full Tesla analysis.');
      }
      return;
    }

    // Check cache first
    let nhtsaData = await VinCache.get(vin);

    if (!nhtsaData) {
      const loader = Overlay.showLoading(anchor);
      try {
        nhtsaData = await decodeVin(vin);
        // Cache the result
        await VinCache.set(vin, nhtsaData);
      } catch (err) {
        if (loader) loader.remove();
        Overlay.showError(anchor, `Failed to decode VIN: ${err.message}`);
        return;
      }
      if (loader) loader.remove();
    }

    // Run make-specific analysis
    const makeAnalysis = AnalyzerRegistry.analyze(nhtsaData);

    // Inject overlay (includes lemon data in badges and panel)
    Overlay.inject(anchor, nhtsaData, makeAnalysis, { lemonResult });
  }

  /**
   * Process a listing detail page.
   * Runs lemon scan on the full page and shows an alert modal for critical findings.
   */
  async function processDetailPage(adapter) {
    const vin = adapter.extractVin();
    const vehicleInfo = adapter.extractVehicleInfo();
    const anchor = adapter.getOverlayAnchor();

    // Scan listing text for lemon/buyback/salvage indicators
    const lemonResult = LemonScanner.scanPage();
    if (lemonResult.found) {
      console.log(`[Auto Detective] Lemon scan found ${lemonResult.matches.length} indicator(s):`,
        lemonResult.matches.map(m => m.label));
    }

    await processListing({
      vin,
      vehicleInfo,
      anchor,
      lemonResult,
      showLemonAlert: true // Show the popup alert on detail pages
    });
  }

  /**
   * Process a search results page with multiple listings.
   * Lemon scanning is not run on search result cards (not enough text per card).
   */
  async function processSearchResults(adapter) {
    const cards = adapter.getListingCards();
    // Process cards in parallel but with a concurrency limit
    const BATCH_SIZE = 5;
    for (let i = 0; i < cards.length; i += BATCH_SIZE) {
      const batch = cards.slice(i, i + BATCH_SIZE);
      await Promise.allSettled(
        batch.map(card => {
          const { vin, info, anchor } = adapter.extractFromCard(card);
          return processListing({ vin, vehicleInfo: info, anchor });
        })
      );
    }
  }

  /**
   * Main initialization.
   */
  async function init() {
    // Check if extension is enabled
    const settings = await new Promise(resolve => {
      chrome.storage.local.get('settings', (result) => {
        resolve(result.settings || { enableOverlays: true });
      });
    });

    if (!settings.enableOverlays) return;

    currentAdapter = detectSite();
    if (!currentAdapter) return;

    console.log(`[Auto Detective] Detected site: ${currentAdapter.name}`);

    // Remove any existing overlays (in case of SPA navigation)
    Overlay.removeAll();

    if (currentAdapter.isListingPage()) {
      console.log('[Auto Detective] Processing listing detail page');
      await processDetailPage(currentAdapter);
    } else if (currentAdapter.isSearchResultsPage()) {
      console.log('[Auto Detective] Processing search results page');
      await processSearchResults(currentAdapter);
    }
  }

  // Listen for messages from popup (e.g., GET_VIN query)
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'GET_VIN') {
      const adapter = currentAdapter || detectSite();
      const vin = adapter ? adapter.extractVin() : null;
      sendResponse({ vin: vin || null });
    }
    return false;
  });

  // Run on page load
  init().catch(err => {
    console.error('[Auto Detective] Initialization error:', err);
  });

  // Observe for SPA-style navigation (URL changes without full page reload)
  let lastUrl = window.location.href;
  const observer = new MutationObserver(() => {
    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
      // Small delay to let the new page content render
      setTimeout(() => {
        init().catch(err => {
          console.error('[Auto Detective] Navigation re-init error:', err);
        });
      }, 1500);
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });
})();
