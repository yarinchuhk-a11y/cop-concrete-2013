// Parametric CAD Rebar Detail SVG Drawings (Beam, Slab, Column, Wall) + Live N–M Interaction Envelope

const DIM_DEFS = `
  <defs>
    <linearGradient id="concFill" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#F1F5F9"/>
      <stop offset="100%" stop-color="#E2E8F0"/>
    </linearGradient>
    <linearGradient id="concFail" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FEF2F2"/>
      <stop offset="100%" stop-color="#FECACA"/>
    </linearGradient>
    <pattern id="draftGrid" width="16" height="16" patternUnits="userSpaceOnUse">
      <path d="M 16 0 L 0 0 0 16" fill="none" stroke="#E2E8F0" stroke-width="0.6"/>
    </pattern>
    <marker id="arrS" markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
      <path d="M 6 0 L 0 3 L 6 6 Z" fill="#475569"/>
    </marker>
    <marker id="arrE" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
      <path d="M 0 0 L 6 3 L 0 6 Z" fill="#475569"/>
    </marker>
  </defs>
`;

function dimArrow(x1, y1, x2, y2, label, lx, ly, anchor = 'middle') {
  return `
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#475569" stroke-width="1" marker-start="url(#arrS)" marker-end="url(#arrE)"/>
    <text x="${lx}" y="${ly}" text-anchor="${anchor}" font-family="ui-monospace, Menlo, monospace" font-size="10.5" font-weight="600" fill="#1E293B">${label}</text>
  `;
}

// ==================== 1. BEAM CAD CROSS-SECTION ====================
export function renderBeamSVG(inputs, res) {
  const W = 340, H = 270;
  const padX = 68, padY = 42;
  const g = res.geometry;
  const bDraw = g.beamType === 'flanged' ? Math.min(g.bf, g.bw * 3.2) : g.bw;
  const scale = Math.min((W - padX * 2) / bDraw, (H - padY * 2) / g.h);

  const cx = W / 2, cy = H / 2;
  const hPx = g.h * scale;
  const bwPx = g.bw * scale;
  const bfPx = bDraw * scale;
  const hfPx = g.hf * scale;

  const top = cy - hPx / 2;
  const bot = cy + hPx / 2;
  const wL = cx - bwPx / 2;
  const wR = cx + bwPx / 2;
  const fL = cx - bfPx / 2;
  const fR = cx + bfPx / 2;

  const fill = res.summary.pass ? 'url(#concFill)' : 'url(#concFail)';
  let concShape = '';
  if (g.beamType === 'flanged') {
    const pts = `${fL},${top} ${fR},${top} ${fR},${top + hfPx} ${wR},${top + hfPx} ${wR},${bot} ${wL},${bot} ${wL},${top + hfPx} ${fL},${top + hfPx}`;
    concShape = `<polygon points="${pts}" fill="${fill}" stroke="#0F172A" stroke-width="1.6"/>`;
  } else {
    concShape = `<rect x="${wL}" y="${top}" width="${bwPx}" height="${hPx}" fill="${fill}" stroke="#0F172A" stroke-width="1.6"/>`;
  }

  // Compression stress block shading
  const sPx = Math.min(hPx * 0.55, Math.max(4, res.flexure.sDepth * scale));
  const stressBlock = g.beamType === 'flanged' && sPx <= hfPx
    ? `<rect x="${fL + 1}" y="${top + 1}" width="${bfPx - 2}" height="${sPx}" fill="#3B82F6" opacity="0.18"/>`
    : `<rect x="${wL + 1}" y="${top + 1}" width="${bwPx - 2}" height="${sPx}" fill="#3B82F6" opacity="0.18"/>`;

  // Closed shear link
  const cPx = Math.max(5, g.cover * scale);
  const lkL = wL + cPx, lkT = top + cPx;
  const lkW = Math.max(10, bwPx - 2 * cPx);
  const lkH = Math.max(12, hPx - 2 * cPx);
  const linkSvg = `<rect x="${lkL}" y="${lkT}" width="${lkW}" height="${lkH}" rx="4" fill="none" stroke="#1D4ED8" stroke-width="1.8"/>`;

  // Bottom & top rebars
  const rBot = Math.max(3, Math.min(6, (inputs.diaBot / 2) * scale * 1.15));
  const rTop = Math.max(2.5, Math.min(5.5, (inputs.diaTop / 2) * scale * 1.15));
  const yBot = lkT + lkH - rBot - 1.5;
  const yTop = lkT + rTop + 1.5;

  const drawRow = (n, y, r, color) => {
    const x0 = lkL + r + 2;
    const x1 = lkL + lkW - r - 2;
    let s = '';
    for (let i = 0; i < n; i++) {
      const bx = n === 1 ? cx : x0 + (i / (n - 1)) * (x1 - x0);
      s += `<circle cx="${bx.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${color}" stroke="#0F172A" stroke-width="0.9"/>`;
    }
    return s;
  };

  const barsSvg = drawRow(inputs.nBot, yBot, rBot, '#DC2626') + drawRow(inputs.nTop, yTop, rTop, '#059669');

  const dims = `
    ${dimArrow(wL - 22, top, wL - 22, bot, `h=${g.h}`, wL - 26, cy + 3, 'end')}
    ${dimArrow(wL, bot + 20, wR, bot + 20, `bw=${g.bw}`, cx, bot + 34, 'middle')}
    ${g.beamType === 'flanged' ? dimArrow(fL, top - 16, fR, top - 16, `bf=${g.bf}`, cx, top - 22, 'middle') : ''}
    <text x="${wR + 10}" y="${yTop + 3}" font-size="9.5" font-family="ui-monospace, monospace" font-weight="700" fill="#047857">${inputs.nTop}T${inputs.diaTop}</text>
    <text x="${wR + 10}" y="${yBot + 3}" font-size="9.5" font-family="ui-monospace, monospace" font-weight="700" fill="#B91C1C">${inputs.nBot}T${inputs.diaBot}</text>
    <text x="${wR + 10}" y="${cy + 3}" font-size="9" font-family="ui-monospace, monospace" fill="#1D4ED8">${inputs.linkLegs}L-T${inputs.linkDia}@${inputs.linkSpacing}</text>
    <text x="${wR + 10}" y="${top + sPx / 2 + 12}" font-size="8.5" font-family="ui-monospace, monospace" fill="#2563EB">s=${res.flexure.sDepth}</text>
  `;

  return `<svg viewBox="0 0 ${W} ${H}" class="cad-svg">${DIM_DEFS}<rect width="${W}" height="${H}" fill="url(#draftGrid)" rx="6"/>${concShape}${stressBlock}${linkSvg}${barsSvg}${dims}</svg>`;
}

