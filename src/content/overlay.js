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

  return { inject, removeAll, showLoading, showError, createBadge };
})();

if (typeof window !== 'undefined') {
  window.Overlay = Overlay;
}
