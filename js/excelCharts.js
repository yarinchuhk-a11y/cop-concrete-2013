// Live Excel diagrams for the CoP Concrete 2013 workbook.
// Section geometry and N–M curves are ordinary formula cells. Charts on the calc sheet
// plot those cells, so editing a blue input redraws the figure (no macros, no pictures).

function xmlEsc(val) {
  return String(val ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export function diagramSheetName(lang) {
  return lang === 'zh' ? '圖則數據' : 'Diagram Data';
}

export function createSymbolApi(sb, shEng) {
  const map = new Map();
  for (const row of sb.rows) {
    const symCell = row.cells[5];
    if (!symCell || symCell.f !== undefined) continue;
    const sym = String(symCell.v ?? '').trim();
    if (!sym || map.has(sym)) continue;
    map.set(sym, row.r);
  }
  const raw = (sym, col) => {
    const r = map.get(sym);
    if (!r) {
      const known = [...map.keys()].join(', ');
      throw new Error(`Missing Excel diagram symbol "${sym}". Known: ${known}`);
    }
    const idx = col === 'L' ? 11 : 9;
    const cell = sb.rows[r - 1].cells[idx];
    const v = cell && typeof cell.v === 'number' && Number.isFinite(cell.v) ? cell.v : 0;
    return { f: `${shEng}!${col}${r}`, v, formula: cell && cell.f ? String(cell.f) : '' };
  };
  return {
    J: (sym) => raw(sym, 'J'),
    L: (sym) => raw(sym, 'L'),
    has: (sym) => map.has(sym),
    formula: (sym, col = 'J') => raw(sym, col).formula
  };
}

const num = (v) => ({ f: String(v), v: Number(v) });
const add = (a, b) => ({ f: `(${a.f}+${b.f})`, v: a.v + b.v });
const sub = (a, b) => ({ f: `(${a.f}-${b.f})`, v: a.v - b.v });
const mul = (a, b) => ({ f: `(${a.f}*${b.f})`, v: a.v * b.v });
const div = (a, b) => ({ f: `(${a.f}/${b.f})`, v: b.v === 0 ? 0 : a.v / b.v });
const neg = (a) => ({ f: `(-(${a.f}))`, v: -a.v });
const max2 = (a, b) => ({ f: `MAX(${a.f},${b.f})`, v: Math.max(a.v, b.v) });
const min2 = (a, b) => ({ f: `MIN(${a.f},${b.f})`, v: Math.min(a.v, b.v) });
const pt = (x, y) => ({ xf: x.f, yf: y.f, xv: x.v, yv: y.v, na: false });

function rect(x0, y0, x1, y1) {
  return [pt(x0, y0), pt(x1, y0), pt(x1, y1), pt(x0, y1), pt(x0, y0)];
}

function squareFrame(x0, y0, x1, y1) {
  const w = sub(x1, x0);
  const h = sub(y1, y0);
  const span = mul(max2(w, h), num(1.28));
  const padX = mul(sub(span, w), num(0.5));
  const padY = mul(sub(span, h), num(0.5));
  const left = sub(x0, padX);
  const bot = sub(y0, padY);
  return rect(left, bot, add(left, span), add(bot, span));
}

function circle(cx, cy, rad, segs = 36) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const ang = `(2*PI()*${i}/${segs})`;
    const c = { f: `COS(${ang})`, v: Math.cos((2 * Math.PI * i) / segs) };
    const s = { f: `SIN(${ang})`, v: Math.sin((2 * Math.PI * i) / segs) };
    pts.push(pt(add(cx, mul(rad, c)), add(cy, mul(rad, s))));
  }
  return pts;
}

function alongX(count, y, x0, x1, slots) {
  const pts = [];
  for (let i = 1; i <= slots; i++) {
    const xf = `IF(${i}>(${count.f}),NA(),IF((${count.f})<=1,((${x0.f})+(${x1.f}))/2,(${x0.f})+(${i}-1)/MAX((${count.f})-1,1)*((${x1.f})-(${x0.f}))))`;
    const yf = `IF(${i}>(${count.f}),NA(),${y.f})`;
    const na = i > count.v + 1e-9;
    let xv = 0;
    let yv = 0;
    if (!na) {
      xv = count.v <= 1 ? (x0.v + x1.v) / 2 : x0.v + ((i - 1) / Math.max(count.v - 1, 1)) * (x1.v - x0.v);
      yv = y.v;
    }
    pts.push({ xf, yf, xv, yv, na });
  }
  return pts;
}

function alongY(count, x, y0, y1, slots) {
  const pts = [];
  for (let i = 1; i <= slots; i++) {
    const yf = `IF(${i}>(${count.f}),NA(),IF((${count.f})<=1,((${y0.f})+(${y1.f}))/2,(${y0.f})+(${i}-1)/MAX((${count.f})-1,1)*((${y1.f})-(${y0.f}))))`;
    const xf = `IF(${i}>(${count.f}),NA(),${x.f})`;
    const na = i > count.v + 1e-9;
    let xv = 0;
    let yv = 0;
    if (!na) {
      yv = count.v <= 1 ? (y0.v + y1.v) / 2 : y0.v + ((i - 1) / Math.max(count.v - 1, 1)) * (y1.v - y0.v);
      xv = x.v;
    }
    pts.push({ xf, yf, xv, yv, na });
  }
  return pts;
}

