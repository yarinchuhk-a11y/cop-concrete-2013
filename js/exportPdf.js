// Zero-Dependency Native Vector PDF 1.4 Calculation Sheet Exporter (with Embedded SVG->JPEG Diagrams & Native CJK CIDFont)
// Works offline & on iPhone / iOS Safari / iOS WKWebView / Android / Desktop with zero external libraries.

const PAGE_W = 595.28; // A4 portrait width (pt)
const PAGE_H = 841.89; // A4 portrait height (pt)
const MARGIN_X = 34;
const MARGIN_TOP = 30;
const MARGIN_BOT = 30;
const CONTENT_W = PAGE_W - 2 * MARGIN_X;

const SYMBOL_MAP = {
  '\u2264': '<=', '\u2265': '>=', '\u2260': '!=', '\u2248': '~=', '\u2192': '->',
  '\u2014': ' - ', '\u2013': '-', '\u2212': '-', '\u2018': "'", '\u2019': "'",
  '\u201C': '"', '\u201D': '"', '\u2022': '-', '\u221A': 'sqrt', '\u222B': 'int',
  '\u03BB': 'lam', '\u03C6': 'phi', '\u03D5': 'phi', '\u03B5': 'eps', '\u03B7': 'eta',
  '\u03B4': 'delta', '\u0394': 'd', '\u03B1': 'alpha', '\u03B2': 'beta', '\u03B3': 'gamma',
  '\u03C1': 'rho', '\u03C4': 'tau', '\u03C3': 'sigma', '\u03B8': 'theta', '\u03C0': 'pi',
  '\u03A3': 'Sum', '\u00D8': 'Dia ', '\u2300': 'Dia ', '\u2032': "'",
  '\u2070': '^0', '\u2074': '^4', '\u2076': '^6',
  '\u2080': '0', '\u2081': '1', '\u2082': '2', '\u2083': '3',
  '\u2084': '4', '\u2085': '5', '\u2086': '6', '\u2087': '7', '\u2088': '8', '\u2089': '9',
  '\u00A0': ' ', '\u2009': ' ', '\u200B': ''
};

// Extra replacements inside CJK strings so Adobe-CNS1 CIDFont (/FC) never hits missing Latin-1 glyphs
const CJK_LATIN1_MAP = {
  '\u00B2': '^2', '\u00B3': '^3', '\u00D7': 'x', '\u00F7': '/',
  '\u00B7': '.', '\u00B0': ' deg', '\u00B1': '+/-', '\u00B5': 'u'
};

function isCjkCode(code) {
  return (
    (code >= 0x2E80 && code <= 0x9FFF) ||
    (code >= 0xF900 && code <= 0xFAFF) ||
    (code >= 0xFF01 && code <= 0xFF60)
  );
}

export function hasCJK(str) {
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    if (isCjkCode(s.charCodeAt(i))) return true;
  }
  return false;
}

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

