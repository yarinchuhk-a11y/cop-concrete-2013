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
  '\u03BB': 'lam', '\u03C6': 'phi', '\u03D5': 'phi', '\u03B5': 'eps', '\u03BC': 'u', '\u03B7': 'eta',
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

// ==================== YC STYLE HONG KONG ENGINEERING CALCULATION SHEET PDF BUILDER ====================
// Exact visual mirror of the YC Style A4 Portrait Excel Sheet (KEWISK Header, Medium Black Outer Frame,
// Continuous Item | Calculation | Remark Vertical Dividers, Light-Blue #EAF4FC Inputs, O.K. / NOT O.K. Remarks).

const YC_X0 = 28;
const YC_X1 = PAGE_W - 28;        // 567.28
const YC_Y0 = 26;
const YC_Y1 = PAGE_H - 26;        // 815.89
const YC_W = YC_X1 - YC_X0;       // 539.28
const YC_ITEM_X = YC_X0 + 36;     // 64.0  (Item column width = 36 pt)
const YC_REM_X = YC_X1 - 94;      // 473.28 (Remark column width = 94 pt)
const YC_CALC_L = YC_ITEM_X + 7;  // 71.0
const YC_CALC_R = YC_REM_X - 7;   // 466.28
const YC_CALC_W = YC_CALC_R - YC_CALC_L; // 395.28
const YC_REM_W = YC_X1 - YC_REM_X - 8;   // 86.0
const YC_HDR_BOT = YC_Y0 + 58;    // 84.0 (40pt title block + 18pt gray column header)

function formatYcMonthYear(dateStr) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})/);
  if (m) return `${parseInt(m[2], 10)}/${m[1]}`;
  const d = new Date();
  return `${d.getMonth() + 1}/${d.getFullYear()}`;
}