class DiagramBuilder {
  constructor(sheetName, S) {
    this.q = `'${String(sheetName).replace(/'/g, "''")}'`;
    this.S = S;
    this.rows = [];
    this.charts = [];
    this._titleRow = 0;
  }

  setCell(r, c, cell) {
    while (this.rows.length < r) this.rows.push([]);
    const row = this.rows[r - 1];
    while (row.length < c) row.push(null);
    row[c - 1] = cell;
  }

  addTitle(formula, cached) {
    const r = this.rows.length + 1;
    this.setCell(r, 1, { v: 'Title', s: this.S.TEXT });
    this.setCell(r, 5, { f: formula, t: 'str', v: cached, s: this.S.TEXT_BOLD });
    this._titleRow = r;
    return `${this.q}!$E$${r}`;
  }

  addSeries(name, points, style) {
    if (!points.length) return null;
    const r1 = this.rows.length + 1;
    points.forEach((p, i) => {
      const r = r1 + i;
      this.setCell(r, 1, { v: i === 0 ? name : '', s: this.S.TEXT });
      this.setCell(r, 2, { v: i + 1, s: this.S.NUM0 });
      const xCell = p.na ? { f: p.xf, t: 'e', v: '#N/A', s: this.S.NUM2 } : { f: p.xf, v: Number.isFinite(p.xv) ? p.xv : 0, s: this.S.NUM2 };
      const yCell = p.na ? { f: p.yf, t: 'e', v: '#N/A', s: this.S.NUM2 } : { f: p.yf, v: Number.isFinite(p.yv) ? p.yv : 0, s: this.S.NUM2 };
      this.setCell(r, 3, xCell);
      this.setCell(r, 4, yCell);
    });
    const r2 = r1 + points.length - 1;
    return {
      name,
      xRef: `${this.q}!$C$${r1}:$C$${r2}`,
      yRef: `${this.q}!$D$${r1}:$D$${r2}`,
      points,
      ...style
    };
  }

  addChart(title, titleFormula, titleCached, series, axis) {
    const titleRef = this.addTitle(titleFormula, titleCached);
    const built = series.map((s) => this.addSeries(s.name, s.points, s.style)).filter(Boolean);
    this.charts.push({
      name: title,
      titleRef,
      titleCached,
      xTitle: axis?.x || 'X (mm)',
      yTitle: axis?.y || 'Y (mm)',
      legend: axis?.legend !== false,
      equalScale: axis?.equalScale !== false,
      series: built
    });
  }

  toRows() {
    if (!this.rows.length) {
      this.setCell(1, 1, { v: 'No diagram', s: this.S.TEXT });
    }
    this.setCell(1, 6, {
      v: 'Live diagram coordinates. Every X/Y cell is a formula. Charts on the calc sheet plot these cells.',
      s: this.S.NOTE
    });
    return this.rows.map((row) => row.slice());
  }
}

function titleFormula(parts) {
  // parts: string | {f,v}
  let f = '';
  let v = '';
  for (const p of parts) {
    if (typeof p === 'string') {
      f += `"${p.replace(/"/g, '""')}"`;
      v += p;
    } else {
      f += `TEXT(${p.f},"${p.fmt || '0'}")`;
      const n = Number(p.v);
      if (p.fmt && p.fmt.includes('.')) v += n.toFixed((p.fmt.split('.')[1] || '').length);
      else v += String(Math.round(n));
    }
    f += '&';
  }
  f = f.replace(/&$/, '');
  return { f, v };
}

function buildBeam(b, api, L) {
  const bw = api.J('b_w');
  const h = api.J('h');
  // b_eff lives in the auxiliary column of the b_f row. For a rectangular beam that
  // formula is the web width, so a stored slab width must not grow flanges.
  const bEff = api.L('b_f');
  const hfIn = api.J('h_f');
  const hf = {
    f: `IF(${bEff.f}<=${bw.f}+1,0,${hfIn.f})`,
    v: bEff.v <= bw.v + 1 ? 0 : hfIn.v
  };
  const ov = div(max2(sub(bEff, bw), num(0)), num(2));
  const x0 = neg(ov);
  const x1 = add(bw, ov);
  const yKnee = sub(h, hf);
  const zero = num(0);
  const outline = [
    pt(x0, h), pt(x1, h), pt(x1, yKnee), pt(bw, yKnee),
    pt(bw, zero), pt(zero, zero), pt(zero, yKnee), pt(x0, yKnee), pt(x0, h)
  ];
  const lam = api.J('λ_s');
  const xna = api.J('x');
  const s = mul(lam, xna);
  const sbL = { f: `IF(${s.f}<=${hf.f},${x0.f},0)`, v: s.v <= hf.v ? x0.v : 0 };
  const sbR = { f: `IF(${s.f}<=${hf.f},${x1.f},${bw.f})`, v: s.v <= hf.v ? x1.v : bw.v };
  const stress = rect(sbL, sub(h, s), sbR, h);
  const inset = add(api.J('c'), div(api.J('Ø_link'), num(2)));
  const link = rect(inset, inset, sub(bw, inset), sub(h, inset));
  const diaB = api.J('Ø_bot');
  const diaT = api.J('Ø_top');
  const yBot = add(inset, div(diaB, num(2)));
  const yTop = sub(sub(h, inset), div(diaT, num(2)));
  const xInL = add(inset, div(diaB, num(2)));
  const xInR = sub(sub(bw, inset), div(diaB, num(2)));
  const xInLt = add(inset, div(diaT, num(2)));
  const xInRt = sub(sub(bw, inset), div(diaT, num(2)));
  const t = titleFormula([L('Beam section  ', '梁截面  '), { ...bw, fmt: '0' }, ' × ', { ...h, fmt: '0' }, ' mm']);
  b.addChart(L('Beam section', '梁截面'), t.f, t.v, [
    { name: L('Frame', '外框'), points: squareFrame(x0, zero, x1, h), style: { color: 'CBD5E1', width: 8000, marker: 'none' } },
    { name: L('Concrete', '混凝土'), points: outline, style: { color: '0F172A', width: 19050, marker: 'none' } },
    { name: L('Stress block', '受壓區'), points: stress, style: { color: '2563EB', width: 12700, marker: 'none', dash: true } },
    { name: L('Links', '箍筋'), points: link, style: { color: '1D4ED8', width: 12700, marker: 'none' } },
    { name: L('Bottom bars', '底筋'), points: alongX(api.J('n_bot'), yBot, xInL, xInR, 12), style: { color: 'DC2626', marker: 'circle', noLine: true } },
    { name: L('Top bars', '面筋'), points: alongX(api.J('n_top'), yTop, xInLt, xInRt, 12), style: { color: '059669', marker: 'circle', noLine: true } }
  ]);
}