// ==================== 2. SLAB CAD SECTION STRIP ====================
export function renderSlabSVG(inputs, res) {
  const W = 340, H = 220;
  const g = res.geometry;
  const boxL = 48, boxR = 292;
  const hPx = Math.max(54, Math.min(115, g.h * 0.45));
  const top = (H - hPx) / 2 - 4;
  const bot = top + hPx;
  const fill = res.summary.pass ? 'url(#concFill)' : 'url(#concFail)';

  const cPx = Math.max(8, (g.cover / g.h) * hPx);
  const yBotX = bot - cPx - 4;
  const yBotY = yBotX - 7;
  const yTopX = top + cPx + 4;

  // Longitudinal distribution line + cross-section circles for main X bars
  let bars = `
    <line x1="${boxL + 6}" y1="${yBotY}" x2="${boxR - 6}" y2="${yBotY}" stroke="#059669" stroke-width="3" stroke-linecap="round"/>
    <line x1="${boxL + 6}" y1="${yTopX}" x2="${boxR - 6}" y2="${yTopX}" stroke="#64748B" stroke-width="1.6" stroke-dasharray="5,3"/>
  `;
  const countDots = 6;
  for (let i = 0; i < countDots; i++) {
    const bx = boxL + 22 + (i / (countDots - 1)) * (boxR - boxL - 44);
    bars += `<circle cx="${bx.toFixed(1)}" cy="${yBotX.toFixed(1)}" r="4.2" fill="#DC2626" stroke="#0F172A" stroke-width="0.9"/>`;
  }

  const dims = `
    ${dimArrow(boxL - 16, top, boxL - 16, bot, `h=${g.h}`, boxL - 20, (top + bot) / 2 + 3, 'end')}
    <text x="${W / 2}" y="${bot + 24}" text-anchor="middle" font-size="10.5" font-weight="700" font-family="ui-monospace, monospace" fill="#B91C1C">Short Span X: T${inputs.diaX}-${inputs.spacingX} (dx=${g.dx}mm)</text>
    <text x="${W / 2}" y="${bot + 40}" text-anchor="middle" font-size="10" font-weight="600" font-family="ui-monospace, monospace" fill="#047857">Long Span Y: T${inputs.diaY}-${inputs.spacingY} (dy=${g.dy}mm)</text>
    <text x="${W / 2}" y="${top - 12}" text-anchor="middle" font-size="10" font-family="ui-monospace, monospace" fill="#334155">lx = ${g.lx_m}m × ly = ${g.ly_m}m (ly/lx = ${g.aspectRatio})</text>
  `;

  return `
    <svg viewBox="0 0 ${W} ${H}" class="cad-svg">
      ${DIM_DEFS}
      <rect width="${W}" height="${H}" fill="url(#draftGrid)" rx="6"/>
      <rect x="${boxL}" y="${top}" width="${boxR - boxL}" height="${hPx}" fill="${fill}" stroke="#0F172A" stroke-width="1.6"/>
      ${bars}
      ${dims}
    </svg>
  `;
}

