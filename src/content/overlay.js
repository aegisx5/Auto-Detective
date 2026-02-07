/**
 * Overlay UI injection system for Auto Detective.
 * Creates non-intrusive badges and expandable panels on listing pages.
 */
const Overlay = (() => {
  const OVERLAY_CLASS = 'auto-detective-overlay';
  const BADGE_CLASS = 'auto-detective-badge';
  const PANEL_CLASS = 'auto-detective-panel';

  /**
   * Remove all existing overlays from the page.
   */
  function removeAll() {
    document.querySelectorAll(`.${OVERLAY_CLASS}`).forEach(el => el.remove());
  }

  /**
   * Create and inject an overlay for a vehicle listing.
   * @param {Element} anchor - DOM element to attach overlay near
   * @param {object} nhtsaData - Decoded NHTSA vehicle data
   * @param {object|null} makeAnalysis - Make-specific analysis (e.g., Tesla)
   * @param {object} options - Display options
   */
  function inject(anchor, nhtsaData, makeAnalysis, options = {}) {
    if (!anchor) return;

    // Avoid duplicate overlays on the same anchor
    if (anchor.querySelector(`.${OVERLAY_CLASS}`)) return;

    const lemonResult = options.lemonResult || null;

    const container = document.createElement('div');
    container.className = OVERLAY_CLASS;

    // Create badge row
    const badgeRow = document.createElement('div');
    badgeRow.className = 'auto-detective-badge-row';

    // Basic vehicle badge
    const vehicleBadge = createBadge(
      `${nhtsaData.vehicle.year} ${nhtsaData.vehicle.make} ${nhtsaData.vehicle.model}`.trim(),
      'info',
      'auto-detective-icon-car'
    );
    badgeRow.appendChild(vehicleBadge);

    // Lemon / title warning badge (shown prominently before make-specific badges)
    if (lemonResult && lemonResult.found) {
      const lemonType = lemonResult.hasCritical ? 'danger' : 'warning';
      const lemonLabel = lemonResult.hasCritical
        ? `Title Warning (${lemonResult.criticalCount})`
        : `Title Caution (${lemonResult.warningCount})`;
      const lemonBadge = createBadge(lemonLabel, lemonType, 'auto-detective-icon-warning');
      badgeRow.appendChild(lemonBadge);
    }

    // Make-specific badges
    if (makeAnalysis && makeAnalysis.isTesla) {
      // Hardware version badge
      const hwColor = makeAnalysis.hardware.confidence === 'high' ? 'info' : 'warning';
      const hwBadge = createBadge(
        `${makeAnalysis.hardware.version}`,
        hwColor,
        'auto-detective-icon-chip'
      );
      badgeRow.appendChild(hwBadge);

      // FSD badge
      const fsdBadge = createBadge(
        makeAnalysis.fsd.status,
        makeAnalysis.fsd.color === 'green' ? 'success' : makeAnalysis.fsd.color === 'red' ? 'danger' : 'warning',
        'auto-detective-icon-ai'
      );
      badgeRow.appendChild(fsdBadge);
    }

    container.appendChild(badgeRow);

    // Create expandable details panel
    const toggle = document.createElement('button');
    toggle.className = 'auto-detective-toggle';
    toggle.textContent = 'Auto Detective Details ▸';
    toggle.setAttribute('aria-expanded', 'false');

    const panel = document.createElement('div');
    panel.className = PANEL_CLASS;
    panel.style.display = 'none';

    // Lemon section at top of panel (most important to see first)
    if (lemonResult && lemonResult.found) {
      panel.appendChild(buildLemonSection(lemonResult));
    }

    // Build panel content
    panel.appendChild(buildVehicleSection(nhtsaData));

    if (makeAnalysis && makeAnalysis.isTesla) {
      panel.appendChild(buildTeslaSection(makeAnalysis));
    }

    panel.appendChild(buildSafetySection(nhtsaData));

    toggle.addEventListener('click', () => {
      const expanded = panel.style.display !== 'none';
      panel.style.display = expanded ? 'none' : 'block';
      toggle.textContent = expanded ? 'Auto Detective Details ▸' : 'Auto Detective Details ▾';
      toggle.setAttribute('aria-expanded', String(!expanded));
    });

    container.appendChild(toggle);
    container.appendChild(panel);

    // Inject into page
    if (options.position === 'inside') {
      anchor.insertBefore(container, anchor.firstChild);
    } else {
      anchor.parentNode.insertBefore(container, anchor.nextSibling);
    }
  }

  /**
   * Create a colored badge element.
   */
  function createBadge(text, type, iconClass) {
    const badge = document.createElement('span');
    badge.className = `${BADGE_CLASS} ${BADGE_CLASS}--${type}`;
    if (iconClass) {
      const icon = document.createElement('span');
      icon.className = `auto-detective-icon ${iconClass}`;
      badge.appendChild(icon);
    }
    const label = document.createElement('span');
    label.textContent = text;
    badge.appendChild(label);
    return badge;
  }

  /**
   * Build the general vehicle info section.
   */
  function buildVehicleSection(data) {
    const section = document.createElement('div');
    section.className = 'auto-detective-section';

    const title = document.createElement('h4');
    title.textContent = 'Vehicle Information';
    section.appendChild(title);

    const v = data.vehicle;
    const rows = [
      ['VIN', v.vin],
      ['Year', v.year],
      ['Make', v.make],
      ['Model', v.model],
      ['Trim', v.trim],
      ['Body', v.bodyClass],
      ['Drive Type', v.driveType],
      ['Fuel', v.fuelType],
      ['Engine', v.engineCylinders ? `${v.engineCylinders} cyl, ${v.engineDisplacement}L` : v.electrificationLevel],
      ['Horsepower', v.engineHP ? `${v.engineHP} HP` : ''],
      ['Transmission', v.transmission],
      ['Plant', v.plantCity ? `${v.plantCity}, ${v.plantState || v.plantCountry}` : v.plantCountry]
    ];

    // EV-specific fields
    if (v.batteryKWh) rows.push(['Battery', `${v.batteryKWh} kWh`]);
    if (v.evDriveUnit) rows.push(['EV Drive', v.evDriveUnit]);

    section.appendChild(buildTable(rows));
    return section;
  }

  /**
   * Build the Tesla-specific section.
   */
  function buildTeslaSection(analysis) {
    const section = document.createElement('div');
    section.className = 'auto-detective-section auto-detective-section--tesla';

    const title = document.createElement('h4');
    title.textContent = 'Tesla Analysis';
    const teslaIcon = document.createElement('span');
    teslaIcon.className = 'auto-detective-icon auto-detective-icon-tesla';
    title.prepend(teslaIcon);
    section.appendChild(title);

    const rows = [
      ['Model', analysis.model],
      ['Drive', analysis.driveConfig],
      ['Battery', analysis.batteryType],
      ['Plant', analysis.plant],
      ['AP Hardware', analysis.hardware.version],
      ['HW Confidence', analysis.hardware.confidence],
      ['FSD Status', analysis.fsd.status]
    ];

    section.appendChild(buildTable(rows));

    // Hardware note
    if (analysis.hardware.note) {
      const note = createNote(analysis.hardware.note, 'info');
      section.appendChild(note);
    }

    // FSD details
    const fsdDetail = document.createElement('div');
    fsdDetail.className = `auto-detective-fsd-status auto-detective-fsd-status--${analysis.fsd.color}`;
    fsdDetail.innerHTML = '';

    const fsdTitle = document.createElement('strong');
    fsdTitle.textContent = analysis.fsd.status;
    fsdDetail.appendChild(fsdTitle);

    const fsdDesc = document.createElement('p');
    fsdDesc.textContent = analysis.fsd.description;
    fsdDetail.appendChild(fsdDesc);

    if (analysis.fsd.note) {
      const fsdNote = document.createElement('p');
      fsdNote.className = 'auto-detective-fsd-note';
      fsdNote.textContent = analysis.fsd.note;
      fsdDetail.appendChild(fsdNote);
    }

    section.appendChild(fsdDetail);
    return section;
  }

  /**
   * Build the safety features section.
   */
  function buildSafetySection(data) {
    const section = document.createElement('div');
    section.className = 'auto-detective-section';

    const title = document.createElement('h4');
    title.textContent = 'Safety Features';
    section.appendChild(title);

    const s = data.safety;
    const features = [
      ['ABS', s.abs],
      ['Front Airbags', s.airbagFront],
      ['Side Airbags', s.airbagSide],
      ['Curtain Airbags', s.airbagCurtain],
      ['ESC', s.esc],
      ['Traction Control', s.tractionControl],
      ['Blind Spot Monitor', s.blindSpotMon],
      ['Forward Collision Warning', s.forwardCollisionWarning],
      ['Lane Departure Warning', s.laneDepartureWarning],
      ['Lane Keep Assist', s.laneKeepAssist],
      ['Auto Emergency Braking', s.autoEmergencyBraking],
      ['Adaptive Cruise', s.adaptiveCruise],
      ['Parking Assist', s.parkingAssist],
      ['Rear Camera', s.rearVisibility],
      ['TPMS', s.tpms]
    ];

    // Only show features that have data
    const populated = features.filter(([, val]) => val && val !== '');
    if (populated.length > 0) {
      section.appendChild(buildTable(populated));
    } else {
      const empty = document.createElement('p');
      empty.className = 'auto-detective-empty';
      empty.textContent = 'No safety data available from NHTSA decode.';
      section.appendChild(empty);
    }

    return section;
  }

  /**
   * Build an HTML table from rows of [label, value].
   */
  function buildTable(rows) {
    const table = document.createElement('table');
    table.className = 'auto-detective-table';
    for (const [label, value] of rows) {
      if (!value) continue;
      const tr = document.createElement('tr');
      const td1 = document.createElement('td');
      td1.className = 'auto-detective-label';
      td1.textContent = label;
      const td2 = document.createElement('td');
      td2.className = 'auto-detective-value';
      td2.textContent = value;
      tr.appendChild(td1);
      tr.appendChild(td2);
      table.appendChild(tr);
    }
    return table;
  }

  /**
   * Create a note/callout element.
   */
  function createNote(text, type) {
    const note = document.createElement('div');
    note.className = `auto-detective-note auto-detective-note--${type}`;
    note.textContent = text;
    return note;
  }

  /**
   * Show a loading indicator at the anchor point.
   */
  function showLoading(anchor) {
    if (!anchor) return;
    const loader = document.createElement('div');
    loader.className = `${OVERLAY_CLASS} auto-detective-loading`;
    loader.innerHTML = '<span class="auto-detective-spinner"></span> Auto Detective: Analyzing vehicle...';
    anchor.parentNode.insertBefore(loader, anchor.nextSibling);
    return loader;
  }

  /**
   * Show an error message at the anchor point.
   */
  function showError(anchor, message) {
    if (!anchor) return;
    const err = document.createElement('div');
    err.className = `${OVERLAY_CLASS} auto-detective-error`;
    err.textContent = `Auto Detective: ${message}`;
    anchor.parentNode.insertBefore(err, anchor.nextSibling);
  }

  /**
   * Show a fullscreen alert modal for critical findings (lemon/buyback/salvage).
   * Requires user acknowledgment before it can be dismissed.
   * @param {object} lemonResult - Result from LemonScanner.scanPage()
   */
  function showAlert(lemonResult) {
    if (!lemonResult || !lemonResult.found) return;

    // Don't show duplicate alerts
    if (document.querySelector('.auto-detective-alert-backdrop')) return;

    const backdrop = document.createElement('div');
    backdrop.className = 'auto-detective-alert-backdrop';

    const modal = document.createElement('div');
    modal.className = 'auto-detective-alert-modal';
    modal.setAttribute('role', 'alertdialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Vehicle title warning');

    // Header with icon
    const header = document.createElement('div');
    header.className = 'auto-detective-alert-header';

    const icon = document.createElement('div');
    icon.className = 'auto-detective-alert-icon';
    icon.textContent = '\u26A0'; // Warning triangle
    header.appendChild(icon);

    const title = document.createElement('h2');
    title.className = 'auto-detective-alert-title';
    if (lemonResult.hasCritical) {
      title.textContent = 'Warning: Potential Lemon / Branded Title Vehicle';
    } else {
      title.textContent = 'Caution: Title Concerns Detected';
    }
    header.appendChild(title);

    modal.appendChild(header);

    // Summary
    const summary = document.createElement('p');
    summary.className = 'auto-detective-alert-summary';
    const critCount = lemonResult.criticalCount || 0;
    const warnCount = lemonResult.warningCount || 0;
    const parts = [];
    if (critCount > 0) parts.push(`${critCount} critical issue${critCount > 1 ? 's' : ''}`);
    if (warnCount > 0) parts.push(`${warnCount} warning${warnCount > 1 ? 's' : ''}`);
    summary.textContent = `Auto Detective found ${parts.join(' and ')} in this listing that may indicate a problematic vehicle history.`;
    modal.appendChild(summary);

    // Findings list
    const findingsList = document.createElement('div');
    findingsList.className = 'auto-detective-alert-findings';

    for (const match of lemonResult.matches) {
      const item = document.createElement('div');
      item.className = `auto-detective-alert-finding auto-detective-alert-finding--${match.severity}`;

      const itemHeader = document.createElement('div');
      itemHeader.className = 'auto-detective-alert-finding-header';

      const severityBadge = document.createElement('span');
      severityBadge.className = `auto-detective-alert-severity auto-detective-alert-severity--${match.severity}`;
      severityBadge.textContent = match.severity === 'critical' ? 'CRITICAL' : 'WARNING';
      itemHeader.appendChild(severityBadge);

      const itemLabel = document.createElement('strong');
      itemLabel.textContent = match.label;
      itemHeader.appendChild(itemLabel);

      item.appendChild(itemHeader);

      const itemDesc = document.createElement('p');
      itemDesc.className = 'auto-detective-alert-finding-desc';
      itemDesc.textContent = match.description;
      item.appendChild(itemDesc);

      // Show the matched context so user can see where it appeared
      const contextEl = document.createElement('div');
      contextEl.className = 'auto-detective-alert-context';
      const contextLabel = document.createElement('span');
      contextLabel.className = 'auto-detective-alert-context-label';
      contextLabel.textContent = 'Found in listing: ';
      contextEl.appendChild(contextLabel);
      const contextText = document.createElement('span');
      contextText.className = 'auto-detective-alert-context-text';
      // Highlight the matched keyword within the context
      const escapedMatch = match.matchedText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const highlighted = match.context.replace(
        new RegExp(`(${escapedMatch})`, 'gi'),
        '\u00AB$1\u00BB' // wrap in guillemets as visible markers
      );
      contextText.textContent = highlighted;
      contextEl.appendChild(contextText);
      item.appendChild(contextEl);

      findingsList.appendChild(item);
    }

    modal.appendChild(findingsList);

    // Disclaimer
    const disclaimer = document.createElement('p');
    disclaimer.className = 'auto-detective-alert-disclaimer';
    disclaimer.textContent = 'This analysis is based on text found in the listing. Always verify title status through a title check service or your state DMV before purchasing.';
    modal.appendChild(disclaimer);

    // Dismiss button
    const actions = document.createElement('div');
    actions.className = 'auto-detective-alert-actions';

    const dismissBtn = document.createElement('button');
    dismissBtn.className = 'auto-detective-alert-btn';
    dismissBtn.textContent = 'I Understand — View Listing';
    dismissBtn.addEventListener('click', () => {
      backdrop.remove();
    });
    actions.appendChild(dismissBtn);

    modal.appendChild(actions);

    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);

    // Trap focus inside modal
    dismissBtn.focus();
  }

  /**
   * Build a lemon/title warning section for the expandable panel.
   * @param {object} lemonResult - Result from LemonScanner.scanPage()
   */
  function buildLemonSection(lemonResult) {
    const section = document.createElement('div');
    section.className = 'auto-detective-section auto-detective-section--lemon';

    const title = document.createElement('h4');
    const warnIcon = document.createElement('span');
    warnIcon.className = 'auto-detective-icon auto-detective-icon-warning';
    title.appendChild(warnIcon);
    const titleText = document.createElement('span');
    titleText.textContent = 'Title / History Warnings';
    title.appendChild(titleText);
    section.appendChild(title);

    for (const match of lemonResult.matches) {
      const row = document.createElement('div');
      row.className = `auto-detective-lemon-item auto-detective-lemon-item--${match.severity}`;

      const label = document.createElement('strong');
      label.textContent = match.label;
      row.appendChild(label);

      const desc = document.createElement('p');
      desc.textContent = match.description;
      row.appendChild(desc);

      const ctx = document.createElement('div');
      ctx.className = 'auto-detective-lemon-context';
      ctx.textContent = `"${match.context}"`;
      row.appendChild(ctx);

      section.appendChild(row);
    }

    return section;
  }

  return { inject, removeAll, showLoading, showError, createBadge, showAlert, buildLemonSection };
})();

if (typeof window !== 'undefined') {
  window.Overlay = Overlay;
}