function buildSlab(b, api, L) {
  const lx = api.J('l_x');
  const ly = api.J('l_y');
  const Lx = mul(lx, num(1000));
  const Ly = mul(ly, num(1000));
  const zero = num(0);
  const planTitle = titleFormula([L('Slab plan  lx=', '樓板平面  lx='), { ...lx, fmt: '0.00' }, ' m  ly=', { ...ly, fmt: '0.00' }, ' m']);
  b.addChart(L('Slab plan', '樓板平面'), planTitle.f, planTitle.v, [
    { name: L('Frame', '外框'), points: squareFrame(zero, zero, Lx, Ly), style: { color: 'CBD5E1', width: 8000, marker: 'none' } },
    { name: L('Slab', '樓板'), points: rect(zero, zero, Lx, Ly), style: { color: '0F172A', width: 19050, marker: 'none' } }
  ]);

  const h = api.J('h');
  const cov = api.J('c');
  const dia = api.J('Ø_x');
  const sp = api.J('s_x');
  const strip = num(1000);
  const yBar = add(cov, div(dia, num(2)));
  const nBars = {
    f: `MIN(12,MAX(1,ROUND(1000/MAX(25,${sp.f}),0)))`,
    v: Math.min(12, Math.max(1, Math.round(1000 / Math.max(25, sp.v))))
  };
  const xL = div(dia, num(2));
  const xR = sub(strip, div(dia, num(2)));
  const secTitle = titleFormula([L('Slab strip  h=', '板帶  h='), { ...h, fmt: '0' }, ' mm  s=', { ...sp, fmt: '0' }, ' mm']);
  b.addChart(L('Slab strip', '板帶'), secTitle.f, secTitle.v, [
    { name: L('Frame', '外框'), points: squareFrame(zero, zero, strip, h), style: { color: 'CBD5E1', width: 8000, marker: 'none' } },
    { name: L('Concrete', '混凝土'), points: rect(zero, zero, strip, h), style: { color: '0F172A', width: 19050, marker: 'none' } },
    { name: L('Bottom bars', '底筋'), points: alongX(nBars, yBar, xL, xR, 12), style: { color: 'DC2626', marker: 'circle', noLine: true } }
  ]);
}

function buildColumn(b, api, L) {
  const bw = api.J('b');
  const h = api.J('h');
  const zero = num(0);
  const dedge = api.J('d_edge');
  const inset = add(api.J('c'), div(api.J('Ø_link'), num(2)));
  const nX = api.J('n_X');
  const nY = api.L('n_X');
  const nSide = max2(sub(nY, num(2)), num(0));
  const secTitle = titleFormula([L('Column section  ', '柱截面  '), { ...bw, fmt: '0' }, ' × ', { ...h, fmt: '0' }, ' mm']);
  b.addChart(L('Column section', '柱截面'), secTitle.f, secTitle.v, [
    { name: L('Frame', '外框'), points: squareFrame(zero, zero, bw, h), style: { color: 'CBD5E1', width: 8000, marker: 'none' } },
    { name: L('Concrete', '混凝土'), points: rect(zero, zero, bw, h), style: { color: '0F172A', width: 19050, marker: 'none' } },
    { name: L('Links', '箍筋'), points: rect(inset, inset, sub(bw, inset), sub(h, inset)), style: { color: '1D4ED8', width: 12700, marker: 'none' } },
    { name: L('Top bars', '頂筋'), points: alongX(nX, sub(h, dedge), dedge, sub(bw, dedge), 12), style: { color: 'DC2626', marker: 'circle', noLine: true } },
    { name: L('Bottom bars', '底筋'), points: alongX(nX, dedge, dedge, sub(bw, dedge), 12), style: { color: 'DC2626', marker: 'circle', noLine: true } },
    { name: L('Left bars', '左側筋'), points: alongY(nSide, dedge, dedge, sub(h, dedge), 8), style: { color: 'B91C1C', marker: 'circle', noLine: true } },
    { name: L('Right bars', '右側筋'), points: alongY(nSide, sub(bw, dedge), dedge, sub(h, dedge), 8), style: { color: 'B91C1C', marker: 'circle', noLine: true } }
  ]);
  addNmChart(b, api, L, {
    title: L('N–M interaction', 'N–M 相關曲線'),
    xSym: api.J('M_eq'),
    ySym: api.J('N'),
    xLabel: 'M (kNm)',
    yLabel: 'N (kN)',
    range: api.nmRanges[0]
  });
}