// ==================== 3. COLUMN CAD CROSS-SECTION ====================
export function renderColumnSVG(inputs, res) {
  const W = 340, H = 265;
  const padX = 68, padY = 42;
  const g = res.geometry;
  const scale = Math.min((W - padX * 2) / g.b, (H - padY * 2) / g.h);

  const cx = W / 2, cy = H / 2;
  const bPx = g.b * scale;
  const hPx = g.h * scale;
  const left = cx - bPx / 2;
  const top = cy - hPx / 2;
  const right = left + bPx;
  const bot = top + hPx;
  const fill = res.summary.pass ? 'url(#concFill)' : 'url(#concFail)';

  const cPx = Math.max(5, g.cover * scale);
  const lkSvg = `<rect x="${left + cPx}" y="${top + cPx}" width="${Math.max(10, bPx - 2 * cPx)}" height="${Math.max(10, hPx - 2 * cPx)}" rx="4" fill="none" stroke="#1D4ED8" stroke-width="1.8"/>`;

  const rBar = Math.max(3, Math.min(5.5, (inputs.barDia / 2) * scale * 1.15));
  const barsSvg = res.rebar.bars.map(p => {
    const bx = left + p.x * scale;
    const by = top + p.y * scale;
    return `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${rBar.toFixed(1)}" fill="#DC2626" stroke="#0F172A" stroke-width="0.9"/>`;
  }).join('');

  const axes = `
    <line x1="${left - 14}" y1="${cy}" x2="${right + 14}" y2="${cy}" stroke="#64748B" stroke-dasharray="5,3" stroke-width="0.9"/>
    <text x="${right + 18}" y="${cy + 3}" font-size="9.5" font-weight="700" fill="#475569" font-family="ui-monospace, monospace">x</text>
    <line x1="${cx}" y1="${top - 12}" x2="${cx}" y2="${bot + 12}" stroke="#64748B" stroke-dasharray="5,3" stroke-width="0.9"/>
    <text x="${cx + 4}" y="${top - 8}" font-size="9.5" font-weight="700" fill="#475569" font-family="ui-monospace, monospace">y</text>
  `;

  const dims = `
    ${dimArrow(left - 22, top, left - 22, bot, `h=${g.h}`, left - 26, cy + 3, 'end')}
    ${dimArrow(left, bot + 20, right, bot + 20, `b=${g.b}`, cx, bot + 34, 'middle')}
    <text x="${right + 10}" y="${top + 16}" font-size="9.5" font-weight="700" font-family="ui-monospace, monospace" fill="#B91C1C">${res.rebar.totalBars}T${inputs.barDia}</text>
    <text x="${right + 10}" y="${top + 30}" font-size="9" font-family="ui-monospace, monospace" fill="#334155">ρ=${res.rebar.rhoPct}%</text>
    <text x="${right + 10}" y="${bot - 6}" font-size="9" font-family="ui-monospace, monospace" fill="#1D4ED8">T${inputs.linkDia}@${inputs.linkSpacing}</text>
  `;

  return `
    <svg viewBox="0 0 ${W} ${H}" class="cad-svg">
      ${DIM_DEFS}
      <rect width="${W}" height="${H}" fill="url(#draftGrid)" rx="6"/>
      <rect x="${left}" y="${top}" width="${bPx}" height="${hPx}" fill="${fill}" stroke="#0F172A" stroke-width="1.6"/>
      ${axes}
      ${lkSvg}
      ${barsSvg}
      ${dims}
    </svg>
  `;
}