function drawYcPageFrame(page, { projectTitle, structureTitle, monthYear, pageNum, totalPages, isZh }) {
  const logoR = YC_X0 + 134; // 162
  const metaLblW = 48;
  const metaValX = logoR + metaLblW; // 210
  const dateLblW = 30;
  const dateValX = YC_REM_X + dateLblW; // 503.28
  const rowH = 20;
  const yRow2 = YC_Y0 + rowH;      // 46
  const yRow3 = YC_Y0 + 2 * rowH;  // 66

  // Header backgrounds
  page.rect(YC_X0, YC_Y0, YC_W, 40, { fill: '#FFFFFF' });
  page.rect(logoR, YC_Y0, metaLblW, 40, { fill: '#F9FAFB' });
  page.rect(metaValX, yRow2, YC_REM_X - metaValX, rowH, { fill: '#EAF4FC' });
  page.rect(YC_REM_X, YC_Y0, dateLblW, 40, { fill: '#F9FAFB' });
  // Gray Row 4: Item | Calculation | Remark
  page.rect(YC_X0, yRow3, YC_W, 18, { fill: '#E5E7EB' });

  // Internal title block lines (thin solid black)
  page.line(logoR, YC_Y0, logoR, yRow3, { stroke: '#000000', lw: 0.6 });
  page.line(metaValX, YC_Y0, metaValX, yRow3, { stroke: '#000000', lw: 0.6 });
  page.line(YC_REM_X, YC_Y0, YC_REM_X, yRow3, { stroke: '#000000', lw: 0.6 });
  page.line(dateValX, YC_Y0, dateValX, yRow3, { stroke: '#000000', lw: 0.6 });
  page.line(logoR, yRow2, YC_X1, yRow2, { stroke: '#000000', lw: 0.6 });
  page.line(YC_X0, yRow3, YC_X1, yRow3, { stroke: '#000000', lw: 0.6 });
  page.line(YC_X0, YC_HDR_BOT, YC_X1, YC_HDR_BOT, { stroke: '#000000', lw: 0.7 });

  // Continuous Item | Calculation | Remark vertical dividers from Row 4 down to bottom frame
  page.line(YC_ITEM_X, yRow3, YC_ITEM_X, YC_Y1, { stroke: '#000000', lw: 0.6 });
  page.line(YC_REM_X, yRow3, YC_REM_X, YC_Y1, { stroke: '#000000', lw: 0.6 });

  // Outer medium solid black perimeter
  page.rect(YC_X0, YC_Y0, YC_W, YC_Y1 - YC_Y0, { stroke: '#000000', lw: 1.4 });

  // KEWISK Firm Block
  const logoCx = (YC_X0 + logoR) / 2;
  page.text('KEWISK', logoCx, YC_Y0 + 16.5, { size: 11.0, font: 'F2', color: '#0F2942', align: 'center' });
  page.text('Kewisk Engineering &', logoCx, YC_Y0 + 26.5, { size: 6.4, font: 'F2', color: '#0F2942', align: 'center' });
  page.text('Consulting Co. Ltd.', logoCx, YC_Y0 + 34.5, { size: 6.4, font: 'F2', color: '#0F2942', align: 'center' });

  // Project & Structure metadata
  page.text(isZh ? '項目:' : 'Project:', logoR + 5, YC_Y0 + 12.8, { size: 7.4, font: 'F2', color: '#0F172A' });
  page.text(truncateText(projectTitle, YC_REM_X - metaValX - 10, 7.6, 'F2'), metaValX + 5, YC_Y0 + 12.8, { size: 7.6, font: 'F2', color: '#0F172A' });

  page.text(isZh ? '結構:' : 'Structure:', logoR + 5, yRow2 + 12.8, { size: 7.4, font: 'F2', color: '#0F172A' });
  page.text(truncateText(structureTitle, YC_REM_X - metaValX - 10, 7.6, 'F2'), metaValX + 5, yRow2 + 12.8, { size: 7.6, font: 'F2', color: '#0F2942' });

  // Date & Page
  page.text(isZh ? '日期:' : 'Date:', YC_REM_X + 4, YC_Y0 + 12.8, { size: 7.2, font: 'F2', color: '#0F172A' });
  page.text(monthYear, (dateValX + YC_X1) / 2, YC_Y0 + 12.8, { size: 7.4, font: 'F1', color: '#0F172A', align: 'center' });

  page.text(isZh ? '頁數:' : 'Page:', YC_REM_X + 4, yRow2 + 12.8, { size: 7.2, font: 'F2', color: '#0F172A' });
  const pgTxt = `Page ${pageNum} of ${totalPages}`;
  page.text(pgTxt, (dateValX + YC_X1) / 2, yRow2 + 12.8, { size: 7.2, font: 'F1', color: '#0F172A', align: 'center' });

  // Row 4 Column Headers: Item | Calculation | Remark
  page.text(isZh ? '項目' : 'Item', (YC_X0 + YC_ITEM_X) / 2, yRow3 + 12.2, { size: 8.2, font: 'F2', color: '#0F172A', align: 'center' });
  page.text(isZh ? '計算內容 Calculation' : 'Calculation', (YC_ITEM_X + YC_REM_X) / 2, yRow3 + 12.2, { size: 8.4, font: 'F2', color: '#0F172A', align: 'center' });
  page.text(isZh ? '備註 Remark' : 'Remark', (YC_REM_X + YC_X1) / 2, yRow3 + 12.2, { size: 8.2, font: 'F2', color: '#0F172A', align: 'center' });
}

