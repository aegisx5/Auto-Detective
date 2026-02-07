/**
 * Lemon / Buyback / Branded Title Scanner.
 * Scans listing page text for indicators that a vehicle has a problematic title
 * history: manufacturer buyback (lemon law), salvage title, rebuilt title,
 * flood damage, etc.
 *
 * These disclosures are sometimes buried in the listing description or fine
 * print. This scanner surfaces them prominently.
 */
const LemonScanner = (() => {

  /**
   * Each pattern has:
   *   regex   - pattern to match (case-insensitive)
   *   label   - short human-readable label
   *   severity - 'critical' | 'warning'
   *   description - explanation shown to the user
   *
   * Patterns are ordered roughly by severity / specificity.
   */
  const PATTERNS = [
    // ── Lemon Law / Manufacturer Buyback ──────────────────────────
    {
      regex: /\blemon\s*law\b/i,
      label: 'Lemon Law',
      severity: 'critical',
      description: 'This listing references a lemon law claim. The vehicle may have been repurchased by the manufacturer due to recurring defects that could not be repaired.'
    },
    {
      regex: /\bmanufacturer\s*(?:buy\s*back|buyback)\b/i,
      label: 'Manufacturer Buyback',
      severity: 'critical',
      description: 'This vehicle was bought back by the manufacturer, typically under lemon law. It had defects serious enough that the manufacturer repurchased it.'
    },
    {
      regex: /\bbuy\s*back\b/i,
      label: 'Buyback',
      severity: 'critical',
      description: 'This listing mentions a buyback. The vehicle may have been repurchased due to unresolvable defects.'
    },
    {
      regex: /\blemon\b(?!\s*(meringue|yellow|juice|zest|drop|cake|bar|tart|pepper|grass|verbena|balm|peel|curd|slice|tree|grove|aid))/i,
      label: 'Lemon Reference',
      severity: 'critical',
      description: 'The word "lemon" appears in this listing. Review the context carefully — this may indicate the vehicle has a lemon history.'
    },

    // ── Branded / Salvage Titles ──────────────────────────────────
    {
      regex: /\bsalvage\s*title\b/i,
      label: 'Salvage Title',
      severity: 'critical',
      description: 'This vehicle has a salvage title, meaning it was declared a total loss by an insurance company due to damage, theft, or other reasons.'
    },
    {
      regex: /\brebuilt\s*title\b/i,
      label: 'Rebuilt Title',
      severity: 'critical',
      description: 'This vehicle has a rebuilt title. It was previously salvaged and has been repaired and re-inspected, but may still have hidden issues.'
    },
    {
      regex: /\bbranded\s*title\b/i,
      label: 'Branded Title',
      severity: 'critical',
      description: 'This vehicle has a branded title, indicating a significant event in its history such as salvage, flood damage, or lemon law buyback.'
    },
    {
      regex: /\btitle\s*(?:is|:)\s*(?:salvage|rebuilt|branded|junk)\b/i,
      label: 'Non-Clean Title',
      severity: 'critical',
      description: 'The title is explicitly listed as non-clean. This significantly affects value and may indicate serious prior damage.'
    },
    {
      regex: /\bjunk\s*title\b/i,
      label: 'Junk Title',
      severity: 'critical',
      description: 'This vehicle has a junk title. It was deemed unfit for road use and is typically sold only for parts or scrap.'
    },

    // ── Flood / Water Damage ──────────────────────────────────────
    {
      regex: /\bflood\s*(?:damage[d]?|title|vehicle|car)\b/i,
      label: 'Flood Damage',
      severity: 'critical',
      description: 'This listing indicates flood or water damage. Flood-damaged vehicles can have severe hidden electrical and mechanical issues.'
    },
    {
      regex: /\bwater\s*damage\b/i,
      label: 'Water Damage',
      severity: 'critical',
      description: 'This listing mentions water damage. This can cause long-term corrosion, mold, and electrical failures.'
    },

    // ── Accident / Damage Reported ─────────────────────────────────
    {
      regex: /\baccident\s*(?:or\s*)?damage\s*reported\b/i,
      label: 'Accident or Damage Reported',
      severity: 'critical',
      description: 'The vehicle history report indicates an accident or damage has been reported. This may affect safety, reliability, and resale value.'
    },
    {
      regex: /\baccident\s*reported\b/i,
      label: 'Accident Reported',
      severity: 'critical',
      description: 'An accident has been reported in this vehicle\'s history. The extent of damage may vary — request a full vehicle history report for details.'
    },
    {
      regex: /\bdamage\s*reported\b/i,
      label: 'Damage Reported',
      severity: 'critical',
      description: 'Damage has been reported in this vehicle\'s history. This could range from minor to major — investigate further.'
    },
    {
      regex: /\b(?:major|moderate|minor)\s*(?:accident|damage|collision)\b/i,
      label: 'Accident Severity Disclosed',
      severity: 'critical',
      description: 'The listing discloses the severity of a prior accident or damage event. Review the full vehicle history report carefully.'
    },
    {
      regex: /\bcollision\s*(?:reported|history|record)\b/i,
      label: 'Collision History',
      severity: 'critical',
      description: 'A collision is noted in this vehicle\'s history. Check for structural or frame damage.'
    },

    // ── Frame / Structural Damage ─────────────────────────────────
    {
      regex: /\bframe\s*damage\b/i,
      label: 'Frame Damage',
      severity: 'critical',
      description: 'This vehicle has reported frame damage. Structural damage compromises crash safety and is often impossible to fully repair.'
    },
    {
      regex: /\bstructural\s*damage\b/i,
      label: 'Structural Damage',
      severity: 'critical',
      description: 'Structural damage is reported. This affects the vehicle\'s safety integrity and resale value.'
    },

    // ── Odometer / Mileage Issues ─────────────────────────────────
    {
      regex: /\bodometer\s*(?:rollback|discrepancy|tamper|fraud)\b/i,
      label: 'Odometer Issue',
      severity: 'critical',
      description: 'An odometer discrepancy or rollback is indicated. The actual mileage may be significantly higher than displayed.'
    },
    {
      regex: /\btrue\s*mileage\s*unknown\b/i,
      label: 'True Mileage Unknown',
      severity: 'warning',
      description: 'The true mileage of this vehicle is unknown. The odometer reading may not reflect actual use.'
    },

    // ── Theft / Recovery ──────────────────────────────────────────
    {
      regex: /\btheft\s*recovery\b/i,
      label: 'Theft Recovery',
      severity: 'warning',
      description: 'This vehicle was previously stolen and recovered. It may have damage or missing parts from the theft.'
    },
    {
      regex: /\brecovered\s*theft\b/i,
      label: 'Recovered Theft',
      severity: 'warning',
      description: 'This vehicle was stolen and later recovered. Inspect carefully for damage or part swaps.'
    },

    // ── Other Title Brands ────────────────────────────────────────
    {
      regex: /\bnon[\s-]*repairable\b/i,
      label: 'Non-Repairable',
      severity: 'critical',
      description: 'This vehicle is branded as non-repairable. It cannot legally be registered for road use in most states.'
    },
    {
      regex: /\bas[\s-]*is\b.*\bno\s*warrant/i,
      label: 'As-Is / No Warranty',
      severity: 'warning',
      description: 'Sold as-is with no warranty. While common, combined with other flags this may indicate known issues the seller wants to avoid liability for.'
    },
    {
      regex: /\bpreviously\s*(?:totaled|total\s*loss)\b/i,
      label: 'Previously Totaled',
      severity: 'critical',
      description: 'This vehicle was previously declared a total loss by an insurance company.'
    },
    {
      regex: /\btotal\s*loss\b/i,
      label: 'Total Loss History',
      severity: 'critical',
      description: 'A total loss is mentioned in this listing. The vehicle may have been in a major accident, flood, or other significant damage event.'
    },

    // ── Disclosure Phrases ────────────────────────────────────────
    {
      regex: /\btitle\s*issue/i,
      label: 'Title Issue',
      severity: 'warning',
      description: 'A title issue is mentioned. This could range from a lien to a branded title — investigate further.'
    },
    {
      regex: /\bsalvage\b(?!\s*(yard|part|value))/i,
      label: 'Salvage Reference',
      severity: 'warning',
      description: 'The word "salvage" appears in this listing. Verify whether the vehicle has a salvage or clean title.'
    }
  ];

  /**
   * Scan the full page text for lemon/buyback/title indicators.
   * @returns {{ found: boolean, matches: Array<{ label, severity, description, matchedText, context }> }}
   */
  function scanPage() {
    // Gather text from the listing body, description, and detail sections
    const textSources = _getTextSources();
    const fullText = textSources.join('\n');

    if (!fullText.trim()) {
      return { found: false, matches: [] };
    }

    const results = [];
    const seenLabels = new Set();

    for (const pattern of PATTERNS) {
      const match = pattern.regex.exec(fullText);
      if (match && !seenLabels.has(pattern.label)) {
        seenLabels.add(pattern.label);

        // Extract surrounding context (up to 120 chars around the match)
        const start = Math.max(0, match.index - 60);
        const end = Math.min(fullText.length, match.index + match[0].length + 60);
        let context = fullText.substring(start, end).replace(/\s+/g, ' ').trim();
        if (start > 0) context = '...' + context;
        if (end < fullText.length) context = context + '...';

        results.push({
          label: pattern.label,
          severity: pattern.severity,
          description: pattern.description,
          matchedText: match[0],
          context
        });
      }
    }

    return {
      found: results.length > 0,
      matches: results,
      hasCritical: results.some(r => r.severity === 'critical'),
      criticalCount: results.filter(r => r.severity === 'critical').length,
      warningCount: results.filter(r => r.severity === 'warning').length
    };
  }

  /**
   * Gather text from relevant page areas.
   * Focuses on listing description, details, and disclosure sections
   * rather than the entire page (to reduce false positives from ads/nav).
   */
  function _getTextSources() {
    const texts = [];

    // Primary: known listing description / detail containers
    const descriptionSelectors = [
      // ── Autotrader ──
      '[data-cmp="vehicleDescription"]',
      '[data-cmp="vehicleHistory"]',
      '[data-cmp="autoCheck"]',
      '[data-cmp="carfax"]',
      '[data-cmp="historyReport"]',
      '.vehicle-description',
      '.listing-description',
      '[data-testid="vehicle-description"]',
      '[data-testid="vehicle-history"]',
      '[data-testid="auto-check"]',
      '[class*="description" i]',
      '[class*="sellerNotes" i]',
      '[class*="seller-notes" i]',
      '[class*="dealer-notes" i]',
      '[class*="dealerNotes" i]',
      // Vehicle history report sections (AutoCheck, Carfax)
      '[class*="autocheck" i]',
      '[class*="auto-check" i]',
      '[class*="carfax" i]',
      '[class*="historyReport" i]',
      '[class*="history-report" i]',
      '[class*="vehicleHistory" i]',
      '[class*="vehicle-history" i]',
      '[class*="titleCheck" i]',
      '[class*="title-check" i]',
      '[class*="titleInfo" i]',
      '[class*="title-info" i]',
      // ── CarGurus ──
      '.vdp-description',
      '[data-testid="vdp-description"]',
      '[class*="listingDescription" i]',
      '[class*="historyInfo" i]',
      '[class*="accidentHistory" i]',
      // ── Generic ──
      '[class*="detail" i]:not(nav):not(header):not(footer)',
      '[class*="disclosure" i]',
      '[class*="disclaimer" i]',
      '[class*="condition" i]',
      '[class*="history" i]',
      '[class*="report" i]:not(nav):not(header):not(footer)'
    ];

    for (const selector of descriptionSelectors) {
      try {
        document.querySelectorAll(selector).forEach(el => {
          const text = el.textContent.trim();
          if (text.length > 10 && text.length < 50000) {
            texts.push(text);
          }
        });
      } catch (e) {
        // Skip invalid selectors
      }
    }

    // Always also scan the main content area as a supplemental source.
    // Specific selectors above may miss dynamically-named components,
    // so this ensures we catch text in sections like the Vehicle History
    // Report even if its class name isn't in our selector list.
    const mainContainers = document.querySelectorAll(
      'main, [role="main"], article, .content, #content'
    );
    if (mainContainers.length > 0) {
      mainContainers.forEach(el => {
        const text = el.textContent.trim();
        if (text.length > 10 && text.length < 200000) {
          texts.push(text);
        }
      });
    } else if (texts.length === 0) {
      // Last resort: body text (higher false positive risk)
      texts.push(document.body.textContent.trim());
    }

    // Also scan JSON-LD for description fields
    document.querySelectorAll('script[type="application/ld+json"]').forEach(script => {
      try {
        const data = JSON.parse(script.textContent);
        const desc = _extractDescriptions(data);
        texts.push(...desc);
      } catch (e) {
        // Skip
      }
    });

    return texts;
  }

  /**
   * Recursively extract description-like fields from structured data.
   */
  function _extractDescriptions(obj) {
    const results = [];
    if (!obj || typeof obj !== 'object') return results;

    const descKeys = ['description', 'sellerNotes', 'bodyText', 'text', 'disclaimer'];
    for (const key of descKeys) {
      if (obj[key] && typeof obj[key] === 'string') {
        results.push(obj[key]);
      }
    }

    if (Array.isArray(obj)) {
      for (const item of obj) {
        results.push(..._extractDescriptions(item));
      }
    } else {
      for (const val of Object.values(obj)) {
        if (typeof val === 'object') {
          results.push(..._extractDescriptions(val));
        }
      }
    }

    return results;
  }

  return { scanPage, PATTERNS };
})();

if (typeof window !== 'undefined') {
  window.LemonScanner = LemonScanner;
}