// ==================== 4. WALL CAD PLAN SECTION ====================
export function renderWallSVG(inputs, res) {
  const W = 340, H = 220;
  const g = res.geometry;
  const drawW = 244;
  const aspectH = Math.max(36, Math.min(84, (g.hw / g.Lw) * drawW * 2.2));
  const left = (W - drawW) / 2;
  const right = left + drawW;
  const top = (H - aspectH) / 2 - 4;
  const bot = top + aspectH;
  const fill = res.summary.pass ? 'url(#concFill)' : 'url(#concFail)';

  const padIn = Math.max(8, aspectH * 0.22);
  const yTopBar = top + padIn;
  const yBotBar = bot - padIn;

  // Horizontal outer bars (2 faces + end U-bars)
  let rebarSvg = `
    <rect x="${left + 7}" y="${top + 6}" width="${drawW - 14}" height="${aspectH - 12}" rx="3" fill="none" stroke="#1D4ED8" stroke-width="1.6"/>
  `;
  const dots = Math.min(12, Math.max(4, Math.round(g.nStations / 2)));
  for (let i = 0; i < dots; i++) {
    const bx = left + 14 + (i / (dots - 1)) * (drawW - 28);
    rebarSvg += `<circle cx="${bx.toFixed(1)}" cy="${yTopBar.toFixed(1)}" r="3.2" fill="#DC2626" stroke="#0F172A" stroke-width="0.8"/>`;
    rebarSvg += `<circle cx="${bx.toFixed(1)}" cy="${yBotBar.toFixed(1)}" r="3.2" fill="#DC2626" stroke="#0F172A" stroke-width="0.8"/>`;
  }

  const dims = `
    ${dimArrow(left - 16, top, left - 16, bot, `hw=${g.hw}`, left - 20, (top + bot) / 2 + 3, 'end')}
    ${dimArrow(left, bot + 18, right, bot + 18, `Lw = ${g.Lw} mm`, W / 2, bot + 32, 'middle')}
    <text x="${W / 2}" y="${top - 14}" text-anchor="middle" font-size="10" font-weight="700" font-family="ui-monospace, monospace" fill="#B91C1C">Vert: 2L-T${inputs.vertDia}-${inputs.vertSpacing} (ρv=${res.rebar.rhoVertPct}%)</text>
    <text x="${W / 2}" y="${bot + 48}" text-anchor="middle" font-size="9.5" font-weight="600" font-family="ui-monospace, monospace" fill="#1D4ED8">Horiz: 2L-T${inputs.horizDia}-${inputs.horizSpacing} (ρh=${res.rebar.rhoHorizPct}%)</text>
  `;

  return `
    <svg viewBox="0 0 ${W} ${H}" class="cad-svg">
      ${DIM_DEFS}
      <rect width="${W}" height="${H}" fill="url(#draftGrid)" rx="6"/>
      <rect x="${left}" y="${top}" width="${drawW}" height="${aspectH}" fill="${fill}" stroke="#0F172A" stroke-width="1.6"/>
      ${rebarSvg}
      ${dims}
    </svg>
  `;
}