function drawYcSectionHeading(page, y, itemNum, titleText, remarkText = '', isMajor = true) {
  if (itemNum) {
    page.text(itemNum, (YC_X0 + YC_ITEM_X) / 2, y + 10.5, { size: isMajor ? 8.8 : 8.2, font: 'F2', color: '#000000', align: 'center' });
  }
  const tSize = isMajor ? 9.0 : 8.2;
  const cleanTitle = truncateText(titleText, YC_CALC_W - 4, tSize, 'F2');
  page.text(cleanTitle, YC_CALC_L, y + 10.5, { size: tSize, font: 'F2', color: isMajor ? '#0F2942' : '#0F172A' });
  const titleW = Math.min(YC_CALC_W - 4, measureText(cleanTitle, tSize, 'F2'));
  page.line(YC_CALC_L, y + 12.6, YC_CALC_L + titleW, y + 12.6, { stroke: isMajor ? '#0F2942' : '#334155', lw: isMajor ? 0.7 : 0.5 });

  if (remarkText) {
    const rLines = wrapText(remarkText, YC_REM_W, 6.4, 'F1').slice(0, 2);
    rLines.forEach((ln, k) => {
      page.text(ln, (YC_REM_X + YC_X1) / 2, y + 8.5 + k * 7.6, { size: 6.4, font: 'F1', color: '#475569', align: 'center' });
    });
  }
  return y + (isMajor ? 18 : 16);
}

function drawYcRemarkStatus(page, y, badgeType, urVal = null, clauseTxt = '') {
  const cx = (YC_REM_X + YC_X1) / 2;
  let ry = y;
  if (clauseTxt) {
    const cLines = wrapText(clauseTxt, YC_REM_W, 5.9, 'F1').slice(0, 4);
    cLines.forEach((ln) => {
      page.text(ln, cx, ry + 6.2, { size: 5.9, font: 'F1', color: '#475569', align: 'center' });
      ry += 7.0;
    });
  }
  if (Number.isFinite(urVal)) {
    const uCol = urVal > 1.0 ? '#991B1B' : (urVal > 0.85 ? '#92400E' : '#065F46');
    page.text(`UR = ${urVal.toFixed(3)}`, cx, ry + 7.2, { size: 6.8, font: 'F4', color: uCol, align: 'center' });
    ry += 9.5;
  }
  if (badgeType === 'pass' || badgeType === 'fail' || badgeType === 'warn') {
    const lbl = badgeType === 'fail' ? 'NOT O.K.' : (badgeType === 'warn' ? 'CHECK' : 'O.K.');
    const pal = badgeType === 'fail'
      ? { bg: '#FEE2E2', fg: '#991B1B', bd: '#FCA5A5' }
      : badgeType === 'warn'
      ? { bg: '#FEF9C3', fg: '#92400E', bd: '#FCD34D' }
      : { bg: '#ECFDF5', fg: '#065F46', bd: '#86EFAC' };
    const bw = 54;
    page.rect(cx - bw / 2, ry + 1, bw, 12.5, { fill: pal.bg, stroke: pal.bd, lw: 0.5 });
    page.text(lbl, cx, ry + 9.6, { size: 7.2, font: 'F2', color: pal.fg, align: 'center' });
  }
}

/**
 * Pure Native Vector PDF 1.4 Generator in YC Style (A4 Portrait Frame, KEWISK Header, Item | Calculation | Remark).
 */