function buildCircular(b, api, L) {
  const D = api.J('D');
  const R = div(D, num(2));
  const cx = num(0);
  const cy = num(0);
  const rs = api.J('r_s');
  const linkR = sub(sub(R, api.J('c')), div(api.J('Ø_link'), num(2)));
  const nBars = api.J('n');
  const slots = 30;
  const bars = [];
  for (let i = 1; i <= slots; i++) {
    const xf = `IF(${i}>(${nBars.f}),NA(),${rs.f}*COS(2*PI()*(${i}-1)/MAX(${nBars.f},1)))`;
    const yf = `IF(${i}>(${nBars.f}),NA(),${rs.f}*SIN(2*PI()*(${i}-1)/MAX(${nBars.f},1)))`;
    const na = i > nBars.v + 1e-9;
    const ang = (2 * Math.PI * (i - 1)) / Math.max(nBars.v, 1);
    bars.push({
      xf, yf,
      xv: na ? 0 : rs.v * Math.cos(ang),
      yv: na ? 0 : rs.v * Math.sin(ang),
      na
    });
  }
  const secTitle = titleFormula([L('Circular column  D=', '圓柱  D='), { ...D, fmt: '0' }, ' mm  n=', { ...nBars, fmt: '0' }]);
  b.addChart(L('Circular section', '圓形截面'), secTitle.f, secTitle.v, [
    { name: L('Frame', '外框'), points: squareFrame(neg(R), neg(R), R, R), style: { color: 'CBD5E1', width: 8000, marker: 'none' } },
    { name: L('Concrete', '混凝土'), points: circle(cx, cy, R), style: { color: '0F172A', width: 19050, marker: 'none', smooth: true } },
    { name: L('Links', '箍筋'), points: circle(cx, cy, linkR), style: { color: '1D4ED8', width: 12700, marker: 'none', smooth: true } },
    { name: L('Bars', '縱筋'), points: bars, style: { color: 'DC2626', marker: 'circle', noLine: true } }
  ]);
  addNmChart(b, api, L, {
    title: L('N–M interaction', 'N–M 相關曲線'),
    xSym: api.J('M_des'),
    ySym: api.J('N'),
    xLabel: 'M (kNm)',
    yLabel: 'N (kN)',
    range: api.nmRanges[0]
  });
}

function buildWall(b, api, L) {
  const hw = api.J('h_w');
  const Lw = api.J('L_w');
  const zero = num(0);
  const dv = api.J('d_v');
  const sv = api.L('Ø_v');
  const nDots = {
    f: `MIN(20,MAX(2,ROUND(${Lw.f}/MAX(50,${sv.f}),0)))`,
    v: Math.min(20, Math.max(2, Math.round(Lw.v / Math.max(50, sv.v))))
  };
  const secTitle = titleFormula([L('Wall elevation  Lw=', '牆立面  Lw='), { ...Lw, fmt: '0' }, '  hw=', { ...hw, fmt: '0' }, ' mm']);
  b.addChart(L('Wall elevation', '牆立面'), secTitle.f, secTitle.v, [
    { name: L('Frame', '外框'), points: squareFrame(zero, zero, Lw, hw), style: { color: 'CBD5E1', width: 8000, marker: 'none' } },
    { name: L('Wall', '牆身'), points: rect(zero, zero, Lw, hw), style: { color: '0F172A', width: 19050, marker: 'none' } },
    { name: L('Near face', '近面筋'), points: alongX(nDots, dv, dv, sub(Lw, dv), 20), style: { color: 'DC2626', marker: 'circle', noLine: true } },
    { name: L('Far face', '遠面筋'), points: alongX(nDots, sub(hw, dv), dv, sub(Lw, dv), 20), style: { color: 'DC2626', marker: 'circle', noLine: true } }
  ]);
  if (api.nmRanges[1]) {
    addNmChart(b, api, L, {
      title: L('In-plane N–M', '平面內 N–M'),
      xSym: api.J('M_in'),
      ySym: api.J('N'),
      xLabel: 'M (kNm)',
      yLabel: 'N (kN)',
      range: api.nmRanges[1]
    });
  }
  if (api.nmRanges[0]) {
    addNmChart(b, api, L, {
      title: L('Out-of-plane N–M', '平面外 N–M'),
      xSym: api.J('M_des,o'),
      ySym: api.L('N'),
      xLabel: 'M (kNm/m)',
      yLabel: 'n (kN/m)',
      range: api.nmRanges[0]
    });
  }
}