// ==================== 5. LIVE N–M INTERACTION ENVELOPE CHART ====================
export function renderNMChartSVG(envelope, designN, designM, axisLabel, pass) {
  const W = 440, H = 265;
  const padL = 58, padR = 24, padT = 22, padB = 40;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxM = Math.max(envelope.Mmax_kNm, designM, 10) * 1.18;
  const minN = Math.min(0, envelope.points[0].N * 0.3);
  const maxN = Math.max(envelope.Nuz_kN, designN, 100) * 1.08;

  const sx = m => padL + (Math.max(0, m) / maxM) * plotW;
  const sy = n => padT + plotH - ((n - minN) / (maxN - minN)) * plotH;

  // Gridlines
  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const mVal = (maxM * i) / 4;
    const x = sx(mVal);
    grid += `<line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + plotH}" stroke="#E2E8F0" stroke-width="1"/>`;
    grid += `<text x="${x}" y="${padT + plotH + 15}" text-anchor="middle" font-size="9.5" fill="#64748B" font-family="ui-monospace, monospace">${Math.round(mVal)}</text>`;
  }
  for (let j = 0; j <= 4; j++) {
    const nVal = minN + ((maxN - minN) * j) / 4;
    const y = sy(nVal);
    grid += `<line x1="${padL}" y1="${y}" x2="${padL + plotW}" y2="${y}" stroke="#E2E8F0" stroke-width="1"/>`;
    grid += `<text x="${padL - 7}" y="${y + 3}" text-anchor="end" font-size="9.5" fill="#64748B" font-family="ui-monospace, monospace">${Math.round(nVal)}</text>`;
  }

  // Zero-N baseline
  const y0 = sy(0);
  const zeroLine = `<line x1="${padL}" y1="${y0}" x2="${padL + plotW}" y2="${y0}" stroke="#94A3B8" stroke-width="1"/>`;

  // Envelope polygon (clipped to >= minN)
  const envPts = envelope.points.filter(p => p.N >= minN - 10);
  const polyCoords = envPts.map(p => `${sx(p.M).toFixed(1)},${sy(p.N).toFixed(1)}`).join(' ');
  const fillCoords = `${sx(0).toFixed(1)},${sy(envPts[0].N).toFixed(1)} ${polyCoords} ${sx(0).toFixed(1)},${sy(envPts[envPts.length - 1].N).toFixed(1)}`;

  // Short column axial cap horizontal dashed line
  const yCap = sy(envelope.Ncap_kN);
  const capLine = `
    <line x1="${padL}" y1="${yCap}" x2="${padL + plotW * 0.55}" y2="${yCap}" stroke="#D97706" stroke-dasharray="4,3" stroke-width="1.2"/>
    <text x="${padL + 6}" y="${yCap - 4}" font-size="9" font-weight="600" fill="#B45309" font-family="ui-monospace, monospace">Ncap=${Math.round(envelope.Ncap_kN)} kN</text>
  `;

  // Design load operating point
  const px = Math.min(padL + plotW, sx(designM));
  const py = Math.max(padT, Math.min(padT + plotH, sy(designN)));
  const pinColor = pass ? '#059669' : '#DC2626';

  const pin = `
    <line x1="${sx(0)}" y1="${y0}" x2="${px}" y2="${py}" stroke="${pinColor}" stroke-dasharray="3,2" stroke-width="1.3" opacity="0.7"/>
    <circle cx="${px}" cy="${py}" r="5.5" fill="${pinColor}" stroke="#FFFFFF" stroke-width="1.8"/>
    <text x="${Math.min(px + 9, W - 120)}" y="${Math.max(py - 8, padT + 14)}" font-size="10" font-weight="700" fill="${pinColor}" font-family="ui-monospace, monospace">(${Math.round(designM)}, ${Math.round(designN)})</text>
  `;

  return `
    <svg viewBox="0 0 ${W} ${H}" class="cad-svg">
      <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="#F8FAFC" stroke="#CBD5E1"/>
      ${grid}
      ${zeroLine}
      <polygon points="${fillCoords}" fill="#2563EB" opacity="0.11"/>
      <polyline points="${polyCoords}" fill="none" stroke="#1D4ED8" stroke-width="2.4"/>
      ${capLine}
      ${pin}
      <text x="${padL + plotW / 2}" y="${H - 6}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#334155">Design Moment ${axisLabel} (kNm)</text>
      <text x="14" y="${padT + plotH / 2}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#334155" transform="rotate(-90 14 ${padT + plotH / 2})">Axial Load N (kN)</text>
    </svg>
  `;
}