export function buildCalcSheetPdf(spec) {
  const dateStr = spec.dateStr || new Date().toISOString().slice(0, 10);
  const monthYear = formatYcMonthYear(dateStr);
  const refSafe = cleanPdfText(spec.projectRef || 'Member-1') || 'Member-1';
  const refFile = sanitizePart(toWinAnsi(spec.projectRef || 'Member-1'), 'Ref');
  const isZh = spec.lang === 'zh' || hasCJK(spec.codeTitle || '') || hasCJK(spec.verdict?.title || '');
  const maxY = YC_Y1 - 12;

  const projectTitle = isZh
    ? `香港屋宇署 2013 混凝土守則 - ${cleanPdfText(spec.moduleLabel || '構件設計')}`
    : `HKBD CoP Concrete 2013 - ${cleanPdfText(spec.moduleLabel || 'RC Design')}`;
  const structureTitle = refSafe;

  const images = [];
  const diagrams = (spec.diagrams || []).filter(d => d && d.jpegBytes && d.jpegBytes.length > 100 && d.widthPx > 0 && d.heightPx > 0);
  diagrams.forEach((d, idx) => {
    images.push({ name: `Im${idx + 1}`, jpegBytes: d.jpegBytes, widthPx: d.widthPx, heightPx: d.heightPx });
  });

  const pages = [];
  let page = new PdfPageCanvas();
  pages.push(page);
  let y = YC_HDR_BOT + 8;

  const newPage = () => {
    page = new PdfPageCanvas();
    pages.push(page);
    y = YC_HDR_BOT + 8;
  };
  const ensureSpace = (neededH) => {
    if (y + neededH > maxY) newPage();
  };

  const v = spec.verdict || { pass: true, pillText: 'O.K.', title: spec.moduleLabel || 'Design Check', subtitle: '', kpis: [] };
  const pass = !!v.pass;

  // ==================== 1.0 DESIGN DATA, INPUT PARAMETERS & DIAGRAMS ====================
  y = drawYcSectionHeading(page, y, '1.0', isZh ? '設計資料、輸入參數及截面圖則' : 'DESIGN DATA, INPUT PARAMETERS & DIAGRAMS', 'HKBD CoP 2013', true);

  // Compact design summary line inside Calculation column
  const summaryTitle = truncateText(cleanPdfText(v.title || spec.moduleLabel || ''), YC_CALC_W - 8, 7.6, 'F2');
  const summarySub = truncateText(cleanPdfText(v.subtitle || ''), YC_CALC_W - 8, 6.8, 'F1');
  page.rect(YC_CALC_L, y, YC_CALC_W, 24, { fill: '#F9FAFB', stroke: '#CBD5E1', lw: 0.5 });
  page.text(summaryTitle, YC_CALC_L + 5, y + 9.5, { size: 7.6, font: 'F2', color: '#0F172A' });
  if (summarySub) page.text(summarySub, YC_CALC_L + 5, y + 19.2, { size: 6.8, font: 'F1', color: '#475569' });
  drawYcRemarkStatus(page, y + 3, pass ? 'pass' : 'fail', null, '');
  y += 29;

  // Light-blue (#EAF4FC) YC Style Editable Input Parameter Table (2 pairs = 4 columns)
  const inputs = (spec.inputs || []).filter(it => cleanPdfText(it.label) && cleanPdfText(it.value)).slice(0, 24);
  if (inputs.length > 0) {
    const pairRows = Math.ceil(inputs.length / 2);
    const tblH = 14 + pairRows * 13.5;
    ensureSpace(tblH + 6);
    const halfW = YC_CALC_W / 2;
    const lblW = halfW * 0.62;
    const valW = halfW - lblW;

    // Table Header (#E5E7EB)
    page.rect(YC_CALC_L, y, YC_CALC_W, 14, { fill: '#E5E7EB', stroke: '#64748B', lw: 0.5 });
    page.text(isZh ? '輸入參數 (Input Parameter)' : 'Design Input Parameter', YC_CALC_L + 4, y + 9.8, { size: 6.8, font: 'F2', color: '#0F172A' });
    page.text(isZh ? '數值' : 'Value', YC_CALC_L + halfW - 4, y + 9.8, { size: 6.8, font: 'F2', color: '#0F172A', align: 'right' });
    page.text(isZh ? '輸入參數 (Input Parameter)' : 'Design Input Parameter', YC_CALC_L + halfW + 4, y + 9.8, { size: 6.8, font: 'F2', color: '#0F172A' });
    page.text(isZh ? '數值' : 'Value', YC_CALC_R - 4, y + 9.8, { size: 6.8, font: 'F2', color: '#0F172A', align: 'right' });
    page.text(isZh ? '淺藍格 = 輸入' : 'Blue = Input', (YC_REM_X + YC_X1) / 2, y + 9.8, { size: 6.2, font: 'F1', color: '#475569', align: 'center' });
    y += 14;

    for (let r = 0; r < pairRows; r++) {
      const itL = inputs[r * 2];
      const itR = inputs[r * 2 + 1];
      const rh = 13.5;
      // Left pair
      page.rect(YC_CALC_L, y, lblW, rh, { fill: '#FFFFFF', stroke: '#CBD5E1', lw: 0.4 });
      page.rect(YC_CALC_L + lblW, y, valW, rh, { fill: '#EAF4FC', stroke: '#94A3B8', lw: 0.4 });
      if (itL) {
        page.text(truncateText(itL.label, lblW - 6, 6.6, 'F1'), YC_CALC_L + 4, y + 9.2, { size: 6.6, font: 'F1', color: '#1F2937' });
        page.text(truncateText(itL.value, valW - 6, 6.7, 'F2'), YC_CALC_L + halfW - 4, y + 9.2, { size: 6.7, font: 'F2', color: '#0F2942', align: 'right' });
      }
      // Right pair
      page.rect(YC_CALC_L + halfW, y, lblW, rh, { fill: '#FFFFFF', stroke: '#CBD5E1', lw: 0.4 });
      page.rect(YC_CALC_L + halfW + lblW, y, valW, rh, { fill: itR ? '#EAF4FC' : '#FFFFFF', stroke: '#94A3B8', lw: 0.4 });
      if (itR) {
        page.text(truncateText(itR.label, lblW - 6, 6.6, 'F1'), YC_CALC_L + halfW + 4, y + 9.2, { size: 6.6, font: 'F1', color: '#1F2937' });
        page.text(truncateText(itR.value, valW - 6, 6.7, 'F2'), YC_CALC_R - 4, y + 9.2, { size: 6.7, font: 'F2', color: '#0F2942', align: 'right' });
      }
      y += rh;
    }
    y += 7;
  }

  // Embedded CAD / N-M Diagrams strictly inside Calculation column
  if (diagrams.length > 0) {
    if (diagrams.length === 1) {
      const d = diagrams[0];
      const maxImgW = YC_CALC_W - 12;
      const maxImgH = 165;
      const sc = Math.min(maxImgW / d.widthPx, maxImgH / d.heightPx);
      const dw = d.widthPx * sc, dh = d.heightPx * sc;
      const boxH = dh + 18;
      ensureSpace(boxH + 6);
      page.rect(YC_CALC_L, y, YC_CALC_W, boxH, { fill: '#FFFFFF', stroke: '#94A3B8', lw: 0.5 });
      page.drawImage(images[0].name, YC_CALC_L + (YC_CALC_W - dw) / 2, y + 3, dw, dh);
      page.rect(YC_CALC_L, y + dh + 4, YC_CALC_W, 14, { fill: '#F3F4F6', stroke: '#CBD5E1', lw: 0.4 });
      page.text(truncateText(`Figure 1: ${d.title || 'Section Detail'}${d.caption ? ` (${d.caption})` : ''}`, YC_CALC_W - 10, 6.8, 'F2'), YC_CALC_L + YC_CALC_W / 2, y + dh + 13.5, { size: 6.8, font: 'F2', color: '#0F172A', align: 'center' });
      y += boxH + 7;
    } else {
      for (let idx = 0; idx < diagrams.length; idx += 2) {
        const d1 = diagrams[idx], d2 = diagrams[idx + 1] || null;
        const gap = 6;
        const slotW = d2 ? (YC_CALC_W - gap) / 2 : YC_CALC_W;
        const maxH = 148;
        const s1 = Math.min((slotW - 8) / d1.widthPx, maxH / d1.heightPx);
        const w1 = d1.widthPx * s1, h1 = d1.heightPx * s1;
        let w2 = 0, h2 = 0;
        if (d2) {
          const s2 = Math.min((slotW - 8) / d2.widthPx, maxH / d2.heightPx);
          w2 = d2.widthPx * s2; h2 = d2.heightPx * s2;
        }
        const imgH = Math.max(h1, h2);
        const boxH = imgH + 18;
        ensureSpace(boxH + 6);

        page.rect(YC_CALC_L, y, slotW, boxH, { fill: '#FFFFFF', stroke: '#94A3B8', lw: 0.5 });
        page.drawImage(images[idx].name, YC_CALC_L + (slotW - w1) / 2, y + 3 + (imgH - h1) / 2, w1, h1);
        page.rect(YC_CALC_L, y + imgH + 4, slotW, 14, { fill: '#F3F4F6', stroke: '#CBD5E1', lw: 0.4 });
        page.text(truncateText(`Fig. ${idx + 1}: ${d1.title || 'Diagram'}`, slotW - 8, 6.5, 'F2'), YC_CALC_L + slotW / 2, y + imgH + 13.2, { size: 6.5, font: 'F2', color: '#0F172A', align: 'center' });

        if (d2) {
          const x2 = YC_CALC_L + slotW + gap;
          page.rect(x2, y, slotW, boxH, { fill: '#FFFFFF', stroke: '#94A3B8', lw: 0.5 });
          page.drawImage(images[idx + 1].name, x2 + (slotW - w2) / 2, y + 3 + (imgH - h2) / 2, w2, h2);
          page.rect(x2, y + imgH + 4, slotW, 14, { fill: '#F3F4F6', stroke: '#CBD5E1', lw: 0.4 });
          page.text(truncateText(`Fig. ${idx + 2}: ${d2.title || 'Diagram'}`, slotW - 8, 6.5, 'F2'), x2 + slotW / 2, y + imgH + 13.2, { size: 6.5, font: 'F2', color: '#0F172A', align: 'center' });
        }
        y += boxH + 7;
      }
    }
  }

  // ==================== 2.0 STEP-BY-STEP STRUCTURAL DESIGN CALCULATIONS ====================
  const cards = spec.cards || [];
  if (cards.length > 0) {
    ensureSpace(40);
    y = drawYcSectionHeading(page, y, '2.0', isZh ? '結構設計詳細驗算步驟' : 'STEP-BY-STEP STRUCTURAL CALCULATIONS', 'CoP 2013', true);

    cards.forEach((card, cIdx) => {
      const subItem = `2.${cIdx + 1}`;
      const rows = card.rows || [];
      const fSteps = card.formulaSteps || [];

      // Measure header + first chunk so heading never orphans at page bottom
      ensureSpace(46);
      const secStartY = y;
      const cleanCardTitle = cleanPdfText(card.title || `Check ${cIdx + 1}`).replace(/^\d+\.\s*/, '');
      y = drawYcSectionHeading(page, y, subItem, cleanCardTitle, '', false);

      // Draw clause + UR + O.K./NOT O.K. in Remark column aligned with section start
      drawYcRemarkStatus(page, secStartY + 2, card.badgeType, card.ur, card.clause);

      // Summary rows inside Calculation column
      for (let rIdx = 0; rIdx < rows.length; rIdx++) {
        const row = rows[rIdx];
        const lbl = cleanPdfText(row[0] || '');
        const val = cleanPdfText(row[1] || '');
        const valW = Math.min(YC_CALC_W * 0.52, measureText(val, 6.9, 'F4') + 8);
        const lblLines = wrapText(lbl, Math.max(80, YC_CALC_W - 10 - valW), 6.9, 'F1');
        const valLines = wrapText(val, Math.max(70, YC_CALC_W * 0.52), 6.9, 'F4');
        const rh = Math.max(lblLines.length, valLines.length) * 9.0 + 3.2;
        ensureSpace(rh);
        if (rIdx > 0) page.line(YC_CALC_L, y - 1.2, YC_CALC_R, y - 1.2, { stroke: '#E5E7EB', lw: 0.4 });
        lblLines.forEach((ln, k) => page.text(ln, YC_CALC_L + 2, y + 6.8 + k * 9.0, { size: 6.9, font: 'F1', color: '#1F2937' }));
        valLines.forEach((ln, k) => page.text(ln, YC_CALC_R - 2, y + 6.8 + k * 9.0, { size: 6.9, font: 'F4', color: '#0F172A', align: 'right' }));
        y += rh;
      }

      // Extracted step-by-step symbolic formulas & numeric substitutions
      for (const fs of fSteps) {
        const lLines = wrapText(fs.label || '', YC_CALC_W - 12, 6.4, 'F2');
        const eLines = wrapText(fs.eq || '', YC_CALC_W - 12, 6.4, 'F3');
        const sLines = wrapText(fs.sub || '', YC_CALC_W - 12, 6.4, 'F3');
        const fh = (lLines.length + eLines.length + sLines.length) * 8.2 + 6;
        ensureSpace(fh + 3);
        page.rect(YC_CALC_L + 2, y, YC_CALC_W - 4, fh, { fill: '#F9FAFB', stroke: '#E2E8F0', lw: 0.4 });
        page.rect(YC_CALC_L + 2, y, 2.0, fh, { fill: '#0F2942' });
        let fy = y + 7.5;
        lLines.forEach((ln) => { page.text(ln, YC_CALC_L + 7, fy, { size: 6.4, font: 'F2', color: '#0F172A' }); fy += 8.2; });
        eLines.forEach((ln) => { page.text(ln, YC_CALC_L + 7, fy, { size: 6.4, font: 'F3', color: '#0F2942' }); fy += 8.2; });
        sLines.forEach((ln) => { page.text(ln, YC_CALC_L + 7, fy, { size: 6.4, font: 'F3', color: '#334155' }); fy += 8.2; });
        y += fh + 3;
      }

      if (card.note) {
        const nLines = wrapText(card.note, YC_CALC_W - 14, 6.5, 'F1');
        const nh = nLines.length * 8.4 + 5;
        ensureSpace(nh + 3);
        const isBad = card.badgeType === 'fail' || card.badgeType === 'warn';
        page.rect(YC_CALC_L + 2, y, YC_CALC_W - 4, nh, { fill: isBad ? '#FEF9C3' : '#F3F4F6', stroke: '#CBD5E1', lw: 0.4 });
        nLines.forEach((ln, k) => page.text(ln, YC_CALC_L + 6, y + 7.6 + k * 8.4, { size: 6.5, font: 'F1', color: isBad ? '#92400E' : '#334155' }));
        y += nh + 3;
      }

      y += 6;
    });
  }

  // ==================== 3.0 CONCLUSION & ENGINEER SIGN-OFF ====================
  ensureSpace(64);
  y = drawYcSectionHeading(page, y, '3.0', isZh ? '設計總結與簽署' : 'CONCLUSION & SIGN-OFF', '', true);
  const concTxt = pass
    ? (isZh
        ? `構件 ${refSafe} 全部結構驗算均滿足香港屋宇署 2013 混凝土作業守則 (HKBD CoP Concrete 2013) 要求。`
        : `All structural design checks for ${refSafe} comply with HKBD Code of Practice for Structural Use of Concrete 2013.`)
    : (isZh
        ? `構件 ${refSafe} 有項目未能滿足香港屋宇署 2013 混凝土作業守則要求，請調整截面或配筋。`
        : `One or more design checks for ${refSafe} exceed HKBD CoP Concrete 2013 limits. Revise section or reinforcement.`);
  const concLines = wrapText(concTxt, YC_CALC_W - 12, 7.2, 'F2');
  const concH = concLines.length * 9.5 + 8;
  page.rect(YC_CALC_L, y, YC_CALC_W, concH, { fill: pass ? '#ECFDF5' : '#FEE2E2', stroke: pass ? '#86EFAC' : '#FCA5A5', lw: 0.6 });
  concLines.forEach((ln, k) => page.text(ln, YC_CALC_L + 6, y + 10.5 + k * 9.5, { size: 7.2, font: 'F2', color: pass ? '#065F46' : '#991B1B' }));
  drawYcRemarkStatus(page, y + 2, pass ? 'pass' : 'fail', null, '');
  y += concH + 8;

  // Compact Sign-off Grid inside Calculation column
  const signH = 24;
  page.rect(YC_CALC_L, y, YC_CALC_W, signH, { fill: '#F9FAFB', stroke: '#94A3B8', lw: 0.5 });
  const tW = YC_CALC_W / 3;
  page.line(YC_CALC_L + tW, y, YC_CALC_L + tW, y + signH, { stroke: '#94A3B8', lw: 0.5 });
  page.line(YC_CALC_L + 2 * tW, y, YC_CALC_L + 2 * tW, y + signH, { stroke: '#94A3B8', lw: 0.5 });
  page.text(isZh ? '計算人員 (Prepared By):' : 'Prepared By:', YC_CALC_L + 5, y + 9.5, { size: 6.6, font: 'F2', color: '#475569' });
  page.text(isZh ? '校核人員 (Checked By):' : 'Checked By:', YC_CALC_L + tW + 5, y + 9.5, { size: 6.6, font: 'F2', color: '#475569' });
  page.text(isZh ? `日期 (Date): ${dateStr}` : `Date: ${dateStr}`, YC_CALC_L + 2 * tW + 5, y + 9.5, { size: 6.6, font: 'F2', color: '#475569' });

  // Draw the YC Style Title Block, Outer Medium Black Frame & Continuous Dividers on EVERY Page
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    drawYcPageFrame(p, {
      projectTitle,
      structureTitle,
      monthYear,
      pageNum: idx + 1,
      totalPages,
      isZh
    });
  });

  const bytes = assemblePdfBytes(pages, images);
  const filename = `${sanitizePart(spec.filePrefix || 'CalcSheet')}_${sanitizePart(spec.moduleKey || 'Mod')}_${refFile}_${dateStr}.pdf`;
  return { bytes, filename, pageCount: totalPages };
}