function buildPunching(b, api, L) {
  const cx = api.J('c_x');
  const cy = api.L('c_x');
  const d = api.J('d');
  const off = mul(d, num(1.5));
  const u0f = api.formula('u₀');
  let mode = 'interior';
  if (u0f.includes('PI()')) mode = 'circular';
  else if (u0f.includes('2*(')) mode = 'interior';
  else if (u0f.includes('2*')) mode = 'edge';
  else mode = 'corner';

  const series = [];
  let bounds;
  if (mode === 'circular') {
    const r0 = div(cx, num(2));
    const r1 = add(r0, off);
    const o = num(0);
    bounds = { x0: neg(r1), y0: neg(r1), x1: r1, y1: r1 };
    series.push(
      { name: L('u1 (1.5d)', 'u1 (1.5d)'), points: circle(o, o, r1), style: { color: '1D4ED8', width: 14000, marker: 'none', dash: true, smooth: true } },
      { name: L('Column u0', '柱邊 u0'), points: circle(o, o, r0), style: { color: 'DC2626', width: 19050, marker: 'none', smooth: true } }
    );
  } else if (mode === 'edge') {
    const x0 = neg(off);
    const x1 = add(cx, off);
    const y0 = num(0);
    const y1 = add(cy, off);
    bounds = { x0, y0, x1, y1 };
    series.push(
      { name: L('u1 (1.5d)', 'u1 (1.5d)'), points: rect(x0, y0, x1, y1), style: { color: '1D4ED8', width: 14000, marker: 'none', dash: true } },
      { name: L('Column u0', '柱邊 u0'), points: rect(num(0), num(0), cx, cy), style: { color: 'DC2626', width: 19050, marker: 'none' } }
    );
  } else if (mode === 'corner') {
    const x1 = add(cx, off);
    const y1 = add(cy, off);
    bounds = { x0: num(0), y0: num(0), x1, y1 };
    series.push(
      { name: L('u1 (1.5d)', 'u1 (1.5d)'), points: rect(num(0), num(0), x1, y1), style: { color: '1D4ED8', width: 14000, marker: 'none', dash: true } },
      { name: L('Column u0', '柱邊 u0'), points: rect(num(0), num(0), cx, cy), style: { color: 'DC2626', width: 19050, marker: 'none' } }
    );
  } else {
    const halfX = div(cx, num(2));
    const halfY = div(cy, num(2));
    bounds = { x0: neg(add(halfX, off)), y0: neg(add(halfY, off)), x1: add(halfX, off), y1: add(halfY, off) };
    series.push(
      { name: L('u1 (1.5d)', 'u1 (1.5d)'), points: rect(bounds.x0, bounds.y0, bounds.x1, bounds.y1), style: { color: '1D4ED8', width: 14000, marker: 'none', dash: true } },
      { name: L('Column u0', '柱邊 u0'), points: rect(neg(halfX), neg(halfY), halfX, halfY), style: { color: 'DC2626', width: 19050, marker: 'none' } }
    );
  }
  const t = titleFormula([L('Punching  cx=', '沖切  cx='), { ...cx, fmt: '0' }, '  d=', { ...d, fmt: '0' }, ' mm']);
  b.addChart(L('Punching perimeter', '沖切周界'), t.f, t.v, [
    { name: L('Frame', '外框'), points: squareFrame(bounds.x0, bounds.y0, bounds.x1, bounds.y1), style: { color: 'CBD5E1', width: 8000, marker: 'none' } },
    ...series
  ]);
}

function buildFooting(b, api, L) {
  const Lx = mul(api.J('L_x'), num(1000));
  const Ly = mul(api.L('L_x'), num(1000));
  const cx = api.J('c_x');
  const cy = api.L('c_x');
  const ex = api.J('e_xc');
  const ey = api.L('e_xc');
  const zero = num(0);
  const colCx = add(div(Lx, num(2)), ex);
  const colCy = add(div(Ly, num(2)), ey);
  const halfCx = div(cx, num(2));
  const halfCy = div(cy, num(2));
  const planTitle = titleFormula([
    L('Footing plan  ', '基礎平面  '),
    { ...api.J('L_x'), fmt: '0.00' }, ' × ', { ...api.L('L_x'), fmt: '0.00' }, ' m'
  ]);
  b.addChart(L('Footing plan', '基礎平面'), planTitle.f, planTitle.v, [
    { name: L('Frame', '外框'), points: squareFrame(zero, zero, Lx, Ly), style: { color: 'CBD5E1', width: 8000, marker: 'none' } },
    { name: L('Footing', '基礎'), points: rect(zero, zero, Lx, Ly), style: { color: '0F172A', width: 19050, marker: 'none' } },
    { name: L('Column', '柱'), points: rect(sub(colCx, halfCx), sub(colCy, halfCy), add(colCx, halfCx), add(colCy, halfCy)), style: { color: 'DC2626', width: 16000, marker: 'none' } }
  ]);

  const h = api.J('h');
  const colL = sub(colCx, halfCx);
  const colR = add(colCx, halfCx);
  const colTop = add(h, min2(cx, num(400)));
  const elev = [
    pt(zero, zero), pt(Lx, zero), pt(Lx, h), pt(colR, h), pt(colR, colTop),
    pt(colL, colTop), pt(colL, h), pt(zero, h), pt(zero, zero)
  ];
  const elevTitle = titleFormula([L('Footing elevation  h=', '基礎立面  h='), { ...h, fmt: '0' }, ' mm']);
  b.addChart(L('Footing elevation', '基礎立面'), elevTitle.f, elevTitle.v, [
    { name: L('Frame', '外框'), points: squareFrame(zero, zero, Lx, colTop), style: { color: 'CBD5E1', width: 8000, marker: 'none' } },
    { name: L('Section', '截面'), points: elev, style: { color: '0F172A', width: 19050, marker: 'none' } }
  ]);
}

