// Zero-Dependency Native Vector PDF 1.4 Calculation Sheet Exporter (with Embedded SVG->JPEG Diagrams)
// Works offline & on iPhone / iOS Safari / iOS WKWebView / Android / Desktop with zero external libraries.

const PAGE_W = 595.28; // A4 portrait width (pt)
const PAGE_H = 841.89; // A4 portrait height (pt)
const MARGIN_X = 34;
const MARGIN_TOP = 32;
const MARGIN_BOT = 34;
const CONTENT_W = PAGE_W - 2 * MARGIN_X;

const SYMBOL_MAP = {
  '\u2264': '<=', '\u2265': '>=', '\u2260': '!=', '\u2248': '~=', '\u2192': '->',
  '\u2014': ' - ', '\u2013': '-', '\u2212': '-', '\u2018': "'", '\u2019': "'",
  '\u201C': '"', '\u201D': '"', '\u2022': '-', '\u221A': 'sqrt', '\u222B': 'int',
  '\u03BB': 'lam', '\u03C6': 'phi', '\u03D5': 'phi', '\u03B5': 'eps', '\u03B7': 'eta',
  '\u03B4': 'delta', '\u0394': 'd', '\u03B1': 'alpha', '\u03B2': 'beta', '\u03B3': 'gamma',
  '\u03C1': 'rho', '\u03C4': 'tau', '\u03C3': 'sigma', '\u03B8': 'theta', '\u03C0': 'pi',
  '\u03A3': 'Sum', '\u00D8': 'Dia ', '\u2300': 'Dia ',
  '\u2070': '^0', '\u2074': '^4', '\u2076': '^6',
  '\u2080': '0', '\u2081': '1', '\u2082': '2', '\u2083': '3', '\u00A0': ' '
};

export function toWinAnsi(str) {
  let out = '';
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (SYMBOL_MAP[ch] !== undefined) {
      out += SYMBOL_MAP[ch];
      continue;
    }
    const code = ch.charCodeAt(0);
    if ((code >= 0x20 && code <= 0x7E) || (code >= 0xA0 && code <= 0xFF)) {
      out += ch;
    } else if (code === 0x09 || code === 0x0A || code === 0x0D) {
      out += ' ';
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

function pdfEsc(str) {
  const clean = toWinAnsi(str);
  let out = '';
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '\\') out += '\\\\';
    else if (ch === '(') out += '\\(';
    else if (ch === ')') out += '\\)';
    else out += ch;
  }
  return out;
}

function measureText(str, fontSize, fontKey = 'F1') {
  const s = toWinAnsi(str);
  if (fontKey === 'F3' || fontKey === 'F4') return s.length * fontSize * 0.60;
  const boldMul = fontKey === 'F2' ? 1.04 : 1.0;
  let units = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if ('ilI1.,:;|!tfjr '.includes(c)) units += 0.29;
    else if ('()[]/-'.includes(c)) units += 0.34;
    else if ('mwMW@#%'.includes(c)) units += 0.82;
    else if (c >= 'A' && c <= 'Z') units += 0.68;
    else if (c >= '0' && c <= '9') units += 0.56;
    else units += 0.53;
  }
  return units * fontSize * boldMul;
}