// ==================== 6. PUNCHING SHEAR PLAN CAD ====================
export function renderPunchingSVG(inputs, res) {
  const W = 340, H = 265;
  const g = res.geometry;
  const cxSvg = W / 2, cySvg = H / 2 - 4;
  const d15 = 1.5 * g.d;
  const maxSpan = Math.max(g.cx, g.cy) + 2 * d15 + (res.perimeter1.needsLinks ? 2.5 * g.d : 0.8 * g.d);
  const scale = Math.min(220 / Math.max(200, maxSpan), 190 / Math.max(200, maxSpan));

  const cw = g.cx * scale;
  const ch = g.cy * scale;
  const off15 = d15 * scale;
  const pW = cw + 2 * off15;
  const pH = ch + 2 * off15;

  // Slab edge clipping visuals for edge/corner columns
  let slabBg = `<rect x="24" y="18" width="${W - 48}" height="${H - 52}" fill="#F8FAFC" stroke="#CBD5E1" stroke-dasharray="4,3"/>`;
  let colX = cxSvg - cw / 2, colY = cySvg - ch / 2;
  if (g.colLocation === 'edge') {
    colY = 58;
    slabBg = `<rect x="24" y="${colY}" width="${W - 48}" height="${H - colY - 34}" fill="#F8FAFC" stroke="#0F172A" stroke-width="1.6"/>`;
  } else if (g.colLocation === 'corner') {
    colX = 68;
    colY = 58;
    slabBg = `<rect x="${colX}" y="${colY}" width="${W - colX - 24}" height="${H - colY - 34}" fill="#F8FAFC" stroke="#0F172A" stroke-width="1.6"/>`;
  }

  const colCx = colX + cw / 2;
  const colCy = colY + ch / 2;

  // Critical perimeter u1 (at 1.5d)
  let perim1Svg = '';
  let linkRingsSvg = '';
  if (g.colShape === 'circular' && g.colLocation === 'interior') {
    const r0 = cw / 2;
    const r1 = r0 + off15;
    perim1Svg = `<circle cx="${colCx}" cy="${colCy}" r="${r1.toFixed(1)}" fill="#2563EB" fill-opacity="0.08" stroke="#1D4ED8" stroke-width="1.8" stroke-dasharray="6,3"/>`;
    if (res.perimeter1.needsLinks) {
      const rRing1 = r0 + 0.5 * g.d * scale;
      const rRing2 = r0 + 1.25 * g.d * scale;
      linkRingsSvg = `
        <circle cx="${colCx}" cy="${colCy}" r="${rRing1.toFixed(1)}" fill="none" stroke="#D97706" stroke-width="1.3" stroke-dasharray="2,3"/>
        <circle cx="${colCx}" cy="${colCy}" r="${rRing2.toFixed(1)}" fill="none" stroke="#D97706" stroke-width="1.3" stroke-dasharray="2,3"/>
      `;
    }
  } else {
    const u1L = g.colLocation === 'corner' ? colX : colX - off15;
    const u1T = (g.colLocation === 'edge' || g.colLocation === 'corner') ? colY : colY - off15;
    const u1W = g.colLocation === 'corner' ? cw + off15 : pW;
    const u1H = (g.colLocation === 'edge' || g.colLocation === 'corner') ? ch + off15 : pH;
    perim1Svg = `<rect x="${u1L.toFixed(1)}" y="${u1T.toFixed(1)}" width="${u1W.toFixed(1)}" height="${u1H.toFixed(1)}" fill="#2563EB" fill-opacity="0.08" stroke="#1D4ED8" stroke-width="1.8" stroke-dasharray="6,3"/>`;
    if (res.perimeter1.needsLinks) {
      const r1 = 0.5 * g.d * scale;
      const r2 = 1.25 * g.d * scale;
      [r1, r2].forEach(rad => {
        const rxL = g.colLocation === 'corner' ? colX : colX - rad;
        const rxT = (g.colLocation === 'edge' || g.colLocation === 'corner') ? colY : colY - rad;
        const rxW = g.colLocation === 'corner' ? cw + rad : cw + 2 * rad;
        const rxH = (g.colLocation === 'edge' || g.colLocation === 'corner') ? ch + rad : ch + 2 * rad;
        linkRingsSvg += `<rect x="${rxL.toFixed(1)}" y="${rxT.toFixed(1)}" width="${rxW.toFixed(1)}" height="${rxH.toFixed(1)}" fill="none" stroke="#D97706" stroke-width="1.3" stroke-dasharray="2,3"/>`;
      });
    }
  }

  // Column face u0
  const colSvg = (g.colShape === 'circular' && g.colLocation === 'interior')
    ? `<circle cx="${colCx}" cy="${colCy}" r="${(cw / 2).toFixed(1)}" fill="#CBD5E1" stroke="#DC2626" stroke-width="2"/>`
    : `<rect x="${colX.toFixed(1)}" y="${colY.toFixed(1)}" width="${cw.toFixed(1)}" height="${ch.toFixed(1)}" fill="#CBD5E1" stroke="#DC2626" stroke-width="2"/>`;

  const labels = `
    <text x="${W / 2}" y="${H - 18}" text-anchor="middle" font-size="10" font-weight="700" font-family="ui-monospace, monospace" fill="#1E3A8A">u1 (1.5d) = ${g.u1} mm · v1 = ${res.perimeter1.v1} MPa</text>
    <text x="${W / 2}" y="${H - 4}" text-anchor="middle" font-size="9.5" font-family="ui-monospace, monospace" fill="#B91C1C">Column Face u0 = ${g.u0} mm · v0 = ${res.face.v0} MPa</text>
  `;

  return `<svg viewBox="0 0 ${W} ${H}" class="cad-svg">${DIM_DEFS}<rect width="${W}" height="${H}" fill="url(#draftGrid)" rx="6"/>${slabBg}${perim1Svg}${linkRingsSvg}${colSvg}${labels}</svg>`;
}