function buildStair(b, api, L) {
  const hw = api.J('h_w');
  const R = api.J('R');
  const G = api.L('R');
  const n = api.J('n_T');
  const L1 = mul(api.J('L₁'), num(1000));
  const L2 = mul(api.L('L₁'), num(1000));
  const flight = mul(n, G);
  const rise = mul(n, R);
  const slots = 18;
  const pts = [pt(num(0), hw), pt(L1, hw)];
  for (let i = 0; i < slots; i++) {
    const y = add(hw, mul(min2(num(i + 1), n), R));
    const xRise = add(L1, mul(min2(num(i), n), G));
    const xGo = add(L1, mul(min2(num(i + 1), n), G));
    pts.push(pt(xRise, y));
    pts.push(pt(xGo, y));
  }
  const xFlightEnd = add(L1, flight);
  const yTop = add(hw, rise);
  const xEnd = add(xFlightEnd, L2);
  pts.push(pt(xEnd, yTop));
  pts.push(pt(xEnd, rise));
  pts.push(pt(xFlightEnd, rise));
  pts.push(pt(L1, num(0)));
  pts.push(pt(num(0), num(0)));
  pts.push(pt(num(0), hw));

  const cov = api.J('c');
  const bar = [
    pt(cov, cov),
    pt(L1, cov),
    pt(xFlightEnd, add(rise, cov)),
    pt(add(xFlightEnd, mul(L2, num(0.45))), add(rise, cov))
  ];
  const totalL = xEnd;
  const totalH = yTop;
  const t = titleFormula([
    L('Stair elevation  R=', '樓梯立面  R='), { ...R, fmt: '0' },
    '  G=', { ...G, fmt: '0' },
    '  n=', { ...n, fmt: '0' }
  ]);
  b.addChart(L('Stair elevation', '樓梯立面'), t.f, t.v, [
    { name: L('Frame', '外框'), points: squareFrame(num(0), num(0), totalL, totalH), style: { color: 'CBD5E1', width: 8000, marker: 'none' } },
    { name: L('Waist', '腰板'), points: pts, style: { color: '0F172A', width: 19050, marker: 'none' } },
    { name: L('Main bar', '主筋'), points: bar, style: { color: 'DC2626', width: 14000, marker: 'none' } }
  ]);
}

function buildTank(b, api, L) {
  const Li = mul(api.J('L_x'), num(1000));
  const Wi = mul(api.L('L_x'), num(1000));
  const H = mul(api.J('H'), num(1000));
  const Hw = mul(min2(api.J('H'), api.L('H')), num(1000));
  const tw = api.J('t_w');
  const tb = api.L('t_w');
  const x0 = neg(tw);
  const y0 = neg(tb);
  const x1 = add(Li, tw);
  const y1 = H;
  const water = rect(num(0), num(0), Li, Hw);
  const outer = [
    pt(x0, y0), pt(x1, y0), pt(x1, y1), pt(num(0), y1),
    pt(num(0), num(0)), pt(Li, num(0)), pt(Li, y1), pt(x0, y1), pt(x0, y0)
  ];
  const secTitle = titleFormula([
    L('Tank section  H=', '水缸截面  H='), { ...api.J('H'), fmt: '0.00' },
    ' m  Hw=', { ...api.L('H'), fmt: '0.00' }, ' m'
  ]);
  b.addChart(L('Tank section', '水缸截面'), secTitle.f, secTitle.v, [
    { name: L('Frame', '外框'), points: squareFrame(x0, y0, x1, y1), style: { color: 'CBD5E1', width: 8000, marker: 'none' } },
    { name: L('Water', '水位'), points: water, style: { color: '38BDF8', width: 14000, marker: 'none' } },
    { name: L('Walls & base', '池壁與底板'), points: outer, style: { color: '0F172A', width: 19050, marker: 'none' } }
  ]);
  const planTitle = titleFormula([
    L('Tank plan  ', '水缸平面  '),
    { ...api.J('L_x'), fmt: '0.00' }, ' × ', { ...api.L('L_x'), fmt: '0.00' }, ' m'
  ]);
  const planOuter = rect(x0, neg(tw), add(Li, tw), add(Wi, tw));
  const planInner = rect(num(0), num(0), Li, Wi);
  b.addChart(L('Tank plan', '水缸平面'), planTitle.f, planTitle.v, [
    { name: L('Frame', '外框'), points: squareFrame(x0, neg(tw), add(Li, tw), add(Wi, tw)), style: { color: 'CBD5E1', width: 8000, marker: 'none' } },
    { name: L('Walls', '池壁'), points: planOuter, style: { color: '0F172A', width: 19050, marker: 'none' } },
    { name: L('Inside', '內淨空'), points: planInner, style: { color: '38BDF8', width: 12000, marker: 'none', dash: true } }
  ]);
}