function wrapText(str, maxW, fontSize, fontKey = 'F1') {
  const s = toWinAnsi(str);
  if (!s) return [''];
  if (measureText(s, fontSize, fontKey) <= maxW) return [s];
  const words = s.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (measureText(test, fontSize, fontKey) <= maxW) {
      cur = test;
    } else {
      if (cur) lines.push(cur);
      if (measureText(w, fontSize, fontKey) > maxW) {
        let part = '';
        for (let i = 0; i < w.length; i++) {
          if (measureText(part + w[i], fontSize, fontKey) > maxW && part) {
            lines.push(part);
            part = w[i];
          } else {
            part += w[i];
          }
        }
        cur = part;
      } else {
        cur = w;
      }
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

function rgb(hex) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`;
}

function n2(v) {
  return Number.isFinite(v) ? v.toFixed(2) : '0.00';
}

function sanitizePart(str, fallback = 'Calc') {
  const cleaned = String(str || '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return cleaned || fallback;
}

function encodeLatin1(str) {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i) & 0xFF;
  return bytes;
}

// ==================== LOW-LEVEL PDF PAGE CANVAS ====================
class PdfPageCanvas {
  constructor() {
    this.ops = [];
    this.xObjects = []; // { name, refIdx }
  }
  py(yTop) { return PAGE_H - yTop; }
  rect(x, yTop, w, h, { fill = null, stroke = null, lw = 0.6 } = {}) {
    const yb = this.py(yTop + h);
    const parts = ['q'];
    if (fill) parts.push(`${rgb(fill)} rg`);
    if (stroke) parts.push(`${rgb(stroke)} RG ${n2(lw)} w`);
    parts.push(`${n2(x)} ${n2(yb)} ${n2(w)} ${n2(h)} re`);
    if (fill && stroke) parts.push('B');
    else if (fill) parts.push('f');
    else if (stroke) parts.push('S');
    parts.push('Q');
    this.ops.push(parts.join(' '));
  }
  line(x1, y1, x2, y2, { stroke = '#CBD5E1', lw = 0.6, dash = null } = {}) {
    const parts = ['q', `${rgb(stroke)} RG`, `${n2(lw)} w`];
    if (dash) parts.push(`[${dash}] 0 d`);
    parts.push(`${n2(x1)} ${n2(this.py(y1))} m ${n2(x2)} ${n2(this.py(y2))} l S Q`);
    this.ops.push(parts.join(' '));
  }
  text(str, x, yBaselineTop, { size = 8.5, font = 'F1', color = '#0F172A', align = 'left' } = {}) {
    const clean = toWinAnsi(str);
    if (!clean) return;
    let tx = x;
    if (align === 'right') tx = x - measureText(clean, size, font);
    else if (align === 'center') tx = x - measureText(clean, size, font) / 2;
    this.ops.push(`q ${rgb(color)} rg BT /${font} ${n2(size)} Tf 1 0 0 1 ${n2(tx)} ${n2(this.py(yBaselineTop))} Tm (${pdfEsc(clean)}) Tj ET Q`);
  }
  drawImage(imgName, x, yTop, w, h) {
    const yb = this.py(yTop + h);
    this.ops.push(`q ${n2(w)} 0 0 ${n2(h)} ${n2(x)} ${n2(yb)} cm /${imgName} Do Q`);
  }
  getStream() {
    return this.ops.join('\n') + '\n';
  }
}

// ==================== ASSEMBLE MULTI-PAGE PDF 1.4 WITH OPTIONAL JPEG XOBJECTS ====================
function assemblePdfBytes(pages, images = []) {
  // Obj 1: Catalog, Obj 2: Pages, Obj 3..6: Base-14 Fonts
  // Obj 7..(6+images.length): Image XObjects
  // Remaining: Content + Page pairs
  const imgObjIds = [];
  let nextId = 7;
  for (let i = 0; i < images.length; i++) {
    imgObjIds.push(nextId++);
  }
  const pageObjIds = [];
  const contentObjIds = [];
  for (let i = 0; i < pages.length; i++) {
    contentObjIds.push(nextId++);
    pageObjIds.push(nextId++);
  }

  const totalObjs = nextId - 1;
  const xObjDictStr = images.length > 0
    ? ` /XObject << ${images.map((im, i) => `/${im.name} ${imgObjIds[i]} 0 R`).join(' ')} >>`
    : '';

  const chunks = [];
  let offset = 0;
  const offsets = new Array(totalObjs + 1).fill(0);

  const pushStr = (s) => {
    const b = encodeLatin1(s);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = (b) => {
    chunks.push(b);
    offset += b.length;
  };
  const writeTextObj = (id, body) => {
    offsets[id] = offset;
    pushStr(`${id} 0 obj\n${body}\nendobj\n`);
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  writeTextObj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  writeTextObj(2, `<< /Type /Pages /Kids [${pageObjIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  writeTextObj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  writeTextObj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  writeTextObj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');
  writeTextObj(6, '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>');

  // JPEG Image XObjects
  images.forEach((im, i) => {
    const id = imgObjIds[i];
    offsets[id] = offset;
    pushStr(
      `${id} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${im.widthPx} /Height ${im.heightPx} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(im.jpegBytes);
    pushStr('\nendstream\nendobj\n');
  });

  // Page content & page dictionary objects
  pages.forEach((p, idx) => {
    const streamStr = p.getStream();
    writeTextObj(contentObjIds[idx], `<< /Length ${streamStr.length} >>\nstream\n${streamStr}endstream`);
    writeTextObj(
      pageObjIds[idx],
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >>${xObjDictStr} >> ` +
      `/Contents ${contentObjIds[idx]} 0 R >>`
    );
  });

  const xrefOffset = offset;
  pushStr(`xref\n0 ${totalObjs + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let id = 1; id <= totalObjs; id++) {
    pushStr(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const out = new Uint8Array(offset);
  let pos = 0;
  for (const b of chunks) {
    out.set(b, pos);
    pos += b.length;
  }
  return out;
}

// ==================== GENERIC STRUCTURED CALCULATION SHEET PDF BUILDER ====================
function measureCardHeight(card, cardW) {
  let h = 23; // header
  if (Number.isFinite(card.ur)) h += 12;
  const rows = card.rows || [];
  const cols = card.headers && card.headers.length ? card.headers.length : (rows[0]?.length || 2);
  if (card.headers && card.headers.length && cols >= 3) h += 13;

  for (const row of rows) {
    if (cols <= 2) {
      const lbl = toWinAnsi(row[0] || '');
      const val = toWinAnsi(row[1] || '');
      const valW = Math.min(cardW * 0.56, measureText(val, 6.8, 'F4') + 6);
      const lblLines = wrapText(lbl, Math.max(55, cardW - 18 - valW), 6.8, 'F1');
      const valLines = wrapText(val, Math.max(55, cardW * 0.56), 6.8, 'F4');
      h += Math.max(lblLines.length, valLines.length) * 9.2 + 3.2;
    } else if (cols === 3) {
      const c1W = cardW * 0.30, c2W = cardW * 0.42, c3W = cardW * 0.24;
      const l1 = wrapText(row[0] || '', c1W - 4, 6.6, 'F1').length;
      const l2 = wrapText(row[1] || '', c2W - 4, 6.4, 'F3').length;
      const l3 = wrapText(row[2] || '', c3W - 4, 6.7, 'F4').length;
      h += Math.max(l1, l2, l3) * 8.8 + 3.4;
    } else {
      const cw = (cardW - 14) / cols;
      let maxL = 1;
      for (let c = 0; c < cols; c++) {
        maxL = Math.max(maxL, wrapText(row[c] || '', cw - 4, 6.1, 'F1').length);
      }
      h += maxL * 8.2 + 3.4;
    }
  }
  if (card.note) {
    const nLines = wrapText(card.note, cardW - 20, 6.5, 'F1');
    h += nLines.length * 8.4 + 8;
  }
  return h + 7;
}

function drawCard(page, card, x, y, w, h) {
  const bType = card.badgeType || 'info';
  const borderCol = bType === 'fail' ? '#FCA5A5' : '#CBD5E1';
  page.rect(x, y, w, h, { fill: '#FFFFFF', stroke: borderCol, lw: 0.7 });
  page.rect(x, y, w, 20, { fill: '#F8FAFC', stroke: borderCol, lw: 0.5 });

  const badgeTxt = toWinAnsi(card.badge || '');
  const bW = badgeTxt ? Math.max(32, measureText(badgeTxt, 6.8, 'F2') + 10) : 0;
  const maxTitleW = w - 16 - (bW ? bW + 6 : 0);

  let titleTxt = toWinAnsi(card.title || 'Check');
  while (titleTxt.length > 10 && measureText(titleTxt, 7.8, 'F2') > maxTitleW) {
    titleTxt = titleTxt.slice(0, -4) + '...';
  }
  page.text(titleTxt, x + 7, y + 9.2, { size: 7.8, font: 'F2', color: '#0F172A' });

  let clauseTxt = toWinAnsi(card.clause || '');
  while (clauseTxt.length > 10 && measureText(clauseTxt, 6.2, 'F3') > maxTitleW) {
    clauseTxt = clauseTxt.slice(0, -4) + '...';
  }
  if (clauseTxt) page.text(clauseTxt, x + 7, y + 17.2, { size: 6.2, font: 'F3', color: '#64748B' });

  if (badgeTxt) {
    const pal = {
      pass: { bg: '#DCFCE7', fg: '#15803D', bd: '#86EFAC' },
      fail: { bg: '#FEE2E2', fg: '#B91C1C', bd: '#FCA5A5' },
      warn: { bg: '#FEF3C7', fg: '#B45309', bd: '#FCD34D' },
      info: { bg: '#EFF6FF', fg: '#1D4ED8', bd: '#BFDBFE' }
    }[bType] || { bg: '#EFF6FF', fg: '#1D4ED8', bd: '#BFDBFE' };
    page.rect(x + w - bW - 6, y + 4, bW, 12, { fill: pal.bg, stroke: pal.bd, lw: 0.5 });
    page.text(badgeTxt, x + w - bW / 2 - 6, y + 12.2, { size: 6.8, font: 'F2', color: pal.fg, align: 'center' });
  }

  let cy = y + 25;

  // Optional utilization bar
  if (Number.isFinite(card.ur)) {
    const barW = w - 50;
    const pct = Math.min(1, Math.max(0, card.ur));
    const fillCol = card.ur > 1.0 ? '#DC2626' : (card.ur > 0.85 ? '#D97706' : '#059669');
    page.rect(x + 7, cy, barW, 5.2, { fill: '#E2E8F0' });
    if (pct > 0) page.rect(x + 7, cy, Math.max(2, barW * pct), 5.2, { fill: fillCol });
    page.text(card.ur.toFixed(3), x + w - 7, cy + 5.0, { size: 7.3, font: 'F4', color: fillCol, align: 'right' });
    cy += 11.5;
  }

  const rows = card.rows || [];
  const cols = card.headers && card.headers.length ? card.headers.length : (rows[0]?.length || 2);

  // Table header for 3+ column tables
  if (card.headers && card.headers.length && cols >= 3) {
    page.rect(x + 6, cy - 3, w - 12, 12, { fill: '#F1F5F9' });
    if (cols === 3) {
      const c1W = w * 0.30, c2W = w * 0.42;
      page.text(card.headers[0], x + 8, cy + 5.5, { size: 6.3, font: 'F2', color: '#475569' });
      page.text(card.headers[1], x + 8 + c1W, cy + 5.5, { size: 6.3, font: 'F2', color: '#475569' });
      page.text(card.headers[2], x + w - 8, cy + 5.5, { size: 6.3, font: 'F2', color: '#475569', align: 'right' });
    } else {
      const cw = (w - 14) / cols;
      for (let c = 0; c < cols; c++) {
        page.text(card.headers[c], x + 7 + c * cw, cy + 5.5, { size: 6.0, font: 'F2', color: '#475569' });
      }
    }
    cy += 12.5;
  }

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (i > 0) page.line(x + 7, cy - 2.6, x + w - 7, cy - 2.6, { stroke: '#E2E8F0', lw: 0.35, dash: '2 2' });
    if (cols <= 2) {
      const lbl = toWinAnsi(row[0] || '');
      const val = toWinAnsi(row[1] || '');
      const valW = Math.min(w * 0.56, measureText(val, 6.8, 'F4') + 6);
      const lblLines = wrapText(lbl, Math.max(55, w - 18 - valW), 6.8, 'F1');
      const valLines = wrapText(val, Math.max(55, w * 0.56), 6.8, 'F4');
      lblLines.forEach((ln, k) => page.text(ln, x + 7, cy + 5.8 + k * 9.2, { size: 6.8, font: 'F1', color: '#334155' }));
      valLines.forEach((ln, k) => page.text(ln, x + w - 7, cy + 5.8 + k * 9.2, { size: 6.8, font: 'F4', color: '#0F172A', align: 'right' }));
      cy += Math.max(lblLines.length, valLines.length) * 9.2 + 3.2;
    } else if (cols === 3) {
      const c1W = w * 0.30, c2W = w * 0.42, c3W = w * 0.24;
      const l1 = wrapText(row[0] || '', c1W - 4, 6.6, 'F1');
      const l2 = wrapText(row[1] || '', c2W - 4, 6.4, 'F3');
      const l3 = wrapText(row[2] || '', c3W - 4, 6.7, 'F4');
      l1.forEach((ln, k) => page.text(ln, x + 7, cy + 5.5 + k * 8.8, { size: 6.6, font: 'F1', color: '#334155' }));
      l2.forEach((ln, k) => page.text(ln, x + 7 + c1W, cy + 5.5 + k * 8.8, { size: 6.4, font: 'F3', color: '#475569' }));
      l3.forEach((ln, k) => page.text(ln, x + w - 7, cy + 5.5 + k * 8.8, { size: 6.7, font: 'F4', color: '#0F172A', align: 'right' }));
      cy += Math.max(l1.length, l2.length, l3.length) * 8.8 + 3.4;
    } else {
      const cw = (w - 14) / cols;
      let maxL = 1;
      for (let c = 0; c < cols; c++) {
        const lines = wrapText(row[c] || '', cw - 4, 6.1, c === 0 ? 'F2' : 'F1');
        maxL = Math.max(maxL, lines.length);
        lines.forEach((ln, k) => page.text(ln, x + 7 + c * cw, cy + 5.2 + k * 8.2, {
          size: 6.1, font: c === 0 ? 'F2' : 'F1', color: '#0F172A'
        }));
      }
      cy += maxL * 8.2 + 3.4;
    }
  }

  if (card.note) {
    const nLines = wrapText(card.note, w - 20, 6.5, 'F1');
    const nH = nLines.length * 8.4 + 5;
    const isWarn = bType === 'warn' || bType === 'fail';
    page.rect(x + 7, cy, w - 14, nH, { fill: isWarn ? '#FFFBEB' : '#F8FAFC' });
    page.rect(x + 7, cy, 2.2, nH, { fill: isWarn ? '#D97706' : '#1D4ED8' });
    nLines.forEach((ln, idx) => {
      page.text(ln, x + 12, cy + 7.5 + idx * 8.4, { size: 6.5, font: 'F1', color: isWarn ? '#92400E' : '#475569' });
    });
  }
}

/**
 * Pure Native Vector PDF 1.4 Generator (Zero DOM dependency, 100% testable in JSC/Node & Browser).
 */
export function buildCalcSheetPdf(spec) {
  const dateStr = spec.dateStr || new Date().toISOString().slice(0, 10);
  const refSafe = toWinAnsi(spec.projectRef || 'Member-1') || 'Member-1';
  const accentHex = spec.accentHex || '#2563EB';
  const maxY = PAGE_H - MARGIN_BOT - 24;

  const images = [];
  const diagrams = (spec.diagrams || []).filter(d => d && d.jpegBytes && d.jpegBytes.length > 100 && d.widthPx > 0 && d.heightPx > 0);
  diagrams.forEach((d, idx) => {
    images.push({ name: `Im${idx + 1}`, jpegBytes: d.jpegBytes, widthPx: d.widthPx, heightPx: d.heightPx });
  });

  const pages = [];
  const drawPageHeader = (page) => {
    page.rect(MARGIN_X, MARGIN_TOP, CONTENT_W, 38, { fill: '#0F172A' });
    page.rect(MARGIN_X, MARGIN_TOP + 38, CONTENT_W, 2.2, { fill: accentHex });
    page.text(spec.codeTitle || 'STRUCTURAL DESIGN CALCULATION SHEET', MARGIN_X + 10, MARGIN_TOP + 15, {
      size: 10.6, font: 'F2', color: '#FFFFFF'
    });
    page.text(spec.codeSubtitle || 'Hong Kong Buildings Department / CEDD', MARGIN_X + 10, MARGIN_TOP + 28, {
      size: 7.5, font: 'F1', color: '#CBD5E1'
    });
    page.text(`Ref: ${refSafe}`, PAGE_W - MARGIN_X - 10, MARGIN_TOP + 15, {
      size: 8.3, font: 'F4', color: '#93C5FD', align: 'right'
    });
    page.text(`Date: ${dateStr}`, PAGE_W - MARGIN_X - 10, MARGIN_TOP + 28, {
      size: 7.5, font: 'F3', color: '#CBD5E1', align: 'right'
    });
    return MARGIN_TOP + 48;
  };

  let page = new PdfPageCanvas();
  pages.push(page);
  let y = drawPageHeader(page);

  const ensureSpace = (neededH) => {
    if (y + neededH > maxY) {
      page = new PdfPageCanvas();
      pages.push(page);
      y = drawPageHeader(page);
    }
  };

  // 1. Verdict Banner
  const v = spec.verdict || { pass: true, pillText: 'PASS', title: spec.moduleLabel || 'Design Check', subtitle: '', kpis: [] };
  const pass = !!v.pass;
  const pillTxt = toWinAnsi(v.pillText || (pass ? 'PASS' : 'FAIL')) || (pass ? 'PASS' : 'FAIL');
  const pillW = Math.min(110, Math.max(64, measureText(pillTxt, 8.0, 'F2') + 18));
  page.rect(MARGIN_X, y, CONTENT_W, 42, {
    fill: pass ? '#F0FDF4' : '#FEF2F2',
    stroke: pass ? '#86EFAC' : '#FCA5A5',
    lw: 1.0
  });
  page.rect(MARGIN_X + 8, y + 9, pillW, 24, { fill: pass ? '#059669' : '#DC2626' });
  page.text(pillTxt, MARGIN_X + 8 + pillW / 2, y + 24, { size: 8.0, font: 'F2', color: '#FFFFFF', align: 'center' });

  const kpis = (v.kpis || []).slice(0, 4);
  const kpiBlockW = kpis.length * 64;
  const maxMainTitleW = Math.max(120, CONTENT_W - pillW - kpiBlockW - 26);
  let mainTitle = toWinAnsi(v.title || spec.moduleLabel || 'Calculation Summary') || (spec.moduleLabel || 'Calculation Summary');
  while (mainTitle.length > 10 && measureText(mainTitle, 9.8, 'F2') > maxMainTitleW) {
    mainTitle = mainTitle.slice(0, -4) + '...';
  }
  let subTitle = toWinAnsi(v.subtitle || '');
  while (subTitle.length > 12 && measureText(subTitle, 7.4, 'F1') > maxMainTitleW) {
    subTitle = subTitle.slice(0, -4) + '...';
  }
  page.text(mainTitle, MARGIN_X + pillW + 16, y + 18, { size: 9.8, font: 'F2', color: '#0F172A' });
  if (subTitle) page.text(subTitle, MARGIN_X + pillW + 16, y + 31, { size: 7.4, font: 'F1', color: '#475569' });

  let kx = PAGE_W - MARGIN_X - 10;
  for (let i = kpis.length - 1; i >= 0; i--) {
    const k = kpis[i];
    const kl = toWinAnsi(k.label || '').slice(0, 14);
    const kv = toWinAnsi(k.value || '');
    const col = k.tone === 'fail' ? '#DC2626' : (k.tone === 'warn' ? '#D97706' : (k.tone === 'pass' ? '#059669' : '#0F172A'));
    page.text(kl, kx, y + 14, { size: 6.2, font: 'F2', color: '#64748B', align: 'right' });
    page.text(kv, kx, y + 29, { size: 8.2, font: 'F4', color: col, align: 'right' });
    kx -= Math.max(58, measureText(kv, 8.2, 'F4') + 12);
  }
  y += 50;

  // 2. Design Inputs Summary Box
  const inputs = (spec.inputs || []).filter(it => toWinAnsi(it.label) && toWinAnsi(it.value)).slice(0, 20);
  if (inputs.length > 0) {
    const cols = 5;
    const rowsCount = Math.ceil(inputs.length / cols);
    const inpH = 18 + rowsCount * 18.5 + 4;
    ensureSpace(inpH);
    page.rect(MARGIN_X, y, CONTENT_W, inpH, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.7 });
    page.text(`DESIGN INPUT PARAMETERS (${toWinAnsi(spec.moduleLabel || 'ACTIVE MODULE').toUpperCase()})`, MARGIN_X + 8, y + 11.5, {
      size: 7.1, font: 'F2', color: accentHex
    });
    const colW = (CONTENT_W - 16) / cols;
    inputs.forEach((it, idx) => {
      const c = idx % cols, r = Math.floor(idx / cols);
      const ix = MARGIN_X + 8 + c * colW;
      const iy = y + 22.5 + r * 18.5;
      let lk = toWinAnsi(it.label);
      while (lk.length > 6 && measureText(lk, 6.0, 'F1') > colW - 6) lk = lk.slice(0, -3) + '..';
      let lv = toWinAnsi(it.value);
      while (lv.length > 6 && measureText(lv, 7.0, 'F4') > colW - 6) lv = lv.slice(0, -3) + '..';
      page.text(lk, ix, iy, { size: 6.0, font: 'F1', color: '#64748B' });
      page.text(lv, ix, iy + 8.5, { size: 7.0, font: 'F4', color: '#0F172A' });
    });
    y += inpH + 8;
  }

  // 3. Embedded High-DPI Vector-Rasterized Diagrams (up to 2 side-by-side or stacked cleanly)
  if (diagrams.length > 0) {
    if (diagrams.length === 1) {
      const d = diagrams[0];
      const maxImgW = CONTENT_W - 16;
      const maxImgH = 215;
      const scale = Math.min(maxImgW / d.widthPx, maxImgH / d.heightPx);
      const drawW = d.widthPx * scale;
      const drawH = d.heightPx * scale;
      const boxH = drawH + 26;
      ensureSpace(boxH);
      page.rect(MARGIN_X, y, CONTENT_W, boxH, { fill: '#FFFFFF', stroke: '#CBD5E1', lw: 0.7 });
      page.rect(MARGIN_X, y, CONTENT_W, 17, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.5 });
      page.text(toWinAnsi(d.title || 'Engineering Diagram'), MARGIN_X + 7, y + 11.5, { size: 7.6, font: 'F2', color: '#0F172A' });
      if (d.caption) page.text(toWinAnsi(d.caption), PAGE_W - MARGIN_X - 7, y + 11.5, { size: 6.5, font: 'F3', color: accentHex, align: 'right' });
      page.drawImage(images[0].name, MARGIN_X + (CONTENT_W - drawW) / 2, y + 21, drawW, drawH);
      y += boxH + 8;
    } else {
      // Pair diagrams 2 per row
      for (let i = 0; i < diagrams.length; i += 2) {
        const d1 = diagrams[i], d2 = diagrams[i + 1] || null;
        const gap = 10;
        const slotW = d2 ? (CONTENT_W - gap) / 2 : CONTENT_W;
        const maxH = 175;
        const s1 = Math.min((slotW - 12) / d1.widthPx, maxH / d1.heightPx);
        const w1 = d1.widthPx * s1, h1 = d1.heightPx * s1;
        let w2 = 0, h2 = 0;
        if (d2) {
          const s2 = Math.min((slotW - 12) / d2.widthPx, maxH / d2.heightPx);
          w2 = d2.widthPx * s2; h2 = d2.heightPx * s2;
        }
        const boxH = Math.max(h1, h2) + 25;
        ensureSpace(boxH);

        page.rect(MARGIN_X, y, slotW, boxH, { fill: '#FFFFFF', stroke: '#CBD5E1', lw: 0.7 });
        page.rect(MARGIN_X, y, slotW, 17, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.5 });
        page.text(toWinAnsi(d1.title || 'Diagram 1'), MARGIN_X + 7, y + 11.5, { size: 7.4, font: 'F2', color: '#0F172A' });
        page.drawImage(images[i].name, MARGIN_X + (slotW - w1) / 2, y + 21 + (Math.max(h1, h2) - h1) / 2, w1, h1);

        if (d2) {
          const x2 = MARGIN_X + slotW + gap;
          page.rect(x2, y, slotW, boxH, { fill: '#FFFFFF', stroke: '#CBD5E1', lw: 0.7 });
          page.rect(x2, y, slotW, 17, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.5 });
          page.text(toWinAnsi(d2.title || 'Diagram 2'), x2 + 7, y + 11.5, { size: 7.4, font: 'F2', color: '#0F172A' });
          page.drawImage(images[i + 1].name, x2 + (slotW - w2) / 2, y + 21 + (Math.max(h1, h2) - h2) / 2, w2, h2);
        }
        y += boxH + 8;
      }
    }
  }

  // 4. Step-by-Step Calculation Cards (Full-width for 3+ col tables or explicit fullWidth, 2-col pairing for 2-col cards)
  const cards = spec.cards || [];
  const gapX = 10;
  const halfW = (CONTENT_W - gapX) / 2;

  let i = 0;
  while (i < cards.length) {
    const c1 = cards[i];
    const c1Cols = c1.headers && c1.headers.length ? c1.headers.length : (c1.rows?.[0]?.length || 2);
    const forceFull1 = !!c1.fullWidth || c1Cols >= 3;

    if (forceFull1 || i + 1 >= cards.length) {
      const h1 = measureCardHeight(c1, CONTENT_W);
      ensureSpace(h1);
      drawCard(page, c1, MARGIN_X, y, CONTENT_W, h1);
      y += h1 + 8;
      i += 1;
    } else {
      const c2 = cards[i + 1];
      const c2Cols = c2.headers && c2.headers.length ? c2.headers.length : (c2.rows?.[0]?.length || 2);
      if (c2.fullWidth || c2Cols >= 3) {
        const h1 = measureCardHeight(c1, CONTENT_W);
        ensureSpace(h1);
        drawCard(page, c1, MARGIN_X, y, CONTENT_W, h1);
        y += h1 + 8;
        i += 1;
      } else {
        const h1 = measureCardHeight(c1, halfW);
        const h2 = measureCardHeight(c2, halfW);
        const rowH = Math.max(h1, h2);
        ensureSpace(rowH);
        drawCard(page, c1, MARGIN_X, y, halfW, rowH);
        drawCard(page, c2, MARGIN_X + halfW + gapX, y, halfW, rowH);
        y += rowH + 8;
        i += 2;
      }
    }
  }

  // 5. Engineer Sign-Off Block
  const signH = 34;
  ensureSpace(signH);
  page.rect(MARGIN_X, y, CONTENT_W, signH, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.6 });
  const thirdW = CONTENT_W / 3;
  page.line(MARGIN_X + thirdW, y, MARGIN_X + thirdW, y + signH, { stroke: '#CBD5E1', lw: 0.5 });
  page.line(MARGIN_X + 2 * thirdW, y, MARGIN_X + 2 * thirdW, y + signH, { stroke: '#CBD5E1', lw: 0.5 });
  page.text('Prepared By / RSE / RGE:', MARGIN_X + 7, y + 11, { size: 7, font: 'F2', color: '#475569' });
  page.text('Checked By:', MARGIN_X + thirdW + 7, y + 11, { size: 7, font: 'F2', color: '#475569' });
  page.text(`Design Verdict: ${pass ? 'PASS' : 'FAIL'}`, MARGIN_X + 2 * thirdW + 7, y + 11, {
    size: 7.4, font: 'F2', color: pass ? '#15803D' : '#B91C1C'
  });
  page.text(`Date: ${dateStr}`, MARGIN_X + 2 * thirdW + 7, y + 25, { size: 7.2, font: 'F3', color: '#475569' });

  // 6. Footers on every page
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    const fy = PAGE_H - 22;
    p.line(MARGIN_X, fy - 8, PAGE_W - MARGIN_X, fy - 8, { stroke: '#CBD5E1', lw: 0.5 });
    p.text(spec.footerText || 'HK Structural Calculation Sheet', MARGIN_X, fy + 2, { size: 6.8, font: 'F1', color: '#64748B' });
    p.text(`Page ${idx + 1} of ${totalPages}`, PAGE_W - MARGIN_X, fy + 2, { size: 7.2, font: 'F4', color: '#334155', align: 'right' });
  });

  const bytes = assemblePdfBytes(pages, images);
  const filename = `${sanitizePart(spec.filePrefix || 'CalcSheet')}_${sanitizePart(spec.moduleKey || 'Mod')}_${sanitizePart(refSafe, 'Ref')}_${dateStr}.pdf`;
  return { bytes, filename, pageCount: totalPages };
}

// ==================== BROWSER SVG -> HIGH-DPI JPEG RASTERIZER (SAFE & FAST) ====================
function rasterizeSvgToJpeg(svgEl, maxWidthPx = 1050, timeoutMs = 350) {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || typeof Image === 'undefined' || !svgEl) {
      resolve(null);
      return;
    }
    let settled = false;
    const finish = (val) => {
      if (!settled) { settled = true; resolve(val); }
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);

    try {
      const vb = (svgEl.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
      let vw = (vb.length === 4 && vb[2] > 0) ? vb[2] : (svgEl.clientWidth || 640);
      let vh = (vb.length === 4 && vb[3] > 0) ? vb[3] : (svgEl.clientHeight || 380);
      const scale = Math.min(2, maxWidthPx / Math.max(1, vw));
      const outW = Math.max(160, Math.round(vw * scale));
      const outH = Math.max(100, Math.round(vh * scale));

      const clone = svgEl.cloneNode(true);
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', String(outW));
      clone.setAttribute('height', String(outH));
      if (!clone.getAttribute('viewBox')) clone.setAttribute('viewBox', `0 0 ${vw} ${vh}`);

      const xmlStr = new XMLSerializer().serializeToString(clone);
      const dataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xmlStr);
      const img = new Image();
      img.onload = () => {
        window.clearTimeout(timer);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, outW, outH);
          ctx.drawImage(img, 0, 0, outW, outH);
          const jpgUrl = canvas.toDataURL('image/jpeg', 0.90);
          const b64 = jpgUrl.split(',')[1];
          if (!b64) { finish(null); return; }
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          finish({ jpegBytes: bytes, widthPx: outW, heightPx: outH });
        } catch (_) {
          finish(null);
        }
      };
      img.onerror = () => { window.clearTimeout(timer); finish(null); };
      img.src = dataUrl;
    } catch (_) {
      window.clearTimeout(timer);
      finish(null);
    }
  });
}

// ==================== DOM EXTRACTOR FOR LIVE RENDERED CALC SHEET ====================
function extractInputsFromSidebar(sidebarEl) {
  if (!sidebarEl) return [];
  const items = [];
  const controls = sidebarEl.querySelectorAll('input, select');
  for (const el of controls) {
    if (el.offsetParent === null) continue; // skip hidden conditional inputs
    let labelTxt = '';
    const field = el.closest('.field');
    const lblEl = field ? field.querySelector('label') : (el.id ? sidebarEl.querySelector(`label[for="${el.id}"]`) : null);
    if (lblEl) labelTxt = toWinAnsi(lblEl.textContent);
    if (!labelTxt) labelTxt = toWinAnsi(el.dataset.key || el.id || '').replace(/^inp_|^sel_/i, '');
    if (!labelTxt) continue;

    let valTxt = '';
    if (el.type === 'checkbox') {
      valTxt = el.checked ? 'Yes' : 'No';
    } else if (el.tagName === 'SELECT') {
      const opt = el.options[el.selectedIndex];
      valTxt = toWinAnsi(opt ? opt.textContent : el.value) || toWinAnsi(el.value);
    } else {
      valTxt = toWinAnsi(el.value);
    }
    if (!valTxt) continue;
    items.push({ label: labelTxt, value: valTxt });
  }
  return items;
}

function detectBadgeType(el) {
  if (!el) return 'info';
  const cls = el.className || '';
  if (/fail|act2|act3/.test(cls)) return 'fail';
  if (/warn|alarm|act1/.test(cls)) return 'warn';
  if (/pass|normal/.test(cls)) return 'pass';
  return 'info';
}

function normalizeBadgeText(rawTxt, bType) {
  const clean = toWinAnsi(rawTxt);
  if (clean) return clean;
  if (bType === 'pass') return 'PASS';
  if (bType === 'fail') return 'FAIL';
  if (bType === 'warn') return 'CHECK';
  return 'INFO';
}

async function extractSpecFromDom(cfg) {
  const bannerWrap = document.getElementById('statusBannerWrap');
  const overviewEl = document.getElementById('overviewGrid');
  const checksEl = document.getElementById('checksGrid');
  const sidebarEl = document.getElementById('sidebarPanel');

  // 1. Verdict & KPIs
  const banner = bannerWrap?.querySelector('.status-banner');
  const isFail = !!(banner && banner.classList.contains('fail'));
  const pillEl = banner?.querySelector('.status-pill, .sb-pill');
  const titleEl = banner?.querySelector('.status-title, .status-section-title, .sb-text h2');
  const subEl = banner?.querySelector('.status-sub, .status-meta-sub, .sb-text p');
  const kpiNodes = banner ? Array.from(banner.querySelectorAll('.kpi-item, .kpi, .sb-metric')) : [];
  const kpis = kpiNodes.map((n) => {
    const l = n.querySelector('.kpi-label, .lbl')?.textContent || '';
    const vNode = n.querySelector('.kpi-val, .val');
    const v = vNode?.textContent || '';
    const vCls = vNode?.className || '';
    const tone = vCls.includes('fail') ? 'fail' : (vCls.includes('warn') ? 'warn' : (vCls.includes('pass') ? 'pass' : 'neutral'));
    return { label: toWinAnsi(l) || 'Metric', value: toWinAnsi(v) || '-', tone };
  });

  const verdict = {
    pass: !isFail,
    pillText: normalizeBadgeText(pillEl?.textContent, isFail ? 'fail' : 'pass'),
    title: toWinAnsi(titleEl?.textContent) || cfg.moduleLabel,
    subtitle: toWinAnsi(subEl?.textContent) || '',
    kpis
  };

  // 2. Inputs
  const inputs = extractInputsFromSidebar(sidebarEl);

  // 3. Diagrams & Overview summary cards
  const diagrams = [];
  const overviewCards = [];
  if (overviewEl) {
    const cardsInOverview = Array.from(overviewEl.querySelectorAll(':scope > .card, :scope > article.card'));
    for (const cardEl of cardsInOverview) {
      const svgEl = cardEl.querySelector('svg');
      const cardTitle = toWinAnsi(cardEl.querySelector('.card-title')?.textContent) || 'Diagram';
      const caption = toWinAnsi(cardEl.querySelector('.clause-tag, .card-clause, .badge')?.textContent) || '';
      if (svgEl) {
        const img = await rasterizeSvgToJpeg(svgEl);
        if (img) diagrams.push({ title: cardTitle, caption, ...img });
      }
      const tbl = cardEl.querySelector('table.calc-table');
      if (tbl) {
        const rows = Array.from(tbl.querySelectorAll('tbody tr, tr'))
          .filter(tr => tr.querySelectorAll('td').length > 0)
          .map(tr => Array.from(tr.querySelectorAll('td')).map(td => toWinAnsi(td.textContent)));
        if (rows.length) {
          overviewCards.push({
            title: cardTitle,
            clause: caption,
            badge: '',
            badgeType: 'info',
            ur: null,
            rows,
            fullWidth: rows[0].length >= 3
          });
        }
      }
    }
  }

  // 4. Step-by-Step Calculation Cards
  const checkCards = [];
  if (checksEl) {
    const nodes = Array.from(checksEl.querySelectorAll(':scope > .check-card, :scope > article.check-card, :scope > .card'));
    for (const el of nodes) {
      const h3 = el.querySelector('.check-title-wrap h3, .card-title');
      const clauseEl = el.querySelector('.check-clause, .card-clause');
      const badgeEl = el.querySelector('.badge, .level-pill');
      const bType = detectBadgeType(badgeEl);

      // Extract clean title without embedded .card-clause text
      let rawTitle = '';
      if (h3) {
        const hClone = h3.cloneNode(true);
        hClone.querySelectorAll('.card-clause').forEach(x => x.remove());
        rawTitle = toWinAnsi(hClone.textContent);
      }
      const clause = toWinAnsi(clauseEl?.textContent);
      const badge = normalizeBadgeText(badgeEl?.textContent, bType);

      // Utilization ratio if .ur-num present
      const urTxt = el.querySelector('.ur-num')?.textContent || '';
      const urMatch = urTxt.match(/[\d.]+/);
      const ur = urMatch ? parseFloat(urMatch[0]) : null;

      // Table headers & rows
      const tbl = el.querySelector('table.calc-table');
      let headers = [];
      let rows = [];
      if (tbl) {
        headers = Array.from(tbl.querySelectorAll('thead th')).map(th => toWinAnsi(th.textContent));
        const bodyRows = tbl.querySelectorAll('tbody tr').length
          ? Array.from(tbl.querySelectorAll('tbody tr'))
          : Array.from(tbl.querySelectorAll('tr'));
        rows = bodyRows
          .filter(tr => tr.querySelectorAll('td').length > 0)
          .map(tr => Array.from(tr.querySelectorAll('td')).map(td => toWinAnsi(td.textContent)));
      }
      const noteEl = el.querySelector('.calc-note, .note-box');
      const note = noteEl ? toWinAnsi(noteEl.textContent) : null;

      checkCards.push({
        title: rawTitle || 'Verification Step',
        clause,
        badge,
        badgeType: bType,
        ur: Number.isFinite(ur) ? ur : null,
        headers,
        rows,
        note,
        fullWidth: el.classList.contains('full-span') || (rows[0] && rows[0].length >= 3)
      });
    }
  }

  return {
    ...cfg,
    verdict,
    inputs,
    diagrams,
    cards: [...overviewCards, ...checkCards]
  };
}

// ==================== DELIVERY: DESKTOP DOWNLOAD + IPHONE NATIVE SHARE + FALLBACK BAR ====================
function isIOSDevice() {
  if (typeof navigator === 'undefined') return false;
  const ua = String(navigator.userAgent || '');
  return /iP(hone|ad|od)/i.test(ua) || (navigator.platform === 'MacIntel' && Number(navigator.maxTouchPoints || 0) > 1);
}

export function downloadPdfBytes(bytes, filename) {
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function showIosPdfReadyBanner(bytes, filename, title, text) {
  const existing = document.getElementById('pdfReadyToast');
  if (existing) existing.remove();

  const bar = document.createElement('div');
  bar.id = 'pdfReadyToast';
  bar.style.cssText = [
    'position:fixed', 'top:12px', 'left:50%', 'transform:translateX(-50%)',
    'z-index:9999', 'background:#0f172a', 'color:#f8fafc', 'padding:10px 14px',
    'border-radius:10px', 'box-shadow:0 12px 30px rgba(15,23,42,0.4)',
    'display:flex', 'align-items:center', 'gap:8px', 'flex-wrap:wrap',
    'max-width:94vw', 'font-family:-apple-system,BlinkMacSystemFont,sans-serif', 'font-size:12.5px'
  ].join(';');

  const lbl = document.createElement('span');
  lbl.textContent = 'PDF Ready:';
  lbl.style.fontWeight = '700';

  const btnShare = document.createElement('button');
  btnShare.type = 'button';
  btnShare.textContent = 'Share PDF (iOS)';
  btnShare.style.cssText = 'border:none;background:#2563eb;color:#fff;font-weight:700;padding:6px 11px;border-radius:6px;cursor:pointer;font-size:12px;';
  btnShare.addEventListener('click', async () => {
    try {
      const f = new File([bytes], filename, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) {
        await navigator.share({ files: [f], title, text });
        bar.remove();
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    downloadPdfBytes(bytes, filename);
    bar.remove();
  });

  const btnDl = document.createElement('button');
  btnDl.type = 'button';
  btnDl.textContent = 'Download .pdf';
  btnDl.style.cssText = 'border:none;background:#059669;color:#fff;font-weight:700;padding:6px 11px;border-radius:6px;cursor:pointer;font-size:12px;';
  btnDl.addEventListener('click', () => {
    downloadPdfBytes(bytes, filename);
    bar.remove();
  });

  const btnX = document.createElement('button');
  btnX.type = 'button';
  btnX.textContent = '×';
  btnX.style.cssText = 'border:none;background:transparent;color:#94a3b8;font-size:18px;line-height:1;cursor:pointer;padding:2px 4px;';
  btnX.addEventListener('click', () => bar.remove());

  bar.append(lbl, btnShare, btnDl, btnX);
  document.body.appendChild(bar);
}

/**
 * Main browser entry point called by the Export PDF button.
 */
export async function exportActiveCalcToPdf(cfg) {
  const spec = await extractSpecFromDom(cfg);
  const { bytes, filename } = buildCalcSheetPdf(spec);

  if (isIOSDevice()) {
    const title = `${cfg.codeShort || 'Calc Sheet'} - ${cfg.projectRef || 'Member'}`;
    const text = `${title} (${cfg.moduleLabel || ''}) - PDF Calculation Sheet`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File === 'function') {
      try {
        const pdfFile = new File([bytes], filename, { type: 'application/pdf' });
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [pdfFile] })) {
          await navigator.share({ files: [pdfFile], title, text });
          return { status: 'shared', filename };
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return { status: 'cancelled', filename };
        // NotAllowedError (transient activation expired after SVG decode) or WebView restriction -> 1-tap Share/Download bar
        showIosPdfReadyBanner(bytes, filename, title, text);
        return { status: 'prompt', filename };
      }
    }
    showIosPdfReadyBanner(bytes, filename, title, text);
    downloadPdfBytes(bytes, filename);
    return { status: 'fallback', filename };
  }

  downloadPdfBytes(bytes, filename);
  return { status: 'downloaded', filename };
}