// ==================== 7. PAD FOOTING PLAN & ELEVATION CAD ====================
export function renderFootingSVG(inputs, res) {
  const W = 340, H = 265;
  const g = res.geometry;
  const fill = res.summary.pass ? 'url(#concFill)' : 'url(#concFail)';

  // Top half: Elevation (y: 14..118)
  const scaleE = Math.min(220 / (g.Lx_m * 1000), 62 / Math.max(g.h, 300));
  const fW = g.Lx_m * 1000 * scaleE;
  const fH = Math.max(24, g.h * scaleE);
  const cW = Math.max(16, g.cx * scaleE);
  const cx = W / 2;
  const fL = cx - fW / 2;
  const fBot = 104;
  const fTop = fBot - fH;

  const elevSvg = `
    <rect x="${cx - cW / 2}" y="${fTop - 26}" width="${cW}" height="26" fill="#CBD5E1" stroke="#0F172A" stroke-width="1.3"/>
    <rect x="${fL}" y="${fTop}" width="${fW}" height="${fH}" fill="${fill}" stroke="#0F172A" stroke-width="1.6"/>
    <line x1="${fL + 5}" y1="${fBot - 6}" x2="${fL + fW - 5}" y2="${fBot - 6}" stroke="#DC2626" stroke-width="2.2"/>
    <line x1="${fL - 12}" y1="${fBot + 3}" x2="${fL + fW + 12}" y2="${fBot + 3}" stroke="#92400E" stroke-width="1.5" stroke-dasharray="4,2"/>
    ${dimArrow(fL - 16, fTop, fL - 16, fBot, `h=${g.h}`, fL - 20, (fTop + fBot) / 2 + 3, 'end')}
    <text x="${cx}" y="${fTop - 30}" text-anchor="middle" font-size="9.5" font-weight="700" font-family="ui-monospace, monospace" fill="#0F172A">N_ULS = ${inputs.Nuls_kN} kN (col ${g.cx}×${g.cy})</text>
  `;

  // Bottom half: Plan with 1.0d shear & 1.5d punching perimeters (y: 128..244)
  const scaleP = Math.min(200 / (g.Lx_m * 1000), 94 / (g.Ly_m * 1000));
  const pW = g.Lx_m * 1000 * scaleP;
  const pH = g.Ly_m * 1000 * scaleP;
  const pL = cx - pW / 2;
  const pCy = 184;
  const pT = pCy - pH / 2;

  const colPW = g.cx * scaleP;
  const colPH = g.cy * scaleP;
  const u1W = Math.min(pW, (g.cx + 3 * g.dAvg) * scaleP);
  const u1H = Math.min(pH, (g.cy + 3 * g.dAvg) * scaleP);
  const x1d = cx + (g.cx / 2 + g.dx) * scaleP;

  const planSvg = `
    <rect x="${pL}" y="${pT}" width="${pW}" height="${pH}" fill="${fill}" stroke="#0F172A" stroke-width="1.5"/>
    <rect x="${cx - u1W / 2}" y="${pCy - u1H / 2}" width="${u1W}" height="${u1H}" fill="#2563EB" fill-opacity="0.1" stroke="#1D4ED8" stroke-width="1.4" stroke-dasharray="5,3"/>
    ${x1d < pL + pW ? `<line x1="${x1d}" y1="${pT}" x2="${x1d}" y2="${pT + pH}" stroke="#059669" stroke-width="1.5" stroke-dasharray="3,2"/>` : ''}
    <rect x="${cx - colPW / 2}" y="${pCy - colPH / 2}" width="${colPW}" height="${colPH}" fill="#CBD5E1" stroke="#DC2626" stroke-width="1.5"/>
    ${dimArrow(pL, pT + pH + 14, pL + pW, pT + pH + 14, `Lx=${g.Lx_m}m × Ly=${g.Ly_m}m`, cx, pT + pH + 27, 'middle')}
    <text x="${pL + pW + 6}" y="${pCy - 6}" font-size="8.5" font-family="ui-monospace, monospace" fill="#1D4ED8">1.5d</text>
    <text x="${pL + pW + 6}" y="${pCy + 8}" font-size="8.5" font-family="ui-monospace, monospace" fill="#059669">1.0d</text>
  `;

  return `<svg viewBox="0 0 ${W} ${H}" class="cad-svg">${DIM_DEFS}<rect width="${W}" height="${H}" fill="url(#draftGrid)" rx="6"/>${elevSvg}${planSvg}</svg>`;
}