function addNmChart(b, api, L, cfg) {
  const { range } = cfg;
  if (!range) return;
  const pts = [];
  for (let r = range.firstDataRow; r <= range.lastDataRow; r++) {
    pts.push({
      xf: `${api.shNm}!C${r}`,
      yf: `${api.shNm}!B${r}`,
      xv: 0,
      yv: 0,
      na: false
    });
  }
  const design = [pt(cfg.xSym, cfg.ySym)];
  const t = titleFormula([
    cfg.title + '  ',
    L('M=', 'M='), { ...cfg.xSym, fmt: '0.0' },
    '  N=', { ...cfg.ySym, fmt: '0.0' }
  ]);
  b.addChart(cfg.title, t.f, t.v, [
    { name: L('Envelope', '相關曲線'), points: pts, style: { color: '1D4ED8', width: 14000, marker: 'none' } },
    { name: L('Design', '設計點'), points: design, style: { color: 'DC2626', marker: 'diamond', noLine: true } }
  ], { x: cfg.xLabel, y: cfg.yLabel, legend: true, equalScale: false });
}

export function buildModuleDiagram(moduleName, opts) {
  const api = createSymbolApi(opts.sb, opts.shEng);
  api.shNm = opts.shNm;
  api.nmRanges = opts.nmRanges || [];
  const b = new DiagramBuilder(opts.sheetName, opts.S);
  const L = (en, zh) => (opts.lang === 'zh' ? zh : en);
  if (moduleName === 'beam') buildBeam(b, api, L);
  else if (moduleName === 'slab') buildSlab(b, api, L);
  else if (moduleName === 'column') buildColumn(b, api, L);
  else if (moduleName === 'circol') buildCircular(b, api, L);
  else if (moduleName === 'wall') buildWall(b, api, L);
  else if (moduleName === 'punching') buildPunching(b, api, L);
  else if (moduleName === 'footing') buildFooting(b, api, L);
  else if (moduleName === 'stair') buildStair(b, api, L);
  else if (moduleName === 'tank') buildTank(b, api, L);
  else throw new Error(`No live diagram for module ${moduleName}`);
  return { rows: b.toRows(), charts: b.charts };
}

function numCacheXml(points, axis) {
  const bits = [];
  points.forEach((p, i) => {
    if (p.na) return;
    const v = axis === 'x' ? p.xv : p.yv;
    if (!Number.isFinite(v)) return;
    bits.push(`<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`);
  });
  return `<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${points.length}"/>${bits.join('')}</c:numCache>`;
}

function seriesXml(ser, idx) {
  const color = ser.color || '0F172A';
  const marker = ser.marker || 'none';
  const width = ser.width || 12700;
  const ln = ser.noLine
    ? '<a:ln><a:noFill/></a:ln>'
    : `<a:ln w="${width}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill>${ser.dash ? '<a:prstDash val="dash"/>' : ''}</a:ln>`;
  const markerXml = marker === 'none'
    ? '<c:marker><c:symbol val="none"/></c:marker>'
    : `<c:marker><c:symbol val="${marker}"/><c:size val="${marker === 'diamond' ? 10 : 7}"/><c:spPr><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:ln w="6350"><a:solidFill><a:srgbClr val="0F172A"/></a:solidFill></a:ln></c:spPr></c:marker>`;
  return `<c:ser>
      <c:idx val="${idx}"/>
      <c:order val="${idx}"/>
      <c:tx><c:v>${xmlEsc(ser.name)}</c:v></c:tx>
      ${markerXml}
      <c:spPr>${ln}</c:spPr>
      <c:xVal><c:numRef><c:f>${xmlEsc(ser.xRef)}</c:f>${numCacheXml(ser.points, 'x')}</c:numRef></c:xVal>
      <c:yVal><c:numRef><c:f>${xmlEsc(ser.yRef)}</c:f>${numCacheXml(ser.points, 'y')}</c:numRef></c:yVal>
      <c:smooth val="${ser.smooth ? 1 : 0}"/>
    </c:ser>`;
}

function axisTitleXml(text) {
  return `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"/></a:pPr><a:r><a:rPr lang="en-US" sz="900" b="0"/><a:t>${xmlEsc(text)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`;
}

