// Zero-Dependency Native Excel (.xlsx / OOXML) Full-Formula Step-by-Step Calc Sheet Exporter
// HKBD Code of Practice for Structural Use of Concrete 2013 — ALL 7 RC Modules
// Design Principle: ONLY Blue-Shaded Input cells hold constants; EVERY calculated cell uses a live Excel formula.

import { TABLE_6_6_CASES } from './slabEngine.js';

// ==================== UTF-8 & CRC32 & MINIMAL ZIP (STORE) ====================
function utf8Encode(str) {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let cp = str.charCodeAt(i);
    if (cp >= 0xD800 && cp <= 0xDBFF && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xDC00 && next <= 0xDFFF) {
        cp = ((cp - 0xD800) << 10) + (next - 0xDC00) + 0x10000;
        i++;
      }
    }
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xC0 | (cp >> 6), 0x80 | (cp & 0x3F));
    else if (cp < 0x10000) out.push(0xE0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
    else out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3F), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
  }
  return new Uint8Array(out);
}

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function buildZipStore(entries) {
  const now = new Date();
  const dosTime = ((now.getHours() & 0x1F) << 11) | ((now.getMinutes() & 0x3F) << 5) | ((now.getSeconds() >> 1) & 0x1F);
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7F) << 9) | (((now.getMonth() + 1) & 0x0F) << 5) | (now.getDate() & 0x1F);
  const localParts = [], centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = utf8Encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);
    const size = data.length;

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034B50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);
    localParts.push(lh, data);

    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014B50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);
    centralParts.push(ch);

    offset += lh.length + data.length;
  }

  let cdSize = 0;
  for (const p of centralParts) cdSize += p.length;
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054B50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const result = new Uint8Array(offset + cdSize + eocd.length);
  let pos = 0;
  for (const p of localParts) { result.set(p, pos); pos += p.length; }
  for (const p of centralParts) { result.set(p, pos); pos += p.length; }
  result.set(eocd, pos);
  return result;
}

// ==================== XML & SPREADSHEETML HELPERS ====================
function xmlEsc(val) {
  return String(val ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function colLetter(n1) {
  let n = n1, s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

// ==================== YC STYLE FORMULA COLUMN REMAPPING (LOGICAL A..G -> YC B2:M FRAME) ====================
// Logical 7-col layout (A=Param, B=Sym, C=Formula, D=Val, E=Unit, F=Aux, G=Status)
// maps onto YC Style 13-col A4 frame (A=gutter, B=Item, C=indent, D:E=Param, F=Sym, G:I=Formula, J=Val, K=Unit, L=Aux, M=Remark):
const YC_COL_MAP = { A: 'D', B: 'F', C: 'G', D: 'J', E: 'K', F: 'L', G: 'M' };

function remapSingleSheet1Ref(refStr) {
  return String(refStr || '').replace(/^([A-G])(\d+)$/, (_, col, row) => `${YC_COL_MAP[col]}${row}`);
}

// Parser-safe remapping of Sheet 1 formulas: preserves quoted strings ("...") & cross-sheet refs ('Sheet2'!B7:B31)
function remapSheet1Formula(expr) {
  if (typeof expr !== 'string' || !expr) return expr;
  let out = '';
  let i = 0;
  const n = expr.length;
  while (i < n) {
    const ch = expr[i];
    if (ch === '"') {
      // Double-quoted string literal
      let j = i + 1;
      while (j < n) {
        if (expr[j] === '"' && expr[j + 1] === '"') { j += 2; continue; }
        if (expr[j] === '"') { j++; break; }
        j++;
      }
      out += expr.slice(i, j);
      i = j;
    } else if (ch === "'") {
      // Quoted external/other sheet reference: 'Sheet Name'!A1:B2
      let j = i + 1;
      while (j < n) {
        if (expr[j] === "'" && expr[j + 1] === "'") { j += 2; continue; }
        if (expr[j] === "'") { j++; break; }
        j++;
      }
      if (expr[j] === '!') {
        j++;
        while (j < n && /[A-Za-z0-9:$]/.test(expr[j])) j++;
      }
      out += expr.slice(i, j);
      i = j;
    } else {
      // Unquoted chunk up to next quote
      let j = i;
      while (j < n && expr[j] !== '"' && expr[j] !== "'") j++;
      const chunk = expr.slice(i, j).replace(/(?<![A-Za-z0-9_!$])([A-G])(\d+)(?![A-Za-z0-9_(])/g, (_, c, r) => `${YC_COL_MAP[c]}${r}`);
      out += chunk;
      i = j;
    }
  }
  return out;
}

// Remap references targeting Sheet 1 inside Sheet 2 formulas: '<Sheet1>'!D15 -> '<Sheet1>'!J15
function remapSheet2ToSheet1(expr, sh1Prefix) {
  if (typeof expr !== 'string' || !expr) return expr;
  const esc = sh1Prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${esc}!)([A-G])(\\d+)(?![A-Za-z0-9_])`, 'g');
  return expr.replace(re, (_, pre, col, row) => `${pre}${YC_COL_MAP[col]}${row}`);
}

// ==================== YC STYLE OPENXML STYLES REGISTRY (ARIAL, #EAF4FC INPUTS, MEDIUM BLACK FRAME) ====================
function buildStylesRegistry() {
  // Border specs: { l, r, t, b } where each edge is '' | 'thin_gray' | 'thin_blk' | 'med_blk' | 'dbl_blk'
  const edgeXml = (tag, kind) => {
    if (!kind) return `<${tag}/>`;
    if (kind === 'thin_gray') return `<${tag} style="thin"><color rgb="FFCBD5E1"/></${tag}>`;
    if (kind === 'thin_light') return `<${tag} style="thin"><color rgb="FFE2E8F0"/></${tag}>`;
    if (kind === 'thin_mid') return `<${tag} style="thin"><color rgb="FF94A3B8"/></${tag}>`;
    if (kind === 'thin_grn') return `<${tag} style="thin"><color rgb="FF86EFAC"/></${tag}>`;
    if (kind === 'thin_red') return `<${tag} style="thin"><color rgb="FFFCA5A5"/></${tag}>`;
    if (kind === 'thin_amb') return `<${tag} style="thin"><color rgb="FFFCD34D"/></${tag}>`;
    if (kind === 'thin_blk') return `<${tag} style="thin"><color rgb="FF000000"/></${tag}>`;
    if (kind === 'med_blk') return `<${tag} style="medium"><color rgb="FF000000"/></${tag}>`;
    if (kind === 'thick_navy') return `<${tag} style="thick"><color rgb="FF0F2942"/></${tag}>`;
    if (kind === 'dbl_blk') return `<${tag} style="double"><color rgb="FF000000"/></${tag}>`;
    return `<${tag}/>`;
  };

  const borders = [];
  const borderMap = new Map();
  const getBorderId = (l = '', r = '', t = '', b = '') => {
    const key = `${l}|${r}|${t}|${b}`;
    if (borderMap.has(key)) return borderMap.get(key);
    const id = borders.length;
    borders.push({ l, r, t, b, xml: `<border>${edgeXml('left', l)}${edgeXml('right', r)}${edgeXml('top', t)}${edgeXml('bottom', b)}<diagonal/></border>` });
    borderMap.set(key, id);
    return id;
  };

  // Base borders (0..4)
  const B_NONE = getBorderId();
  const B_GRID = getBorderId('thin_gray', 'thin_gray', 'thin_gray', 'thin_gray');
  const B_HDR = getBorderId('thin_mid', 'thin_mid', 'thin_blk', 'thin_blk');
  const B_TOTAL = getBorderId('thin_mid', 'thin_mid', 'med_blk', 'dbl_blk');
  const B_INP = getBorderId('thin_mid', 'thin_mid', 'thin_mid', 'thin_mid');
  const B_ROW = getBorderId('', '', '', 'thin_gray');
  const B_KV = getBorderId('', '', '', 'thin_light');
  const B_BOX_GRAY = getBorderId('thin_mid', 'thin_mid', 'thin_mid', 'thin_mid');
  const B_BOX_LT = getBorderId('thin_gray', 'thin_gray', 'thin_gray', 'thin_gray');
  const B_FBOX_TOP = getBorderId('thick_navy', 'thin_light', 'thin_light', '');
  const B_FBOX_MID = getBorderId('thick_navy', 'thin_light', '', '');
  const B_FBOX_BOT = getBorderId('thick_navy', 'thin_light', '', 'thin_light');
  const B_FBOX_ONE = getBorderId('thick_navy', 'thin_light', 'thin_light', 'thin_light');
  const B_OK_BOX = getBorderId('thin_grn', 'thin_grn', 'thin_grn', 'thin_grn');
  const B_FAIL_BOX = getBorderId('thin_red', 'thin_red', 'thin_red', 'thin_red');
  const B_WARN_BOX = getBorderId('thin_amb', 'thin_amb', 'thin_amb', 'thin_amb');
  const B_SUM_TOP = getBorderId('thin_gray', 'thin_gray', 'thin_gray', '');
  const B_SUM_BOT = getBorderId('thin_gray', 'thin_gray', '', 'thin_gray');

  const xfs = [];
  const xfMeta = [];
  const xfKeyMap = new Map();
  const addXfSpec = ({ numFmtId = 0, fontId = 0, fillId = 0, borderId = 0, hAlign = 'left', vAlign = 'center', wrap = false, indent = 0 }) => {
    const key = `${numFmtId}|${fontId}|${fillId}|${borderId}|${hAlign}|${vAlign}|${wrap ? 1 : 0}|${indent}`;
    if (xfKeyMap.has(key)) return xfKeyMap.get(key);
    const id = xfs.length;
    const alignAttrs = [`horizontal="${hAlign}"`, `vertical="${vAlign}"`];
    if (wrap) alignAttrs.push('wrapText="1"');
    if (indent) alignAttrs.push(`indent="${indent}"`);
    const xml = `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0"` +
      `${numFmtId ? ' applyNumberFormat="1"' : ''} applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">` +
      `<alignment ${alignAttrs.join(' ')}/></xf>`;
    xfs.push(xml);
    xfMeta.push({ numFmtId, fontId, fillId, borderId, hAlign, vAlign, wrap, indent });
    xfKeyMap.set(key, id);
    return id;
  };

  // Compose a border-overridden variant of an existing style (used by FinalizeSheetFrame for YC outer frame & dividers)
  const withBorders = (baseId, overrides) => {
    const m = xfMeta[baseId] || xfMeta[0];
    const b = borders[m.borderId] || borders[0];
    const nb = getBorderId(
      overrides.l !== undefined ? overrides.l : b.l,
      overrides.r !== undefined ? overrides.r : b.r,
      overrides.t !== undefined ? overrides.t : b.t,
      overrides.b !== undefined ? overrides.b : b.b
    );
    return addXfSpec({ ...m, borderId: nb });
  };

  // Font IDs (Arial YC Style Palette):
  // 0: Arial 9 #0F172A (body)
  // 1: Arial 9 Bold #0F172A (bold body / values)
  // 2: Arial 10 Bold #0F2942 (firm logo / title)
  // 3: Arial 10 Bold Underline #0F2942 (section title 1.0, 2.0)
  // 4: Arial 9 Bold Underline #0F172A (sub-section title 2.1, 2.2)
  // 5: Arial 9 Bold #0F2942 (editable blue inputs)
  // 6: Arial 8.5 Bold #065F46 (O.K. / pass green)
  // 7: Arial 8.5 Bold #991B1B (NOT O.K. / fail red)
  // 8: Arial 8.5 Bold #92400E (warn amber)
  // 9: Arial 8.5 Bold #0F2942 (info / header accent)
  // 10: Arial 8 Italic #475569 (legend / note)
  // 11: Arial 9.5 Bold #0F172A (Row 4 Item | Calculation | Remark)
  // 12: Arial 8.5 #1F2937 (formula expressions / remarks)
  // 13: Arial 9 Bold #000000 (Item numbers in Col B)

  // Fill IDs (YC Style Palette):
  // 0: none, 1: gray125
  // 2: #E5E7EB (table & Row 4 header gray)
  // 3: #F3F4F6 (highlight / sub-header bar)
  // 4: #F9FAFB (note / sign-off box)
  // 5: #EAF4FC (light-blue editable input!)
  // 6: #F8FAFC (subtle label)
  // 7: #ECFDF5 (O.K. soft green)
  // 8: #FEE2E2 (NOT O.K. soft red)
  // 9: #FEF9C3 (warn soft yellow)

  const S = {
    DEFAULT: addXfSpec({ fontId: 0, fillId: 0, borderId: B_NONE }),
    YC_LOGO: addXfSpec({ fontId: 2, fillId: 0, borderId: B_NONE, hAlign: 'center', vAlign: 'center', wrap: true }),
    YC_META_LBL: addXfSpec({ fontId: 1, fillId: 4, borderId: B_NONE, hAlign: 'left', vAlign: 'center', indent: 1 }),
    YC_META_VAL: addXfSpec({ fontId: 1, fillId: 0, borderId: B_NONE, hAlign: 'left', vAlign: 'center', wrap: true, indent: 1 }),
    YC_META_INP: addXfSpec({ fontId: 5, fillId: 5, borderId: B_NONE, hAlign: 'left', vAlign: 'center', wrap: true, indent: 1 }),
    YC_DATE: addXfSpec({ numFmtId: 170, fontId: 0, fillId: 0, borderId: B_NONE, hAlign: 'center', vAlign: 'center' }),
    YC_PAGE: addXfSpec({ numFmtId: 171, fontId: 0, fillId: 0, borderId: B_NONE, hAlign: 'center', vAlign: 'center' }),
    YC_COL_HDR: addXfSpec({ fontId: 11, fillId: 2, borderId: B_NONE, hAlign: 'center', vAlign: 'center' }),
    YC_ITEM: addXfSpec({ fontId: 13, fillId: 0, borderId: B_NONE, hAlign: 'center', vAlign: 'center' }),
    YC_ITEM_SUB: addXfSpec({ fontId: 1, fillId: 3, borderId: B_ROW, hAlign: 'center', vAlign: 'center' }),
    YC_SEC_TITLE: addXfSpec({ fontId: 3, fillId: 0, borderId: B_NONE, hAlign: 'left', vAlign: 'center' }),
    YC_SUB_TITLE: addXfSpec({ fontId: 4, fillId: 3, borderId: B_ROW, hAlign: 'left', vAlign: 'center' }),
    YC_BLANK: addXfSpec({ fontId: 0, fillId: 0, borderId: B_NONE }),

    // Compatible style aliases used by all 9 module builders
    TITLE: addXfSpec({ fontId: 3, fillId: 3, borderId: B_HDR, hAlign: 'left', vAlign: 'center' }),
    SUBTITLE: addXfSpec({ fontId: 10, fillId: 4, borderId: B_NONE, hAlign: 'left', vAlign: 'center' }),
    SEC_HDR: addXfSpec({ fontId: 3, fillId: 0, borderId: B_NONE, hAlign: 'left', vAlign: 'center' }),
    CHK_HDR: addXfSpec({ fontId: 4, fillId: 3, borderId: B_ROW, hAlign: 'left', vAlign: 'center' }),
    TBL_HDR: addXfSpec({ fontId: 1, fillId: 2, borderId: B_HDR, hAlign: 'left', vAlign: 'center', wrap: true }),
    TBL_HDR_R: addXfSpec({ fontId: 1, fillId: 2, borderId: B_HDR, hAlign: 'right', vAlign: 'center', wrap: true }),
    TBL_HDR_C: addXfSpec({ fontId: 1, fillId: 2, borderId: B_HDR, hAlign: 'center', vAlign: 'center', wrap: true }),
    LABEL: addXfSpec({ fontId: 1, fillId: 4, borderId: B_GRID, hAlign: 'left', vAlign: 'center', wrap: true }),
    TEXT: addXfSpec({ fontId: 0, fillId: 0, borderId: B_ROW, hAlign: 'left', vAlign: 'center', wrap: true }),
    TEXT_C: addXfSpec({ fontId: 12, fillId: 0, borderId: B_ROW, hAlign: 'center', vAlign: 'center', wrap: true }),
    TEXT_L_UNIT: addXfSpec({ fontId: 12, fillId: 0, borderId: B_ROW, hAlign: 'left', vAlign: 'center' }),
    TEXT_BOLD: addXfSpec({ fontId: 1, fillId: 0, borderId: B_ROW, hAlign: 'left', vAlign: 'center', wrap: true }),
    SYM: addXfSpec({ fontId: 1, fillId: 6, borderId: B_ROW, hAlign: 'center', vAlign: 'center' }),
    FORMULA_DESC: addXfSpec({ fontId: 12, fillId: 0, borderId: B_ROW, hAlign: 'right', vAlign: 'center', wrap: true }),
    NOTE: addXfSpec({ fontId: 10, fillId: 4, borderId: B_GRID, hAlign: 'left', vAlign: 'center', wrap: true }),

    INP_TXT: addXfSpec({ fontId: 5, fillId: 5, borderId: B_INP, hAlign: 'center', vAlign: 'center' }),
    INP_TXT_L: addXfSpec({ fontId: 5, fillId: 5, borderId: B_INP, hAlign: 'left', vAlign: 'center' }),
    INP_0: addXfSpec({ numFmtId: 167, fontId: 5, fillId: 5, borderId: B_INP, hAlign: 'right', vAlign: 'center' }),
    INP_1: addXfSpec({ numFmtId: 166, fontId: 5, fillId: 5, borderId: B_INP, hAlign: 'right', vAlign: 'center' }),
    INP_2: addXfSpec({ numFmtId: 168, fontId: 5, fillId: 5, borderId: B_INP, hAlign: 'right', vAlign: 'center' }),
    INP_3: addXfSpec({ numFmtId: 164, fontId: 5, fillId: 5, borderId: B_INP, hAlign: 'right', vAlign: 'center' }),
    INP_4: addXfSpec({ numFmtId: 169, fontId: 5, fillId: 5, borderId: B_INP, hAlign: 'right', vAlign: 'center' }),

    NUM0: addXfSpec({ numFmtId: 167, fontId: 0, fillId: 0, borderId: B_ROW, hAlign: 'right', vAlign: 'center' }),
    NUM1: addXfSpec({ numFmtId: 166, fontId: 0, fillId: 0, borderId: B_ROW, hAlign: 'right', vAlign: 'center' }),
    NUM2: addXfSpec({ numFmtId: 168, fontId: 0, fillId: 0, borderId: B_ROW, hAlign: 'right', vAlign: 'center' }),
    NUM3: addXfSpec({ numFmtId: 164, fontId: 0, fillId: 0, borderId: B_ROW, hAlign: 'right', vAlign: 'center' }),
    NUM4: addXfSpec({ numFmtId: 169, fontId: 0, fillId: 0, borderId: B_ROW, hAlign: 'right', vAlign: 'center' }),
    NUM0_BOLD: addXfSpec({ numFmtId: 167, fontId: 1, fillId: 0, borderId: B_ROW, hAlign: 'right', vAlign: 'center' }),
    NUM1_BOLD: addXfSpec({ numFmtId: 166, fontId: 1, fillId: 0, borderId: B_ROW, hAlign: 'right', vAlign: 'center' }),
    NUM2_BOLD: addXfSpec({ numFmtId: 168, fontId: 1, fillId: 0, borderId: B_ROW, hAlign: 'right', vAlign: 'center' }),
    NUM3_BOLD: addXfSpec({ numFmtId: 164, fontId: 1, fillId: 0, borderId: B_ROW, hAlign: 'right', vAlign: 'center' }),

    UR_PASS: addXfSpec({ numFmtId: 164, fontId: 6, fillId: 7, borderId: B_ROW, hAlign: 'right', vAlign: 'center' }),
    UR_WARN: addXfSpec({ numFmtId: 164, fontId: 8, fillId: 9, borderId: B_ROW, hAlign: 'right', vAlign: 'center' }),
    UR_FAIL: addXfSpec({ numFmtId: 164, fontId: 7, fillId: 8, borderId: B_ROW, hAlign: 'right', vAlign: 'center' }),
    PCT_PASS: addXfSpec({ numFmtId: 165, fontId: 6, fillId: 7, borderId: B_ROW, hAlign: 'right', vAlign: 'center' }),
    PCT_WARN: addXfSpec({ numFmtId: 165, fontId: 8, fillId: 9, borderId: B_ROW, hAlign: 'right', vAlign: 'center' }),
    PCT_FAIL: addXfSpec({ numFmtId: 165, fontId: 7, fillId: 8, borderId: B_ROW, hAlign: 'right', vAlign: 'center' }),

    BADGE_PASS: addXfSpec({ fontId: 6, fillId: 7, borderId: B_ROW, hAlign: 'center', vAlign: 'center' }),
    BADGE_FAIL: addXfSpec({ fontId: 7, fillId: 8, borderId: B_ROW, hAlign: 'center', vAlign: 'center' }),
    BADGE_WARN: addXfSpec({ fontId: 8, fillId: 9, borderId: B_ROW, hAlign: 'center', vAlign: 'center' }),
    BADGE_INFO: addXfSpec({ fontId: 9, fillId: 3, borderId: B_ROW, hAlign: 'center', vAlign: 'center' }),
    BANNER_PASS: addXfSpec({ fontId: 6, fillId: 7, borderId: B_TOTAL, hAlign: 'center', vAlign: 'center' }),
    BANNER_FAIL: addXfSpec({ fontId: 7, fillId: 8, borderId: B_TOTAL, hAlign: 'center', vAlign: 'center' }),

    TOTAL_LBL: addXfSpec({ fontId: 1, fillId: 2, borderId: B_TOTAL, hAlign: 'left', vAlign: 'center', wrap: true }),
    TOTAL_C: addXfSpec({ fontId: 1, fillId: 2, borderId: B_TOTAL, hAlign: 'center', vAlign: 'center' }),
    TOTAL_UR_PASS: addXfSpec({ numFmtId: 164, fontId: 6, fillId: 7, borderId: B_TOTAL, hAlign: 'right', vAlign: 'center' }),
    TOTAL_UR_FAIL: addXfSpec({ numFmtId: 164, fontId: 7, fillId: 8, borderId: B_TOTAL, hAlign: 'right', vAlign: 'center' }),
    TOTAL_PCT_PASS: addXfSpec({ numFmtId: 165, fontId: 6, fillId: 7, borderId: B_TOTAL, hAlign: 'right', vAlign: 'center' }),
    TOTAL_PCT_FAIL: addXfSpec({ numFmtId: 165, fontId: 7, fillId: 8, borderId: B_TOTAL, hAlign: 'right', vAlign: 'center' }),

    // PDF-Mirror Formal Sheet 1 Styles (exact match to exportPdf.js)
    YC_PAGE_STR: addXfSpec({ fontId: 0, fillId: 0, borderId: B_NONE, hAlign: 'center', vAlign: 'center' }),
    PDF_SUM_TOP: addXfSpec({ fontId: 1, fillId: 4, borderId: B_SUM_TOP, hAlign: 'left', vAlign: 'center', wrap: true, indent: 1 }),
    PDF_SUM_BOT: addXfSpec({ fontId: 12, fillId: 4, borderId: B_SUM_BOT, hAlign: 'left', vAlign: 'center', wrap: true, indent: 1 }),
    PDF_INP_HDR_L: addXfSpec({ fontId: 1, fillId: 2, borderId: B_BOX_GRAY, hAlign: 'left', vAlign: 'center', indent: 1 }),
    PDF_INP_HDR_R: addXfSpec({ fontId: 1, fillId: 2, borderId: B_BOX_GRAY, hAlign: 'right', vAlign: 'center' }),
    PDF_INP_LBL: addXfSpec({ fontId: 12, fillId: 0, borderId: B_BOX_LT, hAlign: 'left', vAlign: 'center', wrap: true, indent: 1 }),
    PDF_INP_VAL_TXT: addXfSpec({ fontId: 5, fillId: 5, borderId: B_INP, hAlign: 'right', vAlign: 'center', wrap: true }),
    PDF_INP_VAL_0: addXfSpec({ numFmtId: 167, fontId: 5, fillId: 5, borderId: B_INP, hAlign: 'right', vAlign: 'center' }),
    PDF_INP_VAL_1: addXfSpec({ numFmtId: 166, fontId: 5, fillId: 5, borderId: B_INP, hAlign: 'right', vAlign: 'center' }),
    PDF_INP_VAL_2: addXfSpec({ numFmtId: 168, fontId: 5, fillId: 5, borderId: B_INP, hAlign: 'right', vAlign: 'center' }),
    PDF_INP_VAL_C: addXfSpec({ numFmtId: 172, fontId: 5, fillId: 5, borderId: B_INP, hAlign: 'right', vAlign: 'center' }),
    PDF_INP_VAL_T: addXfSpec({ numFmtId: 173, fontId: 5, fillId: 5, borderId: B_INP, hAlign: 'right', vAlign: 'center' }),
    PDF_INP_EMPTY: addXfSpec({ fontId: 0, fillId: 0, borderId: B_BOX_LT, hAlign: 'right', vAlign: 'center' }),
    PDF_FIG_BOX: addXfSpec({ fontId: 0, fillId: 0, borderId: B_BOX_GRAY, hAlign: 'center', vAlign: 'center' }),
    PDF_FIG_CAP: addXfSpec({ fontId: 1, fillId: 3, borderId: B_BOX_GRAY, hAlign: 'center', vAlign: 'center', wrap: true }),
    PDF_CHK_TITLE: addXfSpec({ fontId: 4, fillId: 0, borderId: B_NONE, hAlign: 'left', vAlign: 'center', wrap: true }),
    PDF_KV_LBL: addXfSpec({ fontId: 12, fillId: 0, borderId: B_KV, hAlign: 'left', vAlign: 'center', wrap: true }),
    PDF_KV_VAL: addXfSpec({ fontId: 16, fillId: 0, borderId: B_KV, hAlign: 'right', vAlign: 'center', wrap: true }),
    PDF_FBOX_TOP: addXfSpec({ fontId: 14, fillId: 4, borderId: B_FBOX_TOP, hAlign: 'left', vAlign: 'center', wrap: true, indent: 1 }),
    PDF_FBOX_MID: addXfSpec({ fontId: 15, fillId: 4, borderId: B_FBOX_MID, hAlign: 'left', vAlign: 'center', wrap: true, indent: 1 }),
    PDF_FBOX_BOT: addXfSpec({ fontId: 17, fillId: 4, borderId: B_FBOX_BOT, hAlign: 'left', vAlign: 'center', wrap: true, indent: 1 }),
    PDF_FBOX_ONE: addXfSpec({ fontId: 14, fillId: 4, borderId: B_FBOX_ONE, hAlign: 'left', vAlign: 'center', wrap: true, indent: 1 }),
    PDF_NOTE: addXfSpec({ fontId: 12, fillId: 3, borderId: B_BOX_LT, hAlign: 'left', vAlign: 'center', wrap: true, indent: 1 }),
    PDF_NOTE_WARN: addXfSpec({ fontId: 8, fillId: 9, borderId: B_WARN_BOX, hAlign: 'left', vAlign: 'center', wrap: true, indent: 1 }),
    PDF_REM_TXT: addXfSpec({ fontId: 18, fillId: 0, borderId: B_NONE, hAlign: 'center', vAlign: 'top', wrap: true }),
    PDF_REM_UR_PASS: addXfSpec({ fontId: 6, fillId: 0, borderId: B_NONE, hAlign: 'center', vAlign: 'center' }),
    PDF_REM_UR_WARN: addXfSpec({ fontId: 8, fillId: 0, borderId: B_NONE, hAlign: 'center', vAlign: 'center' }),
    PDF_REM_UR_FAIL: addXfSpec({ fontId: 7, fillId: 0, borderId: B_NONE, hAlign: 'center', vAlign: 'center' }),
    PDF_REM_OK: addXfSpec({ fontId: 6, fillId: 7, borderId: B_OK_BOX, hAlign: 'center', vAlign: 'center' }),
    PDF_REM_FAIL: addXfSpec({ fontId: 7, fillId: 8, borderId: B_FAIL_BOX, hAlign: 'center', vAlign: 'center' }),
    PDF_REM_WARN: addXfSpec({ fontId: 8, fillId: 9, borderId: B_WARN_BOX, hAlign: 'center', vAlign: 'center' }),
    PDF_CONC_PASS: addXfSpec({ fontId: 6, fillId: 7, borderId: B_OK_BOX, hAlign: 'left', vAlign: 'center', wrap: true, indent: 1 }),
    PDF_CONC_FAIL: addXfSpec({ fontId: 7, fillId: 8, borderId: B_FAIL_BOX, hAlign: 'left', vAlign: 'center', wrap: true, indent: 1 }),
    PDF_SIGN: addXfSpec({ fontId: 14, fillId: 4, borderId: B_BOX_GRAY, hAlign: 'left', vAlign: 'top', wrap: true, indent: 1 })
  };

  const toXml = () => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="10">
    <numFmt numFmtId="164" formatCode="0.000"/>
    <numFmt numFmtId="165" formatCode="0.0%"/>
    <numFmt numFmtId="166" formatCode="#,##0.0"/>
    <numFmt numFmtId="167" formatCode="#,##0"/>
    <numFmt numFmtId="168" formatCode="0.00"/>
    <numFmt numFmtId="169" formatCode="0.0000"/>
    <numFmt numFmtId="170" formatCode="m/yyyy"/>
    <numFmt numFmtId="171" formatCode="&quot;Page &quot;0&quot; of 2&quot;"/>
    <numFmt numFmtId="172" formatCode="&quot;C&quot;0"/>
    <numFmt numFmtId="173" formatCode="&quot;T&quot;0"/>
  </numFmts>
  <fonts count="19">
    <font><sz val="9"/><color rgb="FF0F172A"/><name val="Arial"/></font>
    <font><b/><sz val="9"/><color rgb="FF0F172A"/><name val="Arial"/></font>
    <font><b/><sz val="10"/><color rgb="FF0F2942"/><name val="Arial"/></font>
    <font><b/><u/><sz val="10"/><color rgb="FF0F2942"/><name val="Arial"/></font>
    <font><b/><u/><sz val="9"/><color rgb="FF0F172A"/><name val="Arial"/></font>
    <font><b/><sz val="9"/><color rgb="FF0F2942"/><name val="Arial"/></font>
    <font><b/><sz val="8.5"/><color rgb="FF065F46"/><name val="Arial"/></font>
    <font><b/><sz val="8.5"/><color rgb="FF991B1B"/><name val="Arial"/></font>
    <font><b/><sz val="8.5"/><color rgb="FF92400E"/><name val="Arial"/></font>
    <font><b/><sz val="8.5"/><color rgb="FF0F2942"/><name val="Arial"/></font>
    <font><i/><sz val="8.5"/><color rgb="FF475569"/><name val="Arial"/></font>
    <font><b/><sz val="9.5"/><color rgb="FF0F172A"/><name val="Arial"/></font>
    <font><sz val="8.5"/><color rgb="FF1F2937"/><name val="Arial"/></font>
    <font><b/><sz val="9.5"/><color rgb="FF000000"/><name val="Arial"/></font>
    <font><b/><sz val="8"/><color rgb="FF0F172A"/><name val="Arial"/></font>
    <font><sz val="8"/><color rgb="FF0F2942"/><name val="Courier New"/></font>
    <font><b/><sz val="8.5"/><color rgb="FF0F172A"/><name val="Courier New"/></font>
    <font><sz val="8"/><color rgb="FF334155"/><name val="Courier New"/></font>
    <font><sz val="7.5"/><color rgb="FF475569"/><name val="Arial"/></font>
  </fonts>
  <fills count="10">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE5E7EB"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF3F4F6"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF9FAFB"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEAF4FC"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFECFDF5"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF9C3"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="${borders.length}">
    ${borders.map(b => b.xml).join('\n    ')}
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="${xfs.length}">
    ${xfs.join('\n    ')}
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  const reg = { S, withBorders, toXml, _lastMeta: {} };
  Object.defineProperty(S, '_reg', { value: reg, enumerable: false });
  return reg;
}

// YC Style Standard 13-Column Widths (A..M) for Formula Engine & Schedule
const YC_COL_WIDTHS = [2.5, 7.2, 2.5, 18.5, 14.0, 10.0, 10.5, 11.5, 18.0, 11.8, 8.8, 13.2, 13.5];
// YC Style PDF-Mirror 13-Column Widths (A..M): exact 50/50 split in D:G vs H:K & 17.4% Remark L:M
const PDF_MIRROR_COL_WIDTHS = [1.5, 7.5, 1.8, 17.5, 12.5, 11.5, 11.0, 17.5, 12.5, 11.5, 11.0, 11.5, 12.5];

class SheetBuilder {
  constructor(colWidths, styleReg = null, ycOptions = null) {
    this.colWidths = colWidths;
    this.styleReg = styleReg;
    this.ycOptions = ycOptions; // { colStart: 2, colEnd: 13, hasDividers: true }
    this.rows = [];
    this.merges = [];
    this.rowBreaks = [];
    this.pagesMeta = null; // optional [{ rTop, rHdr, rBot }] for multi-page closed A4 frames
    this.drawingRelId = null;
    this.subSecCounter = 0;
  }
  nextRowNum() { return this.rows.length + 1; }
  addRow(cells, height = 20) {
    const r = this.rows.length + 1;
    this.rows.push({ r, height, cells });
    return r;
  }
  addBlankRow(height = 8) { return this.addRow([], height); }
  merge(c1, r1, c2, r2) { this.merges.push(`${colLetter(c1)}${r1}:${colLetter(c2)}${r2}`); }

  // Intercepts sub-section banners on YC Style Sheet 1 so they sit cleanly inside Item | Calculation | Remark
  addMergedBanner(text, style, colCount = this.colWidths.length, height = 22) {
    if (this.ycOptions && this.ycOptions.isCalcSheet1) {
      const S = this.styleReg.S;
      const m = String(text || '').match(/^(\d+)\.\s*(.+)$/);
      let itemTxt = '';
      let bodyTxt = text;
      if (m) {
        this.subSecCounter++;
        itemTxt = `2.${this.subSecCounter}`;
        bodyTxt = m[2];
      }
      const rowCells = new Array(13).fill(null);
      rowCells[1] = { v: itemTxt, s: itemTxt ? S.YC_ITEM_SUB : S.YC_ITEM };
      rowCells[2] = { v: '', s: S.YC_SUB_TITLE };
      for (let c = 3; c <= 10; c++) rowCells[c] = { v: c === 3 ? bodyTxt : '', s: style || S.YC_SUB_TITLE };
      rowCells[11] = { v: '', s: S.YC_SUB_TITLE };
      rowCells[12] = { v: '', s: S.YC_SUB_TITLE };
      const r = this.addRow(rowCells, Math.max(20, height));
      this.merge(4, r, 11, r); // D:K
      this.merge(12, r, 13, r); // L:M
      return r;
    }
    const cells = [{ v: text, s: style }];
    for (let i = 1; i < colCount; i++) cells.push({ v: '', s: style });
    const r = this.addRow(cells, height);
    this.merges.push(`A${r}:${colLetter(colCount)}${r}`);
    return r;
  }

  // Add standard YC Style Header Block (at Row 2 initially, or any row for multi-page PDF mirror)
  addYcTitleBlock({ projectText, projectFormula = null, structureText, structureFormula = null, pageNum = 1, pageText = null, lang = 'en', totalCols = 13, structureEditable = false, skipTopGutter = false }) {
    const S = this.styleReg.S;
    const isZh = lang === 'zh';
    const lastCol = Math.max(13, totalCols);
    const cStart = (this.ycOptions && this.ycOptions.colStart) ? this.ycOptions.colStart : 2;
    if (!skipTopGutter) this.addRow([], 6);

    const rTop = this.nextRowNum();
    // Top row: KEWISK (cStart..D, 2 rows) | Project: (E) | Project Title (F:K) | Date: (L) | =NOW() (M)
    const r2 = new Array(lastCol).fill(null);
    for (let c = cStart - 1; c <= 3; c++) r2[c] = { v: c === cStart - 1 ? 'KEWISK\nKewisk Engineering &\nConsulting Co. Ltd.' : '', s: S.YC_LOGO };
    r2[4] = { v: isZh ? '項目:' : 'Project:', s: S.YC_META_LBL };
    r2[5] = projectFormula ? { f: projectFormula, t: 'str', v: projectText, s: S.YC_META_VAL } : { v: projectText, s: S.YC_META_VAL };
    for (let c = 6; c <= 10; c++) r2[c] = { v: '', s: S.YC_META_VAL };
    r2[11] = { v: isZh ? '日期:' : 'Date:', s: S.YC_META_LBL };
    const nowDate = new Date();
    const excelSerial = Math.floor((nowDate.getTime() - Date.UTC(1899, 11, 30)) / 86400000);
    r2[12] = { f: 'NOW()', v: excelSerial, s: S.YC_DATE };
    for (let c = 13; c < lastCol; c++) r2[c] = { v: '', s: S.YC_DATE };
    this.addRow(r2, 22);

    const rMeta2 = this.nextRowNum();
    // Second row: (logo merged) | Structure: (E) | Member Ref (F:K) | Page: (L) | Page X of N (M)
    const r3 = new Array(lastCol).fill(null);
    for (let c = cStart - 1; c <= 3; c++) r3[c] = { v: '', s: S.YC_LOGO };
    r3[4] = { v: isZh ? '結構:' : 'Structure:', s: S.YC_META_LBL };
    const structStyle = structureEditable ? S.YC_META_INP : S.YC_META_VAL;
    r3[5] = structureFormula ? { f: structureFormula, t: 'str', v: structureText, s: structStyle } : { v: structureText, s: structStyle };
    for (let c = 6; c <= 10; c++) r3[c] = { v: '', s: structStyle };
    r3[11] = { v: isZh ? '頁數:' : 'Page:', s: S.YC_META_LBL };
    r3[12] = pageText !== null ? { v: pageText, s: S.YC_PAGE_STR } : { v: pageNum, s: S.YC_PAGE };
    for (let c = 13; c < lastCol; c++) r3[c] = { v: '', s: pageText !== null ? S.YC_PAGE_STR : S.YC_PAGE };
    this.addRow(r3, 22);

    const rHdr = this.nextRowNum();
    // Third row: Gray Item | Calculation | Remark Header Bar
    const r4 = new Array(lastCol).fill(null);
    r4[cStart - 1] = { v: isZh ? '項目' : 'Item', s: S.YC_COL_HDR };
    if (cStart === 1) r4[1] = { v: '', s: S.YC_COL_HDR };
    r4[2] = { v: isZh ? '計算內容 Calculation' : 'Calculation', s: S.YC_COL_HDR };
    for (let c = 3; c <= 10; c++) r4[c] = { v: '', s: S.YC_COL_HDR };
    r4[11] = { v: isZh ? '備註 Remark' : 'Remark', s: S.YC_COL_HDR };
    for (let c = 12; c < lastCol; c++) r4[c] = { v: '', s: S.YC_COL_HDR };
    this.addRow(r4, 21);

    // Header merges
    this.merge(cStart, rTop, 4, rMeta2);
    if (cStart === 1) this.merge(1, rHdr, 2, rHdr);
    this.merge(6, rTop, 11, rTop);
    this.merge(6, rMeta2, 11, rMeta2);
    if (lastCol > 13) {
      this.merge(13, rTop, lastCol, rTop);
      this.merge(13, rMeta2, lastCol, rMeta2);
    }
    this.merge(3, rHdr, 11, rHdr);
    this.merge(12, rHdr, lastCol, rHdr);
    return { rTop, rMeta2, rHdr };
  }

  // Finalize continuous YC Style outer medium black frame + header gridlines + Item|Calculation|Remark vertical dividers
  finalizeYcFrame() {
    if (!this.ycOptions || !this.styleReg) return;
    const { colStart = 2, colEnd = this.colWidths.length, hasDividers = true } = this.ycOptions;
    const S = this.styleReg.S;
    const pages = (this.pagesMeta && this.pagesMeta.length)
      ? this.pagesMeta
      : [{ rTop: 2, rHdr: 4, rBot: this.rows.length }];

    for (const pg of pages) {
      const { rTop, rHdr, rBot } = pg;
      const rMeta2 = rTop + 1;
      for (let rIdx = rTop - 1; rIdx < rBot; rIdx++) {
        const row = this.rows[rIdx];
        if (!row) continue;
        const r = row.r;
        while (row.cells.length < colEnd) row.cells.push(null);
        for (let c = colStart; c <= colEnd; c++) {
          if (!row.cells[c - 1]) row.cells[c - 1] = { v: '', s: S.YC_BLANK };
          const cell = row.cells[c - 1];
          const baseStyle = cell.s !== undefined ? cell.s : S.YC_BLANK;
          const ov = {};

          if (r === rTop) {
            if (c === 4) ov.r = 'thin_blk';
            if (c === 5) { ov.l = 'thin_blk'; ov.r = 'thin_blk'; ov.b = 'thin_blk'; }
            if (c >= 6 && c <= 11) ov.b = 'thin_blk';
            if (c === 11) ov.r = 'thin_blk';
            if (c === 12) { ov.l = 'thin_blk'; ov.r = 'thin_blk'; ov.b = 'thin_blk'; }
            if (c >= 13) ov.b = 'thin_blk';
          } else if (r === rMeta2) {
            if (c === 4) ov.r = 'thin_blk';
            if (c === 5) { ov.l = 'thin_blk'; ov.r = 'thin_blk'; ov.t = 'thin_blk'; ov.b = 'thin_blk'; }
            if (c >= 6 && c <= 11) { ov.t = 'thin_blk'; ov.b = 'thin_blk'; }
            if (c === 11) ov.r = 'thin_blk';
            if (c === 12) { ov.l = 'thin_blk'; ov.r = 'thin_blk'; ov.t = 'thin_blk'; ov.b = 'thin_blk'; }
            if (c >= 13) { ov.t = 'thin_blk'; ov.b = 'thin_blk'; }
            if (c >= colStart && c <= 4) ov.b = 'thin_blk';
          } else if (r === rHdr) {
            ov.t = 'thin_blk';
            ov.b = 'thin_blk';
            if (c === 2) ov.r = 'thin_blk';
            if (c === 3) ov.l = 'thin_blk';
            if (c === 11) ov.r = 'thin_blk';
            if (c === 12) ov.l = 'thin_blk';
          } else if (r > rHdr && hasDividers) {
            if (c === 2) ov.r = 'thin_blk';
            if (c === 3) ov.l = 'thin_blk';
            if (colEnd === 13) {
              if (c === 11) ov.r = 'thin_blk';
              if (c === 12) ov.l = 'thin_blk';
            }
          }

          if (r === rTop) ov.t = 'med_blk';
          if (r === rBot) ov.b = 'med_blk';
          if (c === colStart) ov.l = 'med_blk';
          if (c === colEnd) ov.r = 'med_blk';

          if (Object.keys(ov).length > 0) {
            cell.s = this.styleReg.withBorders(baseStyle, ov);
          }
        }
      }
    }
  }

  getPrintAreaRef() {
    if (!this.ycOptions) return null;
    const { colStart = 2, colEnd = this.colWidths.length } = this.ycOptions;
    return `$${colLetter(colStart)}$2:$${colLetter(colEnd)}$${Math.max(4, this.rows.length)}`;
  }

  toXml(orientation = 'portrait', tabSelected = false) {
    if (this.ycOptions) this.finalizeYcFrame();
    const maxCol = this.colWidths.length;
    const maxRow = Math.max(1, this.rows.length);
    const colsXml = this.colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
    const rowsXml = this.rows.map(row => {
      if (!row.cells.length) return `<row r="${row.r}" ht="${row.height}" customHeight="1"/>`;
      const cellsXml = row.cells.map((cell, idx) => {
        if (!cell) return '';
        const ref = `${colLetter(idx + 1)}${row.r}`;
        const sAttr = cell.s !== undefined ? ` s="${cell.s}"` : '';
        if (cell.f !== undefined) {
          if (cell.t === 'str') return `<c r="${ref}" t="str"${sAttr}><f>${xmlEsc(cell.f)}</f><v>${xmlEsc(cell.v ?? '')}</v></c>`;
          return `<c r="${ref}"${sAttr}><f>${xmlEsc(cell.f)}</f><v>${Number.isFinite(cell.v) ? cell.v : 0}</v></c>`;
        }
        if (typeof cell.v === 'number' && Number.isFinite(cell.v)) return `<c r="${ref}"${sAttr}><v>${cell.v}</v></c>`;
        return `<c r="${ref}" t="inlineStr"${sAttr}><is><t xml:space="preserve">${xmlEsc(String(cell.v ?? ''))}</t></is></c>`;
      }).join('');
      return `<row r="${row.r}" ht="${row.height}" customHeight="1">${cellsXml}</row>`;
    }).join('\n    ');
    const mergesXml = this.merges.length
      ? `<mergeCells count="${this.merges.length}">${this.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
      : '';
    const breaksXml = this.rowBreaks.length
      ? `<rowBreaks count="${this.rowBreaks.length}" manualBreakCount="${this.rowBreaks.length}">${this.rowBreaks.map(id => `<brk id="${id}" max="16383" man="1"/>`).join('')}</rowBreaks>`
      : '';
    const drawingXml = this.drawingRelId ? `<drawing r:id="${this.drawingRelId}"/>` : '';
    const tabAttr = tabSelected ? ' tabSelected="1"' : '';
    const showGrid = this.ycOptions ? ' showGridLines="0"' : '';
    const fitH = (this.ycOptions && this.ycOptions.fitOnePage) ? '1' : '0';
    const mH = this.pagesMeta ? '0.28' : '0.35';
    const mV = this.pagesMeta ? '0.30' : '0.4';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <dimension ref="A1:${colLetter(maxCol)}${maxRow}"/>
  <sheetViews><sheetView${showGrid}${tabAttr} workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="19"/>
  <cols>${colsXml}</cols>
  <sheetData>
    ${rowsXml}
  </sheetData>
  ${mergesXml}
  <pageMargins left="${mH}" right="${mH}" top="${mV}" bottom="${mV}" header="0.15" footer="0.15"/>
  <pageSetup paperSize="9" orientation="${orientation}" fitToWidth="1" fitToHeight="${fitH}"/>
  ${breaksXml}
  ${drawingXml}
</worksheet>`;
  }
}

function urStyle(S, ur) { return ur > 1.0 ? S.UR_FAIL : ur > 0.85 ? S.UR_WARN : S.UR_PASS; }
function pctStyle(S, ur) { return ur > 1.0 ? S.PCT_FAIL : ur > 0.85 ? S.PCT_WARN : S.PCT_PASS; }
function getLocalDateStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function sanitizeFilenamePart(str, fallback = 'RC') {
  const cleaned = String(str || '').trim().replace(/[\\/:*?"<>|]/g, '').replace(/[\s—–-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  return (cleaned || fallback).slice(0, 40);
}

// ==================== SHARED YC STYLE CALC SHEET FRAMEWORK (B2:M<LastRow> A4 PORTRAIT) ====================
function createSheetContext(lang, S, moduleTitleEn, moduleTitleZh, refText) {
  const styleReg = S._reg;
  const isZh = lang === 'zh';
  const L = (en, zh) => (isZh ? zh : en);
  const passWord = L('O.K.', '合格 (O.K.)');
  const failWord = L('NOT O.K.', '不足 (NOT O.K.)');
  const naWord = L('N/A', '不適用');
  const overallPassText = L('O.K.', '合格 (O.K.)');
  const overallFailText = L('NOT O.K.', '不足 (NOT O.K.)');
  const today = getLocalDateStr();

  const sb = new SheetBuilder(YC_COL_WIDTHS, styleReg, { colStart: 2, colEnd: 13, hasDividers: true, isCalcSheet1: true, fitOnePage: false });

  // YC Style Standard Title Block (Rows 1..4: B2:M4)
  const projTitle = L(`HKBD CoP Concrete 2013 — ${moduleTitleEn}`, `香港屋宇署混凝土守則 2013 — ${moduleTitleZh}`);
  const structTitle = refText || 'RC-1';
  styleReg._lastMeta = { projTitle, structTitle };
  const engMeta = { sb, inputCells: [], summaryRows: [], rTotal: 0, rVerdict: 0, projTitle, structTitle, overallPass: true, overallMaxUR: 0, governingCheck: '' };
  styleReg._engineCtx = engMeta;
  sb.addYcTitleBlock({
    projectText: projTitle,
    structureText: structTitle,
    pageNum: 2,
    pageText: 'Page 2 of 3',
    lang,
    totalCols: 13,
    structureEditable: false
  });
  const rRef = 3; // Structure / Member Ref lives in F3 (logical B3 -> F3 via YC_COL_MAP!)

  // Row 5: Subtle legend inside Calculation column
  const rLeg = new Array(13).fill(null);
  rLeg[3] = { v: L('Note: Light-blue cells (#EAF4FC) = Editable Inputs; all other values & O.K. checks = Live Excel Formulas.', '註：淺藍底格 (#EAF4FC) = 可編輯輸入參數；其餘數值及 O.K. 檢核均為 Excel 實時公式。'), s: S.NOTE };
  for (let c = 4; c <= 10; c++) rLeg[c] = { v: '', s: S.NOTE };
  const rLegRow = sb.addRow(rLeg, 17);
  sb.merge(4, rLegRow, 11, rLegRow);

  // Row 6: Overall Design Verdict strip (patched in finalizeSummary)
  const rVerdictRow = new Array(13).fill(null);
  rVerdictRow[1] = { v: '0.0', s: S.YC_ITEM };
  rVerdictRow[3] = { v: L('OVERALL VERDICT & GOVERNING CHECK:', '整體設計結論與控制驗算項目：'), s: S.LABEL };
  rVerdictRow[4] = { v: '', s: S.LABEL };
  rVerdictRow[5] = { v: L('Governing', '控制項'), s: S.SYM };
  rVerdictRow[6] = { v: '', s: S.TEXT_BOLD };
  rVerdictRow[7] = { v: '', s: S.TEXT_BOLD };
  rVerdictRow[8] = { v: '', s: S.TEXT_BOLD };
  rVerdictRow[9] = { v: 0, s: S.UR_PASS };
  rVerdictRow[10] = { v: 'Max UR', s: S.TEXT_L_UNIT };
  rVerdictRow[11] = { v: 1.0, s: S.NUM3 };
  rVerdictRow[12] = { v: overallPassText, s: S.BANNER_PASS };
  const rVerdict = sb.addRow(rVerdictRow, 22);
  sb.merge(4, rVerdict, 5, rVerdict);
  sb.merge(7, rVerdict, 9, rVerdict);
  sb.addBlankRow(6);

  // Helper: map a cell spec's formula from logical A..G -> YC D..M
  const mapCell = (cell, fallbackStyle) => {
    if (!cell) return { v: '', s: fallbackStyle };
    const out = { ...cell };
    if (out.f !== undefined) out.f = remapSheet1Formula(out.f);
    return out;
  };

  // Standard 7-logical-column step mapped cleanly into YC Style D:E | F | G:I | J | K | L | M
  const addStep = (param, sym, desc, valCell, unit, limCell, statusCell, height = 20) => {
    const pLen = String(param ?? '').length;
    const dLen = String(desc ?? '').length;
    const estLines = Math.max(1, Math.ceil(pLen / 28), Math.ceil(dLen / 38));
    const autoH = Math.max(height, estLines === 1 ? 20 : Math.ceil(estLines * 14 + 6));
    const rowCells = new Array(13).fill(null);
    rowCells[3] = { v: param, s: S.TEXT };
    rowCells[4] = { v: '', s: S.TEXT };
    rowCells[5] = { v: sym, s: S.SYM };
    rowCells[6] = { v: desc, s: S.FORMULA_DESC };
    rowCells[7] = { v: '', s: S.FORMULA_DESC };
    rowCells[8] = { v: '', s: S.FORMULA_DESC };
    rowCells[9] = mapCell(valCell, S.NUM2);
    rowCells[10] = { v: unit, s: S.TEXT_L_UNIT };
    rowCells[11] = limCell ? mapCell(limCell, S.TEXT_C) : { v: '—', s: S.TEXT_C };
    rowCells[12] = statusCell ? mapCell(statusCell, S.TEXT_C) : { v: '', s: S.TEXT_C };
    const r = sb.addRow(rowCells, autoH);
    sb.merge(4, r, 5, r); // D:E Parameter
    sb.merge(7, r, 9, r); // G:I Formula / Basis
    const inpStyles = [S.INP_0, S.INP_1, S.INP_2, S.INP_3, S.INP_4];
    if (valCell && inpStyles.includes(valCell.s)) {
      engMeta.inputCells.push({ r, col: 10, sym, param, val: valCell.v, style: valCell.s });
    }
    if (limCell && inpStyles.includes(limCell.s)) {
      engMeta.inputCells.push({ r, col: 12, sym, param, val: limCell.v, style: limCell.s, auxLbl: statusCell ? String(statusCell.v || '') : '' });
    }
    return r;
  };

  let majorSecNum = 0;
  const addSectionHeader = (en, zh) => {
    majorSecNum++;
    const titleCells = new Array(13).fill(null);
    titleCells[1] = { v: `${majorSecNum}.0`, s: S.YC_ITEM };
    titleCells[3] = { v: L(en, zh), s: S.YC_SEC_TITLE };
    for (let c = 4; c <= 10; c++) titleCells[c] = { v: '', s: S.YC_SEC_TITLE };
    const rTitle = sb.addRow(titleCells, 21);
    sb.merge(4, rTitle, 11, rTitle);

    const hdrCells = new Array(13).fill(null);
    hdrCells[3] = { v: L('Parameter / Calculation Step', '計算步驟 / 參數'), s: S.TBL_HDR };
    hdrCells[4] = { v: '', s: S.TBL_HDR };
    hdrCells[5] = { v: L('Sym.', '符號'), s: S.TBL_HDR_C };
    hdrCells[6] = { v: L('Formula / Code Basis', '工程公式 / 規範依據'), s: S.TBL_HDR_R };
    hdrCells[7] = { v: '', s: S.TBL_HDR_R };
    hdrCells[8] = { v: '', s: S.TBL_HDR_R };
    hdrCells[9] = { v: L('Value', '數值'), s: S.TBL_HDR_R };
    hdrCells[10] = { v: L('Unit', '單位'), s: S.TBL_HDR_C };
    hdrCells[11] = { v: L('Limit / Aux', '限值 / 輔助'), s: S.TBL_HDR_R };
    hdrCells[12] = { v: L('Check / Ref', '檢核 / 條文'), s: S.TBL_HDR_C };
    const rHdr = sb.addRow(hdrCells, 20);
    sb.merge(4, rHdr, 5, rHdr);
    sb.merge(7, rHdr, 9, rHdr);
  };

  // Shared HK CoP 2013 Stress Block steps (Cl. 6.1.2.4, Fig. 6.1)
  const addStressBlockSteps = (rFcu, fcuVal) => {
    const fcdVal = (0.67 * fcuVal) / 1.5;
    const lamVal = fcuVal <= 45 ? 0.90 : fcuVal <= 70 ? 0.80 : 0.72;
    const xdVal = fcuVal <= 45 ? 0.50 : fcuVal <= 70 ? 0.40 : 0.33;
    const kpVal = fcuVal <= 45 ? 0.156 : fcuVal <= 70 ? 0.120 : 0.094;
    const ecuVal = fcuVal <= 60 ? 0.0035 : Math.max(0.0026, 0.0035 - 0.00006 * Math.sqrt(fcuVal - 60));

    const rFcd = addStep(L('Design Concrete Flexural Stress', '混凝土抗彎設計強度'), 'f_cd', '= 0.67 × fcu / 1.5 (γ_m = 1.5)', { f: `0.67*D${rFcu}/1.5`, v: +fcdVal.toFixed(3), s: S.NUM2 }, 'N/mm²', { v: '—', s: S.TEXT_C }, { v: 'Cl. 6.1.2.4', s: S.TEXT_C });
    const rLam = addStep(L('Stress Block Depth Factor', '受壓區等效係數'), 'λ_s', '= IF(fcu≤45, 0.90, IF(fcu≤70, 0.80, 0.72))', { f: `IF(D${rFcu}<=45,0.9,IF(D${rFcu}<=70,0.8,0.72))`, v: lamVal, s: S.NUM2 }, '—', { f: `IF(D${rFcu}<=45,0.5,IF(D${rFcu}<=70,0.4,0.33))`, v: xdVal, s: S.NUM2 }, { v: '(x/d)_max', s: S.TEXT_C });
    const rKp = addStep(L('Balanced Moment Limit Factor', '界限抗彎係數'), 'K\'', '= IF(fcu≤45, 0.156, IF(fcu≤70, 0.120, 0.094))', { f: `IF(D${rFcu}<=45,0.156,IF(D${rFcu}<=70,0.12,0.094))`, v: kpVal, s: S.NUM3_BOLD }, '—', { f: `IF(D${rFcu}<=60,0.0035,MAX(0.0026,0.0035-0.00006*SQRT(MAX(0,D${rFcu}-60))))`, v: ecuVal, s: S.NUM4 }, { v: 'ε_cu', s: S.TEXT_C });
    return { rFcd, rLam, rKp };
  };

  // Shared Table 6.3 Concrete Shear Stress vc step block (100% live formulas!)
  const addVcSteps = (labelPrefix, asCellRef, bvExpr, dCellRef, rFcu, expectedVcObj) => {
    const rRho = addStep(`${labelPrefix} — ${L('Effective Tension Steel Ratio', '有效受拉鋼筋配筋率')}`, '100As/bd', '= MAX(0.15, MIN(3.0, 100·As / (b·d)))', { f: `MAX(0.15,MIN(3,(100*${asCellRef})/MAX(1,(${bvExpr})*${dCellRef})))`, v: expectedVcObj.rhoPct, s: S.NUM3 }, '%', { v: '[0.15, 3.0]', s: S.TEXT_C }, { v: 'Table 6.3', s: S.TEXT_C });
    const rDf = addStep(`${labelPrefix} — ${L('Depth Factor (400/d)^0.25', '截面高度係數')}`, 'k_d', '= MAX(0.67, (400 / MAX(50, d))^0.25)', { f: `MAX(0.67,(400/MAX(50,${dCellRef}))^0.25)`, v: expectedVcObj.depthFactor, s: S.NUM3 }, '—', { f: `(MIN(40,MAX(25,D${rFcu}))/25)^(1/3)`, v: expectedVcObj.fcuFactor, s: S.NUM3 }, { v: '(fcu/25)^(1/3)', s: S.TEXT_C });
    const rVc = addStep(`${labelPrefix} — ${L('Design Concrete Shear Stress', '混凝土抗剪強度')}`, 'v_c', '= (0.79/1.25)·(100As/bd)^(1/3)·k_d·(min(fcu,40)/25)^(1/3)', { f: `(0.79/1.25)*(D${rRho}^(1/3))*D${rDf}*F${rDf}`, v: expectedVcObj.vc, s: S.NUM3_BOLD }, 'N/mm²', { v: 'fcu ≤ 40 cap', s: S.TEXT_C }, { v: 'Table 6.3', s: S.TEXT_C });
    return { rRho, rDf, rVc };
  };

  // Shared Section 3.0 Summary & Conclusion Table + Top Verdict Patcher + Engineer Sign-Off
  const finalizeSummary = (summaryItems, overallPass, overallMaxUR, governingCheck) => {
    sb.addBlankRow(6);
    majorSecNum++;
    const titleCells = new Array(13).fill(null);
    titleCells[1] = { v: `${majorSecNum}.0`, s: S.YC_ITEM };
    titleCells[3] = { v: L('CONCLUSION & UTILIZATION SUMMARY', '總結與各項驗算應力比匯總'), s: S.YC_SEC_TITLE };
    for (let c = 4; c <= 10; c++) titleCells[c] = { v: '', s: S.YC_SEC_TITLE };
    const rSumTitle = sb.addRow(titleCells, 21);
    sb.merge(4, rSumTitle, 11, rSumTitle);

    const hdrCells = new Array(13).fill(null);
    hdrCells[3] = { v: L('Design Check', '驗算項目'), s: S.TBL_HDR };
    hdrCells[4] = { v: '', s: S.TBL_HDR };
    hdrCells[5] = { v: L('Sym.', '符號'), s: S.TBL_HDR_C };
    hdrCells[6] = { v: L('HK CoP 2013 Clause', '規範條文'), s: S.TBL_HDR };
    hdrCells[7] = { v: '', s: S.TBL_HDR };
    hdrCells[8] = { v: '', s: S.TBL_HDR };
    hdrCells[9] = { v: L('UR', '應力比'), s: S.TBL_HDR_R };
    hdrCells[10] = { v: L('UR (%)', '百分比'), s: S.TBL_HDR_R };
    hdrCells[11] = { v: L('Limit', '限值'), s: S.TBL_HDR_R };
    hdrCells[12] = { v: L('Remark', '結論'), s: S.TBL_HDR_C };
    const rSumHdr = sb.addRow(hdrCells, 20);
    sb.merge(4, rSumHdr, 5, rSumHdr);
    sb.merge(7, rSumHdr, 9, rSumHdr);

    const sumFirst = sb.nextRowNum();
    for (const item of summaryItems) {
      const r = sb.nextRowNum();
      const remappedRef = remapSheet1Formula(item.ref);
      const remappedNa = item.naExpr ? remapSheet1Formula(item.naExpr) : null;
      const statusCell = remappedNa
        ? { f: `IF(${remappedNa},"${naWord}",IF(J${r}<=1,"${passWord}","${failWord}"))`, t: 'str', v: item.isNa ? naWord : (item.pass ? passWord : failWord), s: item.isNa ? S.BADGE_INFO : (item.pass ? S.BADGE_PASS : S.BADGE_FAIL) }
        : { f: `IF(J${r}<=1,"${passWord}","${failWord}")`, t: 'str', v: item.pass ? passWord : failWord, s: item.pass ? S.BADGE_PASS : S.BADGE_FAIL };
      const rowCells = new Array(13).fill(null);
      rowCells[3] = { v: item.name, s: S.TEXT_BOLD };
      rowCells[4] = { v: '', s: S.TEXT_BOLD };
      rowCells[5] = { v: item.sym, s: S.SYM };
      rowCells[6] = { v: item.clause, s: S.TEXT };
      rowCells[7] = { v: '', s: S.TEXT };
      rowCells[8] = { v: '', s: S.TEXT };
      rowCells[9] = { f: remappedRef, v: item.val, s: item.isNa ? S.NUM3 : urStyle(S, item.val) };
      rowCells[10] = { f: `J${r}`, v: item.val, s: item.isNa ? S.NUM3 : pctStyle(S, item.val) };
      rowCells[11] = { v: 1.0, s: S.NUM3 };
      rowCells[12] = statusCell;
      sb.addRow(rowCells, 20);
      sb.merge(4, r, 5, r);
      sb.merge(7, r, 9, r);
    }
    const sumLast = sb.nextRowNum() - 1;

    const rTotal = sb.nextRowNum();
    const govF = `INDEX(D${sumFirst}:D${sumLast},MATCH(MAX(J${sumFirst}:J${sumLast}),J${sumFirst}:J${sumLast},0))`;
    const totCells = new Array(13).fill(null);
    totCells[3] = { v: L('OVERALL GOVERNING UTILIZATION', '整體控制應力比與總結'), s: S.TOTAL_LBL };
    totCells[4] = { v: '', s: S.TOTAL_LBL };
    totCells[5] = { v: 'UR_max', s: S.TOTAL_C };
    totCells[6] = { f: govF, t: 'str', v: governingCheck, s: S.TOTAL_LBL };
    totCells[7] = { v: '', s: S.TOTAL_LBL };
    totCells[8] = { v: '', s: S.TOTAL_LBL };
    totCells[9] = { f: `MAX(J${sumFirst}:J${sumLast})`, v: overallMaxUR, s: overallPass ? S.TOTAL_UR_PASS : S.TOTAL_UR_FAIL };
    totCells[10] = { f: `J${rTotal}`, v: overallMaxUR, s: overallPass ? S.TOTAL_PCT_PASS : S.TOTAL_PCT_FAIL };
    totCells[11] = { v: 1.0, s: S.TOTAL_C };
    totCells[12] = { f: `IF(J${rTotal}<=1,"${overallPassText}","${overallFailText}")`, t: 'str', v: overallPass ? overallPassText : overallFailText, s: overallPass ? S.BANNER_PASS : S.BANNER_FAIL };
    sb.addRow(totCells, 28);
    sb.merge(4, rTotal, 5, rTotal);
    sb.merge(7, rTotal, 9, rTotal);

    // Patch Row 6 top verdict strip (G6 = governing, J6 = Max UR, M6 = O.K. / NOT O.K.)
    sb.rows[rVerdict - 1].cells[6] = { f: `G${rTotal}`, t: 'str', v: governingCheck, s: S.TEXT_BOLD };
    sb.rows[rVerdict - 1].cells[9] = { f: `J${rTotal}`, v: overallMaxUR, s: urStyle(S, overallMaxUR) };
    sb.rows[rVerdict - 1].cells[12] = { f: `IF(J${rTotal}<=1,"${overallPassText}","${overallFailText}")`, t: 'str', v: overallPass ? overallPassText : overallFailText, s: overallPass ? S.BANNER_PASS : S.BANNER_FAIL };

    sb.addBlankRow(8);
    const signCells = new Array(13).fill(null);
    signCells[3] = { v: L('Prepared By:', '計算人員：'), s: S.LABEL };
    signCells[4] = { v: '', s: S.TEXT };
    signCells[5] = { v: '', s: S.TEXT };
    signCells[6] = { v: L('Checked By:', '校核人員：'), s: S.LABEL };
    signCells[7] = { v: '', s: S.LABEL };
    signCells[8] = { v: '', s: S.TEXT };
    signCells[9] = { v: `${L('Date:', '日期：')} ${today}`, s: S.LABEL };
    signCells[10] = { v: '', s: S.LABEL };
    signCells[11] = { v: L('Status:', '結論：'), s: S.LABEL };
    signCells[12] = { f: `M${rTotal}`, t: 'str', v: overallPass ? overallPassText : overallFailText, s: overallPass ? S.BADGE_PASS : S.BADGE_FAIL };
    const rSign = sb.addRow(signCells, 24);
    sb.merge(5, rSign, 6, rSign);
    sb.merge(7, rSign, 8, rSign);
    sb.merge(10, rSign, 11, rSign);

    engMeta.summaryRows = summaryItems.map((it, idx) => ({ ...it, r: sumFirst + idx }));
    engMeta.rTotal = rTotal;
    engMeta.rVerdict = rVerdict;
    engMeta.overallPass = overallPass;
    engMeta.overallMaxUR = overallMaxUR;
    engMeta.governingCheck = governingCheck;
    return { rRef, rTotal };
  };

  return { sb, S, L, passWord, failWord, naWord, projTitle, structTitle, addStep, addSectionHeader, addStressBlockSteps, addVcSteps, finalizeSummary };
}

// ==================== YC STYLE SCHEDULE & CONCLUSION SHEET (SHEET 2 FOR BEAM/SLAB/PUNCH/FOOT/STAIR/TANK) ====================
function buildScheduleSheet(sheet1Name, headers, rowSpecs, lang, S) {
  const styleReg = S._reg;
  const meta = styleReg._lastMeta || {};
  const isZh = lang === 'zh';
  const L = (en, zh) => (isZh ? zh : en);
  const passWord = L('O.K.', '合格 (O.K.)');
  const failWord = L('NOT O.K.', '不足 (NOT O.K.)');
  const sh1 = `'${sheet1Name.replace(/'/g, "''")}'`;

  const sb = new SheetBuilder(YC_COL_WIDTHS, styleReg, { colStart: 2, colEnd: 13, hasDividers: true, fitOnePage: true });
  sb.addYcTitleBlock({
    projectText: meta.projTitle || L('HKBD CoP Concrete 2013 — Member Schedule', '香港屋宇署混凝土守則 2013 — 構件匯總'),
    projectFormula: `${sh1}!F2`,
    structureText: meta.structTitle || 'RC-1',
    structureFormula: `${sh1}!F3`,
    pageNum: 2,
    lang,
    totalCols: 13
  });

  sb.addBlankRow(6);
  const sec1 = new Array(13).fill(null);
  sec1[1] = { v: '1.0', s: S.YC_ITEM };
  sec1[3] = { v: L('MEMBER DESIGN SCHEDULE (LIVE-LINKED TO SHEET 1)', '構件設計匯總表（實時聯動第 1 頁計算書）'), s: S.YC_SEC_TITLE };
  for (let c = 4; c <= 10; c++) sec1[c] = { v: '', s: S.YC_SEC_TITLE };
  const rSec1 = sb.addRow(sec1, 21);
  sb.merge(4, rSec1, 11, rSec1);

  const th = new Array(13).fill(null);
  th[3] = { v: L('Schedule Item', '匯總項目'), s: S.TBL_HDR };
  for (let c = 4; c <= 6; c++) th[c] = { v: '', s: S.TBL_HDR };
  th[7] = { v: L('Design Value / Summary (Live Link)', '設計數值 / 摘要（實時公式）'), s: S.TBL_HDR_R };
  for (let c = 8; c <= 10; c++) th[c] = { v: '', s: S.TBL_HDR_R };
  th[11] = { v: L('Remark', '備註'), s: S.TBL_HDR_C };
  th[12] = { v: '', s: S.TBL_HDR_C };
  const rTh = sb.addRow(th, 20);
  sb.merge(4, rTh, 7, rTh);
  sb.merge(8, rTh, 11, rTh);
  sb.merge(12, rTh, 13, rTh);

  const rawSpecs = rowSpecs(sh1);
  let rMaxUr = null;
  for (let idx = 0; idx < headers.length; idx++) {
    const hdr = headers[idx];
    const spec = rawSpecs[idx] ? { ...rawSpecs[idx] } : { v: '', s: S.TEXT };
    const isStatus = idx === headers.length - 1 && /status/i.test(hdr);
    const isMaxUr = /max ur/i.test(hdr);

    if (isStatus && rMaxUr) {
      spec.f = `IF(H${rMaxUr}<=1,"${passWord}","${failWord}")`;
      spec.t = 'str';
      spec.v = (spec.v && /fail|不足/i.test(String(spec.v))) ? failWord : passWord;
    } else if (spec.f !== undefined) {
      spec.f = remapSheet2ToSheet1(spec.f, sh1);
    }

    const r = sb.nextRowNum();
    if (isMaxUr) rMaxUr = r;
    const rowCells = new Array(13).fill(null);
    rowCells[3] = { v: hdr, s: isMaxUr || isStatus ? S.TEXT_BOLD : S.TEXT };
    for (let c = 4; c <= 6; c++) rowCells[c] = { v: '', s: rowCells[3].s };
    rowCells[7] = spec;
    for (let c = 8; c <= 10; c++) rowCells[c] = { v: '', s: spec.s };
    if (isMaxUr) {
      rowCells[11] = { f: `IF(H${r}<=1,"${passWord}","${failWord}")`, t: 'str', v: (spec.v <= 1) ? passWord : failWord, s: (spec.v <= 1) ? S.BADGE_PASS : S.BADGE_FAIL };
    } else {
      rowCells[11] = { v: isStatus ? L('Overall Check', '整體檢核') : L('Sheet 1 Link', '聯動第 1 頁'), s: S.TEXT_C };
    }
    rowCells[12] = { v: '', s: rowCells[11].s };
    sb.addRow(rowCells, 20);
    sb.merge(4, r, 7, r);
    sb.merge(8, r, 11, r);
    sb.merge(12, r, 13, r);
  }

  sb.addBlankRow(10);
  const sec2 = new Array(13).fill(null);
  sec2[1] = { v: '2.0', s: S.YC_ITEM };
  sec2[3] = { v: L('CONCLUSION', '設計結論'), s: S.YC_SEC_TITLE };
  for (let c = 4; c <= 10; c++) sec2[c] = { v: '', s: S.YC_SEC_TITLE };
  const rSec2 = sb.addRow(sec2, 21);
  sb.merge(4, rSec2, 11, rSec2);

  const concRow = new Array(13).fill(null);
  const isPassFinal = rawSpecs[rawSpecs.length - 2] ? Number(rawSpecs[rawSpecs.length - 2].v) <= 1 : true;
  concRow[3] = {
    f: rMaxUr
      ? `IF(H${rMaxUr}<=1,"${L('All structural design checks comply with HKBD CoP Concrete 2013 requirements (Max UR = ', '全部結構驗算均滿足香港屋宇署 2013 混凝土守則要求（最大應力比 = ')}"&FIXED(H${rMaxUr},3,TRUE)&").","${L('Design fails one or more HKBD CoP Concrete 2013 checks (Max UR = ', '設計未能滿足香港屋宇署 2013 混凝土守則要求（最大應力比 = ')}"&FIXED(H${rMaxUr},3,TRUE)&"). Revise section or reinforcement.")`
      : undefined,
    t: 'str',
    v: isPassFinal
      ? L('All structural design checks comply with HKBD CoP Concrete 2013 requirements.', '全部結構驗算均滿足香港屋宇署 2013 混凝土守則要求。')
      : L('Design fails one or more HKBD CoP Concrete 2013 checks. Revise section or reinforcement.', '設計未能滿足香港屋宇署 2013 混凝土守則要求，請調整截面或配筋。'),
    s: S.NOTE
  };
  for (let c = 4; c <= 10; c++) concRow[c] = { v: '', s: S.NOTE };
  concRow[11] = rMaxUr
    ? { f: `IF(H${rMaxUr}<=1,"${passWord}","${failWord}")`, t: 'str', v: isPassFinal ? passWord : failWord, s: isPassFinal ? S.BANNER_PASS : S.BANNER_FAIL }
    : { v: passWord, s: S.BANNER_PASS };
  concRow[12] = { v: '', s: concRow[11].s };
  const rConc = sb.addRow(concRow, 32);
  sb.merge(4, rConc, 11, rConc);
  sb.merge(12, rConc, 13, rConc);

  return sb.toXml('portrait', false);
}

// ==================== LIVE STRAIN-COMPATIBILITY N-M ENVELOPE SHEET (COLUMN & WALL) ====================
function buildNMEnvelopeSheet(sheet1Name, config, lang, S) {
  const styleReg = S._reg;
  const meta = styleReg._lastMeta || {};
  const isZh = lang === 'zh';
  const L = (en, zh) => (isZh ? zh : en);
  const sh1 = `'${sheet1Name.replace(/'/g, "''")}'`;
  const xRatios = [0.06, 0.10, 0.14, 0.18, 0.22, 0.26, 0.30, 0.35, 0.40, 0.45, 0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.82, 0.90, 1.00, 1.15, 1.35, 1.65, 2.20];

  let maxCols = 13;
  for (const cfg of config) maxCols = Math.max(maxCols, 7 + cfg.layers.length * 2);
  const widths = [10, 12, 12, 12, 12, 13, 13, 14, 14, 14, 14, 14.5, 14.5];
  while (widths.length < maxCols) widths.push(14.5);

  const sb = new SheetBuilder(widths, styleReg, { colStart: 1, colEnd: maxCols, hasDividers: false, fitOnePage: false });
  sb.addYcTitleBlock({
    projectText: meta.projTitle || L('HKBD CoP Concrete 2013 — N-M Envelope', '香港屋宇署混凝土守則 2013 — N-M 曲線'),
    projectFormula: `${sh1}!F2`,
    structureText: meta.structTitle || 'RC-1',
    structureFormula: `${sh1}!F3`,
    pageNum: 2,
    lang,
    totalCols: maxCols
  });

  const ranges = [];
  for (const cfg of config) {
    sb.addBlankRow(6);
    sb.addMergedBanner(cfg.title, S.TITLE, maxCols, 21);
    const nL = cfg.layers.length;

    // Layer distance row & area row (live formulas from Sheet 1, remapped to YC cols!)
    const rDist = sb.nextRowNum();
    const distCells = [
      { v: L('Layer d_i (mm)', '鋼筋層位置 d_i'), s: S.LABEL }, { v: '', s: S.LABEL }, { v: '', s: S.LABEL },
      { v: 'B (mm)', s: S.LABEL }, { f: `${sh1}!${remapSingleSheet1Ref(cfg.bRef)}`, v: cfg.bVal, s: S.NUM1 },
      { v: 'H (mm)', s: S.LABEL }, { f: `${sh1}!${remapSingleSheet1Ref(cfg.hRef)}`, v: cfg.hVal, s: S.NUM1 }
    ];
    for (let i = 0; i < nL; i++) distCells.push({ f: remapSheet2ToSheet1(cfg.layers[i].distExpr(sh1), sh1), v: cfg.layers[i].distVal, s: S.NUM1 });
    sb.addRow(distCells, 20);

    const rArea = sb.nextRowNum();
    const areaCells = [
      { v: L('Layer A_i (mm²)', '鋼筋層面積 A_i'), s: S.LABEL }, { v: '', s: S.LABEL }, { v: '', s: S.LABEL },
      { v: 'Asc (mm²)', s: S.LABEL }, { f: `SUM(${colLetter(8)}${rArea}:${colLetter(7 + nL)}${rArea})`, v: cfg.AscVal, s: S.NUM1 },
      { v: 'Ac (mm²)', s: S.LABEL }, { f: `E${rDist}*G${rDist}`, v: cfg.bVal * cfg.hVal, s: S.NUM0 }
    ];
    for (let i = 0; i < nL; i++) areaCells.push({ f: remapSheet2ToSheet1(cfg.layers[i].areaExpr(sh1), sh1), v: cfg.layers[i].areaVal, s: S.NUM1 });
    sb.addRow(areaCells, 20);

    const hdrs = [
      { v: 'x / H', s: S.TBL_HDR_C },
      { v: 'N (kN)', s: S.TBL_HDR_R },
      { v: 'M (kNm)', s: S.TBL_HDR_R },
      { v: 'x (mm)', s: S.TBL_HDR_R },
      { v: 's (mm)', s: S.TBL_HDR_R },
      { v: 'Fc (kN)', s: S.TBL_HDR_R },
      { v: 'Mc (kNm)', s: S.TBL_HDR_R }
    ];
    for (let i = 0; i < nL; i++) hdrs.push({ v: `F_s${i + 1} (N)`, s: S.TBL_HDR_R });
    for (let i = 0; i < nL; i++) hdrs.push({ v: `M_s${i + 1} (Nmm)`, s: S.TBL_HDR_R });
    sb.addRow(hdrs, 21);

    const firstDataRow = sb.nextRowNum();
    const fcdR = `${sh1}!${remapSingleSheet1Ref(cfg.fcdRef)}`;
    const lamR = `${sh1}!${remapSingleSheet1Ref(cfg.lamRef)}`;
    const ecuR = `${sh1}!${remapSingleSheet1Ref(cfg.ecuRef)}`;
    const fydR = `${sh1}!${remapSingleSheet1Ref(cfg.fydRef)}`;
    const fStartCol = colLetter(8);
    const fEndCol = colLetter(7 + nL);
    const mStartCol = colLetter(8 + nL);
    const mEndCol = colLetter(7 + 2 * nL);

    sb.addRow([
      { v: 'Tension', s: S.TEXT_C },
      { f: `-(${fydR}*E${rArea})/1000`, v: cfg.env.points[0].N, s: S.NUM1 },
      { f: `0*E${rArea}`, v: 0, s: S.NUM1 },
      { f: `0*G${rDist}`, v: 0, s: S.NUM1 },
      { f: `0*G${rDist}`, v: 0, s: S.NUM1 },
      { f: `0*G${rDist}`, v: 0, s: S.NUM1 },
      { f: `0*G${rDist}`, v: 0, s: S.NUM1 }
    ], 19);

    for (let k = 0; k < xRatios.length; k++) {
      const ratio = xRatios[k];
      const r = sb.nextRowNum();
      const rowCells = [
        { v: ratio, s: S.INP_2 },
        { f: `F${r}+SUM(${fStartCol}${r}:${fEndCol}${r})/1000`, v: 0, s: S.NUM1_BOLD },
        { f: `MAX(0,G${r}+SUM(${mStartCol}${r}:${mEndCol}${r})/1000000)`, v: 0, s: S.NUM1_BOLD },
        { f: `A${r}*G${rDist}`, v: ratio * cfg.hVal, s: S.NUM1 },
        { f: `MIN(G${rDist},${lamR}*D${r})`, v: 0, s: S.NUM1 },
        { f: `(${fcdR}*E${rDist}*E${r})/1000`, v: 0, s: S.NUM1 },
        { f: `(F${r}*1000*(G${rDist}/2-E${r}/2))/1000000`, v: 0, s: S.NUM1 }
      ];
      for (let i = 0; i < nL; i++) {
        const dc = `${colLetter(8 + i)}${rDist}`;
        const ac = `${colLetter(8 + i)}${rArea}`;
        rowCells.push({
          f: `${ac}*(MAX(-${fydR},MIN(${fydR},${ecuR}*((D${r}-${dc})/D${r})*200000))-IF(${dc}<=E${r},${fcdR},0))`,
          v: 0, s: S.NUM0
        });
      }
      for (let i = 0; i < nL; i++) {
        const fc = `${colLetter(8 + i)}${r}`;
        const dc = `${colLetter(8 + i)}${rDist}`;
        rowCells.push({ f: `${fc}*(G${rDist}/2-${dc})`, v: 0, s: S.NUM0 });
      }
      sb.addRow(rowCells, 19);
    }

    sb.addRow([
      { v: 'Squash', s: S.TEXT_C },
      { f: `(${fcdR}*(G${rArea}-E${rArea})+${fydR}*E${rArea})/1000`, v: cfg.env.Nuz_kN, s: S.NUM1_BOLD },
      { f: `0*E${rArea}`, v: 0, s: S.NUM1 },
      { f: `G${rDist}*3`, v: cfg.hVal * 3, s: S.NUM1 },
      { f: `G${rDist}`, v: cfg.hVal, s: S.NUM1 },
      { f: `(${fcdR}*(G${rArea}-E${rArea}))/1000`, v: 0, s: S.NUM1 },
      { f: `0*G${rDist}`, v: 0, s: S.NUM1 }
    ], 19);

    const lastDataRow = sb.nextRowNum() - 1;
    ranges.push({ firstDataRow, lastDataRow });
  }

  return { xml: sb.toXml('landscape', false), ranges, printArea: sb.getPrintAreaRef() };
}

// Helper to add live Excel linear interpolation of Mcap(N) from Sheet 2 N-M Envelope
function addNMInterpSteps(ctx, labelPrefix, sh2Name, range, nCellRef, nVal, expectedMcap, expectedNbal, S) {
  const { addStep, L } = ctx;
  const sh2 = `'${sh2Name.replace(/'/g, "''")}'`;
  const nRng = `${sh2}!B${range.firstDataRow}:B${range.lastDataRow}`;
  const mRng = `${sh2}!C${range.firstDataRow}:C${range.lastDataRow}`;
  const nRows = range.lastDataRow - range.firstDataRow + 1;

  const rNbal = addStep(`${labelPrefix} — ${L('Balanced Axial Load (from N–M Curve)', '界限軸力 (來自 N-M 曲線)')}`, 'N_bal', '= MAX(0, INDEX(N_range, MATCH(MAX(M_range), M_range, 0)))', { f: `MAX(0,INDEX(${nRng},MATCH(MAX(${mRng}),${mRng},0)))`, v: expectedNbal, s: S.NUM1 }, 'kN', { f: `MAX(${mRng})`, v: 0, s: S.NUM1 }, { v: 'M_max (kNm)', s: S.TEXT_C });
  const rIdx = addStep(`${labelPrefix} — ${L('N–M Envelope Bracket Index', 'N-M 曲線插值區間索引')}`, 'k_idx', '= MIN(n−1, MAX(1, MATCH(N, N_range, 1)))', { f: `IF(OR(${nCellRef}<INDEX(${nRng},1),${nCellRef}>INDEX(${nRng},${nRows})),1,MIN(${nRows - 1},MAX(1,MATCH(${nCellRef},${nRng},1))))`, v: 10, s: S.NUM0 }, '—', { f: `INDEX(${nRng},D${ctx.sb.nextRowNum()})`, v: nVal, s: S.NUM1 }, { v: 'N₁ (kN)', s: S.TEXT_C });
  const rN2 = addStep(`${labelPrefix} — ${L('Upper Bracket Point (N₂, M₁, M₂)', '插值上界點 (N₂, M₁, M₂)')}`, 'N₂', '= INDEX(N_range, k+1) ; M₁, M₂ from N–M Sheet', { f: `INDEX(${nRng},D${rIdx}+1)`, v: nVal, s: S.NUM1 }, 'kN', { f: `INDEX(${mRng},D${rIdx})`, v: expectedMcap, s: S.NUM1 }, { v: 'M₁ (kNm)', s: S.TEXT_C });
  const rMcap = addStep(`${labelPrefix} — ${L('Interpolated Moment Resistance', '軸力對應抗彎承載力')}`, 'M_cap(N)', '= M₁ + ((N − N₁)/(N₂ − N₁))·(M₂ − M₁)', { f: `IF(OR(${nCellRef}>INDEX(${nRng},${nRows}),${nCellRef}<INDEX(${nRng},1)),0,MAX(0,IF(ABS(D${rN2}-F${rIdx})<0.001,MAX(F${rN2},INDEX(${mRng},D${rIdx}+1)),F${rN2}+((${nCellRef}-F${rIdx})/(D${rN2}-F${rIdx}))*(INDEX(${mRng},D${rIdx}+1)-F${rN2}))))`, v: expectedMcap, s: S.NUM1_BOLD }, 'kNm', { f: `INDEX(${mRng},D${rIdx}+1)`, v: expectedMcap, s: S.NUM1 }, { v: 'M₂ (kNm)', s: S.TEXT_C });
  return { rNbal, rMcap };
}

// ==================== MODULE 1: RC BEAM (WITH CL. 6.3 TORSION) ====================
function buildBeamWorkbook(d, res, lang, S) {
  const sheetNames = lang === 'zh' ? ['梁設計計算書', '構件總表數據'] : ['Beam Calc Sheet', 'Schedule Data'];
  const ctx = createSheetContext(lang, S, 'RC BEAM (Cl. 6.1.2 & Cl. 6.3)', '鋼筋混凝土梁 (Cl. 6.1.2 & Cl. 6.3)', d.ref);
  const { sb, L, passWord, failWord, naWord, addStep, addSectionHeader, addStressBlockSteps, addVcSteps, finalizeSummary } = ctx;
  const g = res.geometry, fl = res.flexure, sh = res.shear, tor = res.torsion, df = res.deflection, dt = res.detailing;
  const isFlanged = d.beamType === 'flanged';

  addSectionHeader('SECTION A. DESIGN INPUTS (BLUE CELLS = EDITABLE INPUTS)', 'A. 設計輸入參數 (藍色底格為可編輯輸入)');
  const rFcu = addStep(L('Concrete Cube Strength', '混凝土立方體強度'), 'f_cu', 'Concrete grade (C25–C80)', { v: d.fcu, s: S.INP_0 }, 'N/mm²', { v: '—', s: S.TEXT_C }, { v: 'Input', s: S.BADGE_INFO });
  const rFy = addStep(L('Main Rebar Yield Strength', '縱向主筋屈服強度'), 'f_y', 'f_yd = 0.87 × f_y (γ_m = 1.15)', { v: d.fy, s: S.INP_0 }, 'N/mm²', { f: `0.87*D${sb.nextRowNum()}`, v: 0.87 * d.fy, s: S.NUM1 }, { v: 'f_yd (MPa)', s: S.TEXT_C });
  const rFyv = addStep(L('Link Yield Strength', '箍筋屈服強度'), 'f_yv', 'f_yvd = 0.87 × f_yv', { v: d.fyv, s: S.INP_0 }, 'N/mm²', { f: `0.87*D${sb.nextRowNum()}`, v: 0.87 * d.fyv, s: S.NUM1 }, { v: 'f_yvd (MPa)', s: S.TEXT_C });
  const rCov = addStep(L('Nominal Cover', '混凝土保護層'), 'c', 'Nominal cover to links', { v: d.cover, s: S.INP_0 }, 'mm');
  const rBw = addStep(L('Beam Web Width', '梁腹板寬度'), 'b_w', 'Web breadth', { v: d.bw, s: S.INP_0 }, 'mm');
  const rBf = addStep(L('Effective Flange Width', '有效翼緣寬度'), 'b_f', isFlanged ? 'Flanged T/L-beam effective width' : 'Same as bw (Rectangular)', { v: isFlanged ? d.bf : d.bw, s: S.INP_0 }, 'mm', { f: isFlanged ? `MAX(D${rBw},D${sb.nextRowNum()})` : `D${rBw}`, v: g.bf, s: S.NUM0 }, { v: 'b_eff', s: S.TEXT_C });
  const rHf = addStep(L('Flange Thickness', '翼緣厚度'), 'h_f', isFlanged ? 'Slab/flange depth' : '0 (Rectangular)', { v: isFlanged ? d.hf : 0, s: S.INP_0 }, 'mm');
  const rH = addStep(L('Overall Beam Depth', '梁截面總高'), 'h', 'Overall depth', { v: d.h, s: S.INP_0 }, 'mm');
  const rSpan = addStep(L('Effective Span', '有效跨度'), 'L', 'L_mm = L × 1000', { v: d.span_m, s: S.INP_2 }, 'm', { f: `D${sb.nextRowNum()}*1000`, v: d.span_m * 1000, s: S.NUM0 }, { v: 'L_mm', s: S.TEXT_C });
  const rBaseLd = addStep(L('Basic Span/Depth Ratio (Rect)', '基本跨高比 (表 7.3)'), 'L/d_0', `Support: ${d.support} (20 simple / 26 cont / 7 cant)`, { v: d.support === 'cantilever' ? 7 : d.support === 'simple' ? 20 : 26, s: S.INP_1 }, '—');
  const rM = addStep(L('Design Bending Moment (ULS)', '設計彎矩 (ULS)'), 'M', 'M_Nmm = |M| × 10⁶', { v: d.M_kNm, s: S.INP_1 }, 'kNm', { f: `ABS(D${sb.nextRowNum()})*1000000`, v: Math.abs(d.M_kNm) * 1e6, s: S.NUM0 }, { v: 'N·mm', s: S.TEXT_C });
  const rV = addStep(L('Design Shear Force (ULS)', '設計剪力 (ULS)'), 'V', 'V_N = |V| × 10³', { v: d.V_kN, s: S.INP_1 }, 'kN', { f: `ABS(D${sb.nextRowNum()})*1000`, v: Math.abs(d.V_kN) * 1e3, s: S.NUM0 }, { v: 'N', s: S.TEXT_C });
  const rT = addStep(L('Design Torsion Moment (ULS)', '設計扭矩 (ULS)'), 'T', 'T_Nmm = |T| × 10⁶ (Cl. 6.3)', { v: d.T_kNm || 0, s: S.INP_2 }, 'kNm', { f: `ABS(D${sb.nextRowNum()})*1000000`, v: Math.abs(d.T_kNm || 0) * 1e6, s: S.NUM0 }, { v: 'N·mm', s: S.TEXT_C });
  const rNBot = addStep(L('Bottom Tension Bars Count', '底層受拉鋼筋支數'), 'n_bot', 'Number of bottom bars', { v: d.nBot, s: S.INP_0 }, 'nos');
  const rDiaBot = addStep(L('Bottom Bar Diameter', '底層鋼筋直徑'), 'Ø_bot', 'As,prov = n_bot × π·Ø²/4', { v: d.diaBot, s: S.INP_0 }, 'mm', { f: `D${rNBot}*PI()*D${sb.nextRowNum()}^2/4`, v: fl.AsProv, s: S.NUM0 }, { v: 'As,prov (mm²)', s: S.TEXT_C });
  const rNTop = addStep(L('Top Bars Count', '頂層受壓/架立鋼筋支數'), 'n_top', 'Number of top bars', { v: d.nTop, s: S.INP_0 }, 'nos');
  const rDiaTop = addStep(L('Top Bar Diameter', '頂層鋼筋直徑'), 'Ø_top', 'As\',prov = n_top × π·Ø²/4', { v: d.diaTop, s: S.INP_0 }, 'mm', { f: `D${rNTop}*PI()*D${sb.nextRowNum()}^2/4`, v: fl.AsPrimeProv, s: S.NUM0 }, { v: 'As\',prov (mm²)', s: S.TEXT_C });
  const rLegs = addStep(L('Shear Link Legs', '箍筋肢數'), 'n_legs', 'Number of link legs', { v: d.linkLegs, s: S.INP_0 }, 'legs');
  const rLinkDia = addStep(L('Shear Link Diameter', '箍筋直徑'), 'Ø_link', 'Closed stirrup diameter', { v: d.linkDia, s: S.INP_0 }, 'mm');
  const rLinkSp = addStep(L('Shear Link Spacing', '箍筋間距'), 's_v', 'Asv/sv_prov = n_legs·(πØ²/4) / s_v', { v: d.linkSpacing, s: S.INP_0 }, 'mm', { f: `(D${rLegs}*PI()*D${rLinkDia}^2/4)/MAX(1,D${sb.nextRowNum()})`, v: sh.AsvSvProv, s: S.NUM3 }, { v: 'mm²/mm', s: S.TEXT_C });

  sb.addBlankRow(8);
  addSectionHeader('SECTION B. STEP-BY-STEP CALCULATIONS (100% LIVE EXCEL FORMULAS)', 'B. 逐條詳細規範計算步驟 (100% Excel 實時公式)');

  // 1. FLEXURE
  sb.addMergedBanner(`1. ${L('FLEXURAL DESIGN', '抗彎設計')} — HK CoP 2013 Cl. 6.1.2.4 & Fig. 6.1`, S.CHK_HDR, 7, 20);
  const { rFcd, rLam, rKp } = addStressBlockSteps(rFcu, d.fcu);
  const rD = addStep(L('Effective Depth (Tension)', '有效高度 (受拉)'), 'd', '= h − c − Ø_link − Ø_bot/2', { f: `D${rH}-D${rCov}-D${rLinkDia}-D${rDiaBot}/2`, v: g.d, s: S.NUM1_BOLD }, 'mm', { f: `D${rCov}+D${rLinkDia}+D${rDiaTop}/2`, v: g.dPrime, s: S.NUM1 }, { v: 'd\' (mm)', s: S.TEXT_C });

  let rK, rZ, rX, rAsReq, rAsPrimeReq;
  if (isFlanged) {
    const rMf = addStep(L('Flange Moment Capacity', '翼緣抗彎承載力'), 'M_f', '= f_cd × b_eff × h_f × (d − h_f/2) / 10⁶', { f: `D${rFcd}*F${rBf}*D${rHf}*(D${rD}-D${rHf}/2)/1000000`, v: 0, s: S.NUM1 }, 'kNm', { f: `ABS(D${rM})`, v: Math.abs(d.M_kNm), s: S.NUM1 }, { f: `IF(ABS(D${rM})<=D${sb.nextRowNum()},"NA in Flange","NA in Web")`, t: 'str', v: fl.flangeGovernsWeb ? 'NA in Web' : 'NA in Flange', s: S.BADGE_INFO });
    const rMovh = addStep(L('Flange Overhang Moment', '翼緣挑出部分彎矩'), 'M_ovh', '= f_cd × (b_eff − b_w) × h_f × (d − h_f/2) / 10⁶', { f: `D${rFcd}*(F${rBf}-D${rBw})*D${rHf}*(D${rD}-D${rHf}/2)/1000000`, v: 0, s: S.NUM1 }, 'kNm');
    const rMweb = addStep(L('Web Residual Moment (if NA in Web)', '腹板分擔彎矩'), 'M_web', '= IF(M > M_f, M − M_ovh, M)', { f: `IF(ABS(D${rM})>D${rMf},ABS(D${rM})-D${rMovh},ABS(D${rM}))`, v: 0, s: S.NUM1 }, 'kNm');
    rK = addStep(L('Moment Factor K', '抗彎係數 K'), 'K', '= IF(M>M_f, M_web/(bw·d²·fcu), M/(b_eff·d²·fcu))', { f: `IF(ABS(D${rM})>D${rMf},(D${rMweb}*1000000)/(D${rBw}*D${rD}^2*D${rFcu}),F${rM}/(F${rBf}*D${rD}^2*D${rFcu}))`, v: fl.K, s: S.NUM4 }, '—', { f: `D${rKp}`, v: fl.kPrime, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=F${sb.nextRowNum()},"Singly","Doubly")`, t: 'str', v: fl.K <= fl.kPrime ? 'Singly' : 'Doubly', s: S.BADGE_INFO });
    rZ = addStep(L('Lever Arm z', '內力臂 z'), 'z', '= IF(K≤K\', MIN(0.95d, d·(0.5+√(0.25−K/(2·fcd/fcu)))), d·(1−λs·(x/d)_max/2))', { f: `IF(D${rK}<=D${rKp},MIN(0.95*D${rD},D${rD}*(0.5+SQRT(MAX(0,0.25-D${rK}/(2*(D${rFcd}/D${rFcu})))))),D${rD}*(1-D${rLam}*F${rLam}/2))`, v: fl.z, s: S.NUM1_BOLD }, 'mm');
    rX = addStep(L('Neutral Axis Depth x', '受壓區高度 x'), 'x', '= IF(K≤K\', 2·(d − z)/λ_s, (x/d)_max·d)', { f: `IF(D${rK}<=D${rKp},2*(D${rD}-D${rZ})/D${rLam},F${rLam}*D${rD})`, v: fl.x, s: S.NUM1 }, 'mm');
    const ecuVal = d.fcu <= 60 ? 0.0035 : Math.max(0.0026, 0.0035 - 0.00006 * Math.sqrt(d.fcu - 60));
    const fscCached = +Math.min(0.87 * d.fy, Math.max(0, ecuVal * ((fl.x - g.dPrime) / Math.max(1, fl.x)) * 200000)).toFixed(1);
    const rFsc = addStep(L('Compression Steel Stress (if Doubly)', '受壓鋼筋應力'), 'f_sc', '= MIN(f_yd, MAX(0, ε_cu·(x − d\')/x · 200000))', { f: `MIN(F${rFy},MAX(0,F${rKp}*((D${rX}-F${rD})/MAX(1,D${rX}))*200000))`, v: fscCached, s: S.NUM1 }, 'N/mm²');
    rAsPrimeReq = addStep(L('Required Compression Steel', '所需受壓鋼筋面積'), 'As\',req', '= IF(K>K\', MAX(0, (M_eff − K\'·fcu·b·d²)/(f_sc·(d−d\'))), 0)', { f: `IF(D${rK}>D${rKp},MAX(0,(IF(ABS(D${rM})>D${rMf},D${rMweb}*1000000-D${rKp}*D${rFcu}*D${rBw}*D${rD}^2,F${rM}-D${rKp}*D${rFcu}*F${rBf}*D${rD}^2))/MAX(1,D${rFsc}*(D${rD}-F${rD}))),0)`, v: fl.AsPrimeReq, s: S.NUM0_BOLD }, 'mm²', { f: `F${rDiaTop}`, v: fl.AsPrimeProv, s: S.NUM0 }, { v: 'As\',prov', s: S.TEXT_C });
    rAsReq = addStep(L('Required Tension Steel (Flexure)', '抗彎計算所需受拉鋼筋'), 'As,req', 'Flange overhang + web / singly or doubly', { f: `IF(ABS(D${rM})>D${rMf},IF(D${rK}<=D${rKp},(D${rMovh}*1000000)/(F${rFy}*(D${rD}-D${rHf}/2))+(D${rMweb}*1000000)/(F${rFy}*D${rZ}),(D${rMovh}*1000000)/(F${rFy}*(D${rD}-D${rHf}/2))+(D${rKp}*D${rFcu}*D${rBw}*D${rD}^2)/(F${rFy}*D${rZ})+(D${rAsPrimeReq}*D${rFsc})/F${rFy}),IF(D${rK}<=D${rKp},F${rM}/(F${rFy}*D${rZ}),(D${rKp}*D${rFcu}*F${rBf}*D${rD}^2)/(F${rFy}*D${rZ})+(D${rAsPrimeReq}*D${rFsc})/F${rFy}))`, v: fl.AsReq, s: S.NUM0_BOLD }, 'mm²');
  } else {
    rK = addStep(L('Moment Factor K', '抗彎係數 K'), 'K', '= M_Nmm / (b_w · d² · f_cu)', { f: `F${rM}/(D${rBw}*D${rD}^2*D${rFcu})`, v: fl.K, s: S.NUM4 }, '—', { f: `D${rKp}`, v: fl.kPrime, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=F${sb.nextRowNum()},"Singly","Doubly")`, t: 'str', v: fl.K <= fl.kPrime ? 'Singly' : 'Doubly', s: S.BADGE_INFO });
    rZ = addStep(L('Lever Arm z', '內力臂 z'), 'z', '= IF(K≤K\', MIN(0.95d, d·(0.5+√(0.25−K/(2·fcd/fcu)))), d·(1−λs·(x/d)_max/2))', { f: `IF(D${rK}<=D${rKp},MIN(0.95*D${rD},D${rD}*(0.5+SQRT(MAX(0,0.25-D${rK}/(2*(D${rFcd}/D${rFcu})))))),D${rD}*(1-D${rLam}*F${rLam}/2))`, v: fl.z, s: S.NUM1_BOLD }, 'mm');
    rX = addStep(L('Neutral Axis Depth x', '受壓區高度 x'), 'x', '= IF(K≤K\', 2·(d − z)/λ_s, (x/d)_max·d)', { f: `IF(D${rK}<=D${rKp},2*(D${rD}-D${rZ})/D${rLam},F${rLam}*D${rD})`, v: fl.x, s: S.NUM1 }, 'mm');
    const ecuVal = d.fcu <= 60 ? 0.0035 : Math.max(0.0026, 0.0035 - 0.00006 * Math.sqrt(d.fcu - 60));
    const fscCached = +Math.min(0.87 * d.fy, Math.max(0, ecuVal * ((fl.x - g.dPrime) / Math.max(1, fl.x)) * 200000)).toFixed(1);
    const rFsc = addStep(L('Compression Steel Stress (if Doubly)', '受壓鋼筋應力'), 'f_sc', '= MIN(f_yd, MAX(0, ε_cu·(x − d\')/x · 200000))', { f: `MIN(F${rFy},MAX(0,F${rKp}*((D${rX}-F${rD})/MAX(1,D${rX}))*200000))`, v: fscCached, s: S.NUM1 }, 'N/mm²');
    rAsPrimeReq = addStep(L('Required Compression Steel', '所需受壓鋼筋面積'), 'As\',req', '= IF(K>K\', MAX(0, (M − K\'·fcu·bw·d²)/(f_sc·(d−d\'))), 0)', { f: `IF(D${rK}>D${rKp},MAX(0,(F${rM}-D${rKp}*D${rFcu}*D${rBw}*D${rD}^2)/MAX(1,D${rFsc}*(D${rD}-F${rD}))),0)`, v: fl.AsPrimeReq, s: S.NUM0_BOLD }, 'mm²', { f: `F${rDiaTop}`, v: fl.AsPrimeProv, s: S.NUM0 }, { v: 'As\',prov', s: S.TEXT_C });
    rAsReq = addStep(L('Required Tension Steel (Flexure)', '抗彎計算所需受拉鋼筋'), 'As,req', '= IF(K≤K\', M/(fyd·z), K\'·fcu·bw·d²/(fyd·z) + As\'·fsc/fyd)', { f: `IF(D${rK}<=D${rKp},F${rM}/(F${rFy}*D${rZ}),(D${rKp}*D${rFcu}*D${rBw}*D${rD}^2)/(F${rFy}*D${rZ})+(D${rAsPrimeReq}*D${rFsc})/F${rFy})`, v: fl.AsReq, s: S.NUM0_BOLD }, 'mm²');
  }
  const minPct = isFlanged ? 0.0018 : 0.0013;
  const rAsMin = addStep(L('Min & Max Tension Steel (Table 9.1)', '最小與最大配筋面積'), 'As,min', `= ${(minPct * 100).toFixed(2)}%·bw·h ; As,max = 4%·bw·h`, { f: `${minPct}*D${rBw}*D${rH}`, v: fl.AsMin, s: S.NUM0 }, 'mm²', { f: `0.04*D${rBw}*D${rH}`, v: fl.AsMax, s: S.NUM0 }, { v: 'As,max', s: S.TEXT_C });
  const rAsDes = addStep(L('Design Required Tension Steel', '控制所需受拉鋼筋'), 'As,des', '= MAX(As,req, As,min)', { f: `MAX(D${rAsReq},D${rAsMin})`, v: fl.AsDesignReq, s: S.NUM0_BOLD }, 'mm²', { f: `F${rDiaBot}`, v: fl.AsProv, s: S.NUM0 }, { v: 'As,prov', s: S.TEXT_C });
  const rUrFlex = addStep(L('Flexural Utilization Ratio', '抗彎驗算應力比'), 'UR_flex', '= MAX(As,des/As,prov, As\',req/As\',prov, max-steel)', { f: `MAX(IF(F${rDiaBot}>0,D${rAsDes}/F${rDiaBot},9.99),IF(D${rAsPrimeReq}>0,IF(F${rDiaTop}>0,D${rAsPrimeReq}/F${rDiaTop},9.99),0),IF(F${rDiaBot}>F${rAsMin},F${rDiaBot}/F${rAsMin},0))`, v: fl.ur, s: urStyle(S, fl.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: fl.pass ? passWord : failWord, s: fl.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 2. SHEAR
  sb.addMergedBanner(`2. ${L('SHEAR CAPACITY & STIRRUPS', '抗剪承載力與箍筋設計')} — Cl. 6.1.2.5 & Table 6.3`, S.CHK_HDR, 7, 20);
  const rVmax = addStep(L('Design Shear Stress v & Crushing Limit', '設計剪應力 v 與限值 vmax'), 'v', '= V_N / (b_w · d) ≤ MIN(0.8·√fcu, 7.0)', { f: `F${rV}/(D${rBw}*D${rD})`, v: sh.v, s: S.NUM2_BOLD }, 'N/mm²', { f: `MIN(0.8*SQRT(D${rFcu}),7)`, v: sh.vMax, s: S.NUM2 }, { f: `IF(D${sb.nextRowNum()}<=F${sb.nextRowNum()},"${passWord}","FAIL CRUSH")`, t: 'str', v: sh.v <= sh.vMax ? passWord : 'FAIL CRUSH', s: sh.v <= sh.vMax ? S.BADGE_PASS : S.BADGE_FAIL });
  const { rVc } = addVcSteps('Shear', `F${rDiaBot}`, `D${rBw}`, `D${rD}`, rFcu, { rhoPct: Math.max(0.15, Math.min(3, 100 * fl.AsProv / (d.bw * g.d))), depthFactor: Math.max(0.67, Math.pow(400 / Math.max(50, g.d), 0.25)), fcuFactor: Math.pow(Math.min(40, Math.max(25, d.fcu)) / 25, 1 / 3), vc: sh.vc });
  const vrVal = d.fcu > 40 ? +(0.4 * Math.pow(d.fcu / 40, 2 / 3)).toFixed(4) : 0.4;
  const rVr = addStep(L('Minimum Shear Stress vr (Table 6.2 Note 2)', '最小箍筋應力 vr (表 6.2 註 2)'), 'v_r', '= IF(fcu>40, 0.4·(fcu/40)^(2/3), 0.40)', { f: `IF(D${rFcu}>40,0.4*(D${rFcu}/40)^(2/3),0.4)`, v: vrVal, s: S.NUM3 }, 'N/mm²', { f: `D${rVc}+D${sb.nextRowNum()}`, v: +(sh.vc + vrVal).toFixed(3), s: S.NUM3 }, { v: 'vc + vr', s: S.TEXT_C });
  const rAsvMin = addStep(L('Minimum Shear Links Asv/sv (Table 6.2)', '最小抗剪箍筋配筋率 (表 6.2)'), 'Asv/sv_0', '= v_r × b_w / f_yvd', { f: `(D${rVr}*D${rBw})/F${rFyv}`, v: +(vrVal * d.bw / (0.87 * d.fyv)).toFixed(3), s: S.NUM3 }, 'mm²/mm', { f: `MIN(0.75*D${rD},300)`, v: sh.maxLinkSpacing, s: S.NUM0 }, { v: 'sv,max (mm)', s: S.TEXT_C });
  const rAsvReq = addStep(L('Required Shear Links Asv/sv', '所需抗剪箍筋'), 'Asv/sv', '= IF(v>vc+vr, MAX(min, bw·(v−vc)/fyvd), min)', { f: `IF(D${rVmax}>F${rVr},MAX(D${rAsvMin},(D${rBw}*(D${rVmax}-D${rVc}))/F${rFyv}),D${rAsvMin})`, v: sh.AsvSvReq, s: S.NUM3_BOLD }, 'mm²/mm', { f: `F${rLinkSp}`, v: sh.AsvSvProv, s: S.NUM3 }, { v: 'Provided', s: S.TEXT_C });
  const rUrShear = addStep(L('Shear Utilization Ratio', '抗剪驗算應力比'), 'UR_V', '= MAX(v/vmax, Asv_req/Asv_prov, sv-check)', { f: `MAX(D${rVmax}/F${rVmax},IF(F${rLinkSp}>0,D${rAsvReq}/F${rLinkSp},9.99),IF(D${rLinkSp}>F${rAsvMin},D${rLinkSp}/F${rAsvMin},0))`, v: sh.ur, s: urStyle(S, sh.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: sh.pass ? passWord : failWord, s: sh.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 3. TORSION (CL. 6.3, TABLES 6.17–6.18)
  sb.addMergedBanner(`3. ${L('TORSION & SHEAR-TORSION DESIGN', '抗扭與剪扭組合設計')} — HK CoP 2013 Cl. 6.3, Tables 6.17 & 6.18`, S.CHK_HDR, 7, 20);
  const rHmin = addStep(L('Web Dimensions h_min / h_max', '截面最小 / 最大邊長'), 'h_min', '= MIN(bw, h) ; h_max = MAX(bw, h)', { f: `MIN(D${rBw},D${rH})`, v: tor.hMin, s: S.NUM0 }, 'mm', { f: `MAX(D${rBw},D${rH})`, v: tor.hMax, s: S.NUM0 }, { v: 'h_max (mm)', s: S.TEXT_C });
  const rX1 = addStep(L('Closed Link Cage Dimensions x1 / y1', '閉口箍筋中心尺寸 x1 / y1'), 'x₁', '= MIN(bw−2c−Ø, h−2c−Ø) ; y₁ = MAX(...)', { f: `MIN(MAX(20,D${rBw}-2*D${rCov}-D${rLinkDia}),MAX(20,D${rH}-2*D${rCov}-D${rLinkDia}))`, v: tor.x1, s: S.NUM1 }, 'mm', { f: `MAX(MAX(20,D${rBw}-2*D${rCov}-D${rLinkDia}),MAX(20,D${rH}-2*D${rCov}-D${rLinkDia}))`, v: tor.y1, s: S.NUM1 }, { v: 'y₁ (mm)', s: S.TEXT_C });
  const rVt = addStep(L('Torsional Shear Stress vt (Eq. 6.53)', '扭轉剪應力 vt'), 'v_t', '= 2·T_Nmm / [h_min²·(h_max − h_min/3)]', { f: `(2*F${rT})/(D${rHmin}^2*(F${rHmin}-D${rHmin}/3))`, v: tor.vt, s: S.NUM3_BOLD }, 'N/mm²', { f: `MIN(0.067*SQRT(D${rFcu}),0.4)`, v: tor.vtMin, s: S.NUM3 }, { f: `IF(F${rT}<=1,"${naWord}",IF(D${sb.nextRowNum()}>F${sb.nextRowNum()},"REINF REQ","NOMINAL"))`, t: 'str', v: !tor.active ? naWord : (tor.needsReinf ? 'REINF REQ' : 'NOMINAL'), s: !tor.active ? S.BADGE_INFO : (tor.needsReinf ? S.BADGE_WARN : S.BADGE_PASS) });
  const rVcomb = addStep(L('Combined Shear + Torsion (v + vt ≤ vtu)', '剪扭組合應力驗算'), 'v + v_t', '= v + v_t ≤ v_tu = MIN(0.8·√fcu, 7.0)', { f: `D${rVmax}+D${rVt}`, v: tor.vComb, s: S.NUM2_BOLD }, 'N/mm²', { f: `F${rVmax}`, v: tor.vtu, s: S.NUM2 }, { f: `IF(F${rT}<=1,"${naWord}",IF(D${sb.nextRowNum()}<=F${sb.nextRowNum()},"${passWord}","${failWord}"))`, t: 'str', v: !tor.active ? naWord : (tor.vComb <= tor.vtu ? passWord : failWord), s: !tor.active ? S.BADGE_INFO : (tor.vComb <= tor.vtu ? S.BADGE_PASS : S.BADGE_FAIL) });
  const rSmallLim = addStep(L('Small Section Ceiling (if y₁ < 550 mm)', '小截面抗扭上限 (y₁ < 550)'), 'v_t,lim', '= IF(y₁<550, v_tu·y₁/550, v_tu) (Cl. 6.3.4)', { f: `IF(F${rX1}<550,F${rVmax}*(F${rX1}/550),F${rVmax})`, v: tor.smallSectionLim, s: S.NUM2 }, 'N/mm²', { f: `D${rVt}`, v: tor.vt, s: S.NUM3 }, { f: `IF(F${rT}<=1,"${naWord}",IF(D${rVt}<=D${sb.nextRowNum()},"${passWord}","${failWord}"))`, t: 'str', v: !tor.active ? naWord : (tor.vt <= tor.smallSectionLim ? passWord : failWord), s: !tor.active ? S.BADGE_INFO : (tor.vt <= tor.smallSectionLim ? S.BADGE_PASS : S.BADGE_FAIL) });
  const rAsvTors = addStep(L('Closed Torsion Links (2 legs, Eq. 6.55)', '所需閉口抗扭箍筋'), 'Asv/sv_T', '= IF(vt>vt,min, T/(0.8·x₁·y₁·f_yvd), 0)', { f: `IF(AND(F${rT}>1,D${rVt}>F${rVt}),F${rT}/(0.8*D${rX1}*F${rX1}*F${rFyv}),0)`, v: tor.AsvSvTorsReq, s: S.NUM3_BOLD }, 'mm²/mm', { f: `(2*PI()*D${rLinkDia}^2/4)/MAX(1,D${rLinkSp})`, v: tor.AsvSvOuter2Prov, s: S.NUM3 }, { v: 'Outer 2L prov', s: S.TEXT_C });
  const rAsvComb = addStep(L('Combined Shear + Torsion Links Required', '剪扭合計所需箍筋'), 'Asv/sv_c', '= (Asv/sv)_shear + (Asv/sv)_tors', { f: `D${rAsvReq}+D${rAsvTors}`, v: tor.AsvSvCombReq, s: S.NUM3_BOLD }, 'mm²/mm', { f: `MIN(D${rX1},F${rX1}/2,200)`, v: tor.maxTorsLinkSpacing, s: S.NUM0 }, { v: 'sv,max,T (mm)', s: S.TEXT_C });
  const rAsTors = addStep(L('Additional Longitudinal Torsion Steel', '額外縱向抗扭鋼筋'), 'As,tors', '= (Asv/sv)_T · (fyv/fy) · (x₁ + y₁) (Eq. 6.56)', { f: `D${rAsvTors}*(D${rFyv}/D${rFy})*(D${rX1}+F${rX1})`, v: tor.AsTorsReq, s: S.NUM0_BOLD }, 'mm²', { f: `D${rAsDes}+D${rAsPrimeReq}+D${sb.nextRowNum()}`, v: tor.AsLongTotalReq, s: S.NUM0 }, { v: 'Total Long Req', s: S.TEXT_C });
  const rUrTors = addStep(L('Governing Torsion Utilization', '控制抗扭驗算應力比'), 'UR_T', '= MAX(crush, small-sec, comb-links, outer-2L, sv_T, long-steel)', { f: `IF(F${rT}<=1,0,MAX(D${rVcomb}/F${rVcomb},IF(F${rX1}<550,D${rVt}/MAX(0.01,D${rSmallLim}),0),IF(D${rVt}>F${rVt},MAX(IF(F${rLinkSp}>0,D${rAsvComb}/F${rLinkSp},9.99),IF(F${rAsvTors}>0,D${rAsvTors}/F${rAsvTors},9.99),IF(D${rLinkSp}>F${rAsvComb},D${rLinkSp}/MAX(1,F${rAsvComb}),0),IF(F${rDiaBot}+F${rDiaTop}>0,F${rAsTors}/(F${rDiaBot}+F${rDiaTop}),9.99)),0)))`, v: tor.ur, s: tor.active ? urStyle(S, tor.ur) : S.NUM3 }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(F${rT}<=1,"${naWord}",IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}"))`, t: 'str', v: !tor.active ? naWord : (tor.pass ? passWord : failWord), s: !tor.active ? S.BADGE_INFO : (tor.pass ? S.BADGE_PASS : S.BADGE_FAIL) });

  // 4. DEFLECTION
  sb.addMergedBanner(`4. ${L('DEFLECTION CONTROL (SPAN / DEPTH)', '撓度控制驗算 (跨高比)')} — Tables 7.3, 7.4 & 7.5`, S.CHK_HDR, 7, 20);
  const rBasicEff = addStep(L('Effective Basic Span/Depth Ratio', '有效基本跨高比'), 'Basic', isFlanged ? 'bw/bf ≤ 0.3 → 0.8×basic, else linear' : '= Basic Rect (Table 7.3)', { f: isFlanged ? `D${rBaseLd}*IF(D${rBw}/F${rBf}<=0.3,0.8,0.8+0.2*((D${rBw}/F${rBf}-0.3)/0.7))` : `D${rBaseLd}`, v: df.basicRatio, s: S.NUM2 }, '—');
  const rFs = addStep(L('Service Tension Steel Stress', '正常使用鋼筋應力'), 'f_s', '= (2/3)·fy·MIN(1, As,req / As,prov)', { f: `(2/3)*D${rFy}*MIN(1,D${rAsReq}/MAX(1,F${rDiaBot}))`, v: df.fs, s: S.NUM1 }, 'N/mm²', { f: `F${rM}/(F${rBf}*D${rD}^2)`, v: df.M_bd2, s: S.NUM2 }, { v: 'M/(b·d²)', s: S.TEXT_C });
  const rMft = addStep(L('Tension Modification Factor (Tbl 7.4)', '受拉鋼筋修正係數'), 'M_ft', '= MIN(2.0, MAX(0.55, 0.55+(477−fs)/(120·(0.9+M/bd²))))', { f: `MIN(2,MAX(0.55,0.55+(477-D${rFs})/(120*(0.9+F${rFs}))))`, v: df.Mft, s: S.NUM3 }, '—', { f: `MIN(1.5,1+(100*F${rDiaTop}/(F${rBf}*D${rD}))/(3+(100*F${rDiaTop}/(F${rBf}*D${rD}))))`, v: df.Mfc, s: S.NUM3 }, { v: 'M_fc (Tbl 7.5)', s: S.TEXT_C });
  const rAllowLd = addStep(L('Allowable vs Actual Span/Depth', '允許與實際跨高比'), 'L / d', 'Actual = L_mm / d ; Allow = Basic · Mft · Mfc', { f: `F${rSpan}/D${rD}`, v: df.actualSpanDepth, s: S.NUM1_BOLD }, '—', { f: `D${rBasicEff}*D${rMft}*F${rMft}`, v: df.allowSpanDepth, s: S.NUM1_BOLD }, { v: 'Allow L/d', s: S.TEXT_C });
  const rUrDefl = addStep(L('Deflection Utilization Ratio', '撓度驗算應力比'), 'UR_def', '= Actual(L/d) / Allow(L/d)', { f: `D${rAllowLd}/F${rAllowLd}`, v: df.ur, s: urStyle(S, df.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: df.pass ? passWord : failWord, s: df.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 5. DETAILING & ANCHORAGE
  sb.addMergedBanner(`5. ${L('CRACK CONTROL, BAR SPACING & ANCHORAGE', '裂縫控制、淨距與錨固長度')} — Cl. 7.2, Cl. 8.4 & Cl. 9.2`, S.CHK_HDR, 7, 20);
  const rClearSp = addStep(L('Single-Layer Clear Bar Spacing', '單排鋼筋淨距'), 's_clear', '= (bw − 2c − 2Ø_link − n·Ø_bot) / MAX(1, n−1)', { f: `IF(D${rNBot}>1,(D${rBw}-2*D${rCov}-2*D${rLinkDia}-D${rNBot}*D${rDiaBot})/(D${rNBot}-1),D${rBw}-2*D${rCov}-2*D${rLinkDia}-D${rDiaBot})`, v: dt.clearSpacing, s: S.NUM1 }, 'mm', { f: `MAX(D${rDiaBot},25)`, v: dt.minClearSpacing, s: S.NUM0 }, { v: 'Min clear (mm)', s: S.TEXT_C });
  const rMaxCrack = addStep(L('Max Crack Control Clear Spacing', '裂縫控制最大間距'), 's_max', '= MIN(300, MAX(150, ROUND(47000/MAX(160, fs), 0)))', { f: `MIN(300,MAX(150,ROUND(47000/MAX(160,D${rFs}),0)))`, v: dt.maxCrackSpacing, s: S.NUM0 }, 'mm', { f: `ROUND((0.87*D${rFy}*D${rDiaBot})/(4*0.5*SQRT(D${rFcu})),0)`, v: dt.lbdBot_mm, s: S.NUM0 }, { v: 'l_bd (mm)', s: S.TEXT_C });
  const urDetCached = Number.isFinite(dt.ur) ? dt.ur : (dt.pass ? +Math.min(0.95, dt.clearSpacing / dt.maxCrackSpacing).toFixed(3) : +(dt.spacingTooWide ? Math.max(1.01, dt.clearSpacing / dt.maxCrackSpacing) : Math.max(1.01, dt.minClearSpacing / Math.max(1, dt.clearSpacing))).toFixed(3));
  const rUrDet = addStep(L('Spacing & Crack Control UR', '間距與裂縫控制應力比'), 'UR_sp', 'Check s_min ≤ s_clear ≤ s_max', { f: `IF(D${rClearSp}>D${rMaxCrack},MAX(1.01,D${rClearSp}/D${rMaxCrack}),IF(D${rClearSp}<F${rClearSp},MAX(1.01,F${rClearSp}/MAX(1,D${rClearSp})),MIN(0.95,D${rClearSp}/D${rMaxCrack})))`, v: urDetCached, s: dt.pass ? S.UR_PASS : S.UR_FAIL }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: dt.pass ? passWord : failWord, s: dt.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  const { rRef, rTotal } = finalizeSummary([
    { name: L('Flexure Capacity', '抗彎承載力'), sym: 'UR_flex', clause: 'Cl. 6.1.2.4', ref: `D${rUrFlex}`, val: fl.ur, pass: fl.pass },
    { name: L('Shear Capacity & Links', '抗剪與箍筋'), sym: 'UR_V', clause: 'Cl. 6.1.2.5 / Tbl 6.3', ref: `D${rUrShear}`, val: sh.ur, pass: sh.pass },
    { name: L('Torsion & Shear-Torsion', '抗扭與剪扭組合'), sym: 'UR_T', clause: 'Cl. 6.3 / Tbl 6.17–18', ref: `D${rUrTors}`, val: tor.ur, pass: tor.pass, isNa: !tor.active, naExpr: `F${rT}<=1` },
    { name: L('Deflection (L/d)', '撓度跨高比'), sym: 'UR_def', clause: 'Tbl. 7.3–7.5', ref: `D${rUrDefl}`, val: df.ur, pass: df.pass },
    { name: L('Bar Spacing / Cracking', '間距與裂縫控制'), sym: 'UR_sp', clause: 'Cl. 7.2 / Cl. 9.2', ref: `D${rUrDet}`, val: urDetCached, pass: dt.pass }
  ], res.summary.pass, res.summary.maxUR, res.summary.governingCheck);

  const sheet2Xml = buildScheduleSheet(
    sheetNames[0],
    ['Ref', 'bw×h', 'fcu', 'M (kNm)', 'V (kN)', 'T (kNm)', 'As,req', 'As,prov', 'Asv/sv req', 'As,tors', 'Max UR', 'Status'],
    sh1 => [
      { f: `${sh1}!B${rRef}`, t: 'str', v: d.ref, s: S.TEXT_BOLD },
      { f: `${sh1}!D${rBw}&"x"&${sh1}!D${rH}`, t: 'str', v: `${d.bw}x${d.h}`, s: S.TEXT_C },
      { f: `${sh1}!D${rFcu}`, v: d.fcu, s: S.NUM0 },
      { f: `${sh1}!D${rM}`, v: d.M_kNm, s: S.NUM1 },
      { f: `${sh1}!D${rV}`, v: d.V_kN, s: S.NUM1 },
      { f: `${sh1}!D${rT}`, v: d.T_kNm || 0, s: S.NUM2 },
      { f: `${sh1}!D${rAsDes}`, v: fl.AsDesignReq, s: S.NUM0 },
      { f: `${sh1}!F${rDiaBot}`, v: fl.AsProv, s: S.NUM0 },
      { f: `${sh1}!D${rAsvComb}`, v: tor.AsvSvCombReq, s: S.NUM3 },
      { f: `${sh1}!D${rAsTors}`, v: tor.AsTorsReq, s: S.NUM0 },
      { f: `${sh1}!D${rTotal}`, v: res.summary.maxUR, s: urStyle(S, res.summary.maxUR) },
      { f: `IF(K3<=1,"${passWord}","${failWord}")`, t: 'str', v: res.summary.pass ? passWord : failWord, s: res.summary.pass ? S.BADGE_PASS : S.BADGE_FAIL }
    ], lang, S
  );

  return { sheetNames, engSb: sb, sheet3Xml: sheet2Xml };
}

// ==================== MODULE 2: RC SLAB ====================
function buildSlabWorkbook(d, res, lang, S) {
  const sheetNames = lang === 'zh' ? ['樓板設計計算書', '構件總表數據'] : ['Slab Calc Sheet', 'Schedule Data'];
  const ctx = createSheetContext(lang, S, 'RC SOLID SLAB (Table 6.6 & Cl. 6.1.3)', '鋼筋混凝土樓板 (表 6.6 & Cl. 6.1.3)', d.ref);
  const { sb, L, passWord, failWord, addStep, addSectionHeader, addStressBlockSteps, addVcSteps, finalizeSummary } = ctx;
  const g = res.geometry, ld = res.loading, fx = res.flexure.x, fyR = res.flexure.y, sh = res.shear, df = res.deflection, dt = res.detailing;
  const isTwoWay = g.slabType === 'two_way';

  addSectionHeader('SECTION A. DESIGN INPUTS (BLUE CELLS = EDITABLE INPUTS)', 'A. 設計輸入參數 (藍色底格為可編輯輸入)');
  const rFcu = addStep(L('Concrete Cube Strength', '混凝土立方體強度'), 'f_cu', 'Concrete grade', { v: d.fcu, s: S.INP_0 }, 'N/mm²');
  const rFy = addStep(L('Rebar Yield Strength', '鋼筋屈服強度'), 'f_y', 'f_yd = 0.87 × f_y', { v: d.fy, s: S.INP_0 }, 'N/mm²', { f: `0.87*D${sb.nextRowNum()}`, v: 0.87 * d.fy, s: S.NUM1 }, { v: 'f_yd', s: S.TEXT_C });
  const rCov = addStep(L('Nominal Cover', '保護層厚度'), 'c', 'Bottom / top cover', { v: d.cover, s: S.INP_0 }, 'mm');
  const rH = addStep(L('Slab Thickness', '樓板厚度'), 'h', 'Solid slab depth', { v: d.h, s: S.INP_0 }, 'mm');
  const rLx = addStep(L('Short Span lx', '短跨 lx'), 'l_x', 'lx_mm = lx × 1000', { v: d.lx_m, s: S.INP_2 }, 'm', { f: `D${sb.nextRowNum()}*1000`, v: d.lx_m * 1000, s: S.NUM0 }, { v: 'mm', s: S.TEXT_C });
  const rLy = addStep(L('Long Span ly', '長跨 ly'), 'l_y', 'Aspect ratio ly / lx', { v: d.ly_m, s: S.INP_2 }, 'm', { f: `D${sb.nextRowNum()}/MAX(0.2,D${rLx})`, v: g.aspectRatio, s: S.NUM2 }, { v: 'ly/lx', s: S.TEXT_C });
  const rGk = addStep(L('Dead Load Gk (incl. self-wt)', '恒載標準值 Gk'), 'G_k', 'Characteristic dead load', { v: d.gk_kPa, s: S.INP_2 }, 'kN/m²');
  const rQk = addStep(L('Imposed Load Qk', '活載標準值 Qk'), 'Q_k', 'Characteristic live load', { v: d.qk_kPa, s: S.INP_2 }, 'kN/m²');
  const rDiaX = addStep(L('Short-Span Bar Diameter', '短跨主筋直徑'), 'Ø_x', 'Outer layer (larger dx)', { v: d.diaX, s: S.INP_0 }, 'mm');
  const rSpX = addStep(L('Short-Span Bar Spacing', '短跨主筋間距'), 's_x', 'As,x_prov = (πØx²/4)·(1000/sx)', { v: d.spacingX, s: S.INP_0 }, 'mm', { f: `(PI()*D${rDiaX}^2/4)*(1000/D${sb.nextRowNum()})`, v: fx.AsProv, s: S.NUM0 }, { v: 'mm²/m', s: S.TEXT_C });
  const rDiaY = addStep(L('Long-Span / Dist. Bar Ø', '長跨/分佈筋直徑'), 'Ø_y', 'Inner layer', { v: d.diaY, s: S.INP_0 }, 'mm');
  const rSpY = addStep(L('Long-Span / Dist. Spacing', '長跨/分佈筋間距'), 's_y', 'As,y_prov = (πØy²/4)·(1000/sy)', { v: d.spacingY, s: S.INP_0 }, 'mm', { f: `(PI()*D${rDiaY}^2/4)*(1000/D${sb.nextRowNum()})`, v: fyR.AsProv, s: S.NUM0 }, { v: 'mm²/m', s: S.TEXT_C });

  // Bending moment coefficients as explicit Table 6.6 / 6.5 code inputs
  const bPosXVal = isTwoWay ? ld.betaSxPos : (d.oneWaySupport === 'simple' ? 0.125 : d.oneWaySupport === 'continuous' ? 0.086 : 0);
  const bNegXVal = isTwoWay ? ld.betaSxNeg : (d.oneWaySupport === 'cantilever' ? 0.500 : d.oneWaySupport === 'continuous' ? 0.086 : 0);
  const bVxVal = isTwoWay ? ((TABLE_6_6_CASES[d.edgeCase] || TABLE_6_6_CASES.case1).supportType === 'continuous' ? Math.min(0.55, 0.36 + 0.09 * (g.aspectRatio - 1)) : Math.min(0.45, 0.33 + 0.08 * (g.aspectRatio - 1))) : (d.oneWaySupport === 'cantilever' ? 1.0 : d.oneWaySupport === 'simple' ? 0.5 : 0.6);
  const rBPosX = addStep(L('Moment Coeff β_sx+ (Midspan X)', '短跨跨中彎矩係數'), 'β_sx+', isTwoWay ? `Table 6.6 (${d.edgeCase})` : `One-way (${d.oneWaySupport})`, { v: +bPosXVal.toFixed(4), s: S.INP_4 }, '—');
  const rBNegX = addStep(L('Moment Coeff β_sx− (Support X)', '短跨支座彎矩係數'), 'β_sx−', isTwoWay ? `Table 6.6 (${d.edgeCase})` : `One-way (${d.oneWaySupport})`, { v: +bNegXVal.toFixed(4), s: S.INP_4 }, '—');
  const rBPosY = addStep(L('Moment Coeff β_sy+ (Midspan Y)', '長跨跨中彎矩係數'), 'β_sy+', isTwoWay ? `Table 6.6 (${d.edgeCase})` : '0 (One-way)', { v: isTwoWay ? ld.betaSyPos : 0, s: S.INP_4 }, '—');
  const rBNegY = addStep(L('Moment Coeff β_sy− (Support Y)', '長跨支座彎矩係數'), 'β_sy−', isTwoWay ? `Table 6.6 (${d.edgeCase})` : '0 (One-way)', { v: isTwoWay ? ld.betaSyNeg : 0, s: S.INP_4 }, '—');
  const rBVx = addStep(L('Shear Force Coeff β_vx', '支座剪力係數'), 'β_vx', 'Table 6.7 / One-way shear factor', { v: +bVxVal.toFixed(4), s: S.INP_4 }, '—');
  const rBasic = addStep(L('Basic Span/Depth Ratio (Tbl 7.3)', '基本跨高比 (表 7.3)'), 'Basic', '26 cont / 20 simple / 7 cant', { v: df.basicRatio, s: S.INP_1 }, '—');

  sb.addBlankRow(8);
  addSectionHeader('SECTION B. STEP-BY-STEP CALCULATIONS (100% LIVE EXCEL FORMULAS)', 'B. 逐條詳細規範計算步驟 (100% Excel 實時公式)');

  // 1. LOADING & MOMENTS
  sb.addMergedBanner(`1. ${L('FACTORED LOADING & BENDING MOMENTS', '設計荷載與彎矩計算')} — Table 2.1 & Table 6.6`, S.CHK_HDR, 7, 20);
  const { rFcd, rKp } = addStressBlockSteps(rFcu, d.fcu);
  const rN = addStep(L('Factored UDL Load (Table 2.1)', '設計均佈荷載'), 'n', '= 1.4·Gk + 1.6·Qk', { f: `1.4*D${rGk}+1.6*D${rQk}`, v: ld.n_kPa, s: S.NUM2_BOLD }, 'kN/m²');
  const rMsxP = addStep(L('Short-Span Midspan & Support Moments', '短跨跨中與支座彎矩'), 'M_sx+', '= β_sx+ · n · lx² ; M_sx− = β_sx− · n · lx²', { f: `D${rBPosX}*D${rN}*D${rLx}^2`, v: ld.MsxPos, s: S.NUM2 }, 'kNm/m', { f: `D${rBNegX}*D${rN}*D${rLx}^2`, v: ld.MsxNeg, s: S.NUM2 }, { v: 'M_sx−', s: S.TEXT_C });
  const rMgovX = addStep(L('Governing Short-Span Moment', '短跨控制設計彎矩'), 'M_gov,x', '= MAX(M_sx+, M_sx−)', { f: `MAX(D${rMsxP},F${rMsxP})`, v: fx.Mgov, s: S.NUM2_BOLD }, 'kNm/m');
  const rMsyP = addStep(L('Long-Span Midspan & Support Moments', '長跨跨中與支座彎矩'), 'M_sy+', '= β_sy+ · n · lx² ; M_sy− = β_sy− · n · lx²', { f: `D${rBPosY}*D${rN}*D${rLx}^2`, v: ld.MsyPos, s: S.NUM2 }, 'kNm/m', { f: `D${rBNegY}*D${rN}*D${rLx}^2`, v: ld.MsyNeg, s: S.NUM2 }, { v: 'M_sy−', s: S.TEXT_C });
  const rMgovY = addStep(L('Governing Long-Span Moment', '長跨控制設計彎矩'), 'M_gov,y', '= MAX(M_sy+, M_sy−)', { f: `MAX(D${rMsyP},F${rMsyP})`, v: fyR.Mgov, s: S.NUM2_BOLD }, 'kNm/m');
  const rVx = addStep(L('Peak Edge Shear Force', '板邊最大設計剪力'), 'V_x', '= β_vx · n · lx', { f: `D${rBVx}*D${rN}*D${rLx}`, v: ld.Vx_kN_m, s: S.NUM1_BOLD }, 'kN/m');

  // 2. FLEXURE X & Y
  sb.addMergedBanner(`2. ${L('FLEXURAL DESIGN — SHORT SPAN (X) & LONG SPAN (Y)', '雙向抗彎配筋計算')} — Cl. 6.1.2.4`, S.CHK_HDR, 7, 20);
  const rDx = addStep(L('Effective Depths dx & dy', '有效高度 dx 與 dy'), 'd_x', '= h − c − Øx/2 ; dy = h − c − Øx − Øy/2', { f: `D${rH}-D${rCov}-D${rDiaX}/2`, v: g.dx, s: S.NUM1_BOLD }, 'mm', { f: `D${rH}-D${rCov}-D${rDiaX}-D${rDiaY}/2`, v: g.dy, s: S.NUM1_BOLD }, { v: 'd_y (mm)', s: S.TEXT_C });
  const rAsMin = addStep(L('Minimum Slab Steel (Table 9.1)', '最小配筋面積 (0.13%)'), 'As,min', '= 0.0013 × 1000 × h', { f: `0.0013*1000*D${rH}`, v: res.flexure.AsMin, s: S.NUM0 }, 'mm²/m');
  const rKx = addStep(L('Short-Span Moment Factor Kx', '短跨抗彎係數 Kx'), 'K_x', '= (M_gov,x × 10⁶) / (1000 · dx² · fcu)', { f: `(D${rMgovX}*1000000)/(1000*D${rDx}^2*D${rFcu})`, v: fx.K, s: S.NUM4 }, '—', { f: `D${rKp}`, v: fx.kPrime, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=F${sb.nextRowNum()},"${passWord}","THIN SLAB")`, t: 'str', v: !fx.tooThin ? passWord : 'THIN SLAB', s: !fx.tooThin ? S.BADGE_PASS : S.BADGE_FAIL });
  const rZx = addStep(L('Short-Span Lever Arm zx', '短跨內力臂 zx'), 'z_x', '= MIN(0.95·dx, dx·(0.5+√(0.25−MIN(Kx,K\')/(2fcd/fcu))))', { f: `MIN(0.95*D${rDx},D${rDx}*(0.5+SQRT(MAX(0.001,0.25-MIN(D${rKx},D${rKp})/(2*(D${rFcd}/D${rFcu}))))))`, v: fx.z, s: S.NUM1 }, 'mm');
  const rAsReqX = addStep(L('Short-Span Required Steel As,x', '短跨計算與設計配筋'), 'As,x', '= MAX(M_gov,x·10⁶ / (fyd·zx), As,min)', { f: `(D${rMgovX}*1000000)/(F${rFy}*D${rZx})`, v: fx.AsReq, s: S.NUM0 }, 'mm²/m', { f: `MAX(D${sb.nextRowNum()},D${rAsMin})`, v: fx.AsDesign, s: S.NUM0_BOLD }, { v: 'As,des,x', s: S.TEXT_C });
  const rUrFlexX = addStep(L('Short-Span Flexural UR', '短跨抗彎應力比'), 'UR_Mx', '= IF(Kx>K\', MAX(1.05, Kx/K\'), As,des,x / As,prov,x)', { f: `IF(D${rKx}>D${rKp},MAX(1.05,D${rKx}/D${rKp}),F${rAsReqX}/MAX(1,F${rSpX}))`, v: fx.ur, s: urStyle(S, fx.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: fx.pass ? passWord : failWord, s: fx.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  const rKy = addStep(L('Long-Span Moment Factor Ky', '長跨抗彎係數 Ky'), 'K_y', '= (M_gov,y × 10⁶) / (1000 · dy² · fcu)', { f: `(D${rMgovY}*1000000)/(1000*F${rDx}^2*D${rFcu})`, v: fyR.K, s: S.NUM4 }, '—', { f: `D${rKp}`, v: fyR.kPrime, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=F${sb.nextRowNum()},"${passWord}","THIN SLAB")`, t: 'str', v: !fyR.tooThin ? passWord : 'THIN SLAB', s: !fyR.tooThin ? S.BADGE_PASS : S.BADGE_FAIL });
  const rZy = addStep(L('Long-Span Lever Arm zy', '長跨內力臂 zy'), 'z_y', '= MIN(0.95·dy, dy·(0.5+√(0.25−MIN(Ky,K\')/(2fcd/fcu))))', { f: `MIN(0.95*F${rDx},F${rDx}*(0.5+SQRT(MAX(0.001,0.25-MIN(D${rKy},D${rKp})/(2*(D${rFcd}/D${rFcu}))))))`, v: fyR.z, s: S.NUM1 }, 'mm');
  const rAsReqY = addStep(L('Long-Span / Dist. Required Steel', '長跨/分佈計算與設計配筋'), 'As,y', '= MAX(M_gov,y·10⁶ / (fyd·zy), As,min)', { f: `IF(D${rMgovY}>0.01,(D${rMgovY}*1000000)/(F${rFy}*D${rZy}),0)`, v: fyR.AsReq, s: S.NUM0 }, 'mm²/m', { f: `MAX(D${sb.nextRowNum()},D${rAsMin})`, v: fyR.AsDesign, s: S.NUM0_BOLD }, { v: 'As,des,y', s: S.TEXT_C });
  const rUrFlexY = addStep(L('Long-Span / Dist. Flexural UR', '長跨抗彎應力比'), 'UR_My', '= IF(Ky>K\', MAX(1.05, Ky/K\'), As,des,y / As,prov,y)', { f: `IF(D${rKy}>D${rKp},MAX(1.05,D${rKy}/D${rKp}),F${rAsReqY}/MAX(1,F${rSpY}))`, v: fyR.ur, s: urStyle(S, fyR.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: fyR.pass ? passWord : failWord, s: fyR.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 3. SHEAR (NO LINKS)
  sb.addMergedBanner(`3. ${L('SLAB SHEAR WITHOUT LINKS', '樓板無箍筋抗剪驗算')} — Cl. 6.1.3 & Table 6.3`, S.CHK_HDR, 7, 20);
  const rVslab = addStep(L('Design Edge Shear Stress v', '板邊剪應力 v'), 'v', '= (V_x × 1000) / (1000 · dx) ≤ vmax', { f: `(D${rVx}*1000)/(1000*D${rDx})`, v: sh.v, s: S.NUM3_BOLD }, 'N/mm²', { f: `MIN(0.8*SQRT(D${rFcu}),7)`, v: sh.vMax, s: S.NUM2 }, { v: 'v_max', s: S.TEXT_C });
  const { rVc } = addVcSteps('Slab', `F${rSpX}`, '1000', `D${rDx}`, rFcu, { rhoPct: Math.max(0.15, Math.min(3, 100 * fx.AsProv / (1000 * g.dx))), depthFactor: Math.max(0.67, Math.pow(400 / Math.max(50, g.dx), 0.25)), fcuFactor: Math.pow(Math.min(40, Math.max(25, d.fcu)) / 25, 1 / 3), vc: sh.vc });
  const rUrShear = addStep(L('Slab Shear Utilization (v ≤ vc)', '樓板抗剪應力比'), 'UR_V', '= MAX(v / vc, v / vmax)', { f: `MAX(D${rVslab}/D${rVc},D${rVslab}/F${rVslab})`, v: sh.ur, s: urStyle(S, sh.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: sh.pass ? passWord : failWord, s: sh.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 4. DEFLECTION & SPACING
  sb.addMergedBanner(`4. ${L('DEFLECTION & BAR SPACING', '撓度與鋼筋間距驗算')} — Tables 7.3–7.4 & Cl. 9.3`, S.CHK_HDR, 7, 20);
  const rMdef = addStep(L('Moment for Deflection Check', '撓度驗算用彎矩'), 'M_def', '= IF(M_sx+ > 0, M_sx+, M_sx−)', { f: `IF(D${rMsxP}>0,D${rMsxP},F${rMsxP})`, v: ld.MsxPos > 0 ? ld.MsxPos : ld.MsxNeg, s: S.NUM2 }, 'kNm/m', { f: `(D${sb.nextRowNum()}*1000000)/(1000*D${rDx}^2)`, v: df.M_bd2, s: S.NUM2 }, { v: 'M/(b·dx²)', s: S.TEXT_C });
  const rAsDef = addStep(L('Required Steel at Deflection Moment', '撓度彎矩所需鋼筋'), 'As,def', '= (M_def × 10⁶) / (fyd · z_def)', { f: `(D${rMdef}*1000000)/(F${rFy}*MIN(0.95*D${rDx},D${rDx}*(0.5+SQRT(MAX(0.001,0.25-MIN((D${rMdef}*1000000)/(1000*D${rDx}^2*D${rFcu}),D${rKp})/(2*(D${rFcd}/D${rFcu})))))))`, v: fx.AsReq, s: S.NUM0 }, 'mm²/m');
  const rFs = addStep(L('Service Steel Stress fs & Factor Mft', '正常使用應力 fs 與係數 Mft'), 'f_s', '= (2/3)·fy·MIN(1, As,def/As,prov)', { f: `(2/3)*D${rFy}*MIN(1,D${rAsDef}/MAX(1,F${rSpX}))`, v: df.fs, s: S.NUM1 }, 'N/mm²', { f: `MIN(2,MAX(0.55,0.55+(477-D${sb.nextRowNum()})/(120*(0.9+F${rMdef}))))`, v: df.Mft, s: S.NUM3 }, { v: 'M_ft', s: S.TEXT_C });
  const rLd = addStep(L('Actual vs Allowable Span/Depth', '實際與允許跨高比'), 'lx / dx', 'Actual = lx_mm / dx ; Allow = Basic · Mft', { f: `F${rLx}/D${rDx}`, v: df.actualSpanDepth, s: S.NUM1_BOLD }, '—', { f: `D${rBasic}*F${rFs}`, v: df.allowSpanDepth, s: S.NUM1_BOLD }, { v: 'Allow', s: S.TEXT_C });
  const rUrDefl = addStep(L('Deflection Utilization Ratio', '撓度應力比'), 'UR_def', '= Actual / Allow', { f: `D${rLd}/F${rLd}`, v: df.ur, s: urStyle(S, df.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: df.pass ? passWord : failWord, s: df.pass ? S.BADGE_PASS : S.BADGE_FAIL });
  const rSpLim = addStep(L('Max Bar Spacing Limits (Cl. 9.3.1.1)', '最大鋼筋間距限值'), 's_max', 'X ≤ MIN(3dx, 300) ; Y ≤ MIN(3dy, 350)', { f: `MIN(3*D${rDx},300)`, v: dt.maxSpacingMain, s: S.NUM0 }, 'mm', { f: `MIN(3*F${rDx},350)`, v: dt.maxSpacingSec, s: S.NUM0 }, { v: 's_max,y', s: S.TEXT_C });
  const urSlabSpCached = dt.pass ? +Math.min(0.95, Math.max(d.spacingX / dt.maxSpacingMain, d.spacingY / dt.maxSpacingSec)).toFixed(3) : 1.05;
  const rUrSp = addStep(L('Bar Spacing Utilization Ratio', '間距驗算應力比'), 'UR_sp', '= MAX(sx/s_max,x, sy/s_max,y)', { f: `IF(AND(D${rSpX}<=D${rSpLim},D${rSpY}<=F${rSpLim}),MIN(0.95,MAX(D${rSpX}/D${rSpLim},D${rSpY}/F${rSpLim})),MAX(1.01,MAX(D${rSpX}/D${rSpLim},D${rSpY}/F${rSpLim})))`, v: urSlabSpCached, s: dt.pass ? S.UR_PASS : S.UR_FAIL }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: dt.pass ? passWord : failWord, s: dt.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  const { rRef, rTotal } = finalizeSummary([
    { name: L('Short-Span Flexure Mx', '短跨抗彎'), sym: 'UR_Mx', clause: 'Cl. 6.1.2.4', ref: `D${rUrFlexX}`, val: fx.ur, pass: fx.pass },
    { name: L('Long-Span / Dist. Steel My', '長跨/分佈筋'), sym: 'UR_My', clause: 'Cl. 9.3', ref: `D${rUrFlexY}`, val: fyR.ur, pass: fyR.pass },
    { name: L('Slab Shear (v ≤ vc)', '樓板無箍筋抗剪'), sym: 'UR_V', clause: 'Table 6.3', ref: `D${rUrShear}`, val: sh.ur, pass: sh.pass },
    { name: L('Deflection (lx/dx)', '撓度跨高比'), sym: 'UR_def', clause: 'Tbl. 7.3–7.4', ref: `D${rUrDefl}`, val: df.ur, pass: df.pass },
    { name: L('Bar Spacing Limit', '鋼筋間距限值'), sym: 'UR_sp', clause: 'Cl. 9.3.1.1', ref: `D${rUrSp}`, val: urSlabSpCached, pass: dt.pass }
  ], res.summary.pass, res.summary.maxUR, res.summary.governingCheck);

  const sheet2Xml = buildScheduleSheet(
    sheetNames[0],
    ['Ref', 'h (mm)', 'lx×ly (m)', 'fcu', 'n (kPa)', 'Mgov,x', 'As,x req/prov', 'v / vc', 'L/d act/all', 'Max UR', 'Status'],
    sh1 => [
      { f: `${sh1}!B${rRef}`, t: 'str', v: d.ref, s: S.TEXT_BOLD },
      { f: `${sh1}!D${rH}`, v: d.h, s: S.NUM0 },
      { f: `${sh1}!D${rLx}&"x"&${sh1}!D${rLy}`, t: 'str', v: `${d.lx_m}x${d.ly_m}`, s: S.TEXT_C },
      { f: `${sh1}!D${rFcu}`, v: d.fcu, s: S.NUM0 },
      { f: `${sh1}!D${rN}`, v: ld.n_kPa, s: S.NUM2 },
      { f: `${sh1}!D${rMgovX}`, v: fx.Mgov, s: S.NUM2 },
      { f: `${sh1}!F${rAsReqX}`, v: fx.AsDesign, s: S.NUM0 },
      { f: `${sh1}!D${rVslab}`, v: sh.v, s: S.NUM3 },
      { f: `${sh1}!D${rLd}`, v: df.actualSpanDepth, s: S.NUM1 },
      { f: `${sh1}!D${rTotal}`, v: res.summary.maxUR, s: urStyle(S, res.summary.maxUR) },
      { f: `IF(J3<=1,"${passWord}","${failWord}")`, t: 'str', v: res.summary.pass ? passWord : failWord, s: res.summary.pass ? S.BADGE_PASS : S.BADGE_FAIL }
    ], lang, S
  );

  return { sheetNames, engSb: sb, sheet3Xml: sheet2Xml };
}

// ==================== MODULE 3: RC COLUMN (WITH LIVE N-M ENVELOPE SHEET) ====================
function buildColumnWorkbook(d, res, lang, S) {
  const sheetNames = lang === 'zh' ? ['柱設計計算書', 'N-M 相關曲線'] : ['Column Calc Sheet', 'N-M Envelope'];
  const ctx = createSheetContext(lang, S, 'RC COLUMN (Cl. 6.2.1 & Table 6.11)', '鋼筋混凝土柱 (Cl. 6.2.1 & 表 6.11)', d.ref);
  const { sb, L, passWord, failWord, addStep, addSectionHeader, addStressBlockSteps, addVcSteps, finalizeSummary } = ctx;
  const g = res.geometry, rb = res.rebar, sl = res.slenderness, bx = res.biaxial, sh = res.shear, dt = res.detailing;
  const isMajorX = bx.biaxialAxis.startsWith('x');

  addSectionHeader('SECTION A. DESIGN INPUTS (BLUE CELLS = EDITABLE INPUTS)', 'A. 設計輸入參數 (藍色底格為可編輯輸入)');
  const rFcu = addStep(L('Concrete Cube Strength', '混凝土立方體強度'), 'f_cu', 'Concrete grade', { v: d.fcu, s: S.INP_0 }, 'N/mm²');
  const rFy = addStep(L('Main Bar Yield Strength', '縱向主筋屈服強度'), 'f_y', 'f_yd = 0.87 × f_y', { v: d.fy, s: S.INP_0 }, 'N/mm²', { f: `0.87*D${sb.nextRowNum()}`, v: 0.87 * d.fy, s: S.NUM1 }, { v: 'f_yd', s: S.TEXT_C });
  const rFyv = addStep(L('Link Yield Strength', '箍筋屈服強度'), 'f_yv', 'f_yvd = 0.87 × f_yv', { v: d.fyv, s: S.INP_0 }, 'N/mm²', { f: `0.87*D${sb.nextRowNum()}`, v: 0.87 * d.fyv, s: S.NUM1 }, { v: 'f_yvd', s: S.TEXT_C });
  const rCov = addStep(L('Nominal Cover', '保護層厚度'), 'c', 'Cover to links', { v: d.cover, s: S.INP_0 }, 'mm');
  const rB = addStep(L('Column Width b (parallel x-x)', '柱寬 b'), 'b', 'Width', { v: d.b, s: S.INP_0 }, 'mm');
  const rH = addStep(L('Column Depth h (perp. x-x)', '柱高 h'), 'h', 'Ac = b × h', { v: d.h, s: S.INP_0 }, 'mm', { f: `D${rB}*D${sb.nextRowNum()}`, v: g.Ac, s: S.NUM0 }, { v: 'Ac (mm²)', s: S.TEXT_C });
  const rL0 = addStep(L('Clear Height l₀', '柱淨高 l₀'), 'l₀', 'l₀_mm = l₀ × 1000', { v: d.l0_m, s: S.INP_2 }, 'm', { f: `D${sb.nextRowNum()}*1000`, v: d.l0_m * 1000, s: S.NUM0 }, { v: 'mm', s: S.TEXT_C });
  const rBetaX = addStep(L('Effective Height Factors βx / βy', '有效高度係數 βx / βy'), 'β_x', `Bracing: ${d.bracing} (short limit = ${sl.shortLimit})`, { v: d.betaX, s: S.INP_2 }, '—', { v: d.betaY, s: S.INP_2 }, { v: 'β_y (Input)', s: S.TEXT_C });
  const rShortLim = addStep(L('Short Column Slenderness Limit', '短柱長細比限值'), 'λ_lim', '15 (Braced) / 10 (Unbraced)', { v: sl.shortLimit, s: S.INP_0 }, '—');
  const rN = addStep(L('Factored Axial Load N', '設計軸力 N'), 'N', 'Ultimate axial compression', { v: d.N_kN, s: S.INP_1 }, 'kN');
  const rMx = addStep(L('Factored Major Moment Mx', '設計強軸彎矩 Mx'), 'M_x', 'About x-x axis', { v: d.Mx_kNm, s: S.INP_1 }, 'kNm');
  const rMy = addStep(L('Factored Minor Moment My', '設計弱軸彎矩 My'), 'M_y', 'About y-y axis', { v: d.My_kNm, s: S.INP_1 }, 'kNm');
  const rVx = addStep(L('Factored Shear Force Vx', '設計剪力 Vx'), 'V_x', 'Column shear', { v: d.Vx_kN, s: S.INP_1 }, 'kN');
  const rNX = addStep(L('Bars along b / h Faces (nX / nY)', '兩邊縱筋數 nX / nY'), 'n_X', 'Total perimeter bars = 2·nX + 2·MAX(0, nY−2)', { v: d.nX, s: S.INP_0 }, 'nos', { v: d.nY, s: S.INP_0 }, { v: 'n_Y (Input)', s: S.TEXT_C });
  const rBarDia = addStep(L('Main Bar Diameter', '縱向主筋直徑'), 'Ø_bar', 'A_bar = π·Ø²/4', { v: d.barDia, s: S.INP_0 }, 'mm', { f: `PI()*D${sb.nextRowNum()}^2/4`, v: Math.PI * d.barDia * d.barDia / 4, s: S.NUM1 }, { v: 'A_bar (mm²)', s: S.TEXT_C });
  const rLinkDia = addStep(L('Link Diameter & Spacing', '箍筋直徑與間距'), 'Ø_link', 'Closed links', { v: d.linkDia, s: S.INP_0 }, 'mm', { v: d.linkSpacing, s: S.INP_0 }, { v: 's_v (Input)', s: S.TEXT_C });

  sb.addBlankRow(8);
  addSectionHeader('SECTION B. STEP-BY-STEP CALCULATIONS (100% LIVE EXCEL FORMULAS)', 'B. 逐條詳細規範計算步驟 (100% Excel 實時公式)');

  const { rFcd, rLam, rKp } = addStressBlockSteps(rFcu, d.fcu);
  const rTotBars = addStep(L('Total Bars, Asc & Steel Ratio ρ', '縱筋總數、面積與配筋率'), 'A_sc', '= (2·nX + 2·MAX(0, nY−2)) × A_bar', { f: `(2*D${rNX}+2*MAX(0,F${rNX}-2))*F${rBarDia}`, v: rb.Asc, s: S.NUM0_BOLD }, 'mm²', { f: `(100*D${sb.nextRowNum()})/F${rH}`, v: rb.rhoPct, s: S.NUM2_BOLD }, { v: 'ρ (%)', s: S.TEXT_C });
  const rDEdge = addStep(L('Edge Distance d_edge & Effective h\' / b\'', '邊距與有效截面 h\' / b\''), 'd_edge', '= c + Ø_link + Ø_bar/2 ; h\' = h − d_edge', { f: `D${rCov}+D${rLinkDia}+D${rBarDia}/2`, v: d.cover + d.linkDia + d.barDia / 2, s: S.NUM1 }, 'mm', { f: `D${rH}-D${sb.nextRowNum()}`, v: g.hPrime, s: S.NUM1 }, { v: 'h\' (mm)', s: S.TEXT_C });
  const rBPrime = addStep(L('Minor Effective Depth b\'', '弱軸有效深度 b\''), 'b\'', '= b − d_edge', { f: `D${rB}-D${rDEdge}`, v: g.bPrime, s: S.NUM1 }, 'mm');

  // 1. AXIAL CAPS & LIVE N-M ENVELOPE LINK
  sb.addMergedBanner(`1. ${L('SQUASH LOAD & LIVE STRAIN-COMPATIBILITY N–M INTERACTION', '軸壓承載力與實時應變協調 N–M 曲線')} — Cl. 6.2.1.2 & Cl. 6.2.1.4`, S.CHK_HDR, 7, 20);
  const rNuz = addStep(L('Squash Load Nuz & Short Axial Cap', '極限軸壓 Nuz 與短柱軸壓上限'), 'N_uz', '= [fcd·(Ac−Asc) + fyd·Asc]/1000 ; N_cap = [0.4fcu(Ac−Asc)+0.75fyAsc]/1000', { f: `(D${rFcd}*(F${rH}-D${rTotBars})+F${rFy}*D${rTotBars})/1000`, v: bx.Nuz_kN, s: S.NUM1_BOLD }, 'kN', { f: `(0.4*D${rFcu}*(F${rH}-D${rTotBars})+0.75*D${rFy}*D${rTotBars})/1000`, v: bx.Ncap_kN, s: S.NUM1_BOLD }, { v: 'N_cap (kN)', s: S.TEXT_C });

  // Build Sheet 2 (Live Strain-Compatibility N-M Envelope for the governing axis)
  const nLayerCount = isMajorX ? Math.max(2, d.nY) : Math.max(2, d.nX);
  const nEndCount = isMajorX ? d.nX : d.nY;
  const depthRef = isMajorX ? `D${rH}` : `D${rB}`;
  const widthRef = isMajorX ? `D${rB}` : `D${rH}`;
  const layers = [];
  for (let i = 0; i < nLayerCount; i++) {
    const frac = i / (nLayerCount - 1);
    const isEnd = (i === 0 || i === nLayerCount - 1);
    const cnt = isEnd ? nEndCount : 2;
    const dEdgeVal = d.cover + d.linkDia + d.barDia / 2;
    const Hval = isMajorX ? d.h : d.b;
    layers.push({
      distExpr: sh1 => `${sh1}!D${rDEdge}+${frac.toFixed(6)}*(${sh1}!${depthRef}-2*${sh1}!D${rDEdge})`,
      areaExpr: sh1 => `${cnt}*${sh1}!F${rBarDia}`,
      distVal: +(dEdgeVal + frac * (Hval - 2 * dEdgeVal)).toFixed(1),
      areaVal: +(cnt * Math.PI * d.barDia * d.barDia / 4).toFixed(1)
    });
  }
  const nmSheet = buildNMEnvelopeSheet(sheetNames[0], [{
    title: L(`Governing Axis (${bx.biaxialAxis}) — 25-Point Strain-Compatibility N–M Envelope`, `控制軸向 (${bx.biaxialAxis}) — 25 點應變協調 N–M 曲線計算`),
    bRef: widthRef, hRef: depthRef,
    bVal: isMajorX ? d.b : d.h, hVal: isMajorX ? d.h : d.b,
    fcdRef: `D${rFcd}`, lamRef: `D${rLam}`, ecuRef: `F${rKp}`, fydRef: `F${rFy}`,
    AscVal: rb.Asc, layers, env: bx.activeEnv
  }], lang, S);

  const { rNbal, rMcap } = addNMInterpSteps(ctx, bx.biaxialAxis, sheetNames[1], nmSheet.ranges[0], `D${rN}`, d.N_kN, bx.Mcap_kNm, bx.Nbal_kN, S);

  // 2. SLENDERNESS & ADDITIONAL MOMENTS
  sb.addMergedBanner(`2. ${L('SLENDERNESS & ADDITIONAL MOMENTS', '長細比與附加二階彎矩')} — Cl. 6.2.1.1 & Cl. 6.2.1.3`, S.CHK_HDR, 7, 20);
  const rLex = addStep(L('Effective Heights l_ex & l_ey', '有效計算高度 l_ex 與 l_ey'), 'l_ex', '= β_x · l₀_mm ; l_ey = β_y · l₀_mm', { f: `D${rBetaX}*F${rL0}`, v: sl.lex_mm, s: S.NUM0 }, 'mm', { f: `F${rBetaX}*F${rL0}`, v: sl.ley_mm, s: S.NUM0 }, { v: 'l_ey (mm)', s: S.TEXT_C });
  const rSlend = addStep(L('Slenderness Ratios l_ex/h & l_ey/b', '長細比 l_ex/h 與 l_ey/b'), 'λ_x', 'Short if ≤ λ_lim (15 braced / 10 unbraced)', { f: `D${rLex}/D${rH}`, v: sl.slendX, s: S.NUM1_BOLD }, '—', { f: `F${rLex}/D${rB}`, v: sl.slendY, s: S.NUM1_BOLD }, { f: `IF(MAX(D${sb.nextRowNum()},F${sb.nextRowNum()})>D${rShortLim},"SLENDER","SHORT")`, t: 'str', v: sl.isSlender ? 'SLENDER' : 'SHORT', s: sl.isSlender ? S.BADGE_WARN : S.BADGE_PASS });
  const rKred = addStep(L('Slender Reduction Factor K (Eq. 6.45)', '細長折減係數 K'), 'K', '= MIN(1, MAX(0.1, (N_uz − N)/(N_uz − N_bal)))', { f: `MIN(1,MAX(0.1,(D${rNuz}-D${rN})/MAX(1,D${rNuz}-D${rNbal})))`, v: sl.Kx, s: S.NUM3 }, '—');
  const rMadd = addStep(L('Additional Slender Moments Madd,x / y', '細長附加彎矩 Madd,x / y'), 'M_add,x', '= IF(λ>λ_lim, N·(1/2000)·(le/min(b,h))²·K·h/1000, 0)', { f: `IF(D${rSlend}>D${rShortLim},(D${rN}*(1/2000)*(D${rLex}/MIN(D${rB},D${rH}))^2*D${rKred}*D${rH})/1000,0)`, v: sl.MaddX_kNm, s: S.NUM1 }, 'kNm', { f: `IF(F${rSlend}>D${rShortLim},(D${rN}*(1/2000)*(F${rLex}/MIN(D${rB},D${rH}))^2*D${rKred}*D${rB})/1000,0)`, v: sl.MaddY_kNm, s: S.NUM1 }, { v: 'M_add,y', s: S.TEXT_C });
  const rMmin = addStep(L('Min Eccentricity Moments (Cl. 6.2.1.2)', '最小偏心彎矩'), 'M_min,x', '= N × MIN(0.05·h, 20) / 1000', { f: `(D${rN}*MIN(0.05*D${rH},20))/1000`, v: sl.MminX_kNm, s: S.NUM1 }, 'kNm', { f: `(D${rN}*MIN(0.05*D${rB},20))/1000`, v: sl.MminY_kNm, s: S.NUM1 }, { v: 'M_min,y', s: S.TEXT_C });
  const rMdes = addStep(L('Total Design Moments Mdes,x / Mdes,y', '總設計彎矩 Mdes,x / y'), 'M_des,x', '= MAX(|Mx| + Madd,x, Mmin,x)', { f: `MAX(ABS(D${rMx})+D${rMadd},D${rMmin})`, v: sl.MdesX, s: S.NUM1_BOLD }, 'kNm', { f: `MAX(ABS(D${rMy})+F${rMadd},F${rMmin})`, v: sl.MdesY, s: S.NUM1_BOLD }, { v: 'M_des,y', s: S.TEXT_C });

  // 3. BIAXIAL INTERACTION (TABLE 6.11)
  sb.addMergedBanner(`3. ${L('BIAXIAL BENDING INTERACTION', '雙向壓彎驗算')} — Cl. 6.2.1.4 & Table 6.11`, S.CHK_HDR, 7, 20);
  const rNRat = addStep(L('Axial Load Ratio N / (b·h·fcu)', '軸壓比 N/(b·h·fcu)'), 'n_ratio', '= (N × 1000) / (b · h · f_cu)', { f: `(D${rN}*1000)/(F${rH}*D${rFcu})`, v: +(d.N_kN * 1000 / (d.b * d.h * d.fcu)).toFixed(3), s: S.NUM3 }, '—');
  // Exact piecewise linear interpolation of Table 6.11!
  const rBeta = addStep(L('Biaxial Coefficient β (Table 6.11)', '雙向彎矩係數 β'), 'β', 'Piecewise Table 6.11 (0→1.00 to 0.6→0.30)', { f: `IF(D${rNRat}<=0,1,IF(D${rNRat}<=0.1,1-1.2*D${rNRat},IF(D${rNRat}<=0.2,0.88-1.1*(D${rNRat}-0.1),IF(D${rNRat}<=0.3,0.77-1.2*(D${rNRat}-0.2),IF(D${rNRat}<=0.4,0.65-1.2*(D${rNRat}-0.3),IF(D${rNRat}<=0.5,0.53-1.1*(D${rNRat}-0.4),IF(D${rNRat}<=0.6,0.42-1.2*(D${rNRat}-0.5),0.3)))))))`, v: bx.betaBiax, s: S.NUM3_BOLD }, '—');
  const rMeq = addStep(L(`Equivalent Uniaxial Moment (${bx.biaxialAxis})`, `等效單向彎矩 (${bx.biaxialAxis})`), 'M_eq', isMajorX ? '= M_des,x + β·(h\'/b\')·M_des,y' : '= M_des,y + β·(b\'/h\')·M_des,x', { f: isMajorX ? `D${rMdes}+D${rBeta}*(F${rDEdge}/D${rBPrime})*F${rMdes}` : `F${rMdes}+D${rBeta}*(D${rBPrime}/F${rDEdge})*D${rMdes}`, v: bx.Meq_kNm, s: S.NUM1_BOLD }, 'kNm', { f: `D${rMcap}`, v: bx.Mcap_kNm, s: S.NUM1_BOLD }, { v: 'M_cap(N)', s: S.TEXT_C });
  const rUrNM = addStep(L('N–M Biaxial Utilization Ratio', '壓彎相關應力比'), 'UR_NM', '= M_eq / M_cap(N) (and N ≤ N_uz)', { f: `IF(D${rN}>D${rNuz},9.99,MAX(IF(AND(D${rN}/MAX(1,F${rNuz})>1,D${rMeq}<=D${rMmin}),D${rN}/MAX(1,F${rNuz}),0),IF(D${rMcap}>0.1,D${rMeq}/D${rMcap},IF(D${rMeq}>0,9.99,D${rN}/MAX(1,F${rNuz})))))`, v: bx.ur, s: urStyle(S, bx.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: bx.pass ? passWord : failWord, s: bx.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 4. COLUMN SHEAR & HK CL. 9.5 DETAILING
  sb.addMergedBanner(`4. ${L('COLUMN SHEAR & HK DETAILING', '柱抗剪與香港 Cl. 9.5 構造檢核')} — Cl. 6.2.1.5 & Cl. 9.5`, S.CHK_HDR, 7, 20);
  const rVcol = addStep(L('Column Shear Stress v & vmax', '柱設計剪應力 v'), 'v', '= (|Vx| × 1000) / (b · h\') ≤ vmax', { f: `(ABS(D${rVx})*1000)/(D${rB}*F${rDEdge})`, v: sh.v, s: S.NUM2_BOLD }, 'N/mm²', { f: `MIN(0.8*SQRT(D${rFcu}),7)`, v: sh.vMax, s: S.NUM2 }, { v: 'v_max', s: S.TEXT_C });
  const { rVc } = addVcSteps('Col', `D${rTotBars}/2`, `D${rB}`, `F${rDEdge}`, rFcu, { rhoPct: Math.max(0.15, Math.min(3, 50 * rb.Asc / (d.b * g.hPrime))), depthFactor: Math.max(0.67, Math.pow(400 / Math.max(50, g.hPrime), 0.25)), fcuFactor: Math.pow(Math.min(40, Math.max(25, d.fcu)) / 25, 1 / 3), vc: sh.vcBase });
  const rVcPr = addStep(L('Axial-Enhanced Shear Strength vc\'', '軸壓增強混凝土抗剪強度'), 'v_c\'', '= vc + MIN(vmax−vc, MAX(0, 0.6·(N/Ac)·MIN(1, Vx·h/Mdes,x)))', { f: `D${rVc}+MAX(0,MIN(F${rVcol}-D${rVc},0.6*((D${rN}*1000)/F${rH})*IF(D${rMdes}>1,MIN(1,(ABS(D${rVx})*(D${rH}/1000))/D${rMdes}),0)))`, v: sh.vcPrime, s: S.NUM3_BOLD }, 'N/mm²');
  const rColLinks = addStep(L('Column Shear Links Req vs Prov', '柱抗剪箍筋所需與實配'), 'Asv/sv', 'Req = IF(v>vc\'+0.4, b·(v−vc\')/fyvd, 0)', { f: `IF(D${rVcol}>D${rVcPr}+0.4,(D${rB}*(D${rVcol}-D${rVcPr}))/F${rFyv},0)`, v: sh.AsvSvReq, s: S.NUM3 }, 'mm²/mm', { f: `(2*PI()*D${rLinkDia}^2/4)/MAX(1,F${rLinkDia})`, v: sh.AsvSvProv, s: S.NUM3 }, { v: 'Prov 2L', s: S.TEXT_C });
  const rUrShear = addStep(L('Column Shear Utilization Ratio', '柱抗剪應力比'), 'UR_V', '= MAX(v/vmax, link/vc\' check)', { f: `MAX(D${rVcol}/F${rVcol},IF(D${rColLinks}>0,D${rColLinks}/MAX(0.01,F${rColLinks}),D${rVcol}/MAX(0.1,D${rVcPr}+0.4)))`, v: sh.ur, s: urStyle(S, sh.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: sh.pass ? passWord : failWord, s: sh.pass ? S.BADGE_PASS : S.BADGE_FAIL });
  const rMaxLSp = addStep(L('HK Link Limits (Cl. 9.5.2)', '香港柱箍筋限值'), 's_v,max', 'Ø_link ≥ MAX(6, Ø/4) ; sv ≤ MIN(12Ø, b, h, 300)', { f: `MIN(12*D${rBarDia},D${rB},D${rH},300)`, v: dt.maxLinkSp, s: S.NUM0 }, 'mm', { f: `MAX(6,ROUND(D${rBarDia}/4+0.49,0))`, v: dt.minLinkDia, s: S.NUM0 }, { v: 'Min Ø (mm)', s: S.TEXT_C });
  const rUrDet = addStep(L('HK Detailing & Slenderness UR', '構造與長細比應力比'), 'UR_det', '0.8% ≤ ρ ≤ 6.0% (Cl. 9.5.1), Ø_link, sv, λ ≤ 60', { f: `IF(AND(F${rTotBars}>=0.8,F${rTotBars}<=6,D${rLinkDia}>=F${rMaxLSp},F${rLinkDia}<=D${rMaxLSp},MAX(D${rSlend},F${rSlend})<=60),MIN(0.95,F${rTotBars}/6),1.05)`, v: dt.pass ? Math.min(0.95, rb.rhoPct / 6) : 1.05, s: dt.pass ? S.UR_PASS : S.UR_FAIL }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: dt.pass ? passWord : failWord, s: dt.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  finalizeSummary([
    { name: L(`N–M Biaxial (${bx.biaxialAxis})`, `雙向壓彎 (${bx.biaxialAxis})`), sym: 'UR_NM', clause: 'Cl. 6.2.1.4 / Tbl 6.11', ref: `D${rUrNM}`, val: bx.ur, pass: bx.pass },
    { name: L('Column Shear', '柱抗剪'), sym: 'UR_V', clause: 'Cl. 6.2.1.5', ref: `D${rUrShear}`, val: sh.ur, pass: sh.pass },
    { name: L('HK Detailing & Slenderness', '香港 Cl. 9.5 構造'), sym: 'UR_det', clause: 'Cl. 9.5.1 (0.8%–6.0%)', ref: `D${rUrDet}`, val: dt.pass ? Math.min(0.95, rb.rhoPct / 6) : 1.05, pass: dt.pass }
  ], res.summary.pass, res.summary.maxUR, res.summary.governingCheck);

  return { sheetNames, engSb: sb, sheet3Xml: nmSheet.xml };
}

// ==================== LIVE CIRCULAR-SEGMENT N-M ENVELOPE SHEET (CIRCULAR COLUMN) ====================
function buildCircularNMEnvelopeSheet(sheet1Name, cfg, lang, S) {
  const styleReg = S._reg;
  const meta = styleReg._lastMeta || {};
  const isZh = lang === 'zh';
  const L = (en, zh) => (isZh ? zh : en);
  const sh1 = `'${sheet1Name.replace(/'/g, "''")}'`;
  const xRatios = [0.06, 0.10, 0.14, 0.18, 0.22, 0.26, 0.30, 0.35, 0.40, 0.45, 0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.82, 0.90, 1.00, 1.15, 1.35, 1.65, 2.20];
  const nB = cfg.bars.length;
  const maxCols = Math.max(13, 8 + nB * 2);
  const widths = [10, 12, 12, 11, 11, 10, 12, 12, 12, 12, 12, 12, 14];
  while (widths.length < maxCols) widths.push(14);

  const sb = new SheetBuilder(widths, styleReg, { colStart: 1, colEnd: maxCols, hasDividers: false, fitOnePage: false });
  sb.addYcTitleBlock({
    projectText: meta.projTitle || L('HKBD CoP Concrete 2013 — Circular Column N-M', '香港屋宇署混凝土守則 2013 — 圓柱 N-M'),
    projectFormula: `${sh1}!F2`,
    structureText: meta.structTitle || 'CC-1',
    structureFormula: `${sh1}!F3`,
    pageNum: 2,
    lang,
    totalCols: maxCols
  });
  sb.addBlankRow(6);
  sb.addMergedBanner(cfg.title, S.TITLE, maxCols, 21);

  const rDist = sb.nextRowNum();
  const distCells = [
    { v: L('Bar d_i (mm)', '鋼筋距離 d_i'), s: S.LABEL },
    { v: 'D (mm)', s: S.LABEL }, { f: `${sh1}!${remapSingleSheet1Ref(cfg.dRef)}`, v: cfg.D, s: S.NUM1 },
    { v: 'R (mm)', s: S.LABEL }, { f: `C${rDist}/2`, v: cfg.D / 2, s: S.NUM1 },
    { v: 'rs (mm)', s: S.LABEL }, { f: `${sh1}!${remapSingleSheet1Ref(cfg.rsRef)}`, v: cfg.rs, s: S.NUM1 },
    { v: 'd_i →', s: S.LABEL }
  ];
  for (let i = 0; i < nB; i++) {
    distCells.push({
      f: `E${rDist}-G${rDist}*COS(2*PI()*${i + 0.5}/${nB})`,
      v: +cfg.bars[i].dist.toFixed(1),
      s: S.NUM1
    });
  }
  sb.addRow(distCells, 20);

  const rArea = sb.nextRowNum();
  const fStartCol = colLetter(9);
  const fEndCol = colLetter(8 + nB);
  const mStartCol = colLetter(9 + nB);
  const mEndCol = colLetter(8 + 2 * nB);
  const areaCells = [
    { v: L('Bar A_i (mm²)', '單根面積 A_i'), s: S.LABEL },
    { v: 'Ac (mm²)', s: S.LABEL }, { f: `PI()*C${rDist}^2/4`, v: Math.round(Math.PI * cfg.D * cfg.D / 4), s: S.NUM0 },
    { v: 'Asc (mm²)', s: S.LABEL }, { f: `SUM(${fStartCol}${rArea}:${fEndCol}${rArea})`, v: cfg.Asc, s: S.NUM1 },
    { v: 'n bars', s: S.LABEL }, { v: nB, s: S.NUM0 },
    { v: 'A_i →', s: S.LABEL }
  ];
  for (let i = 0; i < nB; i++) {
    areaCells.push({
      f: `${sh1}!${remapSingleSheet1Ref(cfg.aBarRef)}`,
      v: +cfg.bars[i].area.toFixed(1),
      s: S.NUM1
    });
  }
  sb.addRow(areaCells, 20);

  const hdrs = [
    { v: 'x / D', s: S.TBL_HDR_C },
    { v: 'N (kN)', s: S.TBL_HDR_R },
    { v: 'M (kNm)', s: S.TBL_HDR_R },
    { v: 'x (mm)', s: S.TBL_HDR_R },
    { v: 's (mm)', s: S.TBL_HDR_R },
    { v: 'φ (rad)', s: S.TBL_HDR_R },
    { v: 'Fc (kN)', s: S.TBL_HDR_R },
    { v: 'Mc (kNm)', s: S.TBL_HDR_R }
  ];
  for (let i = 0; i < nB; i++) hdrs.push({ v: `F_s${i + 1} (N)`, s: S.TBL_HDR_R });
  for (let i = 0; i < nB; i++) hdrs.push({ v: `M_s${i + 1} (Nmm)`, s: S.TBL_HDR_R });
  sb.addRow(hdrs, 21);

  const firstDataRow = sb.nextRowNum();
  const fcdR = `${sh1}!${remapSingleSheet1Ref(cfg.fcdRef)}`;
  const lamR = `${sh1}!${remapSingleSheet1Ref(cfg.lamRef)}`;
  const ecuR = `${sh1}!${remapSingleSheet1Ref(cfg.ecuRef)}`;
  const fydR = `${sh1}!${remapSingleSheet1Ref(cfg.fydRef)}`;

  // Row 1: Pure Tension anchor
  sb.addRow([
    { v: 'Tension', s: S.TEXT_C },
    { f: `-(${fydR}*E${rArea})/1000`, v: cfg.env.points[0].N, s: S.NUM1 },
    { f: `0*E${rArea}`, v: 0, s: S.NUM1 },
    { f: `0*C${rDist}`, v: 0, s: S.NUM1 },
    { f: `0*C${rDist}`, v: 0, s: S.NUM1 },
    { f: `0*C${rDist}`, v: 0, s: S.NUM2 },
    { f: `0*C${rDist}`, v: 0, s: S.NUM1 },
    { f: `0*C${rDist}`, v: 0, s: S.NUM1 }
  ], 19);

  // Rows 2..24: 23 neutral axis depths using exact circular segment formulas
  for (let k = 0; k < xRatios.length; k++) {
    const ratio = xRatios[k];
    const r = sb.nextRowNum();
    const rowCells = [
      { v: ratio, s: S.INP_2 },
      { f: `G${r}+SUM(${fStartCol}${r}:${fEndCol}${r})/1000`, v: 0, s: S.NUM1_BOLD },
      { f: `MAX(0,H${r}+SUM(${mStartCol}${r}:${mEndCol}${r})/1000000)`, v: 0, s: S.NUM1_BOLD },
      { f: `A${r}*C${rDist}`, v: ratio * cfg.D, s: S.NUM1 },
      { f: `MIN(C${rDist},${lamR}*D${r})`, v: 0, s: S.NUM1 },
      { f: `ACOS(MAX(-1,MIN(1,1-E${r}/E${rDist})))`, v: 0, s: S.NUM3 },
      { f: `(${fcdR}*E${rDist}^2*(F${r}-SIN(F${r})*COS(F${r})))/1000`, v: 0, s: S.NUM1 },
      { f: `((2/3)*${fcdR}*E${rDist}^3*SIN(F${r})^3)/1000000`, v: 0, s: S.NUM1 }
    ];
    for (let i = 0; i < nB; i++) {
      const dc = `${colLetter(9 + i)}${rDist}`;
      const ac = `${colLetter(9 + i)}${rArea}`;
      rowCells.push({
        f: `${ac}*(MAX(-${fydR},MIN(${fydR},${ecuR}*((D${r}-${dc})/D${r})*200000))-IF(${dc}<=E${r},${fcdR},0))`,
        v: 0, s: S.NUM0
      });
    }
    for (let i = 0; i < nB; i++) {
      const fc = `${colLetter(9 + i)}${r}`;
      const dc = `${colLetter(9 + i)}${rDist}`;
      rowCells.push({ f: `${fc}*(E${rDist}-${dc})`, v: 0, s: S.NUM0 });
    }
    sb.addRow(rowCells, 19);
  }

  // Row 25: Squash Load anchor
  sb.addRow([
    { v: 'Squash', s: S.TEXT_C },
    { f: `(${fcdR}*(C${rArea}-E${rArea})+${fydR}*E${rArea})/1000`, v: cfg.env.Nuz_kN, s: S.NUM1_BOLD },
    { f: `0*E${rArea}`, v: 0, s: S.NUM1 },
    { f: `C${rDist}*3`, v: cfg.D * 3, s: S.NUM1 },
    { f: `C${rDist}`, v: cfg.D, s: S.NUM1 },
    { f: `PI()`, v: 3.142, s: S.NUM3 },
    { f: `(${fcdR}*(C${rArea}-E${rArea}))/1000`, v: 0, s: S.NUM1 },
    { f: `0*C${rDist}`, v: 0, s: S.NUM1 }
  ], 19);

  const lastDataRow = sb.nextRowNum() - 1;
  return { xml: sb.toXml('landscape', false), range: { firstDataRow, lastDataRow } };
}

// ==================== MODULE 3B: CIRCULAR RC COLUMN (WITH LIVE CIRCULAR N-M SHEET) ====================
function buildCircularColumnWorkbook(d, res, lang, S) {
  const sheetNames = lang === 'zh' ? ['圓形柱設計計算書', '圓柱 N-M 相關曲線'] : ['Circular Col Calc', 'Circular N-M'];
  const ctx = createSheetContext(lang, S, 'RC CIRCULAR COLUMN (Cl. 6.2.1 & Cl. 9.5)', '鋼筋混凝土圓形柱 (Cl. 6.2.1 & Cl. 9.5)', d.ref);
  const { sb, L, passWord, failWord, addStep, addSectionHeader, addStressBlockSteps, addVcSteps, finalizeSummary } = ctx;
  const g = res.geometry, rb = res.rebar, sl = res.slenderness, nm = res.interaction, sh = res.shear, dt = res.detailing;
  const linkLabel = d.linkType === 'helix' ? L('Helical Spiral', '螺旋箍筋') : L('Circular Links', '圓形箍筋');

  addSectionHeader('SECTION A. DESIGN INPUTS (BLUE CELLS = EDITABLE INPUTS)', 'A. 設計輸入參數 (藍色底格為可編輯輸入)');
  const rFcu = addStep(L('Concrete Cube Strength', '混凝土立方體強度'), 'f_cu', 'Concrete grade', { v: d.fcu, s: S.INP_0 }, 'N/mm²');
  const rFy = addStep(L('Main Bar Yield Strength', '縱向主筋屈服強度'), 'f_y', 'f_yd = 0.87 × f_y', { v: d.fy, s: S.INP_0 }, 'N/mm²', { f: `0.87*D${sb.nextRowNum()}`, v: 0.87 * d.fy, s: S.NUM1 }, { v: 'f_yd', s: S.TEXT_C });
  const rFyv = addStep(L('Link / Helix Yield Strength', '箍筋／螺旋屈服強度'), 'f_yv', 'f_yvd = 0.87 × f_yv', { v: d.fyv, s: S.INP_0 }, 'N/mm²', { f: `0.87*D${sb.nextRowNum()}`, v: 0.87 * d.fyv, s: S.NUM1 }, { v: 'f_yvd', s: S.TEXT_C });
  const rCov = addStep(L('Nominal Cover', '保護層厚度'), 'c', 'Cover to links/helix', { v: d.cover, s: S.INP_0 }, 'mm');
  const rD = addStep(L('Circular Column Diameter D', '圓柱直徑 D'), 'D', 'Ac = π·D² / 4', { v: d.D, s: S.INP_0 }, 'mm', { f: `PI()*D${sb.nextRowNum()}^2/4`, v: g.Ac, s: S.NUM0 }, { v: 'Ac (mm²)', s: S.TEXT_C });
  const rL0 = addStep(L('Clear Height l₀', '柱淨高 l₀'), 'l₀', 'l₀_mm = l₀ × 1000', { v: d.l0_m, s: S.INP_2 }, 'm', { f: `D${sb.nextRowNum()}*1000`, v: d.l0_m * 1000, s: S.NUM0 }, { v: 'mm', s: S.TEXT_C });
  const rBetaX = addStep(L('Effective Height Factors βx / βy', '有效高度係數 βx / βy'), 'β_x', `Bracing: ${d.bracing} (short limit = ${sl.shortLimit})`, { v: d.betaX, s: S.INP_2 }, '—', { v: d.betaY, s: S.INP_2 }, { v: 'β_y (Input)', s: S.TEXT_C });
  const rShortLim = addStep(L('Short Column Slenderness Limit', '短柱長細比限值'), 'λ_lim', '15 (Braced) / 10 (Unbraced)', { v: sl.shortLimit, s: S.INP_0 }, '—');
  const rN = addStep(L('Factored Axial Load N', '設計軸力 N'), 'N', 'Ultimate axial compression', { v: d.N_kN, s: S.INP_1 }, 'kN');
  const rMx = addStep(L('Factored Moments Mx / My', '設計雙向彎矩 Mx / My'), 'M_x', 'Orthogonal factored moments', { v: d.Mx_kNm, s: S.INP_1 }, 'kNm', { v: d.My_kNm, s: S.INP_1 }, { v: 'My (Input)', s: S.TEXT_C });
  const rVx = addStep(L('Factored Shears Vx / Vy', '設計雙向剪力 Vx / Vy'), 'V_x', 'V_res = √(Vx² + Vy²)', { v: d.Vx_kN, s: S.INP_1 }, 'kN', { v: d.Vy_kN, s: S.INP_1 }, { v: 'Vy (Input)', s: S.TEXT_C });
  const rNBars = addStep(L('Total Longitudinal Bars n (min 6)', '縱向主筋總數 n (≥6)'), 'n', 'Uniform circular ring', { v: d.nBars, s: S.INP_0 }, 'nos');
  const rBarDia = addStep(L('Main Bar Diameter', '縱向主筋直徑'), 'Ø_bar', 'A_bar = π·Ø²/4', { v: d.barDia, s: S.INP_0 }, 'mm', { f: `PI()*D${sb.nextRowNum()}^2/4`, v: Math.PI * d.barDia * d.barDia / 4, s: S.NUM1 }, { v: 'A_bar (mm²)', s: S.TEXT_C });
  const rLinkDia = addStep(L(`${linkLabel} Ø & Spacing/Pitch`, `${linkLabel}直徑與間距`), 'Ø_link', linkLabel, { v: d.linkDia, s: S.INP_0 }, 'mm', { v: d.linkSpacing, s: S.INP_0 }, { v: 's_v (Input)', s: S.TEXT_C });

  sb.addBlankRow(8);
  addSectionHeader('SECTION B. STEP-BY-STEP CALCULATIONS (100% LIVE EXCEL FORMULAS)', 'B. 逐條詳細規範計算步驟 (100% Excel 實時公式)');

  const { rFcd, rLam, rKp } = addStressBlockSteps(rFcu, d.fcu);
  const rTotBars = addStep(L('Total Steel Area Asc & Ratio ρ', '縱筋總面積 Asc 與配筋率 ρ'), 'A_sc', '= n × A_bar ; ρ = 100·Asc / Ac', { f: `D${rNBars}*F${rBarDia}`, v: rb.Asc, s: S.NUM0_BOLD }, 'mm²', { f: `(100*D${sb.nextRowNum()})/F${rD}`, v: rb.rhoPct, s: S.NUM2_BOLD }, { v: 'ρ (%)', s: S.TEXT_C });
  const rRs = addStep(L('Pitch Circle Radius rs & Core D_core', '鋼筋節圓半徑 rs 與核心直徑'), 'r_s', '= D/2 − c − Ø_link − Ø_bar/2 ; D_core = D − 2c − Ø_link', { f: `MAX(10,D${rD}/2-D${rCov}-D${rLinkDia}-D${rBarDia}/2)`, v: g.rs, s: S.NUM1 }, 'mm', { f: `MAX(10,D${rD}-2*D${rCov}-D${rLinkDia})`, v: g.Dcore, s: S.NUM1 }, { v: 'D_core (mm)', s: S.TEXT_C });

  // 1. AXIAL CAPS & LIVE CIRCULAR N-M ENVELOPE
  sb.addMergedBanner(`1. ${L('SQUASH LOAD & LIVE CIRCULAR-SEGMENT N–M INTERACTION', '軸壓承載力與精確圓缺 N–M 曲線')} — Cl. 6.2.1.2 & Cl. 6.2.1.4`, S.CHK_HDR, 7, 20);
  const rNuz = addStep(L('Squash Load Nuz & Short Axial Cap', '極限軸壓 Nuz 與短柱軸壓上限'), 'N_uz', '= [fcd·(Ac−Asc) + fyd·Asc]/1000 ; N_cap = [0.4fcu(Ac−Asc)+0.75fyAsc]/1000', { f: `(D${rFcd}*(F${rD}-D${rTotBars})+F${rFy}*D${rTotBars})/1000`, v: nm.Nuz_kN, s: S.NUM1_BOLD }, 'kN', { f: `(0.4*D${rFcu}*(F${rD}-D${rTotBars})+0.75*D${rFy}*D${rTotBars})/1000`, v: nm.Ncap_kN, s: S.NUM1_BOLD }, { v: 'N_cap (kN)', s: S.TEXT_C });

  const nmSheet = buildCircularNMEnvelopeSheet(sheetNames[0], {
    title: L(`Ø${d.D} Circular Section (${rb.totalBars}T${d.barDia}) — 25-Point Circular-Segment N–M Envelope`, `Ø${d.D} 圓形截面 (${rb.totalBars}T${d.barDia}) — 25 點精確圓缺應變協調 N–M 曲線`),
    dRef: `D${rD}`, rsRef: `D${rRs}`, aBarRef: `F${rBarDia}`,
    fcdRef: `D${rFcd}`, lamRef: `D${rLam}`, ecuRef: `F${rKp}`, fydRef: `F${rFy}`,
    D: d.D, rs: g.rs, Asc: rb.Asc, bars: rb.bars, env: nm.env
  }, lang, S);

  const { rNbal, rMcap } = addNMInterpSteps(ctx, L('Circular', '圓形截面'), sheetNames[1], nmSheet.range, `D${rN}`, d.N_kN, nm.Mcap_kNm, nm.Nbal_kN, S);

  // 2. SLENDERNESS & RESULTANT VECTOR MOMENT
  sb.addMergedBanner(`2. ${L('SLENDERNESS & RESULTANT DESIGN MOMENT', '長細比與雙向合成設計彎矩')} — Cl. 6.2.1.1 & Cl. 6.2.1.3`, S.CHK_HDR, 7, 20);
  const rLex = addStep(L('Effective Heights l_ex & l_ey', '有效計算高度 l_ex 與 l_ey'), 'l_ex', '= β_x · l₀_mm ; l_ey = β_y · l₀_mm', { f: `D${rBetaX}*F${rL0}`, v: sl.lex_mm, s: S.NUM0 }, 'mm', { f: `F${rBetaX}*F${rL0}`, v: sl.ley_mm, s: S.NUM0 }, { v: 'l_ey (mm)', s: S.TEXT_C });
  const rSlend = addStep(L('Slenderness Ratios l_ex/D & l_ey/D', '長細比 l_ex/D 與 l_ey/D'), 'λ_x', 'Short if ≤ λ_lim (15 braced / 10 unbraced)', { f: `D${rLex}/D${rD}`, v: sl.slendX, s: S.NUM1_BOLD }, '—', { f: `F${rLex}/D${rD}`, v: sl.slendY, s: S.NUM1_BOLD }, { f: `IF(MAX(D${sb.nextRowNum()},F${sb.nextRowNum()})>D${rShortLim},"SLENDER","SHORT")`, t: 'str', v: sl.isSlender ? 'SLENDER' : 'SHORT', s: sl.isSlender ? S.BADGE_WARN : S.BADGE_PASS });
  const rKred = addStep(L('Slender Reduction Factor K (Eq. 6.45)', '細長折減係數 K'), 'K', '= MIN(1, MAX(0.1, (N_uz − N)/(N_uz − N_bal)))', { f: `MIN(1,MAX(0.1,(D${rNuz}-D${rN})/MAX(1,D${rNuz}-D${rNbal})))`, v: sl.K, s: S.NUM3 }, '—');
  const rMadd = addStep(L('Additional Slender Moments Madd,x / y', '細長附加彎矩 Madd,x / y'), 'M_add,x', '= IF(λ>λ_lim, N·(1/2000)·(le/D)²·K·D/1000, 0)', { f: `IF(D${rSlend}>D${rShortLim},(D${rN}*(1/2000)*(D${rLex}/D${rD})^2*D${rKred}*D${rD})/1000,0)`, v: sl.MaddX_kNm, s: S.NUM1 }, 'kNm', { f: `IF(F${rSlend}>D${rShortLim},(D${rN}*(1/2000)*(F${rLex}/D${rD})^2*D${rKred}*D${rD})/1000,0)`, v: sl.MaddY_kNm, s: S.NUM1 }, { v: 'M_add,y', s: S.TEXT_C });
  const rMmin = addStep(L('Min Eccentricity Moment M_min (Cl. 6.2.1.2)', '最小偏心彎矩 M_min'), 'M_min', '= N × MIN(0.05·D, 20) / 1000', { f: `(D${rN}*MIN(0.05*D${rD},20))/1000`, v: sl.Mmin_kNm, s: S.NUM1 }, 'kNm');
  const rMdes = addStep(L('Resultant Design Moment M_des vs M_cap(N)', '合成設計彎矩 M_des 與承載力'), 'M_des', '= MAX(√((|Mx|+Madd,x)² + (|My|+Madd,y)²), M_min)', { f: `MAX(SQRT((ABS(D${rMx})+D${rMadd})^2+(ABS(F${rMx})+F${rMadd})^2),D${rMmin})`, v: nm.Mdes_kNm, s: S.NUM1_BOLD }, 'kNm', { f: `D${rMcap}`, v: nm.Mcap_kNm, s: S.NUM1_BOLD }, { v: 'M_cap(N)', s: S.TEXT_C });
  const rUrNM = addStep(L('Circular N–M Utilization Ratio', '圓柱壓彎相關應力比'), 'UR_NM', '= M_des / M_cap(N) (and N ≤ N_uz)', { f: `IF(D${rN}>D${rNuz},9.99,MAX(IF(AND(D${rN}/MAX(1,F${rNuz})>1,D${rMdes}<=D${rMmin}),D${rN}/MAX(1,F${rNuz}),0),IF(D${rMcap}>0.1,D${rMdes}/D${rMcap},IF(D${rMdes}>0,9.99,D${rN}/MAX(1,F${rNuz})))))`, v: nm.ur, s: urStyle(S, nm.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: nm.pass ? passWord : failWord, s: nm.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 3. CIRCULAR COLUMN SHEAR & HK CL. 9.5 DETAILING
  sb.addMergedBanner(`3. ${L('CIRCULAR SHEAR & HK CL. 9.5 DETAILING', '圓柱抗剪與香港 Cl. 9.5 構造檢核')} — Cl. 6.2.1.5 & Cl. 9.5`, S.CHK_HDR, 7, 20);
  const rVres = addStep(L('Resultant Shear V_res & Eff. Section (bv,eff, d_eff)', '合成剪力與等效抗剪截面'), 'V_res', 'V_res = √(Vx²+Vy²) ; bv,eff = πD/4 ; d_eff = D/2 + (2/π)rs', { f: `SQRT(D${rVx}^2+F${rVx}^2)`, v: sh.Vres_kN, s: S.NUM1_BOLD }, 'kN', { f: `D${rD}/2+(2/PI())*D${rRs}`, v: sh.dEff, s: S.NUM1 }, { v: 'd_eff (mm)', s: S.TEXT_C });
  const rBvEff = addStep(L('Effective Web Width bv,eff', '等效抗剪寬度 bv,eff'), 'b_v,eff', '= (π/4) × D (= Ac / D)', { f: `(PI()/4)*D${rD}`, v: sh.bvEff, s: S.NUM1 }, 'mm');
  const rVcol = addStep(L('Circular Column Shear Stress v & vmax', '圓柱設計剪應力 v'), 'v', '= (V_res × 1000) / (bv,eff · d_eff) ≤ vmax', { f: `(D${rVres}*1000)/MAX(1,D${rBvEff}*F${rVres})`, v: sh.v, s: S.NUM2_BOLD }, 'N/mm²', { f: `MIN(0.8*SQRT(D${rFcu}),7)`, v: sh.vMax, s: S.NUM2 }, { v: 'v_max', s: S.TEXT_C });
  const { rVc } = addVcSteps('CirCol', `D${rTotBars}/2`, `D${rBvEff}`, `F${rVres}`, rFcu, { rhoPct: Math.max(0.15, Math.min(3, 50 * rb.Asc / (sh.bvEff * sh.dEff))), depthFactor: Math.max(0.67, Math.pow(400 / Math.max(50, sh.dEff), 0.25)), fcuFactor: Math.pow(Math.min(40, Math.max(25, d.fcu)) / 25, 1 / 3), vc: sh.vcBase });
  const rVcPr = addStep(L('Axial-Enhanced Shear Strength vc\'', '軸壓增強混凝土抗剪強度'), 'v_c\'', '= vc + MIN(vmax−vc, MAX(0, 0.6·(N/Ac)·MIN(1, V_res·D/M_des)))', { f: `D${rVc}+MAX(0,MIN(F${rVcol}-D${rVc},0.6*((D${rN}*1000)/F${rD})*IF(D${rMdes}>1,MIN(1,(D${rVres}*(D${rD}/1000))/D${rMdes}),0)))`, v: sh.vcPrime, s: S.NUM3_BOLD }, 'N/mm²');
  const rColLinks = addStep(L('Circular Links/Helix Asv/sv Req vs Eff. Prov', '圓箍／螺旋抗剪所需與有效實配'), 'Asv/sv', 'Req = IF(v>vc\'+0.4, bv,eff·(v−vc\')/fyvd, 0) ; Prov = (π/2)·A_link/sv', { f: `IF(D${rVcol}>D${rVcPr}+0.4,(D${rBvEff}*(D${rVcol}-D${rVcPr}))/F${rFyv},0)`, v: sh.AsvSvReq, s: S.NUM3 }, 'mm²/mm', { f: `((PI()/2)*PI()*D${rLinkDia}^2/4)/MAX(1,F${rLinkDia})`, v: sh.AsvSvProv, s: S.NUM3 }, { v: 'Eff. Prov', s: S.TEXT_C });
  const rUrShear = addStep(L('Circular Column Shear Utilization Ratio', '圓柱抗剪應力比'), 'UR_V', '= MAX(v/vmax, link/vc\' check)', { f: `MAX(D${rVcol}/F${rVcol},IF(D${rColLinks}>0,D${rColLinks}/MAX(0.01,F${rColLinks}),D${rVcol}/MAX(0.1,D${rVcPr}+0.4)))`, v: sh.ur, s: urStyle(S, sh.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: sh.pass ? passWord : failWord, s: sh.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  const rClearSp = addStep(L('Circumferential Clear Bar Spacing vs Min', '圓周鋼筋淨距與限值'), 's_clear', '= 2·rs·SIN(π/n) − Ø_bar ≥ MAX(Ø_bar, 25)', { f: `2*D${rRs}*SIN(PI()/MAX(1,D${rNBars}))-D${rBarDia}`, v: dt.clearBarSpacing, s: S.NUM1 }, 'mm', { f: `MAX(D${rBarDia},25)`, v: dt.minClearSpacing, s: S.NUM0 }, { v: 'Min (mm)', s: S.TEXT_C });
  const rMaxLSp = addStep(L('HK Link/Helix Limits & Confinement ρ_vol', '香港圓柱箍筋限值與約束率'), 's_v,max', 'Ø_link ≥ MAX(6, Ø/4) ; sv ≤ MIN(12Ø, D, 300)', { f: `MIN(12*D${rBarDia},D${rD},300)`, v: dt.maxLinkSp, s: S.NUM0 }, 'mm', { f: `MAX(6,ROUND(D${rBarDia}/4+0.49,0))`, v: dt.minLinkDia, s: S.NUM0 }, { v: 'Min Ø (mm)', s: S.TEXT_C });
  const rUrDet = addStep(L('HK Detailing & Slenderness UR', '構造與長細比應力比'), 'UR_det', 'n≥6, Ø≥12, 0.8%≤ρ≤6.0%, s_clear, Ø_link, sv, λ≤60', { f: `IF(AND(D${rNBars}>=6,D${rBarDia}>=12,F${rTotBars}>=0.8,F${rTotBars}<=6,D${rClearSp}>=F${rClearSp},D${rLinkDia}>=F${rMaxLSp},F${rLinkDia}<=D${rMaxLSp},MAX(D${rSlend},F${rSlend})<=60),MIN(0.95,F${rTotBars}/6),1.05)`, v: dt.pass ? Math.min(0.95, rb.rhoPct / 6) : 1.05, s: dt.pass ? S.UR_PASS : S.UR_FAIL }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: dt.pass ? passWord : failWord, s: dt.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  finalizeSummary([
    { name: L('Circular N–M Interaction', '圓柱壓彎相關'), sym: 'UR_NM', clause: 'Cl. 6.2.1.4 / Fig. 6.1', ref: `D${rUrNM}`, val: nm.ur, pass: nm.pass },
    { name: L('Circular Column Shear', '圓柱抗剪'), sym: 'UR_V', clause: 'Cl. 6.2.1.5', ref: `D${rUrShear}`, val: sh.ur, pass: sh.pass },
    { name: L('HK Detailing & Slenderness', '香港 Cl. 9.5 構造'), sym: 'UR_det', clause: 'Cl. 9.5 (n≥6, 0.8%–6.0%)', ref: `D${rUrDet}`, val: dt.pass ? Math.min(0.95, rb.rhoPct / 6) : 1.05, pass: dt.pass }
  ], res.summary.pass, res.summary.maxUR, res.summary.governingCheck);

  return { sheetNames, engSb: sb, sheet3Xml: nmSheet.xml };
}

// ==================== MODULE 4: RC WALL (WITH LIVE IN-PLANE & OUT-OF-PLANE N-M SHEET) ====================
function buildWallWorkbook(d, res, lang, S) {
  const sheetNames = lang === 'zh' ? ['剪力牆設計計算書', 'N-M 相關曲線'] : ['Wall Calc Sheet', 'N-M Envelope'];
  const ctx = createSheetContext(lang, S, 'RC STRUCTURAL WALL (Cl. 6.2.2 & Cl. 9.6)', '鋼筋混凝土剪力牆 (Cl. 6.2.2 & Cl. 9.6)', d.ref);
  const { sb, L, passWord, failWord, addStep, addSectionHeader, addStressBlockSteps, addVcSteps, finalizeSummary } = ctx;
  const g = res.geometry, rb = res.rebar, sl = res.slenderness, ip = res.inPlane, op = res.outOfPlane, sh = res.shear, dt = res.detailing;

  addSectionHeader('SECTION A. DESIGN INPUTS (BLUE CELLS = EDITABLE INPUTS)', 'A. 設計輸入參數 (藍色底格為可編輯輸入)');
  const rFcu = addStep(L('Concrete Cube Strength', '混凝土立方體強度'), 'f_cu', 'Concrete grade', { v: d.fcu, s: S.INP_0 }, 'N/mm²');
  const rFy = addStep(L('Rebar Yield Strength', '鋼筋屈服強度'), 'f_y', 'f_yd = 0.87 × f_y', { v: d.fy, s: S.INP_0 }, 'N/mm²', { f: `0.87*D${sb.nextRowNum()}`, v: 0.87 * d.fy, s: S.NUM1 }, { v: 'f_yd', s: S.TEXT_C });
  const rCov = addStep(L('Nominal Cover', '保護層厚度'), 'c', 'Nominal cover', { v: d.cover, s: S.INP_0 }, 'mm');
  const rHw = addStep(L('Wall Thickness hw', '牆厚 hw'), 'h_w', 'Thickness', { v: d.hw, s: S.INP_0 }, 'mm');
  const rLw = addStep(L('Wall Length Lw', '牆長 Lw'), 'L_w', 'Ac = hw × Lw', { v: d.Lw, s: S.INP_0 }, 'mm', { f: `D${rHw}*D${sb.nextRowNum()}`, v: g.Ac, s: S.NUM0 }, { v: 'Ac (mm²)', s: S.TEXT_C });
  const rL0 = addStep(L('Clear Height l₀', '牆淨高 l₀'), 'l₀', 'l₀_mm = l₀ × 1000', { v: d.l0_m, s: S.INP_2 }, 'm', { f: `D${sb.nextRowNum()}*1000`, v: d.l0_m * 1000, s: S.NUM0 }, { v: 'mm', s: S.TEXT_C });
  const rBeta = addStep(L('Effective Height Factor β', '有效高度係數 β'), 'β', `Bracing: ${d.bracing}`, { v: d.beta, s: S.INP_2 }, '—', { v: sl.stockyLimit, s: S.INP_0 }, { v: 'Stocky lim', s: S.TEXT_C });
  const rMaxSl = addStep(L('Max Wall Slenderness Limit', '牆體最大長細比限值'), 'λ_max', '40 (Braced) / 30 (Unbraced)', { v: sl.maxSlendLimit, s: S.INP_0 }, '—');
  const rN = addStep(L('Total Axial Compression N', '總軸向壓力 N'), 'N', 'n_w = N / (Lw / 1000)', { v: d.N_kN, s: S.INP_1 }, 'kN', { f: `D${sb.nextRowNum()}/(D${rLw}/1000)`, v: op.Nw_kN_m, s: S.NUM1 }, { v: 'n_w (kN/m)', s: S.TEXT_C });
  const rMin = addStep(L('In-Plane Moment Min', '平面內彎矩 Min'), 'M_in', 'In-plane flexure', { v: d.Min_kNm, s: S.INP_1 }, 'kNm');
  const rMout = addStep(L('Out-of-Plane Moment Mout', '平面外彎矩 Mout'), 'M_out', 'Per meter wall run', { v: d.Mout_kNm_m, s: S.INP_1 }, 'kNm/m');
  const rV = addStep(L('In-Plane Horizontal Shear V', '平面內水平剪力 V'), 'V', 'Horizontal shear', { v: d.V_kN, s: S.INP_1 }, 'kN');
  const rVDia = addStep(L('Vertical Bar Ø & Spacing (2L)', '雙層豎筋直徑與間距'), 'Ø_v', '2 faces vertical steel', { v: d.vertDia, s: S.INP_0 }, 'mm', { v: d.vertSpacing, s: S.INP_0 }, { v: 's_v (Input)', s: S.TEXT_C });
  const rHDia = addStep(L('Horizontal Bar Ø & Spacing (2L)', '雙層水平筋直徑與間距'), 'Ø_h', '2 faces horizontal steel', { v: d.horizDia, s: S.INP_0 }, 'mm', { v: d.horizSpacing, s: S.INP_0 }, { v: 's_h (Input)', s: S.TEXT_C });

  sb.addBlankRow(8);
  addSectionHeader('SECTION B. STEP-BY-STEP CALCULATIONS (100% LIVE EXCEL FORMULAS)', 'B. 逐條詳細規範計算步驟 (100% Excel 實時公式)');

  const { rFcd, rLam, rKp } = addStressBlockSteps(rFcu, d.fcu);
  const rStripW = addStep(L('Unit Strip Width (Out-of-Plane)', '平面外計算單位寬度'), 'b_unit', '1000 mm unit run', { v: 1000, s: S.INP_0 }, 'mm');
  const rDVert = addStep(L('Vertical Bar Edge Distance', '豎筋中心至表面距離'), 'd_v', '= c + Ø_h + Ø_v/2', { f: `D${rCov}+D${rHDia}+D${rVDia}/2`, v: d.cover + d.horizDia + d.vertDia / 2, s: S.NUM1 }, 'mm');
  const rAscM = addStep(L('Vertical & Horizontal Steel per Meter', '每米豎向與水平鋼筋面積'), 'Asc/m', '= 2·(πØ²/4)·(1000/s)', { f: `2*(PI()*D${rVDia}^2/4)*(1000/MAX(50,F${rVDia}))`, v: rb.AscPerM, s: S.NUM0_BOLD }, 'mm²/m', { f: `2*(PI()*D${rHDia}^2/4)*(1000/MAX(50,F${rHDia}))`, v: rb.AshPerM, s: S.NUM0_BOLD }, { v: 'Ash/m', s: S.TEXT_C });
  const rRhoVH = addStep(L('Vertical & Horizontal Steel Ratios', '豎向與水平配筋率'), 'ρ_v', '= 100·Asc/m / (hw·1000) (Min 0.40% / 0.25%)', { f: `(100*D${rAscM})/(D${rHw}*1000)`, v: rb.rhoVertPct, s: S.NUM2_BOLD }, '%', { f: `(100*F${rAscM})/(D${rHw}*1000)`, v: rb.rhoHorizPct, s: S.NUM2_BOLD }, { v: 'ρ_h (%)', s: S.TEXT_C });
  const rAscTot = addStep(L('Total Wall Vertical Steel Asc,tot', '全牆總豎向鋼筋面積'), 'Asc,tot', `= 2 × ${g.nStations} stations × π·Ø_v²/4`, { f: `2*${g.nStations}*(PI()*D${rVDia}^2/4)`, v: rb.AscTotal, s: S.NUM0_BOLD }, 'mm²');

  // Build Sheet 2 with BOTH Out-of-Plane (2 layers) & In-Plane (exact nStations) live N-M envelopes!
  const dEdgeVal = d.cover + d.horizDia + d.vertDia / 2;
  const aBarV = Math.PI * d.vertDia * d.vertDia / 4;
  const outLayers = [
    { distExpr: sh1 => `${sh1}!D${rDVert}`, areaExpr: sh1 => `${sh1}!D${rAscM}/2`, distVal: dEdgeVal, areaVal: rb.AscPerM / 2 },
    { distExpr: sh1 => `${sh1}!D${rHw}-${sh1}!D${rDVert}`, areaExpr: sh1 => `${sh1}!D${rAscM}/2`, distVal: d.hw - dEdgeVal, areaVal: rb.AscPerM / 2 }
  ];
  const inLayers = [];
  for (let i = 0; i < g.nStations; i++) {
    const frac = i / Math.max(1, g.nStations - 1);
    inLayers.push({
      distExpr: sh1 => `${sh1}!D${rDVert}+${frac.toFixed(6)}*(${sh1}!D${rLw}-2*${sh1}!D${rDVert})`,
      areaExpr: sh1 => `2*(PI()*${sh1}!D${rVDia}^2/4)`,
      distVal: +(dEdgeVal + frac * (d.Lw - 2 * dEdgeVal)).toFixed(1),
      areaVal: +(2 * aBarV).toFixed(1)
    });
  }
  const nmSheet = buildNMEnvelopeSheet(sheetNames[0], [
    {
      title: L('Out-of-Plane 1m Strip — 25-Point Live N–M Envelope', '平面外 1m 板帶 — 25 點應變協調 N–M 曲線'),
      bRef: `D${rStripW}`, hRef: `D${rHw}`, bVal: 1000, hVal: d.hw,
      fcdRef: `D${rFcd}`, lamRef: `D${rLam}`, ecuRef: `F${rKp}`, fydRef: `F${rFy}`,
      AscVal: rb.AscPerM, layers: outLayers, env: { points: [{ N: -0.87 * d.fy * rb.AscPerM / 1000 }], Nuz_kN: (0.67 * d.fcu / 1.5 * (1000 * d.hw - rb.AscPerM) + 0.87 * d.fy * rb.AscPerM) / 1000 }
    },
    {
      title: L(`In-Plane Full Wall (${g.nStations} Bar Stations) — 25-Point Live N–M Envelope`, `平面內全牆 (${g.nStations} 組鋼筋) — 25 點應變協調 N–M 曲線`),
      bRef: `D${rHw}`, hRef: `D${rLw}`, bVal: d.hw, hVal: d.Lw,
      fcdRef: `D${rFcd}`, lamRef: `D${rLam}`, ecuRef: `F${rKp}`, fydRef: `F${rFy}`,
      AscVal: rb.AscTotal, layers: inLayers, env: ip.envIn
    }
  ], lang, S);

  // 1. OUT-OF-PLANE
  sb.addMergedBanner(`1. ${L('SLENDERNESS & OUT-OF-PLANE BENDING', '牆體長細比與平面外壓彎')} — Cl. 6.2.2`, S.CHK_HDR, 7, 20);
  const rLe = addStep(L('Effective Height le & Slenderness le/hw', '有效高度與長細比'), 'l_e', '= β · l₀_mm ; λ = l_e / hw', { f: `D${rBeta}*F${rL0}`, v: sl.le_mm, s: S.NUM0 }, 'mm', { f: `D${sb.nextRowNum()}/D${rHw}`, v: sl.slenderness, s: S.NUM1_BOLD }, { f: `IF(F${sb.nextRowNum()}>F${rBeta},"SLENDER","STOCKY")`, t: 'str', v: sl.isSlender ? 'SLENDER' : 'STOCKY', s: sl.isSlender ? S.BADGE_WARN : S.BADGE_PASS });
  const rNuzOut = addStep(L('Out-of-Plane Squash Load (1m Strip)', '平面外每米極限軸壓'), 'N_uz,o', '= [fcd·(1000·hw − Asc/m) + fyd·Asc/m] / 1000', { f: `(D${rFcd}*(1000*D${rHw}-D${rAscM})+F${rFy}*D${rAscM})/1000`, v: 0, s: S.NUM1 }, 'kN/m');
  const outInterp = addNMInterpSteps(ctx, 'Out-of-Plane', sheetNames[1], nmSheet.ranges[0], `F${rN}`, op.Nw_kN_m, op.McapOut_kNm_m, 0, S);
  const rKout = addStep(L('Out-of-Plane Slender Factor K & Madd', '平面外細長折減係數與附加彎矩'), 'M_add,o', '= IF(λ>lim, n_w·(le/hw)²·K·hw/2000000, 0)', { f: `IF(F${rLe}>F${rBeta},(F${rN}*((D${rLe}/D${rHw})^2)*MIN(1,MAX(0.1,(D${rNuzOut}-F${rN})/MAX(1,D${rNuzOut}-D${outInterp.rNbal})))*D${rHw})/2000000,0)`, v: op.MaddOut_kNm_m, s: S.NUM1 }, 'kNm/m', { f: `(F${rN}*MAX(0.05*D${rHw},20))/1000`, v: op.MminOut_kNm_m, s: S.NUM1 }, { v: 'M_min,o', s: S.TEXT_C });
  const rMdesOut = addStep(L('Design Out-of-Plane Moment', '平面外設計彎矩'), 'M_des,o', '= MAX(|M_out| + M_add,o, M_min,o)', { f: `MAX(ABS(D${rMout})+D${rKout},F${rKout})`, v: op.MdesOut_kNm_m, s: S.NUM1_BOLD }, 'kNm/m', { f: `D${outInterp.rMcap}`, v: op.McapOut_kNm_m, s: S.NUM1_BOLD }, { v: 'M_cap,o', s: S.TEXT_C });
  const rUrOut = addStep(L('Out-of-Plane Utilization Ratio', '平面外壓彎應力比'), 'UR_out', '= M_des,o / M_cap,o', { f: `IF(F${rN}>D${rNuzOut},9.99,IF(D${outInterp.rMcap}>0.1,D${rMdesOut}/D${outInterp.rMcap},9.99))`, v: op.ur, s: urStyle(S, op.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: op.pass ? passWord : failWord, s: op.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 2. IN-PLANE N-M
  sb.addMergedBanner(`2. ${L('IN-PLANE AXIAL & BENDING INTERACTION', '平面內壓彎相關驗算')} — Cl. 6.2.2`, S.CHK_HDR, 7, 20);
  const rNuzIn = addStep(L('In-Plane Squash Load & Short Cap', '平面內極限軸壓'), 'N_uz,in', '= [fcd·(Ac − Asc,tot) + fyd·Asc,tot] / 1000', { f: `(D${rFcd}*(F${rLw}-D${rAscTot})+F${rFy}*D${rAscTot})/1000`, v: ip.Nuz_kN, s: S.NUM1_BOLD }, 'kN', { f: `(0.4*D${rFcu}*(F${rLw}-D${rAscTot})+0.75*D${rFy}*D${rAscTot})/1000`, v: ip.Ncap_kN, s: S.NUM1 }, { v: 'N_cap', s: S.TEXT_C });
  const inInterp = addNMInterpSteps(ctx, 'In-Plane', sheetNames[1], nmSheet.ranges[1], `D${rN}`, d.N_kN, ip.McapIn_kNm, 0, S);
  const rUrIn = addStep(L('In-Plane N–M Utilization Ratio', '平面內壓彎應力比'), 'UR_in', '= |M_in| / M_cap,in(N)', { f: `IF(D${rN}>D${rNuzIn},9.99,IF(D${inInterp.rMcap}>0.1,ABS(D${rMin})/D${inInterp.rMcap},IF(ABS(D${rMin})>0,9.99,D${rN}/F${rNuzIn})))`, v: ip.ur, s: urStyle(S, ip.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: ip.pass ? passWord : failWord, s: ip.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 3. IN-PLANE SHEAR & DETAILING
  sb.addMergedBanner(`3. ${L('IN-PLANE HORIZONTAL SHEAR & DETAILING', '平面內水平抗剪與香港 Cl. 9.6 構造')} — Cl. 6.1.2.5 & Cl. 9.6`, S.CHK_HDR, 7, 20);
  const rDeff = addStep(L('Effective Shear Depth & Stress v', '抗剪有效高度與剪應力'), 'v', 'd_eff = 0.8·Lw ; v = V / (hw · d_eff)', { f: `(ABS(D${rV})*1000)/(D${rHw}*0.8*D${rLw})`, v: sh.v, s: S.NUM2_BOLD }, 'N/mm²', { f: `MIN(0.8*SQRT(D${rFcu}),7)`, v: sh.vMax, s: S.NUM2 }, { v: 'v_max', s: S.TEXT_C });
  const rDeffCap = addStep(L('Effective Depth for Table 6.3 vc', '表 6.3 抗剪計算高度'), 'd_vc', '= MIN(0.8·Lw, 1000)', { f: `MIN(0.8*D${rLw},1000)`, v: Math.min(0.8 * d.Lw, 1000), s: S.NUM0 }, 'mm');
  const { rVc } = addVcSteps('Wall', `0.25*D${rAscTot}`, `D${rHw}`, `D${rDeffCap}`, rFcu, { rhoPct: Math.max(0.15, Math.min(3, 25 * rb.AscTotal / (d.hw * Math.min(0.8 * d.Lw, 1000)))), depthFactor: Math.max(0.67, Math.pow(400 / Math.max(50, Math.min(0.8 * d.Lw, 1000)), 0.25)), fcuFactor: Math.pow(Math.min(40, Math.max(25, d.fcu)) / 25, 1 / 3), vc: 0.5 });
  const rVcWall = addStep(L('Axial-Enhanced Wall Shear vc,wall', '軸壓增強牆體抗剪強度'), 'v_c,w', '= vc + MAX(0, MIN(vmax−vc, 0.2·(N·1000/Ac)))', { f: `D${rVc}+MAX(0,MIN(F${rDeff}-D${rVc},0.2*((D${rN}*1000)/F${rLw})))`, v: sh.vcWall, s: S.NUM3_BOLD }, 'N/mm²');
  const rAsh = addStep(L('Horizontal Shear Steel Req vs Prov', '水平抗剪鋼筋所需與實配'), 'Ash/sh', 'Req = IF(v>vc,w+0.4, hw(v−vc,w)/fyd, 0.4hw/fyd)', { f: `IF(D${rDeff}>D${rVcWall}+0.4,(D${rHw}*(D${rDeff}-D${rVcWall}))/F${rFy},(0.4*D${rHw})/F${rFy})`, v: sh.AshSvReq, s: S.NUM3 }, 'mm²/mm', { f: `(2*PI()*D${rHDia}^2/4)/MAX(1,F${rHDia})`, v: sh.AshSvProv, s: S.NUM3 }, { v: 'Prov 2L', s: S.TEXT_C });
  const rUrShear = addStep(L('In-Plane Shear Utilization Ratio', '牆體抗剪應力比'), 'UR_V', '= MAX(v/vmax, IF(v>vc,w, Ash_req/Ash_prov, 0))', { f: `MAX(D${rDeff}/F${rDeff},IF(D${rDeff}>D${rVcWall},D${rAsh}/MAX(0.01,F${rAsh}),0))`, v: sh.ur, s: urStyle(S, sh.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: sh.pass ? passWord : failWord, s: sh.pass ? S.BADGE_PASS : S.BADGE_FAIL });
  const rMaxWSp = addStep(L('HK Cl. 9.6 Spacing & Ratio Checks', '香港 Cl. 9.6 構造檢核'), 's_max', 's_max = MIN(3·hw, 400); 0.4%≤ρv≤4%, ρh≥0.25%', { f: `MIN(3*D${rHw},400)`, v: dt.maxBarSp, s: S.NUM0 }, 'mm');
  const rUrDet = addStep(L('Wall Detailing & Slenderness UR', '構造與長細比應力比'), 'UR_det', 'All Cl. 9.6 & λ ≤ λ_max limits', { f: `IF(AND(D${rRhoVH}>=0.4,D${rRhoVH}<=4,F${rRhoVH}>=0.25,F${rVDia}<=D${rMaxWSp},F${rHDia}<=D${rMaxWSp},F${rLe}<=D${rMaxSl}),MIN(0.95,F${rLe}/D${rMaxSl}),1.05)`, v: dt.pass ? Math.min(0.95, sl.slenderness / sl.maxSlendLimit) : 1.05, s: dt.pass ? S.UR_PASS : S.UR_FAIL }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: dt.pass ? passWord : failWord, s: dt.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  finalizeSummary([
    { name: L('In-Plane N–M Interaction', '平面內壓彎'), sym: 'UR_in', clause: 'Cl. 6.2.2', ref: `D${rUrIn}`, val: ip.ur, pass: ip.pass },
    { name: L('Out-of-Plane Axial + Bending', '平面外壓彎'), sym: 'UR_out', clause: 'Cl. 6.2.2.4', ref: `D${rUrOut}`, val: op.ur, pass: op.pass },
    { name: L('In-Plane Horizontal Shear', '平面內抗剪'), sym: 'UR_V', clause: 'Cl. 6.1.2.5', ref: `D${rUrShear}`, val: sh.ur, pass: sh.pass },
    { name: L('HK Wall Detailing & Slenderness', '香港 Cl. 9.6 構造'), sym: 'UR_det', clause: 'Cl. 9.6', ref: `D${rUrDet}`, val: dt.pass ? Math.min(0.95, sl.slenderness / sl.maxSlendLimit) : 1.05, pass: dt.pass }
  ], res.summary.pass, res.summary.maxUR, res.summary.governingCheck);

  return { sheetNames, engSb: sb, sheet3Xml: nmSheet.xml };
}

// ==================== MODULE 5: PUNCHING SHEAR ====================
function buildPunchingWorkbook(d, res, lang, S) {
  const sheetNames = lang === 'zh' ? ['沖切剪力計算書', '構件總表數據'] : ['Punching Calc Sheet', 'Schedule Data'];
  const ctx = createSheetContext(lang, S, 'FLAT SLAB PUNCHING SHEAR (Cl. 6.1.5)', '無梁樓板沖切剪力 (Cl. 6.1.5)', d.ref);
  const { sb, L, passWord, failWord, addStep, addSectionHeader, addVcSteps, finalizeSummary } = ctx;
  const g = res.geometry, f = res.forces, fc = res.face, p1 = res.perimeter1;
  const isCircInt = d.colShape === 'circular' && d.colLocation === 'interior';

  addSectionHeader('SECTION A. DESIGN INPUTS (BLUE CELLS = EDITABLE INPUTS)', 'A. 設計輸入參數 (藍色底格為可編輯輸入)');
  const rFcu = addStep(L('Concrete Cube Strength', '混凝土立方體強度'), 'f_cu', 'Concrete grade', { v: d.fcu, s: S.INP_0 }, 'N/mm²');
  const rFyv = addStep(L('Punching Link Strength', '抗沖切箍筋屈服強度'), 'f_yv', 'f_yvd = 0.87 × f_yv', { v: d.fyv, s: S.INP_0 }, 'N/mm²', { f: `0.87*D${sb.nextRowNum()}`, v: 0.87 * d.fyv, s: S.NUM1 }, { v: 'f_yvd', s: S.TEXT_C });
  const rCov = addStep(L('Top Cover', '頂面保護層'), 'c', 'Cover to top bars', { v: d.cover, s: S.INP_0 }, 'mm');
  const rH = addStep(L('Flat Slab Thickness', '無梁樓板厚度'), 'h', 'Min 200 mm if links required', { v: d.h, s: S.INP_0 }, 'mm');
  const rCx = addStep(L('Column Dimension cx / cy', '柱截面尺寸 cx / cy'), 'c_x', `${d.colLocation} / ${d.colShape}`, { v: d.cx, s: S.INP_0 }, 'mm', { v: d.colShape === 'circular' ? d.cx : d.cy, s: S.INP_0 }, { v: 'c_y (Input)', s: S.TEXT_C });
  const rV = addStep(L('Factored Column Load V', '設計沖切荷載 V'), 'V', 'Factored reaction', { v: d.V_kN, s: S.INP_1 }, 'kN');
  const rMt = addStep(L('Unbalanced Moment Mt', '不平衡傳遞彎矩 Mt'), 'M_t', '0 = simplified β (Cl. 6.1.5.6)', { v: d.Mt_kNm, s: S.INP_1 }, 'kNm');
  const rBetaMin = addStep(L('Simplified Moment Factor β_min', '簡化彎矩放大係數'), 'β_min', '1.15 int / 1.40 edge / 1.50 corner', { v: d.colLocation === 'interior' ? 1.15 : d.colLocation === 'edge' ? 1.40 : 1.50, s: S.INP_2 }, '—');
  const rDiaX = addStep(L('Top X Bar Ø & Spacing', '頂層 X 向鋼筋'), 'Ø_x', 'As,x = (πØ²/4)·(1000/s)', { v: d.diaX, s: S.INP_0 }, 'mm', { v: d.spacingX, s: S.INP_0 }, { v: 's_x (Input)', s: S.TEXT_C });
  const rDiaY = addStep(L('Top Y Bar Ø & Spacing', '頂層 Y 向鋼筋'), 'Ø_y', 'As,y = (πØ²/4)·(1000/s)', { v: d.diaY, s: S.INP_0 }, 'mm', { v: d.spacingY, s: S.INP_0 }, { v: 's_y (Input)', s: S.TEXT_C });
  const rLinkDia = addStep(L('Punching Link Ø & Legs/Ring', '每圈抗沖切箍筋'), 'Ø_link', 'ΣAsv,prov = n_legs × πØ²/4', { v: d.linkDia, s: S.INP_0 }, 'mm', { v: d.linksPerPerim, s: S.INP_0 }, { v: 'Legs/ring', s: S.TEXT_C });

  sb.addBlankRow(8);
  addSectionHeader('SECTION B. STEP-BY-STEP CALCULATIONS (100% LIVE EXCEL FORMULAS)', 'B. 逐條詳細規範計算步驟 (100% Excel 實時公式)');

  const rD = addStep(L('Average Effective Depth d', '平均有效高度 d'), 'd', 'dx = h−c−Øx/2 ; dy = h−c−Øx−Øy/2 ; d = (dx+dy)/2', { f: `((D${rH}-D${rCov}-D${rDiaX}/2)+(D${rH}-D${rCov}-D${rDiaX}-D${rDiaY}/2))/2`, v: g.d, s: S.NUM1_BOLD }, 'mm');
  const rRhoAvg = addStep(L('Geometric Mean Steel Ratio ρ_avg', '平均配筋率 ρ_avg'), 'ρ_avg', '= √(ρ_x · ρ_y) ; As_avg = ρ_avg/100·1000·d', { f: `SQRT(MAX(0.01,((100*(PI()*D${rDiaX}^2/4)*(1000/F${rDiaX}))/(1000*(D${rH}-D${rCov}-D${rDiaX}/2)))*((100*(PI()*D${rDiaY}^2/4)*(1000/F${rDiaY}))/(1000*(D${rH}-D${rCov}-D${rDiaX}-D${rDiaY}/2)))))`, v: g.rhoAvg, s: S.NUM2 }, '%', { f: `(D${sb.nextRowNum()}/100)*1000*D${rD}`, v: (g.rhoAvg / 100) * 1000 * g.d, s: S.NUM0 }, { v: 'As_avg (mm²/m)', s: S.TEXT_C });

  const u0F = isCircInt ? `PI()*D${rCx}` : d.colLocation === 'interior' ? `2*(D${rCx}+F${rCx})` : d.colLocation === 'edge' ? `D${rCx}+2*F${rCx}` : `D${rCx}+F${rCx}`;
  const u1AddF = isCircInt ? `3*PI()*D${rD}` : d.colLocation === 'interior' ? `12*D${rD}` : d.colLocation === 'edge' ? `6*D${rD}` : `3*D${rD}`;
  const xPerF = d.colLocation === 'corner' ? `D${rCx}+1.5*D${rD}` : `D${rCx}+3*D${rD}`;
  const duF = isCircInt ? `1.5*PI()*D${rD}` : d.colLocation === 'interior' ? `6*D${rD}` : d.colLocation === 'edge' ? `3*D${rD}` : `1.5*D${rD}`;

  const rU0 = addStep(L('Column Face Perimeter u₀ & 1.5d u₁', '柱邊周界 u₀ 與 1.5d 周界 u₁'), 'u₀', 'Cl. 6.1.5.6 & Fig. 6.7', { f: u0F, v: g.u0, s: S.NUM0_BOLD }, 'mm', { f: `D${sb.nextRowNum()}+${u1AddF}`, v: g.u1, s: S.NUM0_BOLD }, { v: 'u₁ (mm)', s: S.TEXT_C });
  const rBeta = addStep(L('Moment Magnification β & Veff', '彎矩放大係數 β 與有效荷載'), 'β', '= IF(|Mt|>0.01, MAX(β_min, 1+1.5Mt/(V·x)), β_min)', { f: `IF(AND(ABS(D${rMt})>0.01,D${rV}>0.1),MAX(D${rBetaMin},1+(1.5*ABS(D${rMt})*1000000)/(D${rV}*1000*(${xPerF}))),D${rBetaMin})`, v: f.beta, s: S.NUM3 }, '—', { f: `D${sb.nextRowNum()}*ABS(D${rV})`, v: f.Veff_kN, s: S.NUM1_BOLD }, { v: 'V_eff (kN)', s: S.TEXT_C });

  // 1. FACE CHECK
  sb.addMergedBanner(`1. ${L('COLUMN FACE MAXIMUM SHEAR CHECK', '柱邊最大剪應力驗算')} — Cl. 6.1.5.7(b)`, S.CHK_HDR, 7, 20);
  const rV0 = addStep(L('Column Face Shear Stress v₀', '柱邊剪應力 v₀'), 'v₀', '= (V_eff × 1000) / (u₀ · d) ≤ vmax', { f: `(F${rBeta}*1000)/(D${rU0}*D${rD})`, v: fc.v0, s: S.NUM3_BOLD }, 'N/mm²', { f: `MIN(0.8*SQRT(D${rFcu}),7)`, v: fc.vMax, s: S.NUM2 }, { v: 'v_max', s: S.TEXT_C });
  const rUrFace = addStep(L('Column Face Shear UR', '柱邊沖切應力比'), 'UR_0', '= v₀ / v_max', { f: `D${rV0}/F${rV0}`, v: fc.ur, s: urStyle(S, fc.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: fc.pass ? passWord : failWord, s: fc.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 2. 1.5d PERIMETER & LINKS
  sb.addMergedBanner(`2. ${L('CRITICAL PERIMETER u₁ (1.5d) & PUNCHING LINKS', '1.5d 臨界周界與抗沖切箍筋')} — Cl. 6.1.5.6–7 & Table 6.3`, S.CHK_HDR, 7, 20);
  const { rVc } = addVcSteps('Punch', `F${rRhoAvg}`, '1000', `D${rD}`, rFcu, { rhoPct: Math.max(0.15, Math.min(3, g.rhoAvg)), depthFactor: Math.max(0.67, Math.pow(400 / Math.max(50, g.d), 0.25)), fcuFactor: Math.pow(Math.min(40, Math.max(25, d.fcu)) / 25, 1 / 3), vc: p1.vc });
  const rV1 = addStep(L('Critical Perimeter Shear Stress v₁', '1.5d 臨界剪應力 v₁'), 'v₁', '= (V_eff × 1000) / (u₁ · d) ≤ 2·vc', { f: `(F${rBeta}*1000)/(F${rU0}*D${rD})`, v: p1.v1, s: S.NUM3_BOLD }, 'N/mm²', { f: `2*D${rVc}`, v: p1.twoVc, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=D${rVc},"NO LINKS",IF(D${sb.nextRowNum()}<=F${sb.nextRowNum()},"LINKS REQ","FAIL >2vc"))`, t: 'str', v: !p1.needsLinks ? 'NO LINKS' : (p1.exceeds2vc ? 'FAIL >2vc' : 'LINKS REQ'), s: !p1.needsLinks ? S.BADGE_PASS : (p1.exceeds2vc ? S.BADGE_FAIL : S.BADGE_WARN) });
  const rAsv1 = addStep(L('Required Punching Links ΣAsv per Ring', '每圈所需抗沖切箍筋'), 'ΣAsv', 'Cl. 6.1.5.7 (≤1.6vc vs 1.6–2.0vc)', { f: `IF(D${rV1}<=D${rVc},0,IF(D${rV1}<=1.6*D${rVc},MAX((0.4*F${rU0}*D${rD})/F${rFyv},((D${rV1}-D${rVc})*F${rU0}*D${rD})/F${rFyv}),MAX((0.4*F${rU0}*D${rD})/F${rFyv},(5*(0.7*D${rV1}-D${rVc})*F${rU0}*D${rD})/F${rFyv})))`, v: p1.AsvReq1, s: S.NUM0_BOLD }, 'mm²/ring', { f: `F${rLinkDia}*(PI()*D${rLinkDia}^2/4)`, v: p1.AsvProvPerPerim, s: S.NUM0 }, { v: 'Provided', s: S.TEXT_C });
  const rUrLinks = addStep(L('Perimeter u₁ / Links Utilization', '臨界周界與箍筋應力比'), 'UR_1', '= IF(v₁>vc, IF(v₁>2vc, MAX(1.05,v₁/2vc), ΣAsv/Prov), v₁/vc)', { f: `IF(D${rV1}>D${rVc},IF(D${rV1}>2*D${rVc},MAX(1.05,D${rV1}/(2*D${rVc})),D${rAsv1}/MAX(1,F${rAsv1})),D${rV1}/D${rVc})`, v: p1.ur, s: urStyle(S, p1.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: p1.pass ? passWord : failWord, s: p1.pass ? S.BADGE_PASS : S.BADGE_FAIL });
  const rThin = addStep(L('Min Slab Thickness Check for Links', '抗沖切箍筋最小板厚'), 'UR_h', 'Cl. 6.1.5.7: h ≥ 200 mm if links required', { f: `IF(AND(D${rV1}>D${rVc},D${rH}<200),200/D${rH},0)`, v: p1.thinSlabWarn ? 200 / d.h : 0, s: p1.thinSlabWarn ? S.UR_FAIL : S.UR_PASS }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","FAIL h<200")`, t: 'str', v: p1.thinSlabWarn ? 'FAIL h<200' : passWord, s: p1.thinSlabWarn ? S.BADGE_FAIL : S.BADGE_PASS });

  // Outer Perimeters k=1..4 (live formulas!)
  sb.addMergedBanner(`3. ${L('OUTER PERIMETER CHECKS (0.75d INCREMENTS)', '外圍周界檢核 (每 0.75d 遞增)')} — Cl. 6.1.5.7`, S.CHK_HDR, 7, 20);
  for (let k = 1; k <= 4; k++) {
    const ukF = `F${rU0}+${k}*(${duF})`;
    addStep(`Outer Perimeter #${k} (${(1.5 + 0.75 * k).toFixed(2)}d)`, `v_out${k}`, `u = u₁ + ${k}·Δu ; v = Veff / (u·d)`, { f: `(F${rBeta}*1000)/((${ukF})*D${rD})`, v: 0, s: S.NUM3 }, 'N/mm²', { f: ukF, v: 0, s: S.NUM0 }, { f: `IF(D${sb.nextRowNum()}>D${rVc},"LINKS REQ","OK (≤vc)")`, t: 'str', v: 'OK', s: S.TEXT_C });
  }

  const { rRef, rTotal } = finalizeSummary([
    { name: L('Column Face Shear (v₀ ≤ vmax)', '柱邊沖切剪應力'), sym: 'UR_0', clause: 'Cl. 6.1.5.7(b)', ref: `D${rUrFace}`, val: fc.ur, pass: fc.pass },
    { name: L('Critical Perimeter u₁ & Links', '1.5d 周界與箍筋'), sym: 'UR_1', clause: 'Cl. 6.1.5.6–7', ref: `D${rUrLinks}`, val: p1.ur, pass: p1.pass },
    { name: L('Min Thickness for Links (h≥200)', '最小板厚要求'), sym: 'UR_h', clause: 'Cl. 6.1.5.7', ref: `D${rThin}`, val: p1.thinSlabWarn ? 200 / d.h : 0, pass: !p1.thinSlabWarn }
  ], res.summary.pass, res.summary.maxUR, res.summary.governingCheck);

  const sheet2Xml = buildScheduleSheet(
    sheetNames[0],
    ['Ref', 'h (mm)', 'Col', 'V (kN)', 'β', 'Veff', 'v0/vmax', 'v1/vc', 'ΣAsv req', 'Max UR', 'Status'],
    sh1 => [
      { f: `${sh1}!B${rRef}`, t: 'str', v: d.ref, s: S.TEXT_BOLD },
      { f: `${sh1}!D${rH}`, v: d.h, s: S.NUM0 },
      { f: `${sh1}!D${rCx}&"x"&${sh1}!F${rCx}`, t: 'str', v: `${d.cx}x${d.cy}`, s: S.TEXT_C },
      { f: `${sh1}!D${rV}`, v: d.V_kN, s: S.NUM1 },
      { f: `${sh1}!D${rBeta}`, v: f.beta, s: S.NUM3 },
      { f: `${sh1}!F${rBeta}`, v: f.Veff_kN, s: S.NUM1 },
      { f: `${sh1}!D${rV0}`, v: fc.v0, s: S.NUM3 },
      { f: `${sh1}!D${rV1}`, v: p1.v1, s: S.NUM3 },
      { f: `${sh1}!D${rAsv1}`, v: p1.AsvReq1, s: S.NUM0 },
      { f: `${sh1}!D${rTotal}`, v: res.summary.maxUR, s: urStyle(S, res.summary.maxUR) },
      { f: `IF(J3<=1,"${passWord}","${failWord}")`, t: 'str', v: res.summary.pass ? passWord : failWord, s: res.summary.pass ? S.BADGE_PASS : S.BADGE_FAIL }
    ], lang, S
  );

  return { sheetNames, engSb: sb, sheet3Xml: sheet2Xml };
}

// ==================== MODULE 6: PAD FOOTING ====================
function buildFootingWorkbook(d, res, lang, S) {
  const sheetNames = lang === 'zh' ? ['獨立基礎計算書', '構件總表數據'] : ['Footing Calc Sheet', 'Schedule Data'];
  const ctx = createSheetContext(lang, S, 'RC PAD FOOTING (Cl. 6.7)', '鋼筋混凝土獨立柱基 (Cl. 6.7)', d.ref);
  const { sb, L, passWord, failWord, addStep, addSectionHeader, addStressBlockSteps, addVcSteps, finalizeSummary } = ctx;
  const g = res.geometry, br = res.bearing, fl = res.flexure, sh1 = res.oneWayShear, pn = res.punching, dt = res.detailing;

  addSectionHeader('SECTION A. DESIGN INPUTS (BLUE CELLS = EDITABLE INPUTS)', 'A. 設計輸入參數 (藍色底格為可編輯輸入)');
  const rFcu = addStep(L('Concrete Cube Strength', '混凝土強度'), 'f_cu', 'Concrete grade', { v: d.fcu, s: S.INP_0 }, 'N/mm²');
  const rFy = addStep(L('Rebar Yield Strength', '鋼筋屈服強度'), 'f_y', 'f_yd = 0.87 × f_y', { v: d.fy, s: S.INP_0 }, 'N/mm²', { f: `0.87*D${sb.nextRowNum()}`, v: 0.87 * d.fy, s: S.NUM1 }, { v: 'f_yd', s: S.TEXT_C });
  const rCov = addStep(L('Bottom Cover', '底面保護層'), 'c', '≥50 mm blinding / 75 mm earth', { v: d.cover, s: S.INP_0 }, 'mm');
  const rLx = addStep(L('Footing Length Lx & Width Ly', '基礎尺寸 Lx 與 Ly'), 'L_x', 'Area A = Lx × Ly', { v: d.Lx_m, s: S.INP_2 }, 'm', { v: d.Ly_m, s: S.INP_2 }, { v: 'Ly (Input)', s: S.TEXT_C });
  const rH = addStep(L('Footing Depth h & Backfill Soil', '基礎厚度 h 與覆土深'), 'h', 'Concrete γ=24.5, Soil γ=19.0 kN/m³', { v: d.h, s: S.INP_0 }, 'mm', { v: d.soilDepth_m, s: S.INP_2 }, { v: 'h_soil (m)', s: S.TEXT_C });
  const rCol = addStep(L('Column Dimensions cx & cy', '柱截面尺寸 cx 與 cy'), 'c_x', 'Column size', { v: d.cx, s: S.INP_0 }, 'mm', { v: d.cy, s: S.INP_0 }, { v: 'c_y (Input)', s: S.TEXT_C });
  const rEcc = addStep(L('Column Center Offset ex / ey', '柱身偏心距 ex / ey'), 'e_xc', 'From footing center (+R/+T)', { v: d.eccentric ? d.ex_col_mm : 0, s: S.INP_0 }, 'mm', { v: d.eccentric ? d.ey_col_mm : 0, s: S.INP_0 }, { v: 'e_yc (mm)', s: S.TEXT_C });
  const rQall = addStep(L('Allowable Soil Bearing Capacity', '容許地基承載力'), 'q_allow', 'SLS bearing limit', { v: d.qAllow_kPa, s: S.INP_1 }, 'kPa');
  const rNsls = addStep(L('SLS Column Axial N_sls', 'SLS 柱軸力'), 'N_SLS', 'Unfactored axial load', { v: d.Nsls_kN, s: S.INP_1 }, 'kN');
  const rMsls = addStep(L('SLS Moments Mx_sls & My_sls', 'SLS 柱彎矩 Mx / My'), 'Mx_SLS', 'Unfactored moments', { v: d.Mxsls_kNm, s: S.INP_1 }, 'kNm', { v: d.Mysls_kNm, s: S.INP_1 }, { v: 'My_SLS', s: S.TEXT_C });
  const rNuls = addStep(L('ULS Column Axial N_uls', 'ULS 設計軸力'), 'N_ULS', 'Factored axial load', { v: d.Nuls_kN, s: S.INP_1 }, 'kN');
  const rMuls = addStep(L('ULS Moments Mx_uls & My_uls', 'ULS 設計彎矩 Mx / My'), 'Mx_ULS', 'Factored moments', { v: d.Mxuls_kNm, s: S.INP_1 }, 'kNm', { v: d.Myuls_kNm, s: S.INP_1 }, { v: 'My_ULS', s: S.TEXT_C });
  const rDiaX = addStep(L('Bottom X-Dir Bar Ø & Spacing', '底層 X 向配筋'), 'Ø_x', 'As,x = (πØ²/4)·(1000/s)', { v: d.diaX, s: S.INP_0 }, 'mm', { v: d.spacingX, s: S.INP_0 }, { v: 's_x (Input)', s: S.TEXT_C });
  const rDiaY = addStep(L('Bottom Y-Dir Bar Ø & Spacing', '底層 Y 向配筋'), 'Ø_y', 'As,y = (πØ²/4)·(1000/s)', { v: d.diaY, s: S.INP_0 }, 'mm', { v: d.spacingY, s: S.INP_0 }, { v: 's_y (Input)', s: S.TEXT_C });

  sb.addBlankRow(8);
  addSectionHeader('SECTION B. STEP-BY-STEP CALCULATIONS (100% LIVE EXCEL FORMULAS)', 'B. 逐條詳細規範計算步驟 (100% Excel 實時公式)');
  const { rFcd, rKp } = addStressBlockSteps(rFcu, d.fcu);

  // Derived Geometry & Rebar
  const rAftg = addStep(L('Footing Area & Self-Weight', '基礎面積與自重覆土'), 'A_ftg', '= Lx·Ly ; W_self = (24.5·h/1000 + 19·h_s)·A', { f: `D${rLx}*F${rLx}`, v: d.Lx_m * d.Ly_m, s: S.NUM2 }, 'm²', { f: `(24.5*(D${rH}/1000)+19*F${rH})*D${sb.nextRowNum()}`, v: g.Wself_kN, s: S.NUM1 }, { v: 'W_self (kN)', s: S.TEXT_C });
  const rExC = addStep(L('Clamped Column Offsets (m)', '校核後柱偏心距 (m)'), 'ex_m', 'Clamped inside footing boundary', { f: `MAX(-MAX(0,(D${rLx}*1000-D${rCol})/2),MIN(MAX(0,(D${rLx}*1000-D${rCol})/2),D${rEcc}))/1000`, v: g.ex_mm / 1000, s: S.NUM3 }, 'm', { f: `MAX(-MAX(0,(F${rLx}*1000-F${rCol})/2),MIN(MAX(0,(F${rLx}*1000-F${rCol})/2),F${rEcc}))/1000`, v: g.ey_mm / 1000, s: S.NUM3 }, { v: 'ey_m (m)', s: S.TEXT_C });
  const rProjX = addStep(L('X Projections (Right / Left)', 'X 向懸臂伸出長 (右/左)'), 'a_xR', '= MAX(0, Lx/2 − ex − cx/2000)', { f: `MAX(0,D${rLx}/2-D${rExC}-D${rCol}/2000)`, v: g.aX_right, s: S.NUM2 }, 'm', { f: `MAX(0,D${rLx}/2+D${rExC}-D${rCol}/2000)`, v: g.aX_left, s: S.NUM2 }, { v: 'a_xL (m)', s: S.TEXT_C });
  const rProjY = addStep(L('Y Projections (Top / Bottom)', 'Y 向懸臂伸出長 (上/下)'), 'a_yT', '= MAX(0, Ly/2 − ey − cy/2000)', { f: `MAX(0,F${rLx}/2-F${rExC}-F${rCol}/2000)`, v: g.aY_top, s: S.NUM2 }, 'm', { f: `MAX(0,F${rLx}/2+F${rExC}-F${rCol}/2000)`, v: g.aY_bot, s: S.NUM2 }, { v: 'a_yB (m)', s: S.TEXT_C });
  const rDx = addStep(L('Effective Depths dx / dy / d_avg', '有效高度 dx / dy'), 'd_x', 'dx = h−c−Øx/2 ; dy = h−c−Øx−Øy/2', { f: `D${rH}-D${rCov}-D${rDiaX}/2`, v: g.dx, s: S.NUM1 }, 'mm', { f: `D${rH}-D${rCov}-D${rDiaX}-D${rDiaY}/2`, v: g.dy, s: S.NUM1 }, { v: 'd_y (mm)', s: S.TEXT_C });
  const rDavg = addStep(L('Average Effective Depth d_avg', '平均有效高度'), 'd_avg', '= (dx + dy) / 2', { f: `(D${rDx}+F${rDx})/2`, v: g.dAvg, s: S.NUM1_BOLD }, 'mm');
  const rAsProv = addStep(L('Provided Bottom Mesh As,x / As,y', '實配底層鋼筋面積'), 'As,x', '= (πØ²/4)·(1000/s)', { f: `(PI()*D${rDiaX}^2/4)*(1000/F${rDiaX})`, v: fl.flexX.AsProv, s: S.NUM0 }, 'mm²/m', { f: `(PI()*D${rDiaY}^2/4)*(1000/F${rDiaY})`, v: fl.flexY.AsProv, s: S.NUM0 }, { v: 'As,y', s: S.TEXT_C });

  // 1. SLS BEARING
  sb.addMergedBanner(`1. ${L('SLS BEARING PRESSURE & UPLIFT CHECK', 'SLS 地基承載力與零拉力驗算')} — Cl. 6.7`, S.CHK_HDR, 7, 20);
  const rPtot = addStep(L('Total SLS Vertical Load P_tot', 'SLS 總豎向荷載'), 'P_tot', '= N_SLS + W_self', { f: `D${rNsls}+F${rAftg}`, v: d.Nsls_kN + g.Wself_kN, s: S.NUM1_BOLD }, 'kN');
  const rMtotS = addStep(L('Total SLS Moments about Centroid', '基礎形心處總 SLS 彎矩'), 'Mx_tot', '= Mx_SLS + N_SLS·ex_m', { f: `D${rMsls}+D${rNsls}*D${rExC}`, v: br.Mxtot_sls, s: S.NUM1 }, 'kNm', { f: `F${rMsls}+D${rNsls}*F${rExC}`, v: br.Mytot_sls, s: S.NUM1 }, { v: 'My_tot', s: S.TEXT_C });
  const rQavgS = addStep(L('SLS Average Pressure & Stress Shifts', '平均土壓與彎矩應力'), 'q_avg', 'q_avg = P/A ; Δqx = 6·Mx/(Ly·Lx²)', { f: `D${rPtot}/D${rAftg}`, v: br.qAvg_sls, s: S.NUM1 }, 'kPa', { f: `6*D${rMtotS}/(F${rLx}*D${rLx}^2)`, v: 0, s: S.NUM1 }, { v: 'Δqx (kPa)', s: S.TEXT_C });
  const rDqYS = addStep(L('SLS Y-Direction Stress Shift & Kern', 'Y 向彎矩應力與核區比'), 'Δq_y', '= 6·My/(Lx·Ly²) ; Kern = 6|ex|/Lx + 6|ey|/Ly', { f: `6*F${rMtotS}/(D${rLx}*F${rLx}^2)`, v: 0, s: S.NUM1 }, 'kPa', { f: `(6*ABS(D${rMtotS}/MAX(0.1,D${rPtot}))/D${rLx})+(6*ABS(F${rMtotS}/MAX(0.1,D${rPtot}))/F${rLx})`, v: br.kernRatio, s: S.NUM3 }, { v: 'Kern ≤ 1.0', s: S.TEXT_C });
  const rQmaxS = addStep(L('Peak & Min SLS Bearing Pressure', '最大與最小 SLS 地基反力'), 'q_max', '= q_avg + |Δqx| + |Δqy| (Redist. if uniaxial uplift)', { f: `IF(D${rQavgS}-ABS(F${rQavgS})-ABS(D${rDqYS})<-0.05,IF(AND(ABS(F${rMtotS}/MAX(0.1,D${rPtot}))<0.005,ABS(D${rMtotS}/MAX(0.1,D${rPtot}))>D${rLx}/6),(2*D${rPtot})/(F${rLx}*MAX(0.2*D${rLx},3*(D${rLx}/2-ABS(D${rMtotS}/MAX(0.1,D${rPtot}))))),IF(AND(ABS(D${rMtotS}/MAX(0.1,D${rPtot}))<0.005,ABS(F${rMtotS}/MAX(0.1,D${rPtot}))>F${rLx}/6),(2*D${rPtot})/(D${rLx}*MAX(0.2*F${rLx},3*(F${rLx}/2-ABS(F${rMtotS}/MAX(0.1,D${rPtot}))))),D${rQavgS}+ABS(F${rQavgS})+ABS(D${rDqYS}))),D${rQavgS}+ABS(F${rQavgS})+ABS(D${rDqYS}))`, v: br.qMax_sls, s: S.NUM1_BOLD }, 'kPa', { f: `D${rQavgS}-ABS(F${rQavgS})-ABS(D${rDqYS})`, v: br.qMin_sls, s: S.NUM1 }, { f: `IF(F${sb.nextRowNum()}<-0.05,"UPLIFT","NO UPLIFT")`, t: 'str', v: br.hasUplift ? 'UPLIFT' : 'NO UPLIFT', s: br.hasUplift ? S.BADGE_FAIL : S.BADGE_PASS });
  const rUrBrg = addStep(L('SLS Bearing Utilization Ratio', '地基承載力應力比'), 'UR_brg', '= q_max / q_allow (and q_min ≥ 0)', { f: `IF(F${rQmaxS}<-0.05,MAX(1.01,D${rQmaxS}/MAX(1,D${rQall})),D${rQmaxS}/MAX(1,D${rQall}))`, v: br.hasUplift ? Math.max(1.01, br.ur) : br.ur, s: br.pass ? urStyle(S, br.ur) : S.UR_FAIL }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: br.pass ? passWord : failWord, s: br.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 2. ULS FLEXURE (4 FACES)
  sb.addMergedBanner(`2. ${L('ULS NET SOIL PRESSURE & 4-FACE FLEXURE', 'ULS 淨土反力與柱邊抗彎')} — Cl. 6.7.2 & Cl. 6.1.2.4`, S.CHK_HDR, 7, 20);
  const rQu = addStep(L('ULS Net Soil Pressure qu,avg & Shifts', 'ULS 淨反力與傾斜分量'), 'q_u,avg', '= N_ULS / A ; Δqu_x = 6·Mx_u/(Ly·Lx²)', { f: `D${rNuls}/D${rAftg}`, v: d.Nuls_kN / (d.Lx_m * d.Ly_m), s: S.NUM1 }, 'kPa', { f: `6*(D${rMuls}+D${rNuls}*D${rExC})/(F${rLx}*D${rLx}^2)`, v: 0, s: S.NUM1 }, { v: 'Δqu_x', s: S.TEXT_C });
  const rDquY = addStep(L('ULS Y-Direction Net Soil Shift', 'ULS Y 向反力傾斜'), 'Δqu_y', '= 6·(My_u + N_u·ey) / (Lx·Ly²)', { f: `6*(F${rMuls}+D${rNuls}*F${rExC})/(D${rLx}*F${rLx}^2)`, v: 0, s: S.NUM1 }, 'kPa');
  const rMxF = addStep(L('Governing X-Face Cantilever Moment', 'X 向柱邊控制彎矩'), 'M_x', '= MAX(M_right, M_left) = (a²/6)·(q_face + 2·q_edge)', { f: `MAX((D${rProjX}^2/6)*(MAX(0,D${rQu}+(2*F${rQu}/D${rLx})*(D${rExC}+D${rCol}/2000))+2*MAX(0,D${rQu}+F${rQu})),(F${rProjX}^2/6)*(MAX(0,D${rQu}+(2*F${rQu}/D${rLx})*(D${rExC}-D${rCol}/2000))+2*MAX(0,D${rQu}-F${rQu})))`, v: fl.MxFace, s: S.NUM1_BOLD }, 'kNm/m');
  const rMyF = addStep(L('Governing Y-Face Cantilever Moment', 'Y 向柱邊控制彎矩'), 'M_y', '= MAX(M_top, M_bot) = (a²/6)·(q_face + 2·q_edge)', { f: `MAX((D${rProjY}^2/6)*(MAX(0,D${rQu}+(2*D${rDquY}/F${rLx})*(F${rExC}+F${rCol}/2000))+2*MAX(0,D${rQu}+D${rDquY})),(F${rProjY}^2/6)*(MAX(0,D${rQu}+(2*D${rDquY}/F${rLx})*(F${rExC}-F${rCol}/2000))+2*MAX(0,D${rQu}-D${rDquY})))`, v: fl.MyFace, s: S.NUM1_BOLD }, 'kNm/m');
  const rAsMin = addStep(L('Minimum Footing Steel (Table 9.1)', '基礎最小配筋 (0.13%)'), 'As,min', '= 0.0013 × 1000 × h', { f: `0.0013*1000*D${rH}`, v: fl.AsMin, s: S.NUM0 }, 'mm²/m');
  const rKx = addStep(L('X-Dir Moment Factor Kx & Steel As,x', 'X 向抗彎係數與配筋'), 'As,x', 'K = Mx/(1000·dx²·fcu) ; As = MAX(Mx/(fyd·z), As,min)', { f: `MAX((D${rMxF}*1000000)/(F${rFy}*MIN(0.95*D${rDx},D${rDx}*(0.5+SQRT(MAX(0.001,0.25-MIN((D${rMxF}*1000000)/(1000*D${rDx}^2*D${rFcu}),D${rKp})/(2*(D${rFcd}/D${rFcu}))))))),D${rAsMin})`, v: fl.flexX.AsDesign, s: S.NUM0_BOLD }, 'mm²/m', { f: `(D${rMxF}*1000000)/(1000*D${rDx}^2*D${rFcu})`, v: fl.flexX.K, s: S.NUM4 }, { v: 'K_x', s: S.TEXT_C });
  const rKy = addStep(L('Y-Dir Moment Factor Ky & Steel As,y', 'Y 向抗彎係數與配筋'), 'As,y', 'K = My/(1000·dy²·fcu) ; As = MAX(My/(fyd·z), As,min)', { f: `MAX((D${rMyF}*1000000)/(F${rFy}*MIN(0.95*F${rDx},F${rDx}*(0.5+SQRT(MAX(0.001,0.25-MIN((D${rMyF}*1000000)/(1000*F${rDx}^2*D${rFcu}),D${rKp})/(2*(D${rFcd}/D${rFcu}))))))),D${rAsMin})`, v: fl.flexY.AsDesign, s: S.NUM0_BOLD }, 'mm²/m', { f: `(D${rMyF}*1000000)/(1000*F${rDx}^2*D${rFcu})`, v: fl.flexY.K, s: S.NUM4 }, { v: 'K_y', s: S.TEXT_C });
  const rUrFlex = addStep(L('Governing ULS Flexure UR (X & Y)', '抗彎控制應力比'), 'UR_flex', '= MAX(UR_flexX, UR_flexY)', { f: `MAX(IF(F${rKx}>D${rKp},MAX(1.05,F${rKx}/D${rKp}),D${rKx}/MAX(1,D${rAsProv})),IF(F${rKy}>D${rKp},MAX(1.05,F${rKy}/D${rKp}),D${rKy}/MAX(1,F${rAsProv})))`, v: fl.ur, s: urStyle(S, fl.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: fl.pass ? passWord : failWord, s: fl.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 3. ONE-WAY SHEAR AT 1.0d
  sb.addMergedBanner(`3. ${L('ONE-WAY BEAM SHEAR AT 1.0d FROM COLUMN FACES', '1.0d 處單向抗剪驗算')} — Cl. 6.7.3 & Table 6.3`, S.CHK_HDR, 7, 20);
  const rV1x = addStep(L('Governing X-Dir Shear V1x & Stress v1x', 'X 向 1.0d 剪力與應力'), 'v_1x', '= MAX(V_R, V_L) / dx', { f: `(MAX(IF(D${rProjX}>D${rDx}/1000,0.5*(MAX(0,D${rQu}+(2*F${rQu}/D${rLx})*(D${rExC}+D${rCol}/2000+D${rDx}/1000))+MAX(0,D${rQu}+F${rQu}))*(D${rProjX}-D${rDx}/1000),0),IF(F${rProjX}>D${rDx}/1000,0.5*(MAX(0,D${rQu}+(2*F${rQu}/D${rLx})*(D${rExC}-D${rCol}/2000-D${rDx}/1000))+MAX(0,D${rQu}-F${rQu}))*(F${rProjX}-D${rDx}/1000),0))*1000)/(1000*D${rDx})`, v: sh1.v1x, s: S.NUM3_BOLD }, 'N/mm²');
  const vcX = addVcSteps('1-Way X', `D${rAsProv}`, '1000', `D${rDx}`, rFcu, { rhoPct: Math.max(0.15, Math.min(3, 100 * fl.flexX.AsProv / (1000 * g.dx))), depthFactor: Math.max(0.67, Math.pow(400 / Math.max(50, g.dx), 0.25)), fcuFactor: Math.pow(Math.min(40, Math.max(25, d.fcu)) / 25, 1 / 3), vc: sh1.vcX });
  const rV1y = addStep(L('Governing Y-Dir Shear V1y & Stress v1y', 'Y 向 1.0d 剪力與應力'), 'v_1y', '= MAX(V_T, V_B) / dy', { f: `(MAX(IF(D${rProjY}>F${rDx}/1000,0.5*(MAX(0,D${rQu}+(2*D${rDquY}/F${rLx})*(F${rExC}+F${rCol}/2000+F${rDx}/1000))+MAX(0,D${rQu}+D${rDquY}))*(D${rProjY}-F${rDx}/1000),0),IF(F${rProjY}>F${rDx}/1000,0.5*(MAX(0,D${rQu}+(2*D${rDquY}/F${rLx})*(F${rExC}-F${rCol}/2000-F${rDx}/1000))+MAX(0,D${rQu}-D${rDquY}))*(F${rProjY}-F${rDx}/1000),0))*1000)/(1000*F${rDx})`, v: sh1.v1y, s: S.NUM3_BOLD }, 'N/mm²');
  const vcY = addVcSteps('1-Way Y', `F${rAsProv}`, '1000', `F${rDx}`, rFcu, { rhoPct: Math.max(0.15, Math.min(3, 100 * fl.flexY.AsProv / (1000 * g.dy))), depthFactor: Math.max(0.67, Math.pow(400 / Math.max(50, g.dy), 0.25)), fcuFactor: Math.pow(Math.min(40, Math.max(25, d.fcu)) / 25, 1 / 3), vc: sh1.vcY });
  const rUr1W = addStep(L('One-Way Shear Utilization Ratio', '單向抗剪應力比'), 'UR_1w', '= MAX(v_1x/vc,x, v_1y/vc,y)', { f: `MAX(D${rV1x}/D${vcX.rVc},D${rV1y}/D${vcY.rVc})`, v: sh1.ur, s: urStyle(S, sh1.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: sh1.pass ? passWord : failWord, s: sh1.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 4. TWO-WAY PUNCHING SHEAR
  sb.addMergedBanner(`4. ${L('TWO-WAY PUNCHING SHEAR (FACE u₀ & CLIPPED 1.5d u₁)', '雙向沖切驗算 (柱面與 1.5d 周界)')} — Cl. 6.7.3 & Cl. 6.1.5`, S.CHK_HDR, 7, 20);
  const rU0 = addStep(L('Column Face Perimeter u₀ & Stress v₀', '柱面周界 u₀ 與剪應力 v₀'), 'v₀', '= (N_ULS·1000) / (u₀ · d_avg) ≤ vmax', { f: `(D${rNuls}*1000)/(MAX(D${rCol}+F${rCol},IF(D${rProjX}<0.005,0,F${rCol})+IF(F${rProjX}<0.005,0,F${rCol})+IF(D${rProjY}<0.005,0,D${rCol})+IF(F${rProjY}<0.005,0,D${rCol}))*D${rDavg})`, v: pn.v0, s: S.NUM3_BOLD }, 'N/mm²', { f: `MIN(0.8*SQRT(D${rFcu}),7)`, v: pn.vMax, s: S.NUM2 }, { v: 'v_max', s: S.TEXT_C });
  const rClipX = addStep(L('Clipped 1.5d Box X Bounds (mm)', '1.5d 沖切框 X 界線'), 'X_L / R', 'Clipped to [-Lx/2, +Lx/2]', { f: `MAX(-D${rLx}*500,D${rExC}*1000-D${rCol}/2-1.5*D${rDavg})`, v: pn.clipBox.clipXL, s: S.NUM0 }, 'mm', { f: `MIN(D${rLx}*500,D${rExC}*1000+D${rCol}/2+1.5*D${rDavg})`, v: pn.clipBox.clipXR, s: S.NUM0 }, { v: 'clip_XR', s: S.TEXT_C });
  const rClipY = addStep(L('Clipped 1.5d Box Y Bounds (mm)', '1.5d 沖切框 Y 界線'), 'Y_B / T', 'Clipped to [-Ly/2, +Ly/2]', { f: `MAX(-F${rLx}*500,F${rExC}*1000-F${rCol}/2-1.5*D${rDavg})`, v: pn.clipBox.clipYB, s: S.NUM0 }, 'mm', { f: `MIN(F${rLx}*500,F${rExC}*1000+F${rCol}/2+1.5*D${rDavg})`, v: pn.clipBox.clipYT, s: S.NUM0 }, { v: 'clip_YT', s: S.TEXT_C });
  const rU1 = addStep(L('Active 1.5d Perimeter u₁ & Area A_in', '有效 1.5d 周界與扣除面積'), 'u₁', 'Sums active interior sides only', { f: `IF(D${rExC}*1000-D${rCol}/2-1.5*D${rDavg}>-D${rLx}*500+1,MAX(0,F${rClipY}-D${rClipY}),0)+IF(D${rExC}*1000+D${rCol}/2+1.5*D${rDavg}<D${rLx}*500-1,MAX(0,F${rClipY}-D${rClipY}),0)+IF(F${rExC}*1000-F${rCol}/2-1.5*D${rDavg}>-F${rLx}*500+1,MAX(0,F${rClipX}-D${rClipX}),0)+IF(F${rExC}*1000+F${rCol}/2+1.5*D${rDavg}<F${rLx}*500-1,MAX(0,F${rClipX}-D${rClipX}),0)`, v: pn.u1, s: S.NUM0_BOLD }, 'mm', { f: `(MAX(0,F${rClipX}-D${rClipX})/1000)*(MAX(0,F${rClipY}-D${rClipY})/1000)`, v: pn.A_inside_m2, s: S.NUM2 }, { v: 'A_in (m²)', s: S.TEXT_C });
  const rVp = addStep(L('Net Punching Load V_punch & Stress v₁', '淨沖切力與 1.5d 剪應力'), 'V_p', '= MAX(0, N_ULS − q_u,clip·A_in) ; v₁ = V_p/(u₁·d_avg)', { f: `IF(D${rU1}<1,0,MAX(0,D${rNuls}-MAX(0,D${rQu}+(2*F${rQu}/D${rLx})*((D${rClipX}+F${rClipX})/2000)+(2*D${rDquY}/F${rLx})*((D${rClipY}+F${rClipY})/2000))*F${rU1}))`, v: pn.Vpunch_kN, s: S.NUM1 }, 'kN', { f: `IF(D${rU1}<1,0,(D${sb.nextRowNum()}*1000)/(D${rU1}*D${rDavg}))`, v: pn.v1, s: S.NUM3_BOLD }, { v: 'v₁ (MPa)', s: S.TEXT_C });
  const vcP = addVcSteps('Punch', `SQRT(D${rAsProv}*F${rAsProv})`, '1000', `D${rDavg}`, rFcu, { rhoPct: Math.max(0.15, Math.min(3, 100 * Math.sqrt(fl.flexX.AsProv * fl.flexY.AsProv) / (1000 * g.dAvg))), depthFactor: Math.max(0.67, Math.pow(400 / Math.max(50, g.dAvg), 0.25)), fcuFactor: Math.pow(Math.min(40, Math.max(25, d.fcu)) / 25, 1 / 3), vc: pn.vcPunch });
  const rUrPn = addStep(L('Punching Shear Utilization Ratio', '雙向沖切應力比'), 'UR_pn', '= MAX(v₀/vmax, v₁/vc,punch)', { f: `MAX(D${rU0}/F${rU0},IF(D${rU1}<1,0,F${rVp}/D${vcP.rVc}))`, v: pn.ur, s: urStyle(S, pn.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: pn.pass ? passWord : failWord, s: pn.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 5. DETAILING & ANCHORAGE
  sb.addMergedBanner(`5. ${L('SPACING & TENSION ANCHORAGE', '間距與錨固長度')} — Cl. 8.4 & Cl. 9.3`, S.CHK_HDR, 7, 20);
  const rAnch = addStep(L('Tension Anchorage Length l_bd (X / Y)', '受拉錨固長度 l_bd'), 'l_bd,x', '= ROUND(0.87·fy·Ø / (4·0.5·√fcu), 0)', { f: `ROUND((0.87*D${rFy}*D${rDiaX})/(4*0.5*SQRT(D${rFcu})),0)`, v: dt.lbdX_mm, s: S.NUM0 }, 'mm', { f: `ROUND((0.87*D${rFy}*D${rDiaY})/(4*0.5*SQRT(D${rFcu})),0)`, v: dt.lbdY_mm, s: S.NUM0 }, { v: 'l_bd,y (mm)', s: S.TEXT_C });
  void rAnch;
  const rUrSp = addStep(L('Bar Spacing Limit Check (≤ 300 mm)', '鋼筋間距限值驗算'), 'UR_sp', 's_max = MIN(3·d_avg, 300)', { f: `IF(AND(F${rDiaX}<=MIN(3*D${rDavg},300),F${rDiaY}<=MIN(3*D${rDavg},300)),MIN(0.95,MAX(F${rDiaX},F${rDiaY})/MIN(3*D${rDavg},300)),1.05)`, v: dt.pass ? 0.5 : 1.05, s: dt.pass ? S.UR_PASS : S.UR_FAIL }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: dt.pass ? passWord : failWord, s: dt.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  const { rRef, rTotal } = finalizeSummary([
    { name: L('SLS Bearing Pressure & Uplift', 'SLS 地基承載力'), sym: 'UR_brg', clause: 'Cl. 6.7', ref: `D${rUrBrg}`, val: br.hasUplift ? Math.max(1.01, br.ur) : br.ur, pass: br.pass },
    { name: L('ULS Flexure X & Y', 'ULS 雙向抗彎'), sym: 'UR_flex', clause: 'Cl. 6.7.2', ref: `D${rUrFlex}`, val: fl.ur, pass: fl.pass },
    { name: L('One-Way Shear (1.0d)', '1.0d 單向抗剪'), sym: 'UR_1w', clause: 'Cl. 6.7.3', ref: `D${rUr1W}`, val: sh1.ur, pass: sh1.pass },
    { name: L('Punching Shear (Face & 1.5d)', '雙向沖切剪力'), sym: 'UR_pn', clause: 'Cl. 6.7.3 / 6.1.5', ref: `D${rUrPn}`, val: pn.ur, pass: pn.pass },
    { name: L('Bar Spacing Limit', '鋼筋間距限值'), sym: 'UR_sp', clause: 'Cl. 9.3', ref: `D${rUrSp}`, val: dt.pass ? 0.5 : 1.05, pass: dt.pass }
  ], res.summary.pass, res.summary.maxUR, res.summary.governingCheck);

  const sheet2Xml = buildScheduleSheet(
    sheetNames[0],
    ['Ref', 'Lx×Ly×h', 'fcu', 'qmax/qall', 'Mx/My', 'As,x req', 'v1x/vc', 'v1_pn/vc', 'Max UR', 'Status'],
    sh1Ref => [
      { f: `${sh1Ref}!B${rRef}`, t: 'str', v: d.ref, s: S.TEXT_BOLD },
      { f: `${sh1Ref}!D${rLx}&"x"&${sh1Ref}!F${rLx}&"x"&${sh1Ref}!D${rH}`, t: 'str', v: `${d.Lx_m}x${d.Ly_m}x${d.h}`, s: S.TEXT_C },
      { f: `${sh1Ref}!D${rFcu}`, v: d.fcu, s: S.NUM0 },
      { f: `${sh1Ref}!D${rQmaxS}`, v: br.qMax_sls, s: S.NUM1 },
      { f: `${sh1Ref}!D${rMxF}`, v: fl.MxFace, s: S.NUM1 },
      { f: `${sh1Ref}!D${rKx}`, v: fl.flexX.AsDesign, s: S.NUM0 },
      { f: `${sh1Ref}!D${rV1x}`, v: sh1.v1x, s: S.NUM3 },
      { f: `${sh1Ref}!F${rVp}`, v: pn.v1, s: S.NUM3 },
      { f: `${sh1Ref}!D${rTotal}`, v: res.summary.maxUR, s: urStyle(S, res.summary.maxUR) },
      { f: `IF(I3<=1,"${passWord}","${failWord}")`, t: 'str', v: res.summary.pass ? passWord : failWord, s: res.summary.pass ? S.BADGE_PASS : S.BADGE_FAIL }
    ], lang, S
  );

  return { sheetNames, engSb: sb, sheet3Xml: sheet2Xml };
}

// ==================== MODULE 7: RC STAIRCASE ====================
function buildStairWorkbook(d, res, lang, S) {
  const sheetNames = lang === 'zh' ? ['樓梯設計計算書', '構件總表數據'] : ['Stair Calc Sheet', 'Schedule Data'];
  const ctx = createSheetContext(lang, S, 'RC WAIST-SLAB STAIRCASE (Cl. 6.6)', '鋼筋混凝土板式樓梯 (Cl. 6.6)', d.ref);
  const { sb, L, passWord, failWord, addStep, addSectionHeader, addStressBlockSteps, addVcSteps, finalizeSummary } = ctx;
  const g = res.geometry, ld = res.loading, fl = res.flexure, sh = res.shear, df = res.deflection, dt = res.detailing;
  const isCont = d.support === 'continuous';

  addSectionHeader('SECTION A. DESIGN INPUTS (BLUE CELLS = EDITABLE INPUTS)', 'A. 設計輸入參數 (藍色底格為可編輯輸入)');
  const rFcu = addStep(L('Concrete Cube Strength', '混凝土強度'), 'f_cu', 'Concrete grade', { v: d.fcu, s: S.INP_0 }, 'N/mm²');
  const rFy = addStep(L('Rebar Yield Strength', '鋼筋屈服強度'), 'f_y', 'f_yd = 0.87 × f_y', { v: d.fy, s: S.INP_0 }, 'N/mm²', { f: `0.87*D${sb.nextRowNum()}`, v: 0.87 * d.fy, s: S.NUM1 }, { v: 'f_yd', s: S.TEXT_C });
  const rCov = addStep(L('Nominal Cover', '保護層厚度'), 'c', 'Cover to main steel', { v: d.cover, s: S.INP_0 }, 'mm');
  const rHw = addStep(L('Waist Slab Thickness hw', '梯段腰板厚度'), 'h_w', 'Perpendicular to slope', { v: d.hw, s: S.INP_0 }, 'mm');
  const rRiser = addStep(L('Riser R & Going G', '踏步高 R 與踏步寬 G'), 'R', 'Ergonomic 2R + G', { v: d.riser, s: S.INP_0 }, 'mm', { v: d.going, s: S.INP_0 }, { v: 'G (Input)', s: S.TEXT_C });
  const rNT = addStep(L('Number of Treads (Goings)', '踏步級數 (寬度數)'), 'n_T', 'Risers = n_T + 1', { v: d.nTreads, s: S.INP_0 }, 'nos', { f: `D${sb.nextRowNum()}+1`, v: g.nRisers, s: S.NUM0 }, { v: 'n_Risers', s: S.TEXT_C });
  const rL1 = addStep(L('Bottom & Top Landing Spans', '上下休息平台跨度'), 'L₁', 'Horizontal landing spans', { v: d.Lland1_m, s: S.INP_2 }, 'm', { v: d.Lland2_m, s: S.INP_2 }, { v: 'L₂ (Input)', s: S.TEXT_C });
  const rFin = addStep(L('Finishes gk & Imposed Load qk', '飾面恒載與活載標準值'), 'g_fin', 'HK escape 4.0 / domestic 3.0 kPa', { v: d.finishes_kPa, s: S.INP_2 }, 'kPa', { v: d.qk_kPa, s: S.INP_2 }, { v: 'q_k (Input)', s: S.TEXT_C });
  const rBasic = addStep(L('Basic L/d Ratio (Table 7.3)', '基本跨高比 (表 7.3)'), 'Basic', isCont ? 'Continuous (26)' : 'Simply Supported (20)', { v: isCont ? 26 : 20, s: S.INP_0 }, '—');
  const rDiaM = addStep(L('Main Midspan Bar Ø & Spacing', '跨中底筋直徑與間距'), 'Ø_main', 'As,main = (πØ²/4)·(1000/s)', { v: d.diaMain, s: S.INP_0 }, 'mm', { v: d.spacingMain, s: S.INP_0 }, { v: 's_main', s: S.TEXT_C });
  const rDiaT = addStep(L('Support Top Bar Ø & Spacing', '支座面筋直徑與間距'), 'Ø_top', 'As,top = (πØ²/4)·(1000/s)', { v: d.diaTop, s: S.INP_0 }, 'mm', { v: d.spacingTop, s: S.INP_0 }, { v: 's_top', s: S.TEXT_C });
  const rDiaD = addStep(L('Distribution Bar Ø & Spacing', '橫向分佈筋直徑與間距'), 'Ø_dist', 'As,dist = (πØ²/4)·(1000/s)', { v: d.diaDist, s: S.INP_0 }, 'mm', { v: d.spacingDist, s: S.INP_0 }, { v: 's_dist', s: S.TEXT_C });

  sb.addBlankRow(8);
  addSectionHeader('SECTION B. STEP-BY-STEP CALCULATIONS (100% LIVE EXCEL FORMULAS)', 'B. 逐條詳細規範計算步驟 (100% Excel 實時公式)');
  const { rFcd, rKp } = addStressBlockSteps(rFcu, d.fcu);

  // 1. GEOMETRY & SLOPED LOADING
  sb.addMergedBanner(`1. ${L('FLIGHT GEOMETRY & SLOPED DEAD LOAD ON PLAN', '梯段幾何與斜板水平投影荷載')} — Cl. 6.6`, S.CHK_HDR, 7, 20);
  const rLfl = addStep(L('Flight Span L_flight & Effective Span L_eff', '梯段長與總有效跨度'), 'L_fl', 'L_fl = n_T·G/1000 ; L_eff = L₁+L_fl+L₂', { f: `(D${rNT}*F${rRiser})/1000`, v: g.Lflight_m, s: S.NUM2 }, 'm', { f: `D${rL1}+D${sb.nextRowNum()}+F${rL1}`, v: g.Leff_m, s: S.NUM2_BOLD }, { v: 'L_eff (m)', s: S.TEXT_C });
  const rFlPct = addStep(L('Flight Percentage & Slope Angle θ', '梯段佔跨度比例與傾角'), 'fl_%', '= 100·L_fl/L_eff ; θ = ATAN(R/G)·180/π', { f: `(D${rLfl}/MAX(0.1,F${rLfl}))*100`, v: g.flightPct, s: S.NUM1_BOLD }, '%', { f: `ATAN(D${rRiser}/F${rRiser})*180/PI()`, v: g.slopeDeg, s: S.NUM1 }, { v: 'θ (deg)', s: S.TEXT_C });
  const rCos = addStep(L('Slope cos(θ) & Sloped Waist Load', '坡度餘弦與斜板自重'), 'cos θ', 'w_waist = 24.5·(hw/1000)/cosθ', { f: `COS(ATAN(D${rRiser}/F${rRiser}))`, v: g.cosTheta, s: S.NUM3 }, '—', { f: `24.5*(D${rHw}/1000)/D${sb.nextRowNum()}`, v: ld.wWaist_kPa, s: S.NUM2 }, { v: 'w_waist (kPa)', s: S.TEXT_C });
  const rGkF = addStep(L('Flight & Landing Characteristic Dead Load', '梯段與平台恒載標準值'), 'Gk_fl', 'Gk_fl = w_waist + 24.5·(R/2000) + g_fin', { f: `F${rCos}+24.5*(D${rRiser}/2000)+D${rFin}`, v: ld.gkFlight_kPa, s: S.NUM2 }, 'kPa', { f: `24.5*(D${rHw}/1000)+D${rFin}`, v: ld.gkLand_kPa, s: S.NUM2 }, { v: 'Gk_land', s: S.TEXT_C });
  const rNF = addStep(L('ULS Factored Loads (Flight & Landing)', '梯段與平台 ULS 荷載'), 'n_fl', '= 1.4·Gk + 1.6·Qk (Table 2.1)', { f: `1.4*D${rGkF}+1.6*F${rFin}`, v: ld.nFlight_kPa, s: S.NUM2_BOLD }, 'kN/m²', { f: `1.4*F${rGkF}+1.6*F${rFin}`, v: ld.nLand_kPa, s: S.NUM2_BOLD }, { v: 'n_land', s: S.TEXT_C });

  // 2. 3-SEGMENT STATIC ANALYSIS
  sb.addMergedBanner(`2. ${L('EXACT 3-SEGMENT STATIC ANALYSIS', '三段式靜力平衡與彎矩計算')} — Cl. 6.6`, S.CHK_HDR, 7, 20);
  const rW1 = addStep(L('Segment Loads W₁ / W_f / W₂', '三段總荷載 W₁ / W_f / W₂'), 'W₁', 'W₁=n_land·L₁ ; W_f=n_fl·L_fl', { f: `F${rNF}*D${rL1}`, v: ld.nLand_kPa * d.Lland1_m, s: S.NUM2 }, 'kN/m', { f: `D${rNF}*D${rLfl}`, v: ld.nFlight_kPa * g.Lflight_m, s: S.NUM2 }, { v: 'W_f', s: S.TEXT_C });
  const rW2 = addStep(L('Top Landing Load W₂ & Support R₂', '上平台荷載 W₂ 與支座反力 R₂'), 'R₂', '= (W₁·x₁ + W_f·x_f + W₂·x₂) / L_eff', { f: `(D${rW1}*(D${rL1}/2)+F${rW1}*(D${rL1}+D${rLfl}/2)+(F${rNF}*F${rL1})*(D${rL1}+D${rLfl}+F${rL1}/2))/F${rLfl}`, v: ld.R2_kN_m, s: S.NUM1_BOLD }, 'kN/m', { f: `F${rNF}*F${rL1}`, v: ld.nLand_kPa * d.Lland2_m, s: S.NUM2 }, { v: 'W₂', s: S.TEXT_C });
  const rR1 = addStep(L('Left Support R₁ & Max Shear V_max', '左支座反力 R₁ 與最大剪力'), 'R₁', 'R₁ = W_tot − R₂ ; V_max = MAX(R₁, R₂)', { f: `D${rW1}+F${rW1}+F${rW2}-D${rW2}`, v: ld.R1_kN_m, s: S.NUM1_BOLD }, 'kN/m', { f: `MAX(D${sb.nextRowNum()},D${rW2})`, v: ld.Vmax_kN_m, s: S.NUM1_BOLD }, { v: 'V_max', s: S.TEXT_C });
  const rX0 = addStep(L('Zero-Shear Coordinate x₀ & Free Moment M_ss', '零剪力點 x₀ 與簡支彎矩 M_ss'), 'M_ss', 'Exact 3-segment integration at x₀', { f: `IF(AND(D${rR1}<=D${rW1},F${rNF}>0.01),D${rR1}*(D${rR1}/F${rNF})-0.5*F${rNF}*(D${rR1}/F${rNF})^2,IF(AND(D${rR1}<=D${rW1}+F${rW1},D${rNF}>0.01),D${rR1}*(D${rL1}+(D${rR1}-D${rW1})/D${rNF})-D${rW1}*(D${rL1}+(D${rR1}-D${rW1})/D${rNF}-D${rL1}/2)-0.5*D${rNF}*((D${rR1}-D${rW1})/D${rNF})^2,IF(F${rNF}>0.01,D${rW2}*(D${rW2}/F${rNF})-0.5*F${rNF}*(D${rW2}/F${rNF})^2,0)))`, v: ld.Mss_kNm_m, s: S.NUM2_BOLD }, 'kNm/m', { f: `IF(AND(D${rR1}<=D${rW1},F${rNF}>0.01),D${rR1}/F${rNF},IF(AND(D${rR1}<=D${rW1}+F${rW1},D${rNF}>0.01),D${rL1}+(D${rR1}-D${rW1})/D${rNF},IF(F${rNF}>0.01,F${rLfl}-D${rW2}/F${rNF},F${rLfl}/2)))`, v: ld.x0_m, s: S.NUM2 }, { v: 'x₀ (m)', s: S.TEXT_C });
  const rMspan = addStep(L('Design Span & Support Hogging Moments', '跨中與支座設計彎矩'), 'M_span', isCont ? 'Continuous: 0.80·M_ss (span & sup)' : 'Simple: 1.00·M_ss (span), 0 (sup)', { f: isCont ? `0.8*D${rX0}` : `D${rX0}`, v: ld.Mdes_kNm_m, s: S.NUM2_BOLD }, 'kNm/m', { f: isCont ? `0.8*D${rX0}` : `0*D${rX0}`, v: ld.Msup_kNm_m, s: S.NUM2 }, { v: 'M_sup', s: S.TEXT_C });

  // 3. FLEXURE (MAIN, TOP, DIST)
  sb.addMergedBanner(`3. ${L('WAIST SLAB FLEXURE — MAIN, TOP & DISTRIBUTION STEEL', '腰板底筋、支座面筋與分佈筋')} — Cl. 6.1.2.4 & Cl. 6.6`, S.CHK_HDR, 7, 20);
  const rD = addStep(L('Effective Depths d & d_top', '有效高度 d 與 d_top'), 'd', '= hw − c − Ø/2', { f: `D${rHw}-D${rCov}-D${rDiaM}/2`, v: g.d, s: S.NUM1_BOLD }, 'mm', { f: `D${rHw}-D${rCov}-D${rDiaT}/2`, v: g.dTop, s: S.NUM1 }, { v: 'd_top', s: S.TEXT_C });
  const rAsMin = addStep(L('Minimum Steel As,min (Table 9.1)', '最小配筋面積 (0.13%)'), 'As,min', '= 0.0013 × 1000 × hw', { f: `0.0013*1000*D${rHw}`, v: fl.AsMin, s: S.NUM0 }, 'mm²/m');
  const rAsMain = addStep(L('Midspan Main Steel Req vs Prov', '跨中底筋所需與實配'), 'As,main', 'K = M/(1000d²fcu) ; As = MAX(M/(fyd·z), As,min)', { f: `(D${rMspan}*1000000)/(F${rFy}*MIN(0.95*D${rD},D${rD}*(0.5+SQRT(MAX(0.001,0.25-MIN((D${rMspan}*1000000)/(1000*D${rD}^2*D${rFcu}),D${rKp})/(2*(D${rFcd}/D${rFcu})))))))`, v: fl.AsReq, s: S.NUM0 }, 'mm²/m', { f: `(PI()*D${rDiaM}^2/4)*(1000/F${rDiaM})`, v: fl.AsProvMain, s: S.NUM0_BOLD }, { v: 'Prov Main', s: S.TEXT_C });
  const rUrMain = addStep(L('Main Midspan Flexure UR', '跨中主筋應力比'), 'UR_main', '= MAX(As,req, As,min) / As,prov', { f: `IF((D${rMspan}*1000000)/(1000*D${rD}^2*D${rFcu})>D${rKp},MAX(1.05,((D${rMspan}*1000000)/(1000*D${rD}^2*D${rFcu}))/D${rKp}),MAX(D${rAsMain},D${rAsMin})/MAX(1,F${rAsMain}))`, v: fl.urMain, s: urStyle(S, fl.urMain) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: fl.urMain <= 1 ? passWord : failWord, s: fl.urMain <= 1 ? S.BADGE_PASS : S.BADGE_FAIL });
  const rAsTop = addStep(L('Support Top Steel Req vs Prov', '支座面筋所需與實配'), 'As,top', isCont ? 'MAX(M_sup/(fyd·z_top), As,min)' : 'MAX(0.5·As,main_req, As,min)', { f: isCont ? `MAX((F${rMspan}*1000000)/(F${rFy}*MIN(0.95*F${rD},F${rD}*(0.5+SQRT(MAX(0.001,0.25-MIN((F${rMspan}*1000000)/(1000*F${rD}^2*D${rFcu}),D${rKp})/(2*(D${rFcd}/D${rFcu}))))))),D${rAsMin})` : `MAX(0.5*D${rAsMain},D${rAsMin})`, v: fl.AsDesignTop, s: S.NUM0_BOLD }, 'mm²/m', { f: `(PI()*D${rDiaT}^2/4)*(1000/F${rDiaT})`, v: fl.AsProvTop, s: S.NUM0 }, { v: 'Prov Top', s: S.TEXT_C });
  const rUrTop = addStep(L('Support Top Steel UR', '支座面筋應力比'), 'UR_top', '= As,top_des / As,top_prov', { f: `D${rAsTop}/MAX(1,F${rAsTop})`, v: fl.urTop, s: urStyle(S, fl.urTop) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: fl.urTop <= 1 ? passWord : failWord, s: fl.urTop <= 1 ? S.BADGE_PASS : S.BADGE_FAIL });
  const rUrDist = addStep(L('Distribution Steel UR (Table 9.1)', '橫向分佈筋應力比'), 'UR_dist', '= As,min / As,dist_prov', { f: `D${rAsMin}/MAX(1,(PI()*D${rDiaD}^2/4)*(1000/F${rDiaD}))`, v: fl.urDist, s: urStyle(S, fl.urDist) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: fl.urDist <= 1 ? passWord : failWord, s: fl.urDist <= 1 ? S.BADGE_PASS : S.BADGE_FAIL });

  // 4. SHEAR, DEFLECTION (+15% BONUS) & DETAILING
  sb.addMergedBanner(`4. ${L('WAIST SHEAR, DEFLECTION (+15% BONUS) & ANCHORAGE', '腰板抗剪、撓度 (+15% 加成) 與錨固')} — Cl. 6.6.2.1 & Table 6.3`, S.CHK_HDR, 7, 20);
  const rVst = addStep(L('Waist Shear Stress v & vmax', '腰板剪應力 v'), 'v', '= (V_max × 1000) / (1000 · d)', { f: `(F${rR1}*1000)/(1000*D${rD})`, v: sh.v, s: S.NUM3_BOLD }, 'N/mm²', { f: `MIN(0.8*SQRT(D${rFcu}),7)`, v: sh.vMax, s: S.NUM2 }, { v: 'v_max', s: S.TEXT_C });
  const { rVc } = addVcSteps('Stair', `F${rAsMain}`, '1000', `D${rD}`, rFcu, { rhoPct: Math.max(0.15, Math.min(3, 100 * fl.AsProvMain / (1000 * g.d))), depthFactor: Math.max(0.67, Math.pow(400 / Math.max(50, g.d), 0.25)), fcuFactor: Math.pow(Math.min(40, Math.max(25, d.fcu)) / 25, 1 / 3), vc: sh.vc });
  const rUrShear = addStep(L('Waist Shear Utilization (v ≤ vc)', '腰板抗剪應力比'), 'UR_V', '= MAX(v/vc, v/vmax)', { f: `MAX(D${rVst}/D${rVc},D${rVst}/F${rVst})`, v: sh.ur, s: urStyle(S, sh.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: sh.pass ? passWord : failWord, s: sh.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  const rFs = addStep(L('Service Steel Stress fs & Mft', '正常使用應力 fs 與係數 Mft'), 'f_s', '= (2/3)·fy·MIN(1, As,req/As,prov)', { f: `(2/3)*D${rFy}*MIN(1,D${rAsMain}/MAX(1,F${rAsMain}))`, v: df.fs, s: S.NUM1 }, 'N/mm²', { f: `MIN(2,MAX(0.55,0.55+(477-D${sb.nextRowNum()})/(120*(0.9+(D${rMspan}*1000000)/(1000*D${rD}^2)))))`, v: df.Mft, s: S.NUM3 }, { v: 'M_ft', s: S.TEXT_C });
  const rBonus = addStep(L('HK Cl. 6.6.2.1 Flight Bonus & Allow L/d', 'Cl. 6.6.2.1 +15% 加成與允許跨高比'), 'k_stair', '= IF(flight% ≥ 60, 1.15, 1.00) ; Allow = Basic·Mft·k', { f: `IF(D${rFlPct}>=60,1.15,1)`, v: df.stairBonus, s: S.NUM2_BOLD }, '—', { f: `D${rBasic}*F${rFs}*D${sb.nextRowNum()}`, v: df.allowSpanDepth, s: S.NUM1_BOLD }, { v: 'Allow L/d', s: S.TEXT_C });
  const rUrDefl = addStep(L('Deflection Utilization (L_eff/d)', '撓度跨高比應力比'), 'UR_def', '= (L_eff·1000 / d) / Allow(L/d)', { f: `((F${rLfl}*1000)/D${rD})/F${rBonus}`, v: df.ur, s: urStyle(S, df.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: df.pass ? passWord : failWord, s: df.pass ? S.BADGE_PASS : S.BADGE_FAIL });
  const rLbd = addStep(L('Anchorage Lengths l_bd (Main / Top)', '受拉錨固長度 (底筋/面筋)'), 'l_bd', '= ROUND(0.87·fy·Ø / (4·0.5·√fcu), 0)', { f: `ROUND((0.87*D${rFy}*D${rDiaM})/(4*0.5*SQRT(D${rFcu})),0)`, v: dt.lbdMain_mm, s: S.NUM0 }, 'mm', { f: `ROUND((0.87*D${rFy}*D${rDiaT})/(4*0.5*SQRT(D${rFcu})),0)`, v: dt.lbdTop_mm, s: S.NUM0 }, { v: 'l_bd,top', s: S.TEXT_C });
  void rLbd;
  const urStairSpCached = dt.pass ? +Math.min(0.95, Math.max(d.spacingMain / dt.maxMainSp, d.spacingTop / dt.maxMainSp, d.spacingDist / dt.maxDistSp)).toFixed(3) : 1.05;
  const rUrSp = addStep(L('Bar Spacing Limits UR (Cl. 9.3)', '鋼筋間距限值應力比'), 'UR_sp', 'Main/Top ≤ MIN(3d, 300); Dist ≤ MIN(3d, 350)', { f: `IF(AND(F${rDiaM}<=MIN(3*D${rD},300),F${rDiaT}<=MIN(3*D${rD},300),F${rDiaD}<=MIN(3*D${rD},350)),MIN(0.95,MAX(F${rDiaM}/MIN(3*D${rD},300),F${rDiaT}/MIN(3*D${rD},300),F${rDiaD}/MIN(3*D${rD},350))),MAX(1.01,MAX(F${rDiaM}/MIN(3*D${rD},300),F${rDiaT}/MIN(3*D${rD},300),F${rDiaD}/MIN(3*D${rD},350))))`, v: urStairSpCached, s: dt.pass ? S.UR_PASS : S.UR_FAIL }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: dt.pass ? passWord : failWord, s: dt.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  const { rRef, rTotal } = finalizeSummary([
    { name: L('Main Midspan Flexure', '跨中底筋抗彎'), sym: 'UR_main', clause: 'Cl. 6.1.2.4', ref: `D${rUrMain}`, val: fl.urMain, pass: fl.urMain <= 1 },
    { name: L('Support Top Steel', '支座面筋'), sym: 'UR_top', clause: 'Cl. 6.6', ref: `D${rUrTop}`, val: fl.urTop, pass: fl.urTop <= 1 },
    { name: L('Distribution Steel', '橫向分佈筋'), sym: 'UR_dist', clause: 'Table 9.1', ref: `D${rUrDist}`, val: fl.urDist, pass: fl.urDist <= 1 },
    { name: L('Waist Shear (v ≤ vc)', '腰板無箍筋抗剪'), sym: 'UR_V', clause: 'Table 6.3', ref: `D${rUrShear}`, val: sh.ur, pass: sh.pass },
    { name: L('Deflection (Cl. 6.6.2.1)', '撓度跨高比'), sym: 'UR_def', clause: 'Cl. 6.6.2.1', ref: `D${rUrDefl}`, val: df.ur, pass: df.pass },
    { name: L('Bar Spacing Limits', '鋼筋間距限值'), sym: 'UR_sp', clause: 'Cl. 9.3', ref: `D${rUrSp}`, val: urStairSpCached, pass: dt.pass }
  ], res.summary.pass, res.summary.maxUR, res.summary.governingCheck);

  const sheet2Xml = buildScheduleSheet(
    sheetNames[0],
    ['Ref', 'hw (mm)', 'Leff (m)', 'Flight %', 'fcu', 'M_span', 'As,main req', 'v/vc', 'L/d UR', 'Max UR', 'Status'],
    sh1 => [
      { f: `${sh1}!B${rRef}`, t: 'str', v: d.ref, s: S.TEXT_BOLD },
      { f: `${sh1}!D${rHw}`, v: d.hw, s: S.NUM0 },
      { f: `${sh1}!F${rLfl}`, v: g.Leff_m, s: S.NUM2 },
      { f: `${sh1}!D${rFlPct}`, v: g.flightPct, s: S.NUM1 },
      { f: `${sh1}!D${rFcu}`, v: d.fcu, s: S.NUM0 },
      { f: `${sh1}!D${rMspan}`, v: ld.Mdes_kNm_m, s: S.NUM2 },
      { f: `${sh1}!D${rAsMain}`, v: fl.AsReq, s: S.NUM0 },
      { f: `${sh1}!D${rVst}`, v: sh.v, s: S.NUM3 },
      { f: `${sh1}!D${rUrDefl}`, v: df.ur, s: S.NUM3 },
      { f: `${sh1}!D${rTotal}`, v: res.summary.maxUR, s: urStyle(S, res.summary.maxUR) },
      { f: `IF(J3<=1,"${passWord}","${failWord}")`, t: 'str', v: res.summary.pass ? passWord : failWord, s: res.summary.pass ? S.BADGE_PASS : S.BADGE_FAIL }
    ], lang, S
  );

  return { sheetNames, engSb: sb, sheet3Xml: sheet2Xml };
}

// ==================== MODULE 8: RC WATER TANK (HKBD CoP 2013 + BS 8007) ====================
function buildWaterTankWorkbook(d, res, lang, S) {
  const sheetNames = lang === 'zh' ? ['水缸設計計算書', '水缸設計匯總表'] : ['Water Tank Calc', 'Tank Schedule'];
  const ctx = createSheetContext(lang, S, 'RC WATER TANK (CoP 2013 & BS 8007)', '鋼筋混凝土水缸 (CoP 2013 & BS 8007)', d.ref);
  const { sb, L, passWord, failWord, addStep, addSectionHeader, addStressBlockSteps, addVcSteps, finalizeSummary } = ctx;
  const g = res.geometry, ld = res.loading, fl = res.flexure, sh = res.shear, cr = res.cracking, dt = res.detailing;
  const topLabel = d.topCond === 'propped' ? L('Roof-Propped', '有蓋支撐') : L('Open-Top', '開頂懸臂');

  addSectionHeader('SECTION A. DESIGN INPUTS (BLUE CELLS = EDITABLE INPUTS)', 'A. 設計輸入參數 (藍色底格為可編輯輸入)');
  const rFcu = addStep(L('Concrete Cube Strength (BS 8007 ≥ C35)', '混凝土強度 (BS 8007 ≥ C35)'), 'f_cu', 'Water-retaining concrete', { v: d.fcu, s: S.INP_0 }, 'N/mm²');
  const rFy = addStep(L('Steel Yield Strength', '鋼筋屈服強度'), 'f_y', 'f_yd = 0.87 × f_y', { v: d.fy, s: S.INP_0 }, 'N/mm²', { f: `0.87*D${sb.nextRowNum()}`, v: 0.87 * d.fy, s: S.NUM1 }, { v: 'f_yd', s: S.TEXT_C });
  const rCov = addStep(L('Cover c (≥40 mm) & Crack Limit w_max', '保護層 c 與容許裂縫寬度 w_max'), 'c', 'BS 8007 Table 1 (0.20 / 0.10 mm)', { v: d.cover, s: S.INP_0 }, 'mm', { v: d.wMax_mm, s: S.INP_2 }, { v: 'w_max (mm)', s: S.TEXT_C });
  const rLx = addStep(L('Internal Tank Plan Lx & Ly', '水缸內淨尺寸 Lx 與 Ly'), 'L_x', 'Clear internal plan', { v: d.Lx_m, s: S.INP_2 }, 'm', { v: d.Ly_m, s: S.INP_2 }, { v: 'Ly (Input)', s: S.TEXT_C });
  const rH = addStep(L('Wall Height H & Water Depth Hw', '池壁高度 H 與設計水深 Hw'), 'H', 'Hw ≤ H', { v: d.H_m, s: S.INP_2 }, 'm', { v: d.Hw_m, s: S.INP_2 }, { v: 'Hw (Input)', s: S.TEXT_C });
  const rGw = addStep(L('Liquid Unit Weight γw & Load Factor γf', '液體重度 γw 與荷載係數 γf'), 'γ_w', 'BS 8007 Cl. 2.6.2 (γf = 1.4)', { v: d.gammaW, s: S.INP_2 }, 'kN/m³', { v: ld.gammaF, s: S.INP_2 }, { v: 'γ_f (Input)', s: S.TEXT_C });
  const rTw = addStep(L('Wall Thickness tw & Base Thickness tb', '池壁厚 tw 與底板厚 tb'), 't_w', `Top: ${topLabel}`, { v: d.tw, s: S.INP_0 }, 'mm', { v: d.tb, s: S.INP_0 }, { v: 'tb (Input)', s: S.TEXT_C });
  const rVert = addStep(L('Wall Vertical Rebar Ø & Spacing (E.F.)', '池壁豎筋直徑與間距 (每面)'), 'Ø_v', 'Outer layer each face', { v: d.vertDia, s: S.INP_0 }, 'mm', { v: d.vertSpacing, s: S.INP_0 }, { v: 's_v (Input)', s: S.TEXT_C });
  const rHoriz = addStep(L('Wall Horizontal Rebar Ø & Spacing (E.F.)', '池壁水平筋直徑與間距 (每面)'), 'Ø_h', 'Inner layer each face', { v: d.horizDia, s: S.INP_0 }, 'mm', { v: d.horizSpacing, s: S.INP_0 }, { v: 's_h (Input)', s: S.TEXT_C });
  const rBase = addStep(L('Base Slab Rebar Ø & Spacing (E.F.)', '底板配筋直徑與間距 (每面)'), 'Ø_b', 'Top & bottom each face', { v: d.baseDia, s: S.INP_0 }, 'mm', { v: d.baseSpacing, s: S.INP_0 }, { v: 's_b (Input)', s: S.TEXT_C });
  const rAv = addStep(L('PCA Vertical Moment Coeffs αv,base / αv,mid', 'PCA 豎向彎矩係數 αv,base / αv,mid'), 'α_v', `${topLabel}, L/H = ${g.ratioLH}`, { v: ld.coeffs.avBase, s: S.INP_4 }, '—', { v: ld.coeffs.avMid, s: S.INP_4 }, { v: 'αv,mid', s: S.TEXT_C });
  const rAh = addStep(L('PCA Horizontal Moment Coeffs αh,cor / αh,mid', 'PCA 水平彎矩係數 αh,cor / αh,mid'), 'α_h', `${topLabel}, L/H = ${g.ratioLH}`, { v: ld.coeffs.ahCor, s: S.INP_4 }, '—', { v: ld.coeffs.ahMid, s: S.INP_4 }, { v: 'αh,mid', s: S.TEXT_C });
  const rAsh = addStep(L('PCA Wall Base Shear Coefficient αV', 'PCA 池壁底剪力係數 αV'), 'α_V', 'V_base = α_V · p · Hw', { v: ld.coeffs.alphaV, s: S.INP_3 }, '—');

  sb.addBlankRow(8);
  addSectionHeader('SECTION B. STEP-BY-STEP CALCULATIONS (100% LIVE EXCEL FORMULAS)', 'B. 逐條詳細規範計算步驟 (100% Excel 實時公式)');

  const { rFcd, rLam, rKp } = addStressBlockSteps(rFcu, d.fcu);
  const rVol = addStep(L('Effective Hw, Storage Volume & Weight', '有效水深、儲水量與總水重'), 'Vol', '= Lx · Ly · MIN(H, Hw) ; W = Vol · γw', { f: `D${rLx}*F${rLx}*MIN(D${rH},F${rH})`, v: g.volume_m3, s: S.NUM1_BOLD }, 'm³', { f: `D${sb.nextRowNum()}*D${rGw}`, v: g.waterWeight_kN, s: S.NUM0 }, { v: 'W_w (kN)', s: S.TEXT_C });
  void rVol;

  // 1. HYDROSTATIC PRESSURE & WALL ACTIONS
  sb.addMergedBanner(`1. ${L('HYDROSTATIC LOADING & TWO-WAY WALL ACTIONS', '靜水壓力與雙向池壁內力')} — BS 8007 Cl. 2.6.2`, S.CHK_HDR, 7, 20);
  const rPres = addStep(L('Hydrostatic Pressure p_sls & p_uls', '靜水壓力 p_sls 與設計壓力 p_uls'), 'p_sls', '= γw·MIN(H,Hw) ; p_uls = γf·p_sls', { f: `D${rGw}*MIN(D${rH},F${rH})`, v: ld.pSls_kPa, s: S.NUM2_BOLD }, 'kPa', { f: `F${rGw}*D${sb.nextRowNum()}`, v: ld.pUls_kPa, s: S.NUM2_BOLD }, { v: 'p_uls (kPa)', s: S.TEXT_C });
  const rMv = addStep(L('Governing Vertical Wall Moment Mv (SLS / ULS)', '控制豎向壁彎矩 Mv (SLS / ULS)'), 'M_v,sls', '= MAX(αv,base, αv,mid)·p_sls·Hw² ; ULS = γf·SLS', { f: `MAX(D${rAv},F${rAv})*D${rPres}*MIN(D${rH},F${rH})^2`, v: ld.MvGovSls, s: S.NUM2_BOLD }, 'kNm/m', { f: `F${rGw}*D${sb.nextRowNum()}`, v: ld.MvGovUls, s: S.NUM2_BOLD }, { v: 'Mv,uls', s: S.TEXT_C });
  const rMh = addStep(L('Governing Horizontal Wall Moment Mh (SLS / ULS)', '控制水平壁彎矩 Mh (SLS / ULS)'), 'M_h,sls', '= MAX(αh,cor, αh,mid)·p_sls·Hw² ; ULS = γf·SLS', { f: `MAX(D${rAh},F${rAh})*D${rPres}*MIN(D${rH},F${rH})^2`, v: ld.MhGovSls, s: S.NUM2_BOLD }, 'kNm/m', { f: `F${rGw}*D${sb.nextRowNum()}`, v: ld.MhGovUls, s: S.NUM2_BOLD }, { v: 'Mh,uls', s: S.TEXT_C });
  const rTh = addStep(L('Direct Horizontal Ring Tension Th (SLS / ULS)', '池壁直接水平環拉力 Th (SLS / ULS)'), 'T_h,sls', '= 0.25·p_sls·MIN(MIN(Lx,Ly), 2·Hw)', { f: `0.25*D${rPres}*MIN(MIN(D${rLx},F${rLx}),2*MIN(D${rH},F${rH}))`, v: ld.ThSls, s: S.NUM1 }, 'kN/m', { f: `F${rGw}*D${sb.nextRowNum()}`, v: ld.ThUls, s: S.NUM1_BOLD }, { v: 'Th,uls', s: S.TEXT_C });
  const rVbase = addStep(L('Wall Base Shear Force V_base (SLS / ULS)', '池壁底剪力 V_base (SLS / ULS)'), 'V_sls', '= αV·p_sls·Hw ; V_uls = γf·V_sls', { f: `D${rAsh}*D${rPres}*MIN(D${rH},F${rH})`, v: ld.VbaseSls, s: S.NUM1 }, 'kN/m', { f: `F${rGw}*D${sb.nextRowNum()}`, v: ld.VbaseUls, s: S.NUM1_BOLD }, { v: 'V_uls', s: S.TEXT_C });

  // 2. ULS FLEXURAL & DIRECT TENSION DESIGN
  sb.addMergedBanner(`2. ${L('ULS FLEXURE & DIRECT TENSION DESIGN', 'ULS 抗彎與直接拉力配筋設計')} — Cl. 6.1.2.4 & BS 8007 Cl. 5.3`, S.CHK_HDR, 7, 20);
  const rDvh = addStep(L('Wall Effective Depths dv & dh', '池壁有效深度 dv 與 dh'), 'd_v', 'dv = tw − c − Øv/2 ; dh = tw − c − Øv − Øh/2', { f: `MAX(40,D${rTw}-D${rCov}-D${rVert}/2)`, v: g.dv, s: S.NUM1 }, 'mm', { f: `MAX(40,D${rTw}-D${rCov}-D${rVert}-D${rHoriz}/2)`, v: g.dh, s: S.NUM1 }, { v: 'dh (mm)', s: S.TEXT_C });
  const rDb = addStep(L('Base Slab Effective Depth db & Thermal As,min', '底板有效深度 db 與溫縮最小配筋'), 'd_b', 'db = tb − c − Øb/2 ; As,min,wall = 0.0035·1000·MIN(tw/2,250)', { f: `MAX(40,F${rTw}-D${rCov}-D${rBase}/2)`, v: g.db, s: S.NUM1 }, 'mm', { f: `ROUND(0.0035*1000*MIN(D${rTw}/2,250),0)`, v: fl.AsMinWallFace, s: S.NUM0 }, { v: 'As,min,w', s: S.TEXT_C });
  const rMinB = addStep(L('Base Slab Thermal Min Steel As,min,base (E.F.)', '底板每面溫縮最小配筋'), 'As,min,b', '= ROUND(0.0035 × 1000 × MIN(tb/2, 250), 0)', { f: `ROUND(0.0035*1000*MIN(F${rTw}/2,250),0)`, v: fl.AsMinBaseFace, s: S.NUM0 }, 'mm²/m');

  // Wall Vertical ULS
  const rKv = addStep(L('Wall Vertical Factor K_v & Lever Arm z_v', '池壁豎向彎矩係數 Kv 與內力臂 zv'), 'K_v', '= (Mv,uls×10⁶)/(1000·dv²·fcu) ≤ K\'', { f: `(F${rMv}*1000000)/(1000*D${rDvh}^2*D${rFcu})`, v: fl.vert.K, s: S.NUM4 }, '—', { f: `D${rDvh}*MIN(0.95,0.5+SQRT(MAX(0.0001,0.25-MIN(D${sb.nextRowNum()},D${rKp})/(2*D${rLam}*(D${rFcd}/D${rFcu})))))`, v: fl.vert.z, s: S.NUM1 }, { v: 'zv (mm)', s: S.TEXT_C });
  const rAsV = addStep(L('Wall Vertical As,des vs Provided (E.F.)', '池壁豎筋所需與實配 (每面)'), 'As,v', 'Des = MAX(Mv,uls×10⁶/(fyd·zv), As,min,w) ; Prov = A_bar·1000/sv', { f: `MAX((F${rMv}*1000000)/(F${rFy}*F${rKv}),F${rDb})`, v: fl.vert.AsDesign, s: S.NUM0_BOLD }, 'mm²/m', { f: `(PI()*D${rVert}^2/4)*(1000/F${rVert})`, v: fl.vert.AsProv, s: S.NUM0_BOLD }, { v: 'As,v,prov', s: S.TEXT_C });
  const rUrV = addStep(L('Wall Vertical Flexure UR', '池壁豎向抗彎應力比'), 'UR_v', '= MAX(IF(Kv>K\',Kv/K\',0), As,des / As,prov)', { f: `MAX(IF(D${rKv}>D${rKp},D${rKv}/D${rKp},0),D${rAsV}/MAX(1,F${rAsV}))`, v: fl.vert.ur, s: urStyle(S, fl.vert.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: fl.vert.pass ? passWord : failWord, s: fl.vert.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // Wall Horizontal + Ring Tension ULS
  const rKh = addStep(L('Wall Horizontal Factor K_h & Lever Arm z_h', '池壁水平彎矩係數 Kh 與內力臂 zh'), 'K_h', '= (Mh,uls×10⁶)/(1000·dh²·fcu) ≤ K\'', { f: `(F${rMh}*1000000)/(1000*F${rDvh}^2*D${rFcu})`, v: fl.horiz.K, s: S.NUM4 }, '—', { f: `F${rDvh}*MIN(0.95,0.5+SQRT(MAX(0.0001,0.25-MIN(D${sb.nextRowNum()},D${rKp})/(2*D${rLam}*(D${rFcd}/D${rFcu})))))`, v: fl.horiz.z, s: S.NUM1 }, { v: 'zh (mm)', s: S.TEXT_C });
  const rAsH = addStep(L('Wall Horizontal As,des (Bend+Th/2) vs Prov', '池壁水平筋所需 (彎+拉) 與實配'), 'As,h', 'Des = MAX(Mh,uls×10⁶/(fyd·zh) + (Th,uls/2)×1000/fyd, As,min,w)', { f: `MAX((F${rMh}*1000000)/(F${rFy}*F${rKh})+((F${rTh}/2)*1000)/F${rFy},F${rDb})`, v: fl.horiz.AsDesign, s: S.NUM0_BOLD }, 'mm²/m', { f: `(PI()*D${rHoriz}^2/4)*(1000/F${rHoriz})`, v: fl.horiz.AsProv, s: S.NUM0_BOLD }, { v: 'As,h,prov', s: S.TEXT_C });
  const rUrH = addStep(L('Wall Horizontal Combined UR', '池壁水平彎拉應力比'), 'UR_h', '= MAX(IF(Kh>K\',Kh/K\',0), As,h,des / As,h,prov)', { f: `MAX(IF(D${rKh}>D${rKp},D${rKh}/D${rKp},0),D${rAsH}/MAX(1,F${rAsH}))`, v: fl.horiz.ur, s: urStyle(S, fl.horiz.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: fl.horiz.pass ? passWord : failWord, s: fl.horiz.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // Base Slab Continuity ULS
  const rKb = addStep(L('Base Continuity M_base,uls & Lever Arm z_b', '底板連續彎矩係數 Kb 與內力臂 zb'), 'K_b', '= (αv,base·p_uls·Hw²×10⁶)/(1000·db²·fcu)', { f: `(D${rAv}*F${rPres}*MIN(D${rH},F${rH})^2*1000000)/(1000*D${rDb}^2*D${rFcu})`, v: fl.base.K, s: S.NUM4 }, '—', { f: `D${rDb}*MIN(0.95,0.5+SQRT(MAX(0.0001,0.25-MIN(D${sb.nextRowNum()},D${rKp})/(2*D${rLam}*(D${rFcd}/D${rFcu})))))`, v: fl.base.z, s: S.NUM1 }, { v: 'zb (mm)', s: S.TEXT_C });
  const rAsB = addStep(L('Base Slab As,des vs Provided (E.F.)', '底板配筋所需與實配 (每面)'), 'As,b', 'Des = MAX(M_base,uls×10⁶/(fyd·zb), As,min,b)', { f: `MAX((D${rAv}*F${rPres}*MIN(D${rH},F${rH})^2*1000000)/(F${rFy}*F${rKb}),D${rMinB})`, v: fl.base.AsDesign, s: S.NUM0_BOLD }, 'mm²/m', { f: `(PI()*D${rBase}^2/4)*(1000/F${rBase})`, v: fl.base.AsProv, s: S.NUM0_BOLD }, { v: 'As,b,prov', s: S.TEXT_C });
  const rUrB = addStep(L('Base Slab Continuity Flexure UR', '底板連續抗彎應力比'), 'UR_b', '= MAX(IF(Kb>K\',Kb/K\',0), As,b,des / As,b,prov)', { f: `MAX(IF(D${rKb}>D${rKp},D${rKb}/D${rKp},0),D${rAsB}/MAX(1,F${rAsB}))`, v: fl.base.ur, s: urStyle(S, fl.base.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: fl.base.pass ? passWord : failWord, s: fl.base.pass ? S.BADGE_PASS : S.BADGE_FAIL });
  const rUrFlex = addStep(L('Governing ULS Flexure UR (Wall & Base)', '控制 ULS 抗彎應力比'), 'UR_M', '= MAX(UR_v, UR_h, UR_b)', { f: `MAX(D${rUrV},D${rUrH},D${rUrB})`, v: fl.ur, s: urStyle(S, fl.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: fl.pass ? passWord : failWord, s: fl.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 3. ULS WALL BASE SHEAR
  sb.addMergedBanner(`3. ${L('ULS WALL BASE SHEAR CHECK (NO LINKS)', 'ULS 池壁底無箍筋抗剪驗算')} — Table 6.3`, S.CHK_HDR, 7, 20);
  const rVw = addStep(L('Wall Base Shear Stress v vs vmax', '池壁底剪應力 v 與限值 vmax'), 'v', '= (V_uls × 1000) / (1000 · dv)', { f: `(F${rVbase}*1000)/(1000*D${rDvh})`, v: sh.v, s: S.NUM3_BOLD }, 'N/mm²', { f: `MIN(0.8*SQRT(D${rFcu}),7)`, v: sh.vMax, s: S.NUM2 }, { v: 'v_max', s: S.TEXT_C });
  const { rVc } = addVcSteps('Wall', `F${rAsV}`, '1000', `D${rDvh}`, rFcu, { rhoPct: Math.max(0.15, Math.min(3, (100 * fl.vert.AsProv) / (1000 * g.dv))), depthFactor: Math.max(0.67, Math.pow(400 / Math.max(50, g.dv), 0.25)), fcuFactor: Math.pow(Math.min(40, Math.max(25, d.fcu)) / 25, 1 / 3), vc: sh.vc });
  const rUrShear = addStep(L('Wall Base Shear Utilization Ratio', '池壁抗剪應力比'), 'UR_V', '= MAX(v / vmax, v / vc)', { f: `MAX(D${rVw}/F${rVw},D${rVw}/MAX(0.05,D${rVc}))`, v: sh.ur, s: urStyle(S, sh.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: sh.pass ? passWord : failWord, s: sh.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 4. SLS FLEXURAL CRACK WIDTH CHECK (BS 8007 APPENDIX B)
  sb.addMergedBanner(`4. ${L('SLS FLEXURAL CRACK WIDTH CHECK (WATERTIGHTNESS)', 'SLS 儲水結構裂縫寬度驗算')} — BS 8007 Appendix B`, S.CHK_HDR, 7, 20);
  const rAe = addStep(L('Long-Term Modular Ratio αe = 2·Es / Ec', '長期彈性模量比 αe (考慮徐變)'), 'α_e', 'Ec = 3.46·√fcu + 3.21 GPa ; αe = 400 / Ec', { f: `400/(3.46*SQRT(MAX(25,D${rFcu}))+3.21)`, v: cr.vert.alphaE, s: S.NUM2 }, '—', { f: `3.46*SQRT(MAX(25,D${rFcu}))+3.21`, v: cr.vert.Ec_GPa, s: S.NUM2 }, { v: 'Ec (GPa)', s: S.TEXT_C });

  // Vertical Crack Width
  const rXev = addStep(L('Vertical Cracked Neutral Axis xe,v & Stress fs,v', '豎向開裂中和軸 xe,v 與鋼筋應力 fs,v'), 'x_e,v', 'xe = d·(-αe·ρ + √((αe·ρ)² + 2αe·ρ)) ; fs = M_sls/(As·(d−xe/3))', { f: `MIN(D${rTw}*0.9,MAX(5,D${rDvh}*(-D${rAe}*(F${rAsV}/(1000*D${rDvh}))+SQRT((D${rAe}*(F${rAsV}/(1000*D${rDvh})))^2+2*D${rAe}*(F${rAsV}/(1000*D${rDvh}))))))`, v: cr.vert.xe, s: S.NUM1 }, 'mm', { f: `(D${rMv}*1000000)/(MAX(1,F${rAsV})*MAX(10,D${rDvh}-D${sb.nextRowNum()}/3))`, v: cr.vert.fs, s: S.NUM1 }, { v: 'fs,v (MPa)', s: S.TEXT_C });
  const rEpsV = addStep(L('Vertical Surface Strain εm,v & Distance acr,v', '豎向表面平均應變 εm,v 與距離 acr,v'), 'ε_m,v', 'εm = MAX(0, ε1 − ε2) ; acr = √((sv/2)²+(c+Øv/2)²) − Øv/2', { f: `MAX(0,(F${rXev}/200000)*((D${rTw}-D${rXev})/MAX(10,D${rDvh}-D${rXev}))-(1000*(D${rTw}-D${rXev})^2)/(IF(F${rCov}<=0.12,2,3)*200000*MAX(1,F${rAsV})*MAX(10,D${rDvh}-D${rXev})))`, v: cr.vert.epsM / 1e6, s: S.NUM4 }, '—', { f: `MAX(D${rCov},SQRT((F${rVert}/2)^2+(D${rCov}+D${rVert}/2)^2)-D${rVert}/2)`, v: cr.vert.acr, s: S.NUM1 }, { v: 'acr,v (mm)', s: S.TEXT_C });
  const rWkV = addStep(L('Vertical Surface Crack Width wk,v vs w_max', '豎向表面裂縫寬度 wk,v'), 'w_k,v', '= 3·acr·εm / [1 + 2·(acr − c)/(tw − xe)] ≤ w_max', { f: `(3*F${rEpsV}*D${rEpsV})/(1+(2*(F${rEpsV}-D${rCov}))/MAX(10,D${rTw}-D${rXev}))`, v: cr.vert.wk, s: S.NUM3_BOLD }, 'mm', { f: `F${rCov}`, v: g.wMax_mm, s: S.NUM2 }, { v: 'w_max', s: S.TEXT_C });

  // Horizontal Crack Width (+ Direct Tension Th/2)
  const rXeh = addStep(L('Horizontal Cracked Neutral Axis xe,h & Stress fs,h', '水平開裂中和軸 xe,h 與應力 fs,h (含拉力)'), 'x_e,h', 'fs,h = Mh,sls/(As·(dh−xe/3)) + (Th,sls/2)/As', { f: `MIN(D${rTw}*0.9,MAX(5,F${rDvh}*(-D${rAe}*(F${rAsH}/(1000*F${rDvh}))+SQRT((D${rAe}*(F${rAsH}/(1000*F${rDvh})))^2+2*D${rAe}*(F${rAsH}/(1000*F${rDvh}))))))`, v: cr.horiz.xe, s: S.NUM1 }, 'mm', { f: `(D${rMh}*1000000)/(MAX(1,F${rAsH})*MAX(10,F${rDvh}-D${sb.nextRowNum()}/3))+((D${rTh}/2)*1000)/MAX(1,F${rAsH})`, v: cr.horiz.fs, s: S.NUM1 }, { v: 'fs,h (MPa)', s: S.TEXT_C });
  const rEpsH = addStep(L('Horizontal Surface Strain εm,h & Distance acr,h', '水平表面平均應變 εm,h 與距離 acr,h'), 'ε_m,h', 'c_h = c + Øv ; acr,h = √((sh/2)²+(c_h+Øh/2)²) − Øh/2', { f: `MAX(0,(F${rXeh}/200000)*((D${rTw}-D${rXeh})/MAX(10,F${rDvh}-D${rXeh}))-(1000*(D${rTw}-D${rXeh})^2)/(IF(F${rCov}<=0.12,2,3)*200000*MAX(1,F${rAsH})*MAX(10,F${rDvh}-D${rXeh})))`, v: cr.horiz.epsM / 1e6, s: S.NUM4 }, '—', { f: `MAX(D${rCov}+D${rVert},SQRT((F${rHoriz}/2)^2+(D${rCov}+D${rVert}+D${rHoriz}/2)^2)-D${rHoriz}/2)`, v: cr.horiz.acr, s: S.NUM1 }, { v: 'acr,h (mm)', s: S.TEXT_C });
  const rWkH = addStep(L('Horizontal Surface Crack Width wk,h vs w_max', '水平表面裂縫寬度 wk,h'), 'w_k,h', '= 3·acr,h·εm,h / [1 + 2·(acr,h − c_h)/(tw − xe,h)] ≤ w_max', { f: `(3*F${rEpsH}*D${rEpsH})/(1+(2*(F${rEpsH}-(D${rCov}+D${rVert})))/MAX(10,D${rTw}-D${rXeh}))`, v: cr.horiz.wk, s: S.NUM3_BOLD }, 'mm', { f: `F${rCov}`, v: g.wMax_mm, s: S.NUM2 }, { v: 'w_max', s: S.TEXT_C });

  const rUrCrack = addStep(L('SLS Crack Width & Service Stress UR', 'SLS 裂縫寬度與應力應力比'), 'UR_wk', '= MAX(wk,v/w_max, wk,h/w_max, fs,v/(0.8fy), fs,h/(0.8fy))', { f: `MAX(D${rWkV}/MAX(0.05,F${rCov}),D${rWkH}/MAX(0.05,F${rCov}),F${rXev}/(0.8*D${rFy}),F${rXeh}/(0.8*D${rFy}))`, v: cr.ur, s: urStyle(S, cr.ur) }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: cr.pass ? passWord : failWord, s: cr.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  // 5. BS 8007 DURABILITY & THERMAL DETAILING
  sb.addMergedBanner(`5. ${L('BS 8007 EARLY THERMAL & DURABILITY DETAILING', 'BS 8007 早期溫縮與耐久性構造檢核')} — Cl. 5.3 & Table 1`, S.CHK_HDR, 7, 20);
  const rUrDet = addStep(L('BS 8007 Thermal Min, Cover, Grade & Spacing UR', 'BS 8007 構造與耐久限值應力比'), 'UR_det', 'fcu≥35, c≥40, tw/tb≥200, As≥As,min, s≤MIN(300,t)', { f: `IF(AND(D${rFcu}>=35,D${rCov}>=40,D${rTw}>=200,F${rTw}>=200,F${rVert}<=MIN(300,D${rTw}),F${rHoriz}<=MIN(300,D${rTw}),F${rBase}<=MIN(300,F${rTw}),F${rAsV}>=F${rDb},F${rAsH}>=F${rDb},F${rAsB}>=D${rMinB}),MIN(0.95,MAX(F${rVert}/MIN(300,D${rTw}),F${rHoriz}/MIN(300,D${rTw}),F${rBase}/MIN(300,F${rTw}))),1.05)`, v: dt.ur, s: dt.pass ? S.UR_PASS : S.UR_FAIL }, 'UR', { v: 1.0, s: S.NUM3 }, { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: dt.pass ? passWord : failWord, s: dt.pass ? S.BADGE_PASS : S.BADGE_FAIL });

  const { rRef, rTotal } = finalizeSummary([
    { name: L('ULS Flexure (Wall & Base)', 'ULS 池壁與底板抗彎'), sym: 'UR_M', clause: 'Cl. 6.1.2.4', ref: `D${rUrFlex}`, val: fl.ur, pass: fl.pass },
    { name: L('ULS Wall Base Shear', 'ULS 池壁底抗剪'), sym: 'UR_V', clause: 'Table 6.3', ref: `D${rUrShear}`, val: sh.ur, pass: sh.pass },
    { name: L(`SLS Crack Width (≤${g.wMax_mm.toFixed(2)}mm)`, `SLS 裂縫寬度 (≤${g.wMax_mm.toFixed(2)}mm)`), sym: 'UR_wk', clause: 'BS 8007 App. B', ref: `D${rUrCrack}`, val: cr.ur, pass: cr.pass },
    { name: L('BS 8007 Thermal & Detailing', 'BS 8007 溫縮與構造'), sym: 'UR_det', clause: 'BS 8007 Cl. 5.3', ref: `D${rUrDet}`, val: dt.ur, pass: dt.pass }
  ], res.summary.pass, res.summary.maxUR, res.summary.governingCheck);

  const sheet2Xml = buildScheduleSheet(
    sheetNames[0],
    ['Ref', 'Lx×Ly (m)', 'Hw (m)', 'tw (mm)', 'fcu', 'Mv,uls', 'Th,uls', 'wk,v (mm)', 'wk,h (mm)', 'Max UR', 'Status'],
    sh1 => [
      { f: `${sh1}!B${rRef}`, t: 'str', v: d.ref, s: S.TEXT_BOLD },
      { f: `${sh1}!D${rLx}&"x"&${sh1}!F${rLx}`, t: 'str', v: `${d.Lx_m}x${d.Ly_m}`, s: S.TEXT_C },
      { f: `${sh1}!F${rH}`, v: d.Hw_m, s: S.NUM2 },
      { f: `${sh1}!D${rTw}`, v: d.tw, s: S.NUM0 },
      { f: `${sh1}!D${rFcu}`, v: d.fcu, s: S.NUM0 },
      { f: `${sh1}!F${rMv}`, v: ld.MvGovUls, s: S.NUM2 },
      { f: `${sh1}!F${rTh}`, v: ld.ThUls, s: S.NUM1 },
      { f: `${sh1}!D${rWkV}`, v: cr.vert.wk, s: S.NUM3 },
      { f: `${sh1}!D${rWkH}`, v: cr.horiz.wk, s: S.NUM3 },
      { f: `${sh1}!D${rTotal}`, v: res.summary.maxUR, s: urStyle(S, res.summary.maxUR) },
      { f: `IF(J3<=1,"${passWord}","${failWord}")`, t: 'str', v: res.summary.pass ? passWord : failWord, s: res.summary.pass ? S.BADGE_PASS : S.BADGE_FAIL }
    ], lang, S
  );

  return { sheetNames, engSb: sb, sheet3Xml: sheet2Xml };
}

// ==================== PDF-MIRROR FORMAL SHEET 1 (WITH OPENXML PNG DIAGRAMS & LIVE ENGINE LINKS) ====================
const ENGINE_INPUT_MAP = {
  beam: { fcu: ['f_cu', 10], fy: ['f_y', 10], fyv: ['f_yv', 10], cover: ['c', 10], bw: ['b_w', 10], bf: ['b_f', 10], hf: ['h_f', 10], h: ['h', 10], span_m: ['L', 10], M_kNm: ['M', 10], V_kN: ['V', 10], T_kNm: ['T', 10], nBot: ['n_bot', 10], diaBot: ['Ø_bot', 10], nTop: ['n_top', 10], diaTop: ['Ø_top', 10], linkLegs: ['n_legs', 10], linkDia: ['Ø_link', 10], linkSpacing: ['s_v', 10] },
  slab: { fcu: ['f_cu', 10], fy: ['f_y', 10], cover: ['c', 10], h: ['h', 10], lx_m: ['l_x', 10], ly_m: ['l_y', 10], gk_kPa: ['G_k', 10], qk_kPa: ['Q_k', 10], diaX: ['Ø_x', 10], spacingX: ['s_x', 10], diaY: ['Ø_y', 10], spacingY: ['s_y', 10] },
  column: { fcu: ['f_cu', 10], fy: ['f_y', 10], fyv: ['f_yv', 10], cover: ['c', 10], b: ['b', 10], h: ['h', 10], l0_m: ['l₀', 10], betaX: ['β_x', 10], betaY: ['β_x', 12], N_kN: ['N', 10], Mx_kNm: ['M_x', 10], My_kNm: ['M_y', 10], Vx_kN: ['V_x', 10], nX: ['n_X', 10], nY: ['n_X', 12], barDia: ['Ø_bar', 10], linkDia: ['Ø_link', 10], linkSpacing: ['Ø_link', 12] },
  circol: { fcu: ['f_cu', 10], fy: ['f_y', 10], fyv: ['f_yv', 10], cover: ['c', 10], D: ['D', 10], l0_m: ['l₀', 10], betaX: ['β_x', 10], betaY: ['β_x', 12], N_kN: ['N', 10], Mx_kNm: ['M_x', 10], My_kNm: ['M_x', 12], Vx_kN: ['V_x', 10], Vy_kN: ['V_x', 12], nBars: ['n', 10], barDia: ['Ø_bar', 10], linkDia: ['Ø_link', 10], linkSpacing: ['Ø_link', 12] },
  wall: { fcu: ['f_cu', 10], fy: ['f_y', 10], cover: ['c', 10], hw: ['h_w', 10], Lw: ['L_w', 10], l0_m: ['l₀', 10], beta: ['β', 10], N_kN: ['N', 10], Min_kNm: ['M_in', 10], Mout_kNm_m: ['M_out', 10], V_kN: ['V', 10], vertDia: ['Ø_v', 10], vertSpacing: ['Ø_v', 12], horizDia: ['Ø_h', 10], horizSpacing: ['Ø_h', 12] },
  punching: { fcu: ['f_cu', 10], fyv: ['f_yv', 10], cover: ['c', 10], h: ['h', 10], cx: ['c_x', 10], cy: ['c_x', 12], V_kN: ['V', 10], Mt_kNm: ['M_t', 10], diaX: ['Ø_x', 10], spacingX: ['Ø_x', 12], diaY: ['Ø_y', 10], spacingY: ['Ø_y', 12], linkDia: ['Ø_link', 10], linksPerPerim: ['Ø_link', 12] },
  footing: { fcu: ['f_cu', 10], fy: ['f_y', 10], cover: ['c', 10], Lx_m: ['L_x', 10], Ly_m: ['L_x', 12], h: ['h', 10], soilDepth_m: ['h', 12], cx: ['c_x', 10], cy: ['c_x', 12], ex_col_mm: ['e_xc', 10], ey_col_mm: ['e_xc', 12], qAllow_kPa: ['q_allow', 10], Nsls_kN: ['N_SLS', 10], Mxsls_kNm: ['Mx_SLS', 10], Mysls_kNm: ['Mx_SLS', 12], Nuls_kN: ['N_ULS', 10], Mxuls_kNm: ['Mx_ULS', 10], Myuls_kNm: ['Mx_ULS', 12], diaX: ['Ø_x', 10], spacingX: ['Ø_x', 12], diaY: ['Ø_y', 10], spacingY: ['Ø_y', 12] },
  stair: { fcu: ['f_cu', 10], fy: ['f_y', 10], cover: ['c', 10], hw: ['h_w', 10], riser: ['R', 10], going: ['R', 12], nTreads: ['n_T', 10], Lland1_m: ['L₁', 10], Lland2_m: ['L₁', 12], finishes_kPa: ['g_fin', 10], qk_kPa: ['g_fin', 12], diaMain: ['Ø_main', 10], spacingMain: ['Ø_main', 12], diaTop: ['Ø_top', 10], spacingTop: ['Ø_top', 12], diaDist: ['Ø_dist', 10], spacingDist: ['Ø_dist', 12] },
  tank: { fcu: ['f_cu', 10], fy: ['f_y', 10], cover: ['c', 10], wMax_mm: ['c', 12], Lx_m: ['L_x', 10], Ly_m: ['L_x', 12], H_m: ['H', 10], Hw_m: ['H', 12], gammaW: ['γ_w', 10], tw: ['t_w', 10], tb: ['t_w', 12], vertDia: ['Ø_v', 10], vertSpacing: ['Ø_v', 12], horizDia: ['Ø_h', 10], horizSpacing: ['Ø_h', 12], baseDia: ['Ø_b', 10], baseSpacing: ['Ø_b', 12] }
};

const REBAR_DIA_KEYS = new Set(['barDia', 'linkDia', 'diaBot', 'diaTop', 'diaX', 'diaY', 'vertDia', 'horizDia', 'baseDia', 'diaMain', 'diaDist']);

function buildDrawingXmlAndRels(anchors) {
  const anchorXml = anchors.map((a, idx) => `
  <xdr:oneCellAnchor>
    <xdr:from>
      <xdr:col>${a.col0}</xdr:col>
      <xdr:colOff>${a.colOffEmu}</xdr:colOff>
      <xdr:row>${a.row0}</xdr:row>
      <xdr:rowOff>${a.rowOffEmu}</xdr:rowOff>
    </xdr:from>
    <xdr:ext cx="${a.cxEmu}" cy="${a.cyEmu}"/>
    <xdr:pic>
      <xdr:nvPicPr>
        <xdr:cNvPr id="${idx + 2}" name="Diagram ${idx + 1}"/>
        <xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr>
      </xdr:nvPicPr>
      <xdr:blipFill>
        <a:blip r:embed="rId${idx + 1}"/>
        <a:stretch><a:fillRect/></a:stretch>
      </xdr:blipFill>
      <xdr:spPr>
        <a:xfrm><a:off x="0" y="0"/><a:ext cx="${a.cxEmu}" cy="${a.cyEmu}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
      </xdr:spPr>
    </xdr:pic>
    <xdr:clientData/>
  </xdr:oneCellAnchor>`).join('');

  const drawingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${anchorXml}
</xdr:wsDr>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${anchors.map((_, idx) => `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${idx + 1}.png"/>`).join('\n  ')}
</Relationships>`;

  const sheetRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>
</Relationships>`;

  return { drawingXml, relsXml, sheetRelsXml };
}

function buildHeadlessFormalSpec(moduleName, d, res, lang, engMeta) {
  const isZh = lang === 'zh';
  const L = (en, zh) => (isZh ? zh : en);
  const modLabels = isZh
    ? { beam: '鋼筋混凝土梁', slab: '鋼筋混凝土樓板', column: '鋼筋混凝土矩形柱', circol: '鋼筋混凝土圓形柱', wall: '剪力牆', punching: '無梁板沖切', footing: '獨立基礎', stair: '樓梯', tank: '鋼筋混凝土水缸' }
    : { beam: 'RC Beam', slab: 'RC Slab', column: 'RC Column', circol: 'RC Circular Column', wall: 'RC Wall', punching: 'Punching Shear', footing: 'Pad Footing', stair: 'Staircase', tank: 'RC Water Tank' };

  const keyMap = ENGINE_INPUT_MAP[moduleName] || {};
  const inputs = [];
  for (const [k, pair] of Object.entries(keyMap)) {
    if (d[k] === undefined || d[k] === null) continue;
    const matchCell = engMeta.inputCells.find(ic => ic.sym === pair[0] && ic.col === pair[1]);
    const lbl = matchCell ? (pair[1] === 12 && matchCell.auxLbl ? matchCell.auxLbl : matchCell.param) : k;
    inputs.push({ key: k, label: lbl, value: String(d[k]), rawValue: d[k] });
  }
  inputs.splice(1, 0, { key: 'ref', label: L('Element Ref', '構件編號'), value: String(d.ref || moduleName.toUpperCase()), rawValue: String(d.ref || moduleName.toUpperCase()) });

  const cards = [];
  const fs = res.formulaSheets || {};
  const fsKeys = Object.keys(fs);
  const sumRows = engMeta.summaryRows || [];
  sumRows.forEach((sr, idx) => {
    const fSteps = (fsKeys[idx] && Array.isArray(fs[fsKeys[idx]])) ? fs[fsKeys[idx]] : [];
    cards.push({
      title: sr.name,
      clause: sr.clause,
      badge: sr.pass ? 'PASS' : 'FAIL',
      badgeType: sr.isNa ? 'info' : (sr.pass ? 'pass' : 'fail'),
      ur: sr.isNa ? null : sr.val,
      rows: [[L('Utilization Ratio (UR)', '應力比 (UR)'), `${Number(sr.val || 0).toFixed(3)} (<= 1.000)`]],
      formulaSteps: fSteps.map(s => ({ label: s.label || '', eq: s.eq || '', sub: s.sub || '' })),
      note: ''
    });
  });

  return {
    lang,
    moduleKey: moduleName,
    moduleLabel: modLabels[moduleName] || moduleName,
    projectRef: d.ref || moduleName.toUpperCase(),
    verdict: {
      pass: !!(res.summary && res.summary.pass),
      pillText: (res.summary && res.summary.pass) ? 'O.K.' : 'NOT O.K.',
      title: `${d.ref || moduleName.toUpperCase()} — ${modLabels[moduleName] || moduleName} (C${d.fcu})`,
      subtitle: `${L('Governing Check: ', '控制驗算項目：')}${res.summary?.governingCheck || ''}`
    },
    inputs,
    diagrams: [],
    cards
  };
}

function buildFormalPdfMirrorSheet(moduleName, d, res, lang, S, calcSheetName, engSheetName, engMeta, rawSpec) {
  const styleReg = S._reg;
  const isZh = lang === 'zh';
  const L = (en, zh) => (isZh ? zh : en);
  const spec = rawSpec || buildHeadlessFormalSpec(moduleName, d, res, lang, engMeta);
  const passWord = L('O.K.', '合格 (O.K.)');
  const failWord = L('NOT O.K.', '不足 (NOT O.K.)');
  const today = getLocalDateStr();
  const shEng = `'${engSheetName.replace(/'/g, "''")}'`;
  const shCalc = `'${calcSheetName.replace(/'/g, "''")}'`;

  const modLabel = spec.moduleLabel || moduleName.toUpperCase();
  const projectTitle = isZh
    ? `香港屋宇署 2013 混凝土守則 - ${modLabel}`
    : `HKBD CoP Concrete 2013 - ${modLabel}`;
  const structureTitle = spec.projectRef || d.ref || moduleName.toUpperCase();

  const sb = new SheetBuilder(PDF_MIRROR_COL_WIDTHS, styleReg, { colStart: 2, colEnd: 13, hasDividers: true, fitOnePage: false });
  const pagesMeta = [];
  const pageNumCellRows = [];
  const PAGE_PT_BUDGET = 910; // Exact calibrated A4 portrait row-height budget (zero blank page overflow!)
  let curPagePt = 0;
  let curPageTop = 0;
  let curPageHdr = 0;

  const padPageToBottom = (targetPt) => {
    let rem = Math.max(12, Math.round(targetPt - curPagePt));
    while (rem > 0) {
      const chunk = Math.min(240, rem); // Stay well below Excel's 409 pt max row height
      sb.addRow([], chunk);
      rem -= chunk;
    }
  };

  const startNewPage = (isFirst) => {
    if (!isFirst) {
      padPageToBottom(PAGE_PT_BUDGET);
      const rBot = sb.rows.length;
      pagesMeta.push({ rTop: curPageTop, rHdr: curPageHdr, rBot });
      sb.rowBreaks.push(rBot);
    }
    const hdr = sb.addYcTitleBlock({
      projectText: projectTitle,
      projectFormula: isFirst ? null : 'F2',
      structureText: structureTitle,
      structureFormula: isFirst ? null : 'F3',
      pageText: `Page ${pagesMeta.length + 1} of 1`,
      lang,
      totalCols: 13,
      structureEditable: isFirst,
      skipTopGutter: !isFirst
    });
    curPageTop = hdr.rTop;
    curPageHdr = hdr.rHdr;
    pageNumCellRows.push(hdr.rMeta2);
    curPagePt = (isFirst ? 6 : 0) + 22 + 22 + 21;
    sb.addRow([], 6);
    curPagePt += 6;
  };

  const addTrackedRow = (cells, height) => {
    curPagePt += height;
    return sb.addRow(cells, height);
  };

  const ensurePageSpace = (neededPt) => {
    if (curPagePt + neededPt > PAGE_PT_BUDGET && curPagePt > 140) {
      startNewPage(false);
    }
  };

  const estWrapH = (txt, charsPerLine, lineH = 12.5, pad = 4) => {
    const s = String(txt ?? '');
    if (!s) return lineH + pad;
    const lines = Math.max(1, Math.ceil(s.length / Math.max(8, charsPerLine)));
    return Math.ceil(lines * lineH + pad);
  };

  // Start Page 1
  startNewPage(true);

  // Patch Sheet 2 (Formula Engine) Structure cell F3 -> live link from Sheet 1 F3
  if (engMeta && engMeta.sb && engMeta.sb.rows[2] && engMeta.sb.rows[2].cells[5]) {
    engMeta.sb.rows[2].cells[5] = { f: `${shCalc}!F3`, t: 'str', v: structureTitle, s: S.YC_META_VAL };
  }

  // ==================== 1.0 DESIGN DATA, INPUT PARAMETERS & DIAGRAMS ====================
  const s1Hdr = new Array(13).fill(null);
  s1Hdr[1] = { v: '1.0', s: S.YC_ITEM };
  s1Hdr[3] = { v: L('DESIGN DATA, INPUT PARAMETERS & DIAGRAMS', '設計資料、輸入參數及截面圖則'), s: S.YC_SEC_TITLE };
  for (let c = 4; c <= 10; c++) s1Hdr[c] = { v: '', s: S.YC_SEC_TITLE };
  s1Hdr[11] = { v: 'HKBD CoP 2013', s: S.PDF_REM_TXT };
  s1Hdr[12] = { v: '', s: S.PDF_REM_TXT };
  const r10 = addTrackedRow(s1Hdr, 21);
  sb.merge(4, r10, 11, r10);
  sb.merge(12, r10, 13, r10);

  // Compact Summary Box (2 rows, exact mirror of PDF summary box + live O.K. in Remark)
  const overallPass = engMeta ? !!engMeta.overallPass : !!(spec.verdict && spec.verdict.pass);
  const sumTop = new Array(13).fill(null);
  sumTop[3] = { v: spec.verdict?.title || `${structureTitle} — ${modLabel}`, s: S.PDF_SUM_TOP };
  for (let c = 4; c <= 10; c++) sumTop[c] = { v: '', s: S.PDF_SUM_TOP };
  sumTop[11] = {
    f: `IF(${shEng}!J6<=1,"${passWord}","${failWord}")`,
    t: 'str',
    v: overallPass ? passWord : failWord,
    s: overallPass ? S.PDF_REM_OK : S.PDF_REM_FAIL
  };
  sumTop[12] = { v: '', s: overallPass ? S.PDF_REM_OK : S.PDF_REM_FAIL };
  const rSum1 = addTrackedRow(sumTop, 17);
  sb.merge(4, rSum1, 11, rSum1);
  sb.merge(12, rSum1, 13, rSum1);

  const sumBot = new Array(13).fill(null);
  const govPrefix = L('Governing Check: ', '控制驗算項目：');
  sumBot[3] = {
    f: `"${govPrefix}"&${shEng}!G6&" (Max UR = "&FIXED(${shEng}!J6,3,TRUE)&")"`,
    t: 'str',
    v: `${govPrefix}${engMeta?.governingCheck || ''} (Max UR = ${Number(engMeta?.overallMaxUR || 0).toFixed(3)})`,
    s: S.PDF_SUM_BOT
  };
  for (let c = 4; c <= 10; c++) sumBot[c] = { v: '', s: S.PDF_SUM_BOT };
  const rSum2 = addTrackedRow(sumBot, 16);
  sb.merge(4, rSum2, 11, rSum2);
  addTrackedRow([], 6);

  // 2-Pair Light-Blue (#EAF4FC) Editable Input Parameter Table (exact 4-col PDF grid + live links into Sheet 2!)
  const inputs = (spec.inputs || []).filter(it => it && it.label && it.value !== undefined && it.value !== '').slice(0, 24);
  const keyMap = ENGINE_INPUT_MAP[moduleName] || {};
  const linkedEngineCells = new Set();

  if (inputs.length > 0) {
    const inpHdr = new Array(13).fill(null);
    inpHdr[3] = { v: L('Design Input Parameter', '設計輸入參數'), s: S.PDF_INP_HDR_L };
    inpHdr[4] = { v: '', s: S.PDF_INP_HDR_L };
    inpHdr[5] = { v: L('Value', '數值'), s: S.PDF_INP_HDR_R };
    inpHdr[6] = { v: '', s: S.PDF_INP_HDR_R };
    inpHdr[7] = { v: L('Design Input Parameter', '設計輸入參數'), s: S.PDF_INP_HDR_L };
    inpHdr[8] = { v: '', s: S.PDF_INP_HDR_L };
    inpHdr[9] = { v: L('Value', '數值'), s: S.PDF_INP_HDR_R };
    inpHdr[10] = { v: '', s: S.PDF_INP_HDR_R };
    inpHdr[11] = { v: L('Blue = Input', '淺藍格 = 輸入'), s: S.PDF_REM_TXT };
    inpHdr[12] = { v: '', s: S.PDF_REM_TXT };
    const rIH = addTrackedRow(inpHdr, 17);
    sb.merge(4, rIH, 5, rIH);
    sb.merge(6, rIH, 7, rIH);
    sb.merge(8, rIH, 9, rIH);
    sb.merge(10, rIH, 11, rIH);
    sb.merge(12, rIH, 13, rIH);

    const makeInputValCell = (it, targetCol1, targetRow) => {
      if (!it) return { v: '', s: S.PDF_INP_EMPTY };
      const k = it.key || '';
      if (k === 'ref') {
        return { f: 'F3', t: 'str', v: structureTitle, s: S.PDF_INP_VAL_TXT };
      }
      const mapPair = keyMap[k];
      const numVal = (k && d[k] !== undefined && typeof d[k] === 'number' && Number.isFinite(d[k]))
        ? d[k]
        : (it.rawValue !== undefined && it.rawValue !== '' && !isNaN(Number(it.rawValue)) ? Number(it.rawValue) : NaN);

      if (mapPair && Number.isFinite(numVal) && engMeta && engMeta.sb) {
        const ic = engMeta.inputCells.find(c => c.sym === mapPair[0] && c.col === mapPair[1]);
        const cellKey = ic ? `${ic.r}:${ic.col}` : '';
        let valStyle = S.PDF_INP_VAL_0;
        if (k === 'fcu') valStyle = S.PDF_INP_VAL_C;
        else if (REBAR_DIA_KEYS.has(k)) valStyle = S.PDF_INP_VAL_T;
        else if (ic && ic.style === S.INP_1) valStyle = S.PDF_INP_VAL_1;
        else if (ic && (ic.style === S.INP_2 || ic.style === S.INP_3 || ic.style === S.INP_4)) valStyle = S.PDF_INP_VAL_2;
        else if (!Number.isInteger(numVal)) valStyle = S.PDF_INP_VAL_2;

        if (ic && !linkedEngineCells.has(cellKey)) {
          linkedEngineCells.add(cellKey);
          const s1Coord = `${colLetter(targetCol1)}${targetRow}`;
          const engRow = engMeta.sb.rows[ic.r - 1];
          if (engRow && engRow.cells[ic.col - 1]) {
            const origS = engRow.cells[ic.col - 1].s;
            const linkedS = origS === S.INP_0 ? S.NUM0 : origS === S.INP_1 ? S.NUM1 : origS === S.INP_2 ? S.NUM2 : origS === S.INP_3 ? S.NUM3 : S.NUM4;
            engRow.cells[ic.col - 1] = { f: `${shCalc}!${s1Coord}`, v: numVal, s: linkedS };
          }
        }
        return { v: numVal, s: valStyle };
      }
      return { v: String(it.value ?? ''), s: S.PDF_INP_VAL_TXT };
    };

    const pairRows = Math.ceil(inputs.length / 2);
    for (let i = 0; i < pairRows; i++) {
      const itL = inputs[i * 2];
      const itR = inputs[i * 2 + 1] || null;
      const rCur = sb.nextRowNum();
      const rh = Math.max(
        16.5,
        estWrapH(itL?.label, 27, 11.5, 5),
        estWrapH(itR?.label, 27, 11.5, 5),
        estWrapH(itL?.value, 18, 12, 5),
        estWrapH(itR?.value, 18, 12, 5)
      );
      const rowC = new Array(13).fill(null);
      rowC[3] = { v: itL ? itL.label : '', s: S.PDF_INP_LBL };
      rowC[4] = { v: '', s: S.PDF_INP_LBL };
      const vL = makeInputValCell(itL, 6, rCur);
      rowC[5] = vL;
      rowC[6] = { v: '', s: vL.s };
      rowC[7] = { v: itR ? itR.label : '', s: S.PDF_INP_LBL };
      rowC[8] = { v: '', s: S.PDF_INP_LBL };
      const vR = makeInputValCell(itR, 10, rCur);
      rowC[9] = vR;
      rowC[10] = { v: '', s: vR.s };
      const r = addTrackedRow(rowC, rh);
      sb.merge(4, r, 5, r);
      sb.merge(6, r, 7, r);
      sb.merge(8, r, 9, r);
      sb.merge(10, r, 11, r);
    }
    addTrackedRow([], 7);
  }

  // Embedded CAD & N-M Diagrams (exact mirror of PDF Section 1.0 diagram box!)
  const diagrams = (spec.diagrams || []).filter(dg => dg && dg.pngBytes && dg.pngBytes.length > 100 && dg.widthPx > 0 && dg.heightPx > 0);
  const drawingAnchors = [];
  const mediaPngs = [];

  if (diagrams.length > 0) {
    const EMU_PT = 12700;
    const calcBoxW_pt = 604; // exact visual width of D:K in points at 105 chars + borders
    if (diagrams.length === 1) {
      const dg = diagrams[0];
      const nImgRows = 12;
      const imgRowH = 16;
      const boxH_pt = nImgRows * imgRowH;
      ensurePageSpace(boxH_pt + 26);
      const rImgStart = sb.nextRowNum();
      for (let k = 0; k < nImgRows; k++) {
        const rc = new Array(13).fill(null);
        for (let c = 3; c <= 10; c++) rc[c] = { v: '', s: S.PDF_FIG_BOX };
        addTrackedRow(rc, imgRowH);
      }
      sb.merge(4, rImgStart, 11, rImgStart + nImgRows - 1);

      const capC = new Array(13).fill(null);
      capC[3] = { v: `Figure 1: ${dg.title || 'Section Detail'}${dg.caption ? ` (${dg.caption})` : ''}`, s: S.PDF_FIG_CAP };
      for (let c = 4; c <= 10; c++) capC[c] = { v: '', s: S.PDF_FIG_CAP };
      const rCap = addTrackedRow(capC, 17);
      sb.merge(4, rCap, 11, rCap);

      const sc = Math.min((calcBoxW_pt - 24) / dg.widthPx, (boxH_pt - 12) / dg.heightPx);
      const dw = dg.widthPx * sc;
      const dh = dg.heightPx * sc;
      drawingAnchors.push({
        col0: 3, // Col D (0-indexed)
        colOffEmu: Math.max(0, Math.round(((calcBoxW_pt - dw) / 2) * EMU_PT)),
        row0: rImgStart - 1,
        rowOffEmu: Math.max(0, Math.round(((boxH_pt - dh) / 2) * EMU_PT)),
        cxEmu: Math.round(dw * EMU_PT),
        cyEmu: Math.round(dh * EMU_PT)
      });
      mediaPngs.push(dg.pngBytes);
      addTrackedRow([], 7);
    } else {
      for (let idx = 0; idx < diagrams.length; idx += 2) {
        const d1 = diagrams[idx];
        const d2 = diagrams[idx + 1] || null;
        const nImgRows = 11;
        const imgRowH = 16;
        const boxH_pt = nImgRows * imgRowH;
        const slotW_pt = d2 ? calcBoxW_pt / 2 : calcBoxW_pt;
        ensurePageSpace(boxH_pt + 26);
        const rImgStart = sb.nextRowNum();
        for (let k = 0; k < nImgRows; k++) {
          const rc = new Array(13).fill(null);
          for (let c = 3; c <= 10; c++) rc[c] = { v: '', s: S.PDF_FIG_BOX };
          addTrackedRow(rc, imgRowH);
        }
        if (d2) {
          sb.merge(4, rImgStart, 7, rImgStart + nImgRows - 1);
          sb.merge(8, rImgStart, 11, rImgStart + nImgRows - 1);
        } else {
          sb.merge(4, rImgStart, 11, rImgStart + nImgRows - 1);
        }

        const capC = new Array(13).fill(null);
        capC[3] = { v: `Fig. ${idx + 1}: ${d1.title || 'Diagram'}`, s: S.PDF_FIG_CAP };
        for (let c = 4; c <= (d2 ? 6 : 10); c++) capC[c] = { v: '', s: S.PDF_FIG_CAP };
        if (d2) {
          capC[7] = { v: `Fig. ${idx + 2}: ${d2.title || 'Diagram'}`, s: S.PDF_FIG_CAP };
          for (let c = 8; c <= 10; c++) capC[c] = { v: '', s: S.PDF_FIG_CAP };
        }
        const rCap = addTrackedRow(capC, 17);
        if (d2) {
          sb.merge(4, rCap, 7, rCap);
          sb.merge(8, rCap, 11, rCap);
        } else {
          sb.merge(4, rCap, 11, rCap);
        }

        const sc1 = Math.min((slotW_pt - 16) / d1.widthPx, (boxH_pt - 10) / d1.heightPx);
        const w1 = d1.widthPx * sc1, h1 = d1.heightPx * sc1;
        drawingAnchors.push({
          col0: 3,
          colOffEmu: Math.max(0, Math.round(((slotW_pt - w1) / 2) * EMU_PT)),
          row0: rImgStart - 1,
          rowOffEmu: Math.max(0, Math.round(((boxH_pt - h1) / 2) * EMU_PT)),
          cxEmu: Math.round(w1 * EMU_PT),
          cyEmu: Math.round(h1 * EMU_PT)
        });
        mediaPngs.push(d1.pngBytes);

        if (d2) {
          const sc2 = Math.min((slotW_pt - 16) / d2.widthPx, (boxH_pt - 10) / d2.heightPx);
          const w2 = d2.widthPx * sc2, h2 = d2.heightPx * sc2;
          drawingAnchors.push({
            col0: 7, // Col H (0-indexed)
            colOffEmu: Math.max(0, Math.round(((slotW_pt - w2) / 2) * EMU_PT)),
            row0: rImgStart - 1,
            rowOffEmu: Math.max(0, Math.round(((boxH_pt - h2) / 2) * EMU_PT)),
            cxEmu: Math.round(w2 * EMU_PT),
            cyEmu: Math.round(h2 * EMU_PT)
          });
          mediaPngs.push(d2.pngBytes);
        }
        addTrackedRow([], 7);
      }
    }
  }

  // ==================== 2.0 STEP-BY-STEP STRUCTURAL CALCULATIONS ====================
  const cards = spec.cards || [];
  const usedSummaryIdx = new Set();
  const matchSummaryRow = (card) => {
    const sRows = engMeta?.summaryRows || [];
    if (!sRows.length || card.badgeType === 'info') return null;
    if (Number.isFinite(card.ur)) {
      let bestIdx = -1, bestDiff = 0.03;
      sRows.forEach((sr, idx) => {
        if (usedSummaryIdx.has(idx) || sr.isNa) return;
        const diff = Math.abs((sr.val || 0) - card.ur);
        if (diff < bestDiff) { bestDiff = diff; bestIdx = idx; }
      });
      if (bestIdx >= 0) { usedSummaryIdx.add(bestIdx); return sRows[bestIdx]; }
    }
    // Keyword / detailing fallback for pass/fail cards without explicit UR
    const tLow = String(card.title || '').toLowerCase();
    for (let idx = 0; idx < sRows.length; idx++) {
      if (usedSummaryIdx.has(idx)) continue;
      const nLow = String(sRows[idx].name || '').toLowerCase();
      if ((tLow.includes('detail') || tLow.includes('spac') || tLow.includes('thermal')) && (nLow.includes('detail') || nLow.includes('spac') || nLow.includes('thermal') || nLow.includes('構造'))) {
        usedSummaryIdx.add(idx);
        return sRows[idx];
      }
    }
    for (let idx = 0; idx < sRows.length; idx++) {
      if (!usedSummaryIdx.has(idx) && !sRows[idx].isNa) { usedSummaryIdx.add(idx); return sRows[idx]; }
    }
    return null;
  };

  if (cards.length > 0) {
    ensurePageSpace(65);
    const s2Hdr = new Array(13).fill(null);
    s2Hdr[1] = { v: '2.0', s: S.YC_ITEM };
    s2Hdr[3] = { v: L('STEP-BY-STEP STRUCTURAL CALCULATIONS', '結構設計詳細驗算步驟'), s: S.YC_SEC_TITLE };
    for (let c = 4; c <= 10; c++) s2Hdr[c] = { v: '', s: S.YC_SEC_TITLE };
    s2Hdr[11] = { v: 'CoP 2013', s: S.PDF_REM_TXT };
    s2Hdr[12] = { v: '', s: S.PDF_REM_TXT };
    const r20 = addTrackedRow(s2Hdr, 21);
    sb.merge(4, r20, 11, r20);
    sb.merge(12, r20, 13, r20);

    cards.forEach((card, cIdx) => {
      const subItem = `2.${cIdx + 1}`;
      const rows = card.rows || [];
      const fSteps = card.formulaSteps || [];
      const cleanTitle = String(card.title || `Check ${cIdx + 1}`).replace(/^\d+\.\s*/, '');
      const matchedSum = matchSummaryRow(card);

      // Build queue of Remark-column items (Clause, optional live UR, optional live O.K. box)
      const remQueue = [];
      if (card.clause) remQueue.push({ kind: 'clause', text: card.clause });
      if (Number.isFinite(card.ur) || (matchedSum && Number.isFinite(card.ur))) {
        const uVal = Number.isFinite(card.ur) ? card.ur : matchedSum.val;
        const uStyle = uVal > 1.0 ? S.PDF_REM_UR_FAIL : (uVal > 0.85 ? S.PDF_REM_UR_WARN : S.PDF_REM_UR_PASS);
        remQueue.push(matchedSum
          ? { kind: 'ur', f: `"UR = "&FIXED(${shEng}!J${matchedSum.r},3,TRUE)`, v: `UR = ${uVal.toFixed(3)}`, s: uStyle }
          : { kind: 'ur', v: `UR = ${uVal.toFixed(3)}`, s: uStyle });
      }
      if (card.badgeType === 'pass' || card.badgeType === 'fail' || card.badgeType === 'warn') {
        const bStyle = card.badgeType === 'fail' ? S.PDF_REM_FAIL : (card.badgeType === 'warn' ? S.PDF_REM_WARN : S.PDF_REM_OK);
        const bLbl = card.badgeType === 'fail' ? failWord : (card.badgeType === 'warn' ? 'CHECK' : passWord);
        remQueue.push(matchedSum
          ? { kind: 'badge', f: `IF(${shEng}!J${matchedSum.r}<=1,"${passWord}","${failWord}")`, v: bLbl, s: bStyle }
          : { kind: 'badge', v: bLbl, s: bStyle });
      }

      // Ensure enough vertical room for heading + at least 3 rows so Clause + UR + O.K. never split across a page break
      ensurePageSpace(remQueue.length >= 3 ? 110 : 75);

      // Collect rows belonging to this check so Remark cells align neatly right next to the check!
      const checkRowIndices = [];
      const titleH = Math.max(19, estWrapH(cleanTitle, 78, 12.5, 5));
      const tRow = new Array(13).fill(null);
      tRow[1] = { v: subItem, s: S.YC_ITEM };
      tRow[3] = { v: cleanTitle, s: S.PDF_CHK_TITLE };
      for (let c = 4; c <= 10; c++) tRow[c] = { v: '', s: S.PDF_CHK_TITLE };
      const rSub = addTrackedRow(tRow, titleH);
      sb.merge(4, rSub, 11, rSub);
      checkRowIndices.push(rSub);

      // Summary key-value rows
      for (const kv of rows) {
        const lbl = String(kv[0] || '');
        const val = String(kv[1] || '');
        const rh = Math.max(17, estWrapH(lbl, 44, 12, 5), estWrapH(val, 42, 12, 5));
        ensurePageSpace(rh);
        const rc = new Array(13).fill(null);
        rc[3] = { v: lbl, s: S.PDF_KV_LBL };
        for (let c = 4; c <= 6; c++) rc[c] = { v: '', s: S.PDF_KV_LBL };
        rc[7] = { v: val, s: S.PDF_KV_VAL };
        for (let c = 8; c <= 10; c++) rc[c] = { v: '', s: S.PDF_KV_VAL };
        const r = addTrackedRow(rc, rh);
        sb.merge(4, r, 7, r);
        sb.merge(8, r, 11, r);
        checkRowIndices.push(r);
      }

      // Indented Formula Step Boxes (thick navy left bar + #F9FAFB fill)
      for (const fs of fSteps) {
        const parts = [];
        if (fs.label) parts.push({ txt: fs.label, s: S.PDF_FBOX_TOP, cpl: 86 });
        if (fs.eq) parts.push({ txt: fs.eq, s: S.PDF_FBOX_MID, cpl: 82 });
        if (fs.sub) parts.push({ txt: fs.sub, s: S.PDF_FBOX_BOT, cpl: 82 });
        if (!parts.length) continue;
        const heights = parts.map(p => Math.max(14, estWrapH(p.txt, p.cpl, 11.5, 3)));
        const boxTotalH = heights.reduce((a, b) => a + b, 0) + 4;
        ensurePageSpace(boxTotalH);
        parts.forEach((p, pIdx) => {
          const st = parts.length === 1 ? S.PDF_FBOX_ONE : (pIdx === 0 ? S.PDF_FBOX_TOP : (pIdx === parts.length - 1 ? S.PDF_FBOX_BOT : S.PDF_FBOX_MID));
          const rc = new Array(13).fill(null);
          rc[3] = { v: p.txt, s: st };
          for (let c = 4; c <= 10; c++) rc[c] = { v: '', s: st };
          const r = addTrackedRow(rc, heights[pIdx]);
          sb.merge(4, r, 11, r);
          checkRowIndices.push(r);
        });
        addTrackedRow([], 3);
      }

      // Optional Note Box
      if (card.note) {
        const nh = Math.max(17, estWrapH(card.note, 86, 11.5, 5));
        ensurePageSpace(nh + 4);
        const nSt = (card.badgeType === 'fail' || card.badgeType === 'warn') ? S.PDF_NOTE_WARN : S.PDF_NOTE;
        const rc = new Array(13).fill(null);
        rc[3] = { v: card.note, s: nSt };
        for (let c = 4; c <= 10; c++) rc[c] = { v: '', s: nSt };
        const r = addTrackedRow(rc, nh);
        sb.merge(4, r, 11, r);
        checkRowIndices.push(r);
      }

      // Place Remark items (Clause, UR, O.K.) cleanly on the top rows of this check (same page as rSub!)
      const firstPageRows = checkRowIndices.filter(rn => rn >= curPageTop || rn < (sb.rowBreaks[sb.rowBreaks.length - 1] || 999999));
      // Better: always keep remQueue anchored starting at rSub (and consecutive rows right after rSub on the same page!)
      const lastBreakBeforeSub = sb.rowBreaks.find(b => b >= rSub) || 999999;
      const availRemRows = checkRowIndices.filter(rn => rn >= rSub && rn <= lastBreakBeforeSub);
      let remCursor = 0;
      for (const rem of remQueue) {
        if (remCursor >= availRemRows.length) break;
        const rTarget = availRemRows[remCursor];
        const rowObj = sb.rows[rTarget - 1];
        if (!rowObj) break;
        if (rem.kind === 'clause') {
          const cH = estWrapH(rem.text, 22, 10.5, 4);
          // If clause needs more height than rTarget and next row exists, let rTarget grow smoothly if needed
          if (cH > rowObj.height && remQueue.length === 1) {
            const delta = Math.min(26, cH - rowObj.height);
            rowObj.height += delta;
            if (rTarget >= curPageTop) curPagePt += delta;
          } else if (cH > rowObj.height + 8 && availRemRows.length > remCursor + 2) {
            // Merge 2 rows vertically for long clause text!
            const rEnd = availRemRows[remCursor + 1];
            const rowObj2 = sb.rows[rEnd - 1];
            rowObj.cells[11] = { v: rem.text, s: S.PDF_REM_TXT };
            rowObj.cells[12] = { v: '', s: S.PDF_REM_TXT };
            rowObj2.cells[11] = { v: '', s: S.PDF_REM_TXT };
            rowObj2.cells[12] = { v: '', s: S.PDF_REM_TXT };
            sb.merge(12, rTarget, 13, rEnd);
            remCursor += 2;
            continue;
          }
          rowObj.cells[11] = { v: rem.text, s: S.PDF_REM_TXT };
          rowObj.cells[12] = { v: '', s: S.PDF_REM_TXT };
          sb.merge(12, rTarget, 13, rTarget);
          remCursor++;
        } else if (rem.kind === 'ur') {
          rowObj.cells[11] = rem.f ? { f: rem.f, t: 'str', v: rem.v, s: rem.s } : { v: rem.v, s: rem.s };
          rowObj.cells[12] = { v: '', s: rem.s };
          sb.merge(12, rTarget, 13, rTarget);
          remCursor++;
        } else if (rem.kind === 'badge') {
          rowObj.cells[11] = rem.f ? { f: rem.f, t: 'str', v: rem.v, s: rem.s } : { v: rem.v, s: rem.s };
          rowObj.cells[12] = { v: '', s: rem.s };
          sb.merge(12, rTarget, 13, rTarget);
          remCursor++;
        }
      }

      addTrackedRow([], 7);
    });
  }

  // ==================== 3.0 CONCLUSION & SIGN-OFF ====================
  ensurePageSpace(95);
  const s3Hdr = new Array(13).fill(null);
  s3Hdr[1] = { v: '3.0', s: S.YC_ITEM };
  s3Hdr[3] = { v: L('CONCLUSION & SIGN-OFF', '設計總結與簽署'), s: S.YC_SEC_TITLE };
  for (let c = 4; c <= 10; c++) s3Hdr[c] = { v: '', s: S.YC_SEC_TITLE };
  const r30 = addTrackedRow(s3Hdr, 21);
  sb.merge(4, r30, 11, r30);

  const concPassStr = isZh
    ? `"構件 "&F3&" 全部結構驗算均滿足香港屋宇署 2013 混凝土作業守則要求 (最大應力比 Max UR = "&FIXED(${shEng}!J6,3,TRUE)&")。"`
    : `"All structural design checks for "&F3&" comply with HKBD Code of Practice for Structural Use of Concrete 2013 (Max UR = "&FIXED(${shEng}!J6,3,TRUE)&")."`;
  const concFailStr = isZh
    ? `"構件 "&F3&" 有項目未能滿足香港屋宇署 2013 混凝土作業守則要求 (最大應力比 Max UR = "&FIXED(${shEng}!J6,3,TRUE)&")，請調整截面或配筋。"`
    : `"One or more design checks for "&F3&" exceed HKBD CoP Concrete 2013 limits (Max UR = "&FIXED(${shEng}!J6,3,TRUE)&"). Revise section or reinforcement."`;
  const concCached = overallPass
    ? (isZh ? `構件 ${structureTitle} 全部結構驗算均滿足香港屋宇署 2013 混凝土作業守則要求。` : `All structural design checks for ${structureTitle} comply with HKBD Code of Practice for Structural Use of Concrete 2013.`)
    : (isZh ? `構件 ${structureTitle} 有項目未能滿足要求，請調整截面或配筋。` : `One or more design checks for ${structureTitle} exceed HKBD CoP Concrete 2013 limits.`);

  const concRow = new Array(13).fill(null);
  const concSt = overallPass ? S.PDF_CONC_PASS : S.PDF_CONC_FAIL;
  concRow[3] = { f: `IF(${shEng}!J6<=1,${concPassStr},${concFailStr})`, t: 'str', v: concCached, s: concSt };
  for (let c = 4; c <= 10; c++) concRow[c] = { v: '', s: concSt };
  concRow[11] = { f: `IF(${shEng}!J6<=1,"${passWord}","${failWord}")`, t: 'str', v: overallPass ? passWord : failWord, s: overallPass ? S.PDF_REM_OK : S.PDF_REM_FAIL };
  concRow[12] = { v: '', s: overallPass ? S.PDF_REM_OK : S.PDF_REM_FAIL };
  const rConc = addTrackedRow(concRow, 28);
  sb.merge(4, rConc, 11, rConc);
  sb.merge(12, rConc, 13, rConc);

  addTrackedRow([], 8);

  const signRow = new Array(13).fill(null);
  signRow[3] = { v: L('Prepared By:', '計算人員 (Prepared By):'), s: S.PDF_SIGN };
  signRow[4] = { v: '', s: S.PDF_SIGN };
  signRow[5] = { v: L('Checked By:', '校核人員 (Checked By):'), s: S.PDF_SIGN };
  signRow[6] = { v: '', s: S.PDF_SIGN };
  signRow[7] = { v: '', s: S.PDF_SIGN };
  signRow[8] = { v: `${L('Date:', '日期 (Date):')} ${today}`, s: S.PDF_SIGN };
  signRow[9] = { v: '', s: S.PDF_SIGN };
  signRow[10] = { v: '', s: S.PDF_SIGN };
  const rSign = addTrackedRow(signRow, 30);
  sb.merge(4, rSign, 5, rSign);
  sb.merge(6, rSign, 8, rSign);
  sb.merge(9, rSign, 11, rSign);

  // Pad last page cleanly to full A4 height in safe <=240pt chunks so its closed black frame matches every page with ZERO overflow
  padPageToBottom(PAGE_PT_BUDGET);
  pagesMeta.push({ rTop: curPageTop, rHdr: curPageHdr, rBot: sb.rows.length });
  sb.pagesMeta = pagesMeta;

  // Patch exact "Page k of N" across all pages on Sheet 1
  const totalPages = pageNumCellRows.length;
  pageNumCellRows.forEach((rMeta2, idx) => {
    const rowObj = sb.rows[rMeta2 - 1];
    if (rowObj && rowObj.cells[12]) {
      rowObj.cells[12] = { v: `Page ${idx + 1} of ${totalPages}`, s: S.YC_PAGE_STR };
    }
  });

  if (drawingAnchors.length > 0) sb.drawingRelId = 'rId1';
  const drawingPack = drawingAnchors.length > 0 ? buildDrawingXmlAndRels(drawingAnchors) : null;
  return { sb, drawingPack, mediaPngs, pageCount: totalPages };
}

// ==================== WORKBOOK PACKAGING (3-SHEET YC STYLE: PDF-MIRROR + LIVE ENGINE + SCHEDULE/N-M) ====================
export function buildConcreteCalcXlsx(moduleName, inputs, result, lang = 'en', formalSpec = null) {
  const styleReg = buildStylesRegistry();
  const S = styleReg.S;
  let built;
  if (moduleName === 'beam') built = buildBeamWorkbook(inputs, result, lang, S);
  else if (moduleName === 'slab') built = buildSlabWorkbook(inputs, result, lang, S);
  else if (moduleName === 'column') built = buildColumnWorkbook(inputs, result, lang, S);
  else if (moduleName === 'circol') built = buildCircularColumnWorkbook(inputs, result, lang, S);
  else if (moduleName === 'wall') built = buildWallWorkbook(inputs, result, lang, S);
  else if (moduleName === 'punching') built = buildPunchingWorkbook(inputs, result, lang, S);
  else if (moduleName === 'footing') built = buildFootingWorkbook(inputs, result, lang, S);
  else if (moduleName === 'stair') built = buildStairWorkbook(inputs, result, lang, S);
  else built = buildWaterTankWorkbook(inputs, result, lang, S);

  const engMeta = styleReg._engineCtx;
  const calcSheetName = lang === 'zh' ? '正式計算書' : 'Calc Sheet';
  const engSheetName = built.sheetNames[0];
  const sheet3Name = built.sheetNames[1];
  const sheetNames = [calcSheetName, engSheetName, sheet3Name];

  // Build Sheet 1 (PDF-Mirror Formal Sheet) & patch live input links into Sheet 2 (Formula Engine)
  const formal = buildFormalPdfMirrorSheet(moduleName, inputs, result, lang, S, calcSheetName, engSheetName, engMeta, formalSpec);

  // Serialize Sheet 1 (active selected tab!) and Sheet 2 (Formula Engine) AFTER patching links
  const sheet1Xml = formal.sb.toXml('portrait', true);
  const sheet2Xml = built.engSb.toXml('portrait', false);
  const sheet3Xml = built.sheet3Xml;

  // Serialize styles.xml AFTER all sheets have finalized their YC composite borders
  const stylesXml = styleReg.toXml();

  const extractPrintArea = (xml, sName, colStartLetter) => {
    const m = xml.match(/<dimension ref="A1:([A-Z]+)(\d+)"\/>/);
    const endCol = m ? m[1] : 'M';
    const endRow = m ? m[2] : '60';
    return `'${sName.replace(/'/g, "''")}'!$${colStartLetter}$2:$${endCol}$${endRow}`;
  };
  const isWideSheet3 = moduleName === 'column' || moduleName === 'circol' || moduleName === 'wall';
  const pa1 = extractPrintArea(sheet1Xml, sheetNames[0], 'B');
  const pa2 = extractPrintArea(sheet2Xml, sheetNames[1], 'B');
  const pa3 = extractPrintArea(sheet3Xml, sheetNames[2], isWideSheet3 ? 'A' : 'B');
  const hasDrawings = !!(formal.drawingPack && formal.mediaPngs.length > 0);

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>${hasDrawings ? '\n  <Default Extension="png" ContentType="image/png"/>' : ''}
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hasDrawings ? '\n  <Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : ''}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${xmlEsc(sheetNames[0])}" sheetId="1" r:id="rId1"/>
    <sheet name="${xmlEsc(sheetNames[1])}" sheetId="2" r:id="rId2"/>
    <sheet name="${xmlEsc(sheetNames[2])}" sheetId="3" r:id="rId3"/>
  </sheets>
  <definedNames>
    <definedName name="_xlnm.Print_Area" localSheetId="0">${xmlEsc(pa1)}</definedName>
    <definedName name="_xlnm.Print_Area" localSheetId="1">${xmlEsc(pa2)}</definedName>
    <definedName name="_xlnm.Print_Area" localSheetId="2">${xmlEsc(pa3)}</definedName>
    <definedName name="_xlnm.Print_Titles" localSheetId="1">${xmlEsc(`'${sheetNames[1].replace(/'/g, "''")}'!$2:$4`)}</definedName>
  </definedNames>
  <calcPr calcId="191029" fullCalcOnLoad="1"/>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const entries = [
    { name: '[Content_Types].xml', data: utf8Encode(contentTypesXml) },
    { name: '_rels/.rels', data: utf8Encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: utf8Encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: utf8Encode(workbookRelsXml) },
    { name: 'xl/styles.xml', data: utf8Encode(stylesXml) },
    { name: 'xl/worksheets/sheet1.xml', data: utf8Encode(sheet1Xml) },
    { name: 'xl/worksheets/sheet2.xml', data: utf8Encode(sheet2Xml) },
    { name: 'xl/worksheets/sheet3.xml', data: utf8Encode(sheet3Xml) }
  ];

  if (hasDrawings) {
    entries.push({ name: 'xl/worksheets/_rels/sheet1.xml.rels', data: utf8Encode(formal.drawingPack.sheetRelsXml) });
    entries.push({ name: 'xl/drawings/drawing1.xml', data: utf8Encode(formal.drawingPack.drawingXml) });
    entries.push({ name: 'xl/drawings/_rels/drawing1.xml.rels', data: utf8Encode(formal.drawingPack.relsXml) });
    formal.mediaPngs.forEach((pngBytes, idx) => {
      entries.push({ name: `xl/media/image${idx + 1}.png`, data: pngBytes });
    });
  }

  const bytes = buildZipStore(entries);
  const dateStr = getLocalDateStr();
  const refPart = sanitizeFilenamePart(inputs.ref, moduleName.toUpperCase());
  const filename = `CoP_Concrete_2013_${moduleName.toUpperCase()}_${refPart}_C${inputs.fcu}_${dateStr}.xlsx`;
  return { bytes, filename, sheetNames, pageCount: formal.pageCount };
}

export function exportConcreteCalcToExcel(moduleName, inputs, result, lang = 'en', formalSpec = null) {
  const { bytes, filename } = buildConcreteCalcXlsx(moduleName, inputs, result, lang, formalSpec);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