// ==================== BROWSER SVG -> HIGH-DPI JPEG / PNG RASTERIZER (SAFE & FAST) ====================
function rasterizeSvgToImage(svgEl, format = 'jpeg', maxWidthPx = 1050, timeoutMs = 450) {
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
          const mime = format === 'png' ? 'image/png' : 'image/jpeg';
          const imgUrl = format === 'png' ? canvas.toDataURL(mime) : canvas.toDataURL(mime, 0.90);
          const b64 = imgUrl.split(',')[1];
          if (!b64) { finish(null); return; }
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          if (format === 'png') finish({ pngBytes: bytes, widthPx: outW, heightPx: outH });
          else finish({ jpegBytes: bytes, widthPx: outW, heightPx: outH });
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

function rasterizeSvgToJpeg(svgEl, maxWidthPx = 1050, timeoutMs = 350) {
  return rasterizeSvgToImage(svgEl, 'jpeg', maxWidthPx, timeoutMs);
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
    items.push({ key: el.dataset.k || el.dataset.key || '', label: labelTxt, value: valTxt, rawValue: el.type === 'checkbox' ? el.checked : el.value });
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

export async function extractSpecFromDom(cfg) {
  const doc = cfg.rootDoc || document;
  const bannerWrap = doc.getElementById('statusBannerWrap');
  const overviewEl = doc.getElementById('overviewGrid');
  const checksEl = doc.getElementById('checksGrid');
  const sidebarEl = doc.getElementById('sidebarPanel');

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
        const img = cfg.imageFormat === 'png'
          ? await rasterizeSvgToImage(svgEl, 'png', 1100, 450)
          : await rasterizeSvgToJpeg(svgEl);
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
      const formulaSteps = Array.from(el.querySelectorAll('.formula-step')).map(fs => ({
        label: cleanPdfText(fs.querySelector('.formula-label')?.textContent || ''),
        eq: cleanPdfText(fs.querySelector('.formula-eq')?.textContent || ''),
        sub: cleanPdfText(fs.querySelector('.formula-sub')?.textContent || '')
      })).filter(fs => fs.label || fs.eq || fs.sub);

      checkCards.push({
        title: rawTitle || 'Verification Step',
        clause,
        badge,
        badgeType: bType,
        ur: Number.isFinite(ur) ? ur : null,
        headers,
        rows,
        formulaSteps,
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