export function buildChartXml(chart, axBase) {
  const xId = axBase;
  const yId = axBase + 1;
  const series = chart.series.map((s, i) => seriesXml(s, i)).join('');
  const legend = chart.legend === false ? '' : '<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>';

  let xScaling = '<c:scaling><c:orientation val="minMax"/></c:scaling>';
  let yScaling = '<c:scaling><c:orientation val="minMax"/></c:scaling>';
  let layoutXml = '<c:layout/>';

  if (chart.equalScale) {
    // Compute exact bounding box from the 1:1 Frame series (or all points) so X and Y share identical mm-per-pt scale
    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    const frameSer = chart.series.find((s) => s.name === 'Frame' || s.name === '外框') || null;
    const scanSeries = frameSer ? [frameSer] : chart.series;
    for (const s of scanSeries) {
      for (const p of s.points) {
        if (p.na) continue;
        if (Number.isFinite(p.xv)) { if (p.xv < xMin) xMin = p.xv; if (p.xv > xMax) xMax = p.xv; }
        if (Number.isFinite(p.yv)) { if (p.yv < yMin) yMin = p.yv; if (p.yv > yMax) yMax = p.yv; }
      }
    }
    if (Number.isFinite(xMin) && Number.isFinite(xMax) && Number.isFinite(yMin) && Number.isFinite(yMax) && xMax > xMin && yMax > yMin) {
      const rawSpan = Math.max(xMax - xMin, yMax - yMin);
      const niceStep = rawSpan <= 600 ? 100 : rawSpan <= 1500 ? 200 : rawSpan <= 3500 ? 500 : 1000;
      const span = Math.ceil(rawSpan / niceStep) * niceStep;
      const xMid = Math.round((xMin + xMax) / 2 / (niceStep / 2)) * (niceStep / 2);
      const yMid = Math.round((yMin + yMax) / 2 / (niceStep / 2)) * (niceStep / 2);
      const axXMin = xMid - span / 2;
      const axXMax = xMid + span / 2;
      const axYMin = yMid - span / 2;
      const axYMax = yMid + span / 2;
      xScaling = `<c:scaling><c:orientation val="minMax"/><c:max val="${axXMax.toFixed(0)}"/><c:min val="${axXMin.toFixed(0)}"/></c:scaling>`;
      yScaling = `<c:scaling><c:orientation val="minMax"/><c:max val="${axYMax.toFixed(0)}"/><c:min val="${axYMin.toFixed(0)}"/></c:scaling>`;
    }

    // Lock the inner <c:plotArea> to a TRUE 1:1 visual square inside the chart box!
    const a = chart.anchor || {};
    const chartW = Math.max(120, Number(a.widthPt) || 280);
    const chartH = Math.max(120, Number(a.heightPt) || 240);
    const plotSide = Math.min(chartW * 0.72, chartH * 0.70);
    const wFrac = Math.min(0.88, Math.max(0.18, plotSide / chartW));
    const hFrac = Math.min(0.76, Math.max(0.25, plotSide / chartH));
    // Shift slightly right of true center to leave room for Y-axis tick labels + Y-axis title on the left
    const xFrac = Math.max(0.12, Math.min(1 - wFrac - 0.03, (1 - wFrac) / 2 + 0.02));
    const yFrac = 0.04;
    layoutXml = `<c:layout><c:manualLayout><c:layoutTarget val="inner"/><c:xMode val="edge"/><c:yMode val="edge"/><c:x val="${xFrac.toFixed(4)}"/><c:y val="${yFrac.toFixed(4)}"/><c:w val="${wFrac.toFixed(4)}"/><c:h val="${hFrac.toFixed(4)}"/></c:manualLayout></c:layout>`;
  }

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
    <c:chart>
    <c:autoTitleDeleted val="1"/>
    <c:plotArea>
      ${layoutXml}
      <c:scatterChart>
        <c:scatterStyle val="lineMarker"/>
        <c:varyColors val="0"/>
        ${series}
        <c:axId val="${xId}"/>
        <c:axId val="${yId}"/>
      </c:scatterChart>
      <c:valAx>
        <c:axId val="${xId}"/>
        ${xScaling}
        <c:delete val="0"/>
        <c:axPos val="b"/>
        ${axisTitleXml(chart.xTitle || 'X')}
        <c:majorTickMark val="out"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:crossAx val="${yId}"/>
        <c:crosses val="min"/>
        <c:crossBetween val="midCat"/>
        <c:numFmt formatCode="0" sourceLinked="0"/>
      </c:valAx>
      <c:valAx>
        <c:axId val="${yId}"/>
        ${yScaling}
        <c:delete val="0"/>
        <c:axPos val="l"/>
        ${axisTitleXml(chart.yTitle || 'Y')}
        <c:majorTickMark val="out"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:crossAx val="${xId}"/>
        <c:crosses val="min"/>
        <c:crossBetween val="midCat"/>
        <c:numFmt formatCode="0" sourceLinked="0"/>
      </c:valAx>
    </c:plotArea>
    ${legend}
    <c:plotVisOnly val="1"/>
    <c:dispBlanksAs val="gap"/>
  </c:chart>
</c:chartSpace>`;
}

export function buildChartDrawing(charts) {
  const anchorXml = charts.map((ch, idx) => {
    const a = ch.anchor;
    return `
  <xdr:twoCellAnchor>
    <xdr:from><xdr:col>${a.col0}</xdr:col><xdr:colOff>80000</xdr:colOff><xdr:row>${a.row0}</xdr:row><xdr:rowOff>60000</xdr:rowOff></xdr:from>
    <xdr:to><xdr:col>${a.col1}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${a.row1}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
    <xdr:graphicFrame macro="">
      <xdr:nvGraphicFramePr>
        <xdr:cNvPr id="${idx + 2}" name="${xmlEsc(ch.name || `Chart ${idx + 1}`)}"/>
        <xdr:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></xdr:cNvGraphicFramePr>
      </xdr:nvGraphicFramePr>
      <xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>
      <a:graphic>
        <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">
          <c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId${idx + 1}"/>
        </a:graphicData>
      </a:graphic>
    </xdr:graphicFrame>
    <xdr:clientData/>
  </xdr:twoCellAnchor>`;
  }).join('');

  const drawingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${anchorXml}
</xdr:wsDr>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${charts.map((_, idx) => `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${idx + 1}.xml"/>`).join('\n  ')}
</Relationships>`;

  const sheetRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>
</Relationships>`;

  return { drawingXml, relsXml, sheetRelsXml };
}