export function cleanPdfText(str) {
  const s = String(str ?? '');
  const cjk = hasCJK(s);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (SYMBOL_MAP[ch] !== undefined) {
      out += SYMBOL_MAP[ch];
      continue;
    }
    if (cjk && CJK_LATIN1_MAP[ch] !== undefined) {
      out += CJK_LATIN1_MAP[ch];
      continue;
    }
    const code = ch.charCodeAt(0);
    if (code >= 0x20 && code <= 0x7E) {
      out += ch;
    } else if (!cjk && code >= 0xA0 && code <= 0xFF) {
      out += ch;
    } else if (isCjkCode(code)) {
      out += ch;
    } else if (code === 0x09 || code === 0x0A || code === 0x0D) {
      out += ' ';
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

function toUtf16BeHex(str) {
  let hex = '';
  for (let i = 0; i < str.length; i++) {
    hex += str.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
  }
  return hex;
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
  const s = cleanPdfText(str);
  if (!s) return 0;
  if (hasCJK(s)) {
    let units = 0;
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      units += code >= 0x2E80 ? 1.00 : 0.50;
    }
    return units * fontSize;
  }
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
  const s = cleanPdfText(str);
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

function truncateText(str, maxW, fontSize, fontKey = 'F1') {
  let txt = cleanPdfText(str);
  if (!txt || measureText(txt, fontSize, fontKey) <= maxW) return txt;
  const suffix = '..';
  while (txt.length > 2 && measureText(txt + suffix, fontSize, fontKey) > maxW) {
    txt = txt.slice(0, -1);
  }
  return txt + suffix;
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
    this.xObjects = [];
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
    const clean = cleanPdfText(str);
    if (!clean) return;
    const isCjk = hasCJK(clean);
    let tx = x;
    if (align === 'right') tx = x - measureText(clean, size, font);
    else if (align === 'center') tx = x - measureText(clean, size, font) / 2;
    if (isCjk) {
      // Render Traditional Chinese + Latin cleanly using PDF 1.4 Type0 CIDFont (/FC = MHei-Medium, UniCNS-UTF16-H)
      this.ops.push(`q ${rgb(color)} rg BT /FC ${n2(size)} Tf 1 0 0 1 ${n2(tx)} ${n2(this.py(yBaselineTop))} Tm <${toUtf16BeHex(clean)}> Tj ET Q`);
    } else {
      this.ops.push(`q ${rgb(color)} rg BT /${font} ${n2(size)} Tf 1 0 0 1 ${n2(tx)} ${n2(this.py(yBaselineTop))} Tm (${pdfEsc(clean)}) Tj ET Q`);
    }
  }
  drawImage(imgName, x, yTop, w, h) {
    const yb = this.py(yTop + h);
    this.ops.push(`q ${n2(w)} 0 0 ${n2(h)} ${n2(x)} ${n2(yb)} cm /${imgName} Do Q`);
  }
  getStream() {
    return this.ops.join('\n') + '\n';
  }
}

// ==================== ASSEMBLE MULTI-PAGE PDF 1.4 WITH CJK CIDFONT & JPEG XOBJECTS ====================
function assemblePdfBytes(pages, images = []) {
  // Obj 1: Catalog, Obj 2: Pages, Obj 3..6: Base-14 Fonts, Obj 7..9: Traditional Chinese Type0 CIDFont (/FC)
  // Obj 10..(9+images.length): Image XObjects
  // Remaining: Content + Page pairs
  const imgObjIds = [];
  let nextId = 10;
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
  writeTextObj(7, '<< /Type /Font /Subtype /Type0 /BaseFont /MHei-Medium /Encoding /UniCNS-UTF16-H /DescendantFonts [8 0 R] >>');
  writeTextObj(8, '<< /Type /Font /Subtype /CIDFontType0 /BaseFont /MHei-Medium /CIDSystemInfo << /Registry (Adobe) /Ordering (CNS1) /Supplement 0 >> /FontDescriptor 9 0 R /DW 1000 /W [1 95 500] >>');
  writeTextObj(9, '<< /Type /FontDescriptor /FontName /MHei-Medium /Flags 4 /FontBBox [-160 -249 1015 888] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 760 /StemV 80 >>');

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
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R /FC 7 0 R >>${xObjDictStr} >> ` +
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
  let h = 22; // header
  if (Number.isFinite(card.ur)) h += 11;
  const rows = card.rows || [];
  const cols = card.headers && card.headers.length ? card.headers.length : (rows[0]?.length || 2);
  if (card.headers && card.headers.length && cols >= 3) h += 12.5;

  for (const row of rows) {
    if (cols <= 2) {
      const lbl = cleanPdfText(row[0] || '');
      const val = cleanPdfText(row[1] || '');
      const valW = Math.min(cardW * 0.56, measureText(val, 6.7, 'F4') + 6);
      const lblLines = wrapText(lbl, Math.max(55, cardW - 18 - valW), 6.7, 'F1');
      const valLines = wrapText(val, Math.max(55, cardW * 0.56), 6.7, 'F4');
      h += Math.max(lblLines.length, valLines.length) * 8.9 + 2.8;
    } else if (cols === 3) {
      const c1W = cardW * 0.30, c2W = cardW * 0.42, c3W = cardW * 0.24;
      const l1 = wrapText(row[0] || '', c1W - 4, 6.5, 'F1').length;
      const l2 = wrapText(row[1] || '', c2W - 4, 6.3, 'F3').length;
      const l3 = wrapText(row[2] || '', c3W - 4, 6.6, 'F4').length;
      h += Math.max(l1, l2, l3) * 8.5 + 3.0;
    } else {
      const cw = (cardW - 14) / cols;
      let maxL = 1;
      for (let c = 0; c < cols; c++) {
        maxL = Math.max(maxL, wrapText(row[c] || '', cw - 4, 6.0, 'F1').length);
      }
      h += maxL * 8.0 + 3.0;
    }
  }
  if (card.note) {
    const nLines = wrapText(card.note, cardW - 20, 6.4, 'F1');
    h += nLines.length * 8.2 + 7;
  }
  return h + 6;
}

function drawCard(page, card, x, y, w, h) {
  const bType = card.badgeType || 'info';
  const borderCol = bType === 'fail' ? '#FCA5A5' : '#CBD5E1';
  page.rect(x, y, w, h, { fill: '#FFFFFF', stroke: borderCol, lw: 0.7 });
  page.rect(x, y, w, 19.5, { fill: '#F8FAFC', stroke: borderCol, lw: 0.5 });

  const badgeTxt = cleanPdfText(card.badge || '');
  const bW = badgeTxt ? Math.max(32, measureText(badgeTxt, 6.6, 'F2') + 10) : 0;
  const maxTitleW = w - 16 - (bW ? bW + 6 : 0);

  const titleTxt = truncateText(card.title || 'Check', maxTitleW, 7.6, 'F2');
  page.text(titleTxt, x + 7, y + 9.0, { size: 7.6, font: 'F2', color: '#0F172A' });

  const clauseTxt = truncateText(card.clause || '', maxTitleW, 6.1, 'F3');
  if (clauseTxt) page.text(clauseTxt, x + 7, y + 16.8, { size: 6.1, font: 'F3', color: '#64748B' });

  if (badgeTxt) {
    const pal = {
      pass: { bg: '#DCFCE7', fg: '#15803D', bd: '#86EFAC' },
      fail: { bg: '#FEE2E2', fg: '#B91C1C', bd: '#FCA5A5' },
      warn: { bg: '#FEF3C7', fg: '#B45309', bd: '#FCD34D' },
      info: { bg: '#EFF6FF', fg: '#1D4ED8', bd: '#BFDBFE' }
    }[bType] || { bg: '#EFF6FF', fg: '#1D4ED8', bd: '#BFDBFE' };
    page.rect(x + w - bW - 6, y + 3.8, bW, 11.8, { fill: pal.bg, stroke: pal.bd, lw: 0.5 });
    page.text(badgeTxt, x + w - bW / 2 - 6, y + 11.9, { size: 6.6, font: 'F2', color: pal.fg, align: 'center' });
  }

  let cy = y + 24;

  // Optional utilization bar
  if (Number.isFinite(card.ur)) {
    const barW = w - 50;
    const pct = Math.min(1, Math.max(0, card.ur));
    const fillCol = card.ur > 1.0 ? '#DC2626' : (card.ur > 0.85 ? '#D97706' : '#059669');
    page.rect(x + 7, cy, barW, 5.0, { fill: '#E2E8F0' });
    if (pct > 0) page.rect(x + 7, cy, Math.max(2, barW * pct), 5.0, { fill: fillCol });
    page.text(card.ur.toFixed(3), x + w - 7, cy + 4.8, { size: 7.2, font: 'F4', color: fillCol, align: 'right' });
    cy += 11.0;
  }

  const rows = card.rows || [];
  const cols = card.headers && card.headers.length ? card.headers.length : (rows[0]?.length || 2);

  // Table header for 3+ column tables
  if (card.headers && card.headers.length && cols >= 3) {
    page.rect(x + 6, cy - 3, w - 12, 11.8, { fill: '#F1F5F9' });
    if (cols === 3) {
      const c1W = w * 0.30;
      page.text(card.headers[0], x + 8, cy + 5.2, { size: 6.2, font: 'F2', color: '#475569' });
      page.text(card.headers[1], x + 8 + c1W, cy + 5.2, { size: 6.2, font: 'F2', color: '#475569' });
      page.text(card.headers[2], x + w - 8, cy + 5.2, { size: 6.2, font: 'F2', color: '#475569', align: 'right' });
    } else {
      const cw = (w - 14) / cols;
      for (let c = 0; c < cols; c++) {
        page.text(card.headers[c], x + 7 + c * cw, cy + 5.2, { size: 5.9, font: 'F2', color: '#475569' });
      }
    }
    cy += 12.2;
  }

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (i > 0) page.line(x + 7, cy - 2.4, x + w - 7, cy - 2.4, { stroke: '#E2E8F0', lw: 0.35, dash: '2 2' });
    if (cols <= 2) {
      const lbl = cleanPdfText(row[0] || '');
      const val = cleanPdfText(row[1] || '');
      const valW = Math.min(w * 0.56, measureText(val, 6.7, 'F4') + 6);
      const lblLines = wrapText(lbl, Math.max(55, w - 18 - valW), 6.7, 'F1');
      const valLines = wrapText(val, Math.max(55, w * 0.56), 6.7, 'F4');
      lblLines.forEach((ln, k) => page.text(ln, x + 7, cy + 5.6 + k * 8.9, { size: 6.7, font: 'F1', color: '#334155' }));
      valLines.forEach((ln, k) => page.text(ln, x + w - 7, cy + 5.6 + k * 8.9, { size: 6.7, font: 'F4', color: '#0F172A', align: 'right' }));
      cy += Math.max(lblLines.length, valLines.length) * 8.9 + 2.8;
    } else if (cols === 3) {
      const c1W = w * 0.30, c2W = w * 0.42, c3W = w * 0.24;
      const l1 = wrapText(row[0] || '', c1W - 4, 6.5, 'F1');
      const l2 = wrapText(row[1] || '', c2W - 4, 6.3, 'F3');
      const l3 = wrapText(row[2] || '', c3W - 4, 6.6, 'F4');
      l1.forEach((ln, k) => page.text(ln, x + 7, cy + 5.3 + k * 8.5, { size: 6.5, font: 'F1', color: '#334155' }));
      l2.forEach((ln, k) => page.text(ln, x + 7 + c1W, cy + 5.3 + k * 8.5, { size: 6.3, font: 'F3', color: '#475569' }));
      l3.forEach((ln, k) => page.text(ln, x + w - 7, cy + 5.3 + k * 8.5, { size: 6.6, font: 'F4', color: '#0F172A', align: 'right' }));
      cy += Math.max(l1.length, l2.length, l3.length) * 8.5 + 3.0;
    } else {
      const cw = (w - 14) / cols;
      let maxL = 1;
      for (let c = 0; c < cols; c++) {
        const lines = wrapText(row[c] || '', cw - 4, 6.0, c === 0 ? 'F2' : 'F1');
        maxL = Math.max(maxL, lines.length);
        lines.forEach((ln, k) => page.text(ln, x + 7 + c * cw, cy + 5.0 + k * 8.0, {
          size: 6.0, font: c === 0 ? 'F2' : 'F1', color: '#0F172A'
        }));
      }
      cy += maxL * 8.0 + 3.0;
    }
  }

  if (card.note) {
    const nLines = wrapText(card.note, w - 20, 6.4, 'F1');
    const nH = nLines.length * 8.2 + 4.5;
    const isWarn = bType === 'warn' || bType === 'fail';
    page.rect(x + 7, cy, w - 14, nH, { fill: isWarn ? '#FFFBEB' : '#F8FAFC' });
    page.rect(x + 7, cy, 2.2, nH, { fill: isWarn ? '#D97706' : '#1D4ED8' });
    nLines.forEach((ln, idx) => {
      page.text(ln, x + 12, cy + 7.2 + idx * 8.2, { size: 6.4, font: 'F1', color: isWarn ? '#92400E' : '#475569' });
    });
  }
}

/**
 * Pure Native Vector PDF 1.4 Generator (Zero DOM dependency, supports Traditional Chinese via /FC CIDFont).
 */
export function buildCalcSheetPdf(spec) {
  const dateStr = spec.dateStr || new Date().toISOString().slice(0, 10);
  const refSafe = cleanPdfText(spec.projectRef || 'Member-1') || 'Member-1';
  const refFile = sanitizePart(toWinAnsi(spec.projectRef || 'Member-1'), 'Ref');
  const accentHex = spec.accentHex || '#2563EB';
  const isZh = spec.lang === 'zh' || hasCJK(spec.codeTitle || '') || hasCJK(spec.verdict?.title || '');
  const maxY = PAGE_H - MARGIN_BOT - 18;

  const images = [];
  const diagrams = (spec.diagrams || []).filter(d => d && d.jpegBytes && d.jpegBytes.length > 100 && d.widthPx > 0 && d.heightPx > 0);
  diagrams.forEach((d, idx) => {
    images.push({ name: `Im${idx + 1}`, jpegBytes: d.jpegBytes, widthPx: d.widthPx, heightPx: d.heightPx });
  });

  const pages = [];
  const drawPageHeader = (page) => {
    page.rect(MARGIN_X, MARGIN_TOP, CONTENT_W, 36, { fill: '#0F172A' });
    page.rect(MARGIN_X, MARGIN_TOP + 36, CONTENT_W, 2.2, { fill: accentHex });
    const refLabel = `${isZh ? '編號: ' : 'Ref: '}${refSafe}`;
    const dateLabel = `${isZh ? '日期: ' : 'Date: '}${dateStr}`;
    const rightBlockW = Math.max(measureText(refLabel, 8.0, 'F4'), measureText(dateLabel, 7.2, 'F3')) + 18;
    const maxHdrTitleW = Math.max(200, CONTENT_W - rightBlockW - 14);
    const hdrTitle = truncateText(spec.codeTitle || 'STRUCTURAL DESIGN CALCULATION SHEET', maxHdrTitleW, 10.2, 'F2');
    const hdrSub = truncateText(spec.codeSubtitle || 'Hong Kong Engineering Design Calculation Sheet', maxHdrTitleW, 7.3, 'F1');

    page.text(hdrTitle, MARGIN_X + 10, MARGIN_TOP + 14.5, { size: 10.2, font: 'F2', color: '#FFFFFF' });
    page.text(hdrSub, MARGIN_X + 10, MARGIN_TOP + 27.0, { size: 7.3, font: 'F1', color: '#CBD5E1' });
    page.text(refLabel, PAGE_W - MARGIN_X - 10, MARGIN_TOP + 14.5, { size: 8.0, font: 'F4', color: '#93C5FD', align: 'right' });
    page.text(dateLabel, PAGE_W - MARGIN_X - 10, MARGIN_TOP + 27.0, { size: 7.2, font: 'F3', color: '#CBD5E1', align: 'right' });
    return MARGIN_TOP + 44;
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

  // 1. Verdict Banner (Adaptive width + 2-line wrap so titles never clip or collide with KPIs)
  const v = spec.verdict || { pass: true, pillText: isZh ? '合格 PASS' : 'PASS', title: spec.moduleLabel || 'Design Check', subtitle: '', kpis: [] };
  const pass = !!v.pass;
  const pillTxt = cleanPdfText(v.pillText || (pass ? 'PASS' : 'FAIL')) || (pass ? 'PASS' : 'FAIL');
  const pillW = Math.min(108, Math.max(58, measureText(pillTxt, 7.8, 'F2') + 16));

  const kpis = (v.kpis || []).slice(0, 4).map((k) => {
    const kl = cleanPdfText(k.label || '').slice(0, 16);
    const kv = cleanPdfText(k.value || '');
    const col = k.tone === 'fail' ? '#DC2626' : (k.tone === 'warn' ? '#D97706' : (k.tone === 'pass' ? '#059669' : '#0F172A'));
    const colW = Math.max(46, Math.max(measureText(kl, 6.0, 'F2'), measureText(kv, 7.8, 'F4')) + 10);
    return { kl, kv, col, colW };
  });
  const totalKpiW = kpis.reduce((acc, k) => acc + k.colW, 0);
  const titleX = MARGIN_X + pillW + 14;
  const maxMainTitleW = Math.max(130, (PAGE_W - MARGIN_X - 10 - totalKpiW) - titleX - 6);

  const rawTitle = cleanPdfText(v.title || spec.moduleLabel || 'Calculation Summary') || (spec.moduleLabel || 'Calculation Summary');
  let titleSize = 9.2;
  let titleLines = [rawTitle];
  if (measureText(rawTitle, 9.2, 'F2') > maxMainTitleW) {
    if (measureText(rawTitle, 8.2, 'F2') <= maxMainTitleW) {
      titleSize = 8.2;
    } else {
      titleSize = 7.8;
      titleLines = wrapText(rawTitle, maxMainTitleW, titleSize, 'F2').slice(0, 2);
      if (titleLines.length === 2 && measureText(titleLines[1], titleSize, 'F2') > maxMainTitleW) {
        titleLines[1] = truncateText(titleLines[1], maxMainTitleW, titleSize, 'F2');
      }
    }
  }
  const rawSub = cleanPdfText(v.subtitle || '');
  const subLines = rawSub ? wrapText(rawSub, maxMainTitleW, 6.9, 'F1').slice(0, 2) : [];
  const titleBlockH = titleLines.length * (titleSize + 2.2) + (subLines.length ? subLines.length * 8.8 + 2 : 0);
  const bannerH = Math.max(40, titleBlockH + 14);

  page.rect(MARGIN_X, y, CONTENT_W, bannerH, {
    fill: pass ? '#F0FDF4' : '#FEF2F2',
    stroke: pass ? '#86EFAC' : '#FCA5A5',
    lw: 1.0
  });
  page.rect(MARGIN_X + 8, y + (bannerH - 22) / 2, pillW, 22, { fill: pass ? '#059669' : '#DC2626' });
  page.text(pillTxt, MARGIN_X + 8 + pillW / 2, y + bannerH / 2 + 2.8, { size: 7.8, font: 'F2', color: '#FFFFFF', align: 'center' });

  let ty = y + (bannerH - titleBlockH) / 2 + titleSize - 1;
  titleLines.forEach((ln) => {
    page.text(ln, titleX, ty, { size: titleSize, font: 'F2', color: '#0F172A' });
    ty += titleSize + 2.2;
  });
  if (subLines.length) {
    ty += 1;
    subLines.forEach((ln) => {
      page.text(ln, titleX, ty, { size: 6.9, font: 'F1', color: '#475569' });
      ty += 8.8;
    });
  }

  let kx = PAGE_W - MARGIN_X - 10;
  for (let i = kpis.length - 1; i >= 0; i--) {
    const k = kpis[i];
    page.text(k.kl, kx, y + bannerH / 2 - 4.5, { size: 6.0, font: 'F2', color: '#64748B', align: 'right' });
    page.text(k.kv, kx, y + bannerH / 2 + 9.0, { size: 7.8, font: 'F4', color: k.col, align: 'right' });
    kx -= k.colW;
  }
  y += bannerH + 6.5;

  // 2. Design Inputs Summary Box
  const inputs = (spec.inputs || []).filter(it => cleanPdfText(it.label) && cleanPdfText(it.value)).slice(0, 20);
  if (inputs.length > 0) {
    const cols = 5;
    const rowsCount = Math.ceil(inputs.length / cols);
    const inpH = 17 + rowsCount * 17.5 + 3.5;
    ensureSpace(inpH);
    page.rect(MARGIN_X, y, CONTENT_W, inpH, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.7 });
    const inpHdr = isZh
      ? `設計輸入參數 (${cleanPdfText(spec.moduleLabel || '現行模組')})`
      : `DESIGN INPUT PARAMETERS (${cleanPdfText(spec.moduleLabel || 'ACTIVE MODULE').toUpperCase()})`;
    page.text(inpHdr, MARGIN_X + 8, y + 11.0, { size: 7.0, font: 'F2', color: accentHex });
    const colW = (CONTENT_W - 16) / cols;
    inputs.forEach((it, idx) => {
      const c = idx % cols, r = Math.floor(idx / cols);
      const ix = MARGIN_X + 8 + c * colW;
      const iy = y + 21.5 + r * 17.5;
      const lk = truncateText(it.label, colW - 6, 5.9, 'F1');
      const lv = truncateText(it.value, colW - 6, 6.8, 'F4');
      page.text(lk, ix, iy, { size: 5.9, font: 'F1', color: '#64748B' });
      page.text(lv, ix, iy + 8.0, { size: 6.8, font: 'F4', color: '#0F172A' });
    });
    y += inpH + 6.5;
  }

  // 3. Embedded High-DPI Vector-Rasterized Diagrams (balanced height so Page 1 fits cleanly without orphan Page 2)
  if (diagrams.length > 0) {
    if (diagrams.length === 1) {
      const d = diagrams[0];
      const maxImgW = CONTENT_W - 16;
      const maxImgH = 185;
      const scale = Math.min(maxImgW / d.widthPx, maxImgH / d.heightPx);
      const drawW = d.widthPx * scale;
      const drawH = d.heightPx * scale;
      const boxH = drawH + 24;
      ensureSpace(boxH);
      page.rect(MARGIN_X, y, CONTENT_W, boxH, { fill: '#FFFFFF', stroke: '#CBD5E1', lw: 0.7 });
      page.rect(MARGIN_X, y, CONTENT_W, 16.5, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.5 });
      const capTxt = cleanPdfText(d.caption || '');
      const capW = capTxt ? measureText(capTxt, 6.4, 'F3') + 12 : 0;
      page.text(truncateText(d.title || (isZh ? '工程示意圖' : 'Engineering Diagram'), CONTENT_W - 18 - capW, 7.4, 'F2'), MARGIN_X + 7, y + 11.2, { size: 7.4, font: 'F2', color: '#0F172A' });
      if (capTxt) page.text(capTxt, PAGE_W - MARGIN_X - 7, y + 11.2, { size: 6.4, font: 'F3', color: accentHex, align: 'right' });
      page.drawImage(images[0].name, MARGIN_X + (CONTENT_W - drawW) / 2, y + 20, drawW, drawH);
      y += boxH + 6.5;
    } else {
      for (let i = 0; i < diagrams.length; i += 2) {
        const d1 = diagrams[i], d2 = diagrams[i + 1] || null;
        const gap = 9;
        const slotW = d2 ? (CONTENT_W - gap) / 2 : CONTENT_W;
        const maxH = 158;
        const s1 = Math.min((slotW - 12) / d1.widthPx, maxH / d1.heightPx);
        const w1 = d1.widthPx * s1, h1 = d1.heightPx * s1;
        let w2 = 0, h2 = 0;
        if (d2) {
          const s2 = Math.min((slotW - 12) / d2.widthPx, maxH / d2.heightPx);
          w2 = d2.widthPx * s2; h2 = d2.heightPx * s2;
        }
        const boxH = Math.max(h1, h2) + 23;
        ensureSpace(boxH);

        page.rect(MARGIN_X, y, slotW, boxH, { fill: '#FFFFFF', stroke: '#CBD5E1', lw: 0.7 });
        page.rect(MARGIN_X, y, slotW, 16.5, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.5 });
        page.text(truncateText(d1.title || 'Diagram 1', slotW - 14, 7.2, 'F2'), MARGIN_X + 7, y + 11.2, { size: 7.2, font: 'F2', color: '#0F172A' });
        page.drawImage(images[i].name, MARGIN_X + (slotW - w1) / 2, y + 19.5 + (Math.max(h1, h2) - h1) / 2, w1, h1);

        if (d2) {
          const x2 = MARGIN_X + slotW + gap;
          page.rect(x2, y, slotW, boxH, { fill: '#FFFFFF', stroke: '#CBD5E1', lw: 0.7 });
          page.rect(x2, y, slotW, 16.5, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.5 });
          page.text(truncateText(d2.title || 'Diagram 2', slotW - 14, 7.2, 'F2'), x2 + 7, y + 11.2, { size: 7.2, font: 'F2', color: '#0F172A' });
          page.drawImage(images[i + 1].name, x2 + (slotW - w2) / 2, y + 19.5 + (Math.max(h1, h2) - h2) / 2, w2, h2);
        }
        y += boxH + 6.5;
      }
    }
  }

  // 4. Step-by-Step Calculation Cards
  const cards = spec.cards || [];
  const gapX = 9;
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
      y += h1 + 6.5;
      i += 1;
    } else {
      const c2 = cards[i + 1];
      const c2Cols = c2.headers && c2.headers.length ? c2.headers.length : (c2.rows?.[0]?.length || 2);
      if (c2.fullWidth || c2Cols >= 3) {
        const h1 = measureCardHeight(c1, CONTENT_W);
        ensureSpace(h1);
        drawCard(page, c1, MARGIN_X, y, CONTENT_W, h1);
        y += h1 + 6.5;
        i += 1;
      } else {
        const h1 = measureCardHeight(c1, halfW);
        const h2 = measureCardHeight(c2, halfW);
        const rowH = Math.max(h1, h2);
        ensureSpace(rowH);
        drawCard(page, c1, MARGIN_X, y, halfW, rowH);
        drawCard(page, c2, MARGIN_X + halfW + gapX, y, halfW, rowH);
        y += rowH + 6.5;
        i += 2;
      }
    }
  }

  // 5. Compact Engineer Sign-Off Block (fits comfortably above footer without spawning a near-blank final page)
  const signH = 28;
  if (y + signH > PAGE_H - MARGIN_BOT - 8) {
    page = new PdfPageCanvas();
    pages.push(page);
    y = drawPageHeader(page);
  }
  page.rect(MARGIN_X, y, CONTENT_W, signH, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.6 });
  const thirdW = CONTENT_W / 3;
  page.line(MARGIN_X + thirdW, y, MARGIN_X + thirdW, y + signH, { stroke: '#CBD5E1', lw: 0.5 });
  page.line(MARGIN_X + 2 * thirdW, y, MARGIN_X + 2 * thirdW, y + signH, { stroke: '#CBD5E1', lw: 0.5 });
  page.text(isZh ? '計算 / 註冊工程師 (RSE/RGE):' : 'Prepared By / RSE / RGE:', MARGIN_X + 7, y + 10.5, { size: 6.8, font: 'F2', color: '#475569' });
  page.text(isZh ? '校核人員:' : 'Checked By:', MARGIN_X + thirdW + 7, y + 10.5, { size: 6.8, font: 'F2', color: '#475569' });
  page.text(
    isZh ? `設計結論: ${pass ? '合格 PASS' : '不合格 FAIL'}` : `Design Verdict: ${pass ? 'PASS' : 'FAIL'}`,
    MARGIN_X + 2 * thirdW + 7, y + 10.5,
    { size: 7.2, font: 'F2', color: pass ? '#15803D' : '#B91C1C' }
  );
  page.text(`${isZh ? '日期: ' : 'Date: '}${dateStr}`, MARGIN_X + 2 * thirdW + 7, y + 22.0, { size: 6.9, font: 'F3', color: '#475569' });

  // 6. Footers on every page
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    const fy = PAGE_H - 18;
    p.line(MARGIN_X, fy - 7, PAGE_W - MARGIN_X, fy - 7, { stroke: '#CBD5E1', lw: 0.5 });
    p.text(spec.footerText || 'HK Structural / Geotechnical Calculation Sheet', MARGIN_X, fy + 2, { size: 6.7, font: 'F1', color: '#64748B' });
    const pgTxt = isZh ? `第 ${idx + 1} / ${totalPages} 頁` : `Page ${idx + 1} of ${totalPages}`;
    p.text(pgTxt, PAGE_W - MARGIN_X, fy + 2, { size: 7.0, font: 'F4', color: '#334155', align: 'right' });
  });

  const bytes = assemblePdfBytes(pages, images);
  const filename = `${sanitizePart(spec.filePrefix || 'CalcSheet')}_${sanitizePart(spec.moduleKey || 'Mod')}_${refFile}_${dateStr}.pdf`;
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
function extractLabelText(lblEl) {
  if (!lblEl) return '';
  const clone = lblEl.cloneNode(true);
  let unitTxt = '';
  const unitNode = clone.querySelector('.unit, .field-unit');
  if (unitNode) {
    unitTxt = cleanPdfText(unitNode.textContent);
    unitNode.remove();
  }
  const baseTxt = cleanPdfText(clone.textContent);
  if (!baseTxt) return unitTxt;
  if (unitTxt && !baseTxt.includes(`(${unitTxt})`)) {
    return `${baseTxt} (${unitTxt})`;
  }
  return baseTxt;
}

function extractInputsFromSidebar(sidebarEl) {
  if (!sidebarEl) return [];
  const items = [];
  const controls = sidebarEl.querySelectorAll('input, select');
  for (const el of controls) {
    if (el.offsetParent === null) continue; // skip hidden conditional inputs
    let labelTxt = '';
    const field = el.closest('.field, .check-toggle-row');
    const lblEl = field
      ? (field.tagName === 'LABEL' ? field : field.querySelector('label'))
      : (el.id ? sidebarEl.querySelector(`label[for="${el.id}"]`) : null);
    if (lblEl) labelTxt = extractLabelText(lblEl);
    if (!labelTxt) labelTxt = cleanPdfText(el.dataset.key || el.dataset.k || el.id || '').replace(/^inp_|^sel_/i, '');
    if (!labelTxt) continue;

    let valTxt = '';
    if (el.type === 'checkbox') {
      valTxt = el.checked ? 'Yes' : 'No';
    } else if (el.tagName === 'SELECT') {
      const opt = el.options[el.selectedIndex];
      valTxt = cleanPdfText(opt ? opt.textContent : el.value) || cleanPdfText(el.value);
    } else {
      valTxt = cleanPdfText(el.value);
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
  const clean = cleanPdfText(rawTxt);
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
    return { label: cleanPdfText(l) || 'Metric', value: cleanPdfText(v) || '-', tone };
  });

  const verdict = {
    pass: !isFail,
    pillText: normalizeBadgeText(pillEl?.textContent, isFail ? 'fail' : 'pass'),
    title: cleanPdfText(titleEl?.textContent) || cfg.moduleLabel,
    subtitle: cleanPdfText(subEl?.textContent) || '',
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
      const cardTitle = cleanPdfText(cardEl.querySelector('.card-title')?.textContent) || 'Diagram';
      const caption = cleanPdfText(cardEl.querySelector('.clause-tag, .card-clause, .badge')?.textContent) || '';
      if (svgEl) {
        const img = await rasterizeSvgToJpeg(svgEl);
        if (img) diagrams.push({ title: cardTitle, caption, ...img });
      }
      const tbl = cardEl.querySelector('table.calc-table');
      if (tbl) {
        const rows = Array.from(tbl.querySelectorAll('tbody tr, tr'))
          .filter(tr => tr.querySelectorAll('td').length > 0)
          .map(tr => Array.from(tr.querySelectorAll('td')).map(td => cleanPdfText(td.textContent)));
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

      let rawTitle = '';
      if (h3) {
        const hClone = h3.cloneNode(true);
        hClone.querySelectorAll('.card-clause').forEach(x => x.remove());
        rawTitle = cleanPdfText(hClone.textContent);
      }
      const clause = cleanPdfText(clauseEl?.textContent);
      const badge = normalizeBadgeText(badgeEl?.textContent, bType);

      const urTxt = el.querySelector('.ur-num')?.textContent || '';
      const urMatch = urTxt.match(/[\d.]+/);
      const ur = urMatch ? parseFloat(urMatch[0]) : null;

      const tbl = el.querySelector('table.calc-table');
      let headers = [];
      let rows = [];
      if (tbl) {
        headers = Array.from(tbl.querySelectorAll('thead th')).map(th => cleanPdfText(th.textContent));
        const bodyRows = tbl.querySelectorAll('tbody tr').length
          ? Array.from(tbl.querySelectorAll('tbody tr'))
          : Array.from(tbl.querySelectorAll('tr'));
        rows = bodyRows
          .filter(tr => tr.querySelectorAll('td').length > 0)
          .map(tr => Array.from(tr.querySelectorAll('td')).map(td => cleanPdfText(td.textContent)));
      }
      const noteEl = el.querySelector('.calc-note, .note-box');
      const note = noteEl ? cleanPdfText(noteEl.textContent) : null;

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