// ==================== 8. RC STAIRCASE LONGITUDINAL ELEVATION CAD ====================
export function renderStairSVG(inputs, res) {
  const W = 340, H = 240;
  const g = res.geometry;
  const fill = res.summary.pass ? 'url(#concFill)' : 'url(#concFail)';

  const padL = 34, padR = 34, padT = 34, padB = 46;
  const totalL = Math.max(1, g.Leff_m);
  const totalH = Math.max(0.8, g.Hflight_m + g.hw / 1000);
  const scale = Math.min((W - padL - padR) / totalL, (H - padT - padB) / totalH);

  const x0 = (W - totalL * scale) / 2;
  const yBotBase = H - padB;
  const tPx = Math.max(9, (g.hw / 1000) * scale);
  const wVert = tPx / Math.cos((g.slopeDeg * Math.PI) / 180);

  const x1 = x0 + g.Lland1_m * scale;
  const x2 = x1 + g.Lflight_m * scale;
  const x3 = x2 + g.Lland2_m * scale;
  const yTopBase = yBotBase - g.Hflight_m * scale;

  // Build stepped top profile path
  const pts = [`${x0.toFixed(1)},${(yBotBase - tPx).toFixed(1)}`, `${x1.toFixed(1)},${(yBotBase - tPx).toFixed(1)}`];
  const nSteps = Math.max(2, g.nTreads);
  const stepW = (x2 - x1) / nSteps;
  const stepH = (yBotBase - yTopBase) / (nSteps + 1);
  let curX = x1, curY = yBotBase - tPx;
  for (let i = 0; i < nSteps; i++) {
    curY -= stepH;
    pts.push(`${curX.toFixed(1)},${curY.toFixed(1)}`);
    curX += stepW;
    pts.push(`${curX.toFixed(1)},${curY.toFixed(1)}`);
  }
  pts.push(`${x2.toFixed(1)},${(yTopBase - tPx).toFixed(1)}`);
  pts.push(`${x3.toFixed(1)},${(yTopBase - tPx).toFixed(1)}`);
  // Soffit return path
  pts.push(`${x3.toFixed(1)},${yTopBase.toFixed(1)}`);
  pts.push(`${x2.toFixed(1)},${yTopBase.toFixed(1)}`);
  pts.push(`${x1.toFixed(1)},${yBotBase.toFixed(1)}`);
  pts.push(`${x0.toFixed(1)},${yBotBase.toFixed(1)}`);

  // Main bottom longitudinal reinforcement line
  const rebOff = Math.max(3, tPx * 0.25);
  const rebarLine = `
    <polyline points="${x0 + 4},${yBotBase - rebOff} ${x1},${yBotBase - rebOff} ${x2},${yTopBase - rebOff} ${x3 - 4},${yTopBase - rebOff}" fill="none" stroke="#DC2626" stroke-width="2"/>
  `;

  // Support triangles
  const supports = `
    <polygon points="${x0 + 6},${yBotBase} ${x0},${yBotBase + 10} ${x0 + 12},${yBotBase + 10}" fill="#475569"/>
    <polygon points="${x3 - 6},${yTopBase} ${x3 - 12},${yTopBase + 10} ${x3},${yTopBase + 10}" fill="#475569"/>
  `;

  const dims = `
    ${dimArrow(x0, yBotBase + 22, x3, yBotBase + 22, `Leff = ${g.Leff_m} m (Flight ${g.flightPct}%)`, W / 2, yBotBase + 36, 'middle')}
    <text x="${W / 2}" y="18" text-anchor="middle" font-size="10" font-weight="700" font-family="ui-monospace, monospace" fill="#0F172A">Waist hw=${g.hw}mm · R/G=${g.riser}/${g.going}mm (${g.slopeDeg}°)</text>
    <text x="${(x1 + x2) / 2 + 12}" y="${(yBotBase + yTopBase) / 2 + 24}" font-size="9.5" font-weight="700" font-family="ui-monospace, monospace" fill="#B91C1C">Main: T${inputs.diaMain}-${inputs.spacingMain}</text>
  `;

  return `
    <svg viewBox="0 0 ${W} ${H}" class="cad-svg">
      ${DIM_DEFS}
      <rect width="${W}" height="${H}" fill="url(#draftGrid)" rx="6"/>
      <polygon points="${pts.join(' ')}" fill="${fill}" stroke="#0F172A" stroke-width="1.5" stroke-linejoin="round"/>
      ${rebarLine}
      ${supports}
      ${dims}
    </svg>
  `;
}
