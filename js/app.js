// HK CoP Concrete 2013 — RC Beam, Slab, Column & Wall Interactive Application Controller

import { I18N } from './i18n.js';
import { BAR_DIAS, CONCRETE_GRADES } from './rebar.js';
import { checkBeamCoP2013 } from './beamEngine.js';
import { checkSlabCoP2013, TABLE_6_6_CASES } from './slabEngine.js';
import { checkColumnCoP2013 } from './columnEngine.js';
import { checkCircularColumnCoP2013 } from './circularColumnEngine.js';
import { checkWallCoP2013 } from './wallEngine.js';
import { checkPunchingCoP2013 } from './punchingEngine.js';
import { checkFootingCoP2013 } from './footingEngine.js';
import { checkStairCoP2013 } from './stairEngine.js';
import { checkWaterTankCoP2013 } from './waterTankEngine.js';
import {
  renderBeamSVG,
  renderSlabSVG,
  renderColumnSVG,
  renderCircularColumnSVG,
  renderWallSVG,
  renderNMChartSVG,
  renderPunchingSVG,
  renderFootingSVG,
  renderStairSVG,
  renderWaterTankSVG
} from './rcSvg.js';
import { exportConcreteCalcToExcel } from './exportExcel.js';
import { exportActiveCalcToPdf, extractSpecFromDom } from './exportPdf.js';

const PRESETS = {
  beam: [
    {
      labelEn: 'Typical Floor Beam', labelZh: '標準樓面主梁',
      data: { ref: 'B1 — Typical Floor Beam', beamType: 'rect', fcu: 40, fy: 500, fyv: 500, cover: 35, bw: 350, bf: 1200, hf: 150, h: 650, span_m: 7.0, support: 'continuous', M_kNm: 320, V_kN: 240, T_kNm: 0, nBot: 4, diaBot: 25, nTop: 2, diaTop: 16, linkLegs: 2, linkDia: 10, linkSpacing: 175 }
    },
    {
      labelEn: 'Heavy Transfer Beam (Doubly)', labelZh: '重型轉換梁 (雙筋)',
      data: { ref: 'TB1 — Transfer Beam', beamType: 'rect', fcu: 50, fy: 500, fyv: 500, cover: 40, bw: 500, bf: 1500, hf: 200, h: 1000, span_m: 9.0, support: 'simple', M_kNm: 2650, V_kN: 1250, T_kNm: 0, nBot: 8, diaBot: 32, nTop: 4, diaTop: 32, linkLegs: 4, linkDia: 12, linkSpacing: 125 }
    },
    {
      labelEn: 'Flanged T-Beam', labelZh: 'T 形翼緣梁',
      data: { ref: 'FB1 — Flanged T-Beam', beamType: 'flanged', fcu: 40, fy: 500, fyv: 500, cover: 35, bw: 300, bf: 1500, hf: 160, h: 600, span_m: 8.0, support: 'simple', M_kNm: 410, V_kN: 260, T_kNm: 0, nBot: 4, diaBot: 25, nTop: 2, diaTop: 16, linkLegs: 2, linkDia: 10, linkSpacing: 150 }
    },
    {
      labelEn: 'Edge Beam with Torsion (Cl. 6.3)', labelZh: '抗扭邊梁 (Cl. 6.3)',
      data: { ref: 'EB1 — Canopy Edge Beam', beamType: 'rect', fcu: 40, fy: 500, fyv: 500, cover: 35, bw: 400, bf: 1200, hf: 150, h: 700, span_m: 6.5, support: 'continuous', M_kNm: 280, V_kN: 220, T_kNm: 55, nBot: 4, diaBot: 25, nTop: 3, diaTop: 20, linkLegs: 2, linkDia: 12, linkSpacing: 125 }
    }
  ],
  slab: [
    {
      labelEn: 'Two-Way Interior Panel', labelZh: '雙向內部樓板',
      data: { ref: 'S1 — Typical Interior Slab', slabType: 'two_way', edgeCase: 'case1', oneWaySupport: 'continuous', fcu: 35, fy: 500, cover: 25, h: 175, lx_m: 5.2, ly_m: 6.4, gk_kPa: 5.8, qk_kPa: 3.0, diaX: 12, spacingX: 150, diaY: 10, spacingY: 200 }
    },
    {
      labelEn: 'Two-Way Corner Panel', labelZh: '雙向角板 (Case 4)',
      data: { ref: 'S2 — Corner Slab Panel', slabType: 'two_way', edgeCase: 'case4', oneWaySupport: 'continuous', fcu: 40, fy: 500, cover: 25, h: 200, lx_m: 5.5, ly_m: 6.2, gk_kPa: 6.5, qk_kPa: 4.0, diaX: 12, spacingX: 125, diaY: 12, spacingY: 175 }
    },
    {
      labelEn: 'Cantilever Balcony Slab', labelZh: '懸臂露台樓板',
      data: { ref: 'CS1 — Cantilever Balcony', slabType: 'one_way', edgeCase: 'case1', oneWaySupport: 'cantilever', fcu: 40, fy: 500, cover: 30, h: 200, lx_m: 1.8, ly_m: 5.0, gk_kPa: 6.4, qk_kPa: 4.0, diaX: 12, spacingX: 150, diaY: 10, spacingY: 200 }
    }
  ],
  column: [
    {
      labelEn: 'Typical Braced Column', labelZh: '標準有支撐柱',
      data: { ref: 'C1 — Typical Building Column', fcu: 45, fy: 500, fyv: 500, cover: 40, b: 500, h: 600, l0_m: 4.2, bracing: 'braced', betaX: 0.85, betaY: 0.85, N_kN: 3400, Mx_kNm: 210, My_kNm: 110, Vx_kN: 120, nX: 4, nY: 4, barDia: 25, linkDia: 10, linkSpacing: 200 }
    },
    {
      labelEn: 'High-Rise C60 Mega Column', labelZh: '高層 C60 重型柱',
      data: { ref: 'C2 — Lower Tower Column', fcu: 60, fy: 500, fyv: 500, cover: 40, b: 700, h: 800, l0_m: 4.8, bracing: 'braced', betaX: 0.80, betaY: 0.80, N_kN: 9800, Mx_kNm: 580, My_kNm: 320, Vx_kN: 260, nX: 5, nY: 5, barDia: 32, linkDia: 12, linkSpacing: 200 }
    },
    {
      labelEn: 'Slender Unbraced Column', labelZh: '無支撐細長柱',
      data: { ref: 'C3 — Atrium Slender Column', fcu: 45, fy: 500, fyv: 500, cover: 40, b: 450, h: 450, l0_m: 6.0, bracing: 'unbraced', betaX: 1.2, betaY: 1.2, N_kN: 1450, Mx_kNm: 120, My_kNm: 60, Vx_kN: 75, nX: 4, nY: 4, barDia: 25, linkDia: 10, linkSpacing: 175 }
    }
  ],
  circol: [
    {
      labelEn: 'Typical Circular Column', labelZh: '標準圓形柱 (Ø600)',
      data: { ref: 'CC1 — Typical Circular Column', fcu: 45, fy: 500, fyv: 500, cover: 40, D: 600, l0_m: 4.2, bracing: 'braced', betaX: 0.85, betaY: 0.85, N_kN: 3200, Mx_kNm: 160, My_kNm: 90, Vx_kN: 120, Vy_kN: 0, nBars: 10, barDia: 25, linkType: 'links', linkDia: 10, linkSpacing: 200 }
    },
    {
      labelEn: 'High-Rise C60 Circular Pier', labelZh: '高層 C60 重型圓柱 (Ø900)',
      data: { ref: 'CC2 — High-Rise Circular Pier', fcu: 60, fy: 500, fyv: 500, cover: 40, D: 900, l0_m: 5.0, bracing: 'braced', betaX: 0.80, betaY: 0.80, N_kN: 11500, Mx_kNm: 650, My_kNm: 380, Vx_kN: 300, Vy_kN: 120, nBars: 16, barDia: 32, linkType: 'helix', linkDia: 12, linkSpacing: 150 }
    },
    {
      labelEn: 'Slender Unbraced Circular', labelZh: '無支撐細長圓柱 (Ø500)',
      data: { ref: 'CC3 — Atrium Slender Circular Col', fcu: 45, fy: 500, fyv: 500, cover: 40, D: 500, l0_m: 6.2, bracing: 'unbraced', betaX: 1.2, betaY: 1.2, N_kN: 1200, Mx_kNm: 95, My_kNm: 55, Vx_kN: 65, Vy_kN: 25, nBars: 10, barDia: 25, linkType: 'helix', linkDia: 10, linkSpacing: 175 }
    }
  ],
  wall: [
    {
      labelEn: 'Core Shear Wall (C45)', labelZh: '核心筒剪力牆 (C45)',
      data: { ref: 'SW1 — Core Shear Wall', fcu: 45, fy: 500, cover: 35, hw: 300, Lw: 3600, l0_m: 3.8, bracing: 'braced', beta: 0.75, N_kN: 5200, Min_kNm: 4800, Mout_kNm_m: 25, V_kN: 1450, vertDia: 16, vertSpacing: 150, horizDia: 12, horizSpacing: 175 }
    },
    {
      labelEn: 'High-Rise Tower Wall (C60)', labelZh: '高層住宅承重牆 (C60)',
      data: { ref: 'SW2 — Tower Structural Wall', fcu: 60, fy: 500, cover: 35, hw: 400, Lw: 5000, l0_m: 3.5, bracing: 'braced', beta: 0.75, N_kN: 14500, Min_kNm: 16500, Mout_kNm_m: 45, V_kN: 3200, vertDia: 20, vertSpacing: 150, horizDia: 16, horizSpacing: 175 }
    },
    {
      labelEn: 'Slender Basement Wall', labelZh: '細長地庫剪力牆',
      data: { ref: 'BW1 — Deep Basement Wall', fcu: 40, fy: 500, cover: 40, hw: 250, Lw: 4000, l0_m: 5.2, bracing: 'braced', beta: 0.85, N_kN: 2400, Min_kNm: 1200, Mout_kNm_m: 38, V_kN: 650, vertDia: 16, vertSpacing: 150, horizDia: 12, horizSpacing: 200 }
    }
  ],
  punching: [
    {
      labelEn: 'Interior Flat Slab Column', labelZh: '無梁樓板中柱沖切',
      data: { ref: 'PS1 — Interior Column Head', fcu: 40, fyv: 500, cover: 25, h: 275, colLocation: 'interior', colShape: 'rect', cx: 500, cy: 500, V_kN: 820, Mt_kNm: 0, diaX: 16, spacingX: 150, diaY: 16, spacingY: 150, linkDia: 10, linksPerPerim: 16 }
    },
    {
      labelEn: 'Heavy Interior (Links Req.)', labelZh: '重載中柱 (需抗沖切箍筋)',
      data: { ref: 'PS2 — Heavy Podium Slab', fcu: 45, fyv: 500, cover: 30, h: 300, colLocation: 'interior', colShape: 'rect', cx: 600, cy: 600, V_kN: 1550, Mt_kNm: 85, diaX: 20, spacingX: 150, diaY: 20, spacingY: 150, linkDia: 12, linksPerPerim: 20 }
    },
    {
      labelEn: 'Edge Column Flat Slab', labelZh: '無梁樓板邊柱沖切',
      data: { ref: 'PS3 — Edge Column Head', fcu: 40, fyv: 500, cover: 25, h: 275, colLocation: 'edge', colShape: 'rect', cx: 450, cy: 450, V_kN: 480, Mt_kNm: 65, diaX: 16, spacingX: 150, diaY: 16, spacingY: 150, linkDia: 10, linksPerPerim: 12 }
    }
  ],
  footing: [
    {
      labelEn: 'Typical Square Pad Footing', labelZh: '標準方形獨立柱基',
      data: { ref: 'F1 — Typical Pad Footing', fcu: 40, fy: 500, cover: 50, Lx_m: 3.2, Ly_m: 3.2, h: 750, soilDepth_m: 0.5, cx: 500, cy: 500, eccentric: false, ex_col_mm: 0, ey_col_mm: 0, qAllow_kPa: 250, Nsls_kN: 1650, Mxsls_kNm: 120, Mysls_kNm: 60, Nuls_kN: 2400, Mxuls_kNm: 175, Myuls_kNm: 90, diaX: 20, spacingX: 150, diaY: 20, spacingY: 150 }
    },
    {
      labelEn: 'Eccentric / Off-Center Col', labelZh: '偏心柱獨立基礎',
      data: { ref: 'F2 — Eccentric Column Footing', fcu: 40, fy: 500, cover: 50, Lx_m: 3.8, Ly_m: 3.0, h: 850, soilDepth_m: 0.5, cx: 500, cy: 500, eccentric: true, ex_col_mm: 350, ey_col_mm: 0, qAllow_kPa: 280, Nsls_kN: 1500, Mxsls_kNm: -180, Mysls_kNm: 40, Nuls_kN: 2200, Mxuls_kNm: -260, Myuls_kNm: 60, diaX: 20, spacingX: 125, diaY: 20, spacingY: 150 }
    },
    {
      labelEn: 'Heavy Bearing Rock Footing', labelZh: '高承載力岩層柱基',
      data: { ref: 'F3 — Rock-Bearing Pad', fcu: 45, fy: 500, cover: 50, Lx_m: 2.8, Ly_m: 2.8, h: 900, soilDepth_m: 0.6, cx: 600, cy: 600, eccentric: false, ex_col_mm: 0, ey_col_mm: 0, qAllow_kPa: 600, Nsls_kN: 3400, Mxsls_kNm: 180, Mysls_kNm: 90, Nuls_kN: 4950, Mxuls_kNm: 260, Myuls_kNm: 130, diaX: 25, spacingX: 150, diaY: 25, spacingY: 150 }
    },
    {
      labelEn: 'Moment Balanced Offset Pad', labelZh: '偏心平衡彎矩柱基',
      data: { ref: 'F4 — Moment-Balanced Pad', fcu: 40, fy: 500, cover: 50, Lx_m: 4.0, Ly_m: 2.8, h: 800, soilDepth_m: 0.5, cx: 500, cy: 450, eccentric: true, ex_col_mm: -220, ey_col_mm: 0, qAllow_kPa: 220, Nsls_kN: 1450, Mxsls_kNm: 320, Mysls_kNm: 40, Nuls_kN: 2100, Mxuls_kNm: 465, Myuls_kNm: 60, diaX: 20, spacingX: 125, diaY: 16, spacingY: 150 }
    }
  ],
  stair: [
    {
      labelEn: 'HK Escape Stair (4 kPa)', labelZh: '香港走火樓梯 (4 kPa)',
      data: { ref: 'ST1 — Main Escape Staircase', fcu: 35, fy: 500, cover: 25, support: 'simple', hw: 225, riser: 165, going: 250, nTreads: 10, Lland1_m: 0.8, Lland2_m: 0.8, finishes_kPa: 1.5, qk_kPa: 4.0, diaMain: 16, spacingMain: 150, diaTop: 12, spacingTop: 150, diaDist: 10, spacingDist: 200 }
    },
    {
      labelEn: 'Domestic Residential Stair', labelZh: '住宅標準樓梯 (3 kPa)',
      data: { ref: 'ST2 — Residential Flight', fcu: 35, fy: 500, cover: 25, support: 'continuous', hw: 175, riser: 170, going: 250, nTreads: 9, Lland1_m: 0.9, Lland2_m: 0.9, finishes_kPa: 1.2, qk_kPa: 3.0, diaMain: 12, spacingMain: 125, diaTop: 12, spacingTop: 125, diaDist: 10, spacingDist: 200 }
    },
    {
      labelEn: 'Long-Span Atrium Stair', labelZh: '大跨度大堂樓梯',
      data: { ref: 'ST3 — Feature Atrium Stair', fcu: 40, fy: 500, cover: 25, support: 'simple', hw: 275, riser: 155, going: 280, nTreads: 12, Lland1_m: 1.0, Lland2_m: 1.0, finishes_kPa: 2.0, qk_kPa: 5.0, diaMain: 20, spacingMain: 125, diaTop: 16, spacingTop: 175, diaDist: 12, spacingDist: 175 }
    }
  ],
  tank: [
    {
      labelEn: 'Roof Potable / F.S. Tank', labelZh: '天台食水／消防缸 (有蓋)',
      data: { ref: 'WT1 — Roof F.S. & Potable Tank', fcu: 40, fy: 500, cover: 45, topCond: 'propped', wMax_mm: 0.20, Lx_m: 6.0, Ly_m: 4.0, H_m: 3.0, Hw_m: 2.8, gammaW: 10.0, tw: 300, tb: 350, vertDia: 16, vertSpacing: 150, horizDia: 12, horizSpacing: 150, baseDia: 16, baseSpacing: 150 }
    },
    {
      labelEn: 'Open-Top Pump Sump / Tank', labelZh: '開頂集水缸／水池',
      data: { ref: 'WT2 — Open-Top Water Tank', fcu: 40, fy: 500, cover: 45, topCond: 'open', wMax_mm: 0.20, Lx_m: 5.0, Ly_m: 3.5, H_m: 2.6, Hw_m: 2.4, gammaW: 10.0, tw: 300, tb: 350, vertDia: 16, vertSpacing: 125, horizDia: 16, horizSpacing: 150, baseDia: 16, baseSpacing: 125 }
    },
    {
      labelEn: 'Deep Sprinkler Tank (0.1mm)', labelZh: '深層花灑水缸 (0.1mm 裂縫)',
      data: { ref: 'WT3 — Deep Sprinkler Tank', fcu: 45, fy: 500, cover: 50, topCond: 'propped', wMax_mm: 0.10, Lx_m: 8.0, Ly_m: 5.0, H_m: 4.2, Hw_m: 4.0, gammaW: 10.0, tw: 400, tb: 450, vertDia: 20, vertSpacing: 125, horizDia: 16, horizSpacing: 125, baseDia: 20, baseSpacing: 125 }
    }
  ]
};

const state = {
  lang: 'en',
  activeModule: 'beam',
  beam: { ...PRESETS.beam[0].data },
  slab: { ...PRESETS.slab[0].data },
  column: { ...PRESETS.column[0].data },
  circol: { ...PRESETS.circol[0].data },
  wall: { ...PRESETS.wall[0].data },
  punching: { ...PRESETS.punching[0].data },
  footing: { ...PRESETS.footing[0].data },
  stair: { ...PRESETS.stair[0].data },
  tank: { ...PRESETS.tank[0].data }
};

const $ = id => document.getElementById(id);
const t = key => I18N[state.lang][key] || key;

function urClass(ur) {
  if (ur > 1.0) return 'fail';
  if (ur > 0.85) return 'warn';
  return 'pass';
}

function badgeHtml(pass, warnOnly = false) {
  if (!pass) return `<span class="badge badge-fail">${t('fail')}</span>`;
  if (warnOnly) return `<span class="badge badge-warn">${t('warn')}</span>`;
  return `<span class="badge badge-pass">${t('pass')}</span>`;
}

function urBarHtml(ur) {
  const pct = Math.min(100, Math.max(0, ur * 100));
  const cls = urClass(ur);
  return `
    <div class="ur-row">
      <div class="ur-track"><div class="ur-fill ${cls}" style="width:${pct.toFixed(1)}%"></div></div>
      <div class="ur-num" style="color:var(--${cls})">${ur > 9.9 ? '>9.9' : ur.toFixed(3)}</div>
    </div>
  `;
}

function selectOptions(arr, selected, prefix = '', suffix = '') {
  return arr.map(v => `<option value="${v}" ${Number(v) === Number(selected) ? 'selected' : ''}>${prefix}${v}${suffix}</option>`).join('');
}

const STORAGE_KEY = 'cop-concrete-2013-state-v1';

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function saveAppState() {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      lang: state.lang,
      activeModule: state.activeModule,
      beam: state.beam,
      slab: state.slab,
      column: state.column,
      circol: state.circol,
      wall: state.wall,
      punching: state.punching,
      footing: state.footing,
      stair: state.stair,
      tank: state.tank
    }));
  } catch (_) {}
}

function loadAppState() {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return;
    if (saved.lang === 'en' || saved.lang === 'zh') state.lang = saved.lang;
    const mods = ['beam', 'slab', 'column', 'circol', 'wall', 'punching', 'footing', 'stair', 'tank'];
    if (mods.includes(saved.activeModule)) state.activeModule = saved.activeModule;
    for (const m of mods) {
      if (saved[m] && typeof saved[m] === 'object') {
        state[m] = { ...PRESETS[m][0].data, ...saved[m] };
      }
    }
  } catch (_) {}
}

// ==================== INITIALIZATION ====================
function init() {
  loadAppState();
  document.querySelectorAll('.nav-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.module === state.activeModule);
    tab.addEventListener('click', () => {
      state.activeModule = tab.dataset.module;
      document.querySelectorAll('.nav-tab').forEach(x => x.classList.toggle('active', x === tab));
      saveAppState();
      renderSidebar();
      recalculateAndRender();
    });
  });

  $('btnLang').addEventListener('click', () => {
    state.lang = state.lang === 'en' ? 'zh' : 'en';
    saveAppState();
    applyHeaderI18n();
    renderSidebar();
    recalculateAndRender();
  });

  $('btnExportExcel').addEventListener('click', async () => {
    const mod = state.activeModule;
    const d = state[mod];
    if (validateModuleInputs(mod, d).length > 0) return;
    let res;
    if (mod === 'beam') res = checkBeamCoP2013(d);
    else if (mod === 'slab') res = checkSlabCoP2013(d);
    else if (mod === 'column') res = checkColumnCoP2013(d);
    else if (mod === 'circol') res = checkCircularColumnCoP2013(d);
    else if (mod === 'wall') res = checkWallCoP2013(d);
    else if (mod === 'punching') res = checkPunchingCoP2013(d);
    else if (mod === 'footing') res = checkFootingCoP2013(d);
    else if (mod === 'stair') res = checkStairCoP2013(d);
    else res = checkWaterTankCoP2013(d);
    const isZh = state.lang === 'zh';
    const modNames = isZh
      ? { beam: '鋼筋混凝土梁', slab: '鋼筋混凝土樓板', column: '鋼筋混凝土矩形柱', circol: '鋼筋混凝土圓形柱', wall: '剪力牆', punching: '無梁板沖切', footing: '獨立基礎', stair: '樓梯', tank: '鋼筋混凝土水缸' }
      : { beam: 'RC Beam', slab: 'RC Slab', column: 'RC Column', circol: 'RC Circular Column', wall: 'RC Wall', punching: 'Punching Shear', footing: 'Pad Footing', stair: 'Staircase', tank: 'RC Water Tank' };
    let formalSpec = null;
    try {
      formalSpec = await extractSpecFromDom({
        lang: state.lang,
        filePrefix: 'CoP_Concrete_2013',
        moduleKey: mod,
        moduleLabel: modNames[mod] || mod,
        projectRef: d.ref || 'RC-Member',
        imageFormat: 'png'
      });
    } catch (_) {
      formalSpec = null;
    }
    exportConcreteCalcToExcel(mod, d, res, state.lang, formalSpec);
  });

  $('btnPrint').addEventListener('click', () => {
    const mod = state.activeModule;
    const d = state[mod];
    if (validateModuleInputs(mod, d).length > 0) return;
    const isZh = state.lang === 'zh';
    const modNames = isZh
      ? { beam: '鋼筋混凝土梁', slab: '鋼筋混凝土樓板', column: '鋼筋混凝土矩形柱', circol: '鋼筋混凝土圓形柱', wall: '剪力牆', punching: '無梁板沖切', footing: '獨立基礎', stair: '樓梯', tank: '鋼筋混凝土水缸' }
      : { beam: 'RC Beam', slab: 'RC Slab', column: 'RC Column', circol: 'RC Circular Column', wall: 'RC Wall', punching: 'Punching Shear', footing: 'Pad Footing', stair: 'Staircase', tank: 'RC Water Tank' };
    exportActiveCalcToPdf({
      lang: state.lang,
      filePrefix: 'CoP_Concrete_2013',
      codeShort: 'CoP Concrete 2013',
      codeTitle: isZh ? '鋼筋混凝土構件設計計算書 (香港守則 2013)' : 'REINFORCED CONCRETE MEMBER DESIGN CALCULATION SHEET',
      codeSubtitle: isZh ? '香港屋宇署 — 2013 年混凝土結構作業守則 (CoP Concrete 2013)' : 'Hong Kong Buildings Department - Code of Practice for Structural Use of Concrete 2013',
      footerText: isZh ? '香港屋宇署 CoP Concrete 2013 設計計算書' : 'Hong Kong Buildings Department — CoP Concrete 2013 Calculation Sheet',
      accentHex: '#2563EB',
      moduleKey: mod,
      moduleLabel: modNames[mod] || mod,
      projectRef: d.ref || 'RC-Member'
    });
  });

  applyHeaderI18n();
  renderSidebar();
  recalculateAndRender();
}

function applyHeaderI18n() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const k = el.getAttribute('data-i18n');
    if (I18N[state.lang][k]) el.textContent = I18N[state.lang][k];
  });
}

// ==================== DYNAMIC SIDEBAR RENDERER ====================
function renderSidebar() {
  const mod = state.activeModule;
  const d = state[mod];
  const presets = PRESETS[mod];
  const isZh = state.lang === 'zh';
  const L = (en, zh) => (isZh ? zh : en);
  const nv = (v) => (Number.isFinite(v) ? v : '');

  const presetBtns = presets.map((p, idx) => `
    <button type="button" class="preset-btn" data-pidx="${idx}">${isZh ? p.labelZh : p.labelEn}</button>
  `).join('');

  let formHtml = '';
  if (mod === 'beam') {
    formHtml = `
      <div class="input-group-card">
        <div class="input-group-title">${t('secMaterial')}</div>
        <div class="grid-2">
          <div class="field"><label>${t('labelGrade')}</label><select data-k="fcu">${selectOptions(CONCRETE_GRADES, d.fcu, 'C')}</select></div>
          <div class="field"><label>${t('labelProjectRef')}</label><input type="text" data-k="ref" value="${escHtml(d.ref)}"/></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>${L('fy (MPa)', '主筋 fy (MPa)')}</label><input type="number" data-k="fy" value="${nv(d.fy)}" step="10"/></div>
          <div class="field"><label>${L('fyv (MPa)', '箍筋 fyv (MPa)')}</label><input type="number" data-k="fyv" value="${nv(d.fyv)}" step="10"/></div>
          <div class="field"><label>${L('Cover (mm)', '保護層 c (mm)')}</label><input type="number" data-k="cover" value="${nv(d.cover)}" step="5"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secGeometry')}</div>
        <div class="field">
          <label>${t('beamType')}</label>
          <select data-k="beamType">
            <option value="rect" ${d.beamType === 'rect' ? 'selected' : ''}>${t('beamRect')}</option>
            <option value="flanged" ${d.beamType === 'flanged' ? 'selected' : ''}>${t('beamFlanged')}</option>
          </select>
        </div>
        <div class="grid-3">
          <div class="field"><label>${L('bw (mm)', '梁寬 bw (mm)')}</label><input type="number" data-k="bw" value="${nv(d.bw)}" step="25"/></div>
          <div class="field"><label>${L('h (mm)', '梁高 h (mm)')}</label><input type="number" data-k="h" value="${nv(d.h)}" step="25"/></div>
          <div class="field"><label>${L('Span L (m)', '跨度 L (m)')}</label><input type="number" data-k="span_m" value="${nv(d.span_m)}" step="0.2"/></div>
        </div>
        ${d.beamType === 'flanged' ? `
          <div class="grid-2">
            <div class="field"><label>${L('Flange bf (mm)', '翼緣寬 bf (mm)')}</label><input type="number" data-k="bf" value="${nv(d.bf)}" step="50"/></div>
            <div class="field"><label>${L('Flange hf (mm)', '翼緣厚 hf (mm)')}</label><input type="number" data-k="hf" value="${nv(d.hf)}" step="10"/></div>
          </div>
        ` : ''}
        <div class="field">
          <label>${t('beamSupport')}</label>
          <select data-k="support">
            <option value="continuous" ${d.support === 'continuous' ? 'selected' : ''}>${t('supCont')}</option>
            <option value="simple" ${d.support === 'simple' ? 'selected' : ''}>${t('supSimple')}</option>
            <option value="cantilever" ${d.support === 'cantilever' ? 'selected' : ''}>${t('supCant')}</option>
          </select>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secLoads')}</div>
        <div class="grid-3">
          <div class="field"><label>${L('Moment M (kNm)', '彎矩 M (kNm)')}</label><input type="number" data-k="M_kNm" value="${nv(d.M_kNm)}" step="10"/></div>
          <div class="field"><label>${L('Shear V (kN)', '剪力 V (kN)')}</label><input type="number" data-k="V_kN" value="${nv(d.V_kN)}" step="10"/></div>
          <div class="field"><label>${L('Torsion T (kNm)', '扭矩 T (kNm)')}</label><input type="number" data-k="T_kNm" value="${nv(d.T_kNm ?? 0)}" step="5" min="0"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secRebar')}</div>
        <div class="grid-2">
          <div class="field"><label>${L('Bottom Bars (n)', '底筋支數 (n)')}</label><input type="number" data-k="nBot" value="${nv(d.nBot)}" min="2" max="14"/></div>
          <div class="field"><label>${L('Bottom Ø', '底筋直徑')}</label><select data-k="diaBot">${selectOptions([12,16,20,25,32,40], d.diaBot, 'T')}</select></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L("Top Bars (n')", "面筋支數 (n')")}</label><input type="number" data-k="nTop" value="${nv(d.nTop)}" min="2" max="10"/></div>
          <div class="field"><label>${L('Top Ø', '面筋直徑')}</label><select data-k="diaTop">${selectOptions([12,16,20,25,32,40], d.diaTop, 'T')}</select></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>${L('Link Legs', '箍筋肢數')}</label><select data-k="linkLegs">${selectOptions([2,3,4,6], d.linkLegs)}</select></div>
          <div class="field"><label>${L('Link Ø', '箍筋直徑')}</label><select data-k="linkDia">${selectOptions([8,10,12,16], d.linkDia, 'T')}</select></div>
          <div class="field"><label>${L('Spacing (mm)', '箍筋間距 (mm)')}</label><input type="number" data-k="linkSpacing" value="${nv(d.linkSpacing)}" step="25" min="75"/></div>
        </div>
      </div>
    `;
  } else if (mod === 'slab') {
    const edgeOpts = Object.entries(TABLE_6_6_CASES).map(([k, v]) =>
      `<option value="${k}" ${d.edgeCase === k ? 'selected' : ''}>${isZh ? v.nameZh : v.nameEn}</option>`
    ).join('');
    formHtml = `
      <div class="input-group-card">
        <div class="input-group-title">${t('secMaterial')}</div>
        <div class="grid-2">
          <div class="field"><label>${t('labelGrade')}</label><select data-k="fcu">${selectOptions(CONCRETE_GRADES, d.fcu, 'C')}</select></div>
          <div class="field"><label>${t('labelProjectRef')}</label><input type="text" data-k="ref" value="${escHtml(d.ref)}"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('fy (MPa)', '鋼筋 fy (MPa)')}</label><input type="number" data-k="fy" value="${nv(d.fy)}" step="10"/></div>
          <div class="field"><label>${L('Cover c (mm)', '保護層 c (mm)')}</label><input type="number" data-k="cover" value="${nv(d.cover)}" step="5"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secGeometry')}</div>
        <div class="field">
          <label>${t('slabType')}</label>
          <select data-k="slabType">
            <option value="two_way" ${d.slabType === 'two_way' ? 'selected' : ''}>${t('slabTwoWay')}</option>
            <option value="one_way" ${d.slabType === 'one_way' ? 'selected' : ''}>${t('slabOneWay')}</option>
          </select>
        </div>
        ${d.slabType === 'two_way' ? `
          <div class="field"><label>${t('slabEdgeCase')}</label><select data-k="edgeCase">${edgeOpts}</select></div>
        ` : `
          <div class="field">
            <label>${t('beamSupport')}</label>
            <select data-k="oneWaySupport">
              <option value="continuous" ${d.oneWaySupport === 'continuous' ? 'selected' : ''}>${t('supCont')}</option>
              <option value="simple" ${d.oneWaySupport === 'simple' ? 'selected' : ''}>${t('supSimple')}</option>
              <option value="cantilever" ${d.oneWaySupport === 'cantilever' ? 'selected' : ''}>${t('supCant')}</option>
            </select>
          </div>
        `}
        <div class="grid-3">
          <div class="field"><label>${L('Thick h (mm)', '板厚 h (mm)')}</label><input type="number" data-k="h" value="${nv(d.h)}" step="25"/></div>
          <div class="field"><label>${L('Short lx (m)', '短跨 lx (m)')}</label><input type="number" data-k="lx_m" value="${nv(d.lx_m)}" step="0.2"/></div>
          <div class="field"><label>${L('Long ly (m)', '長跨 ly (m)')}</label><input type="number" data-k="ly_m" value="${nv(d.ly_m)}" step="0.2"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secLoads')}</div>
        <div class="grid-2">
          <div class="field"><label>${L('Dead Gk (kPa)', '恒載 Gk (kPa)')}</label><input type="number" data-k="gk_kPa" value="${nv(d.gk_kPa)}" step="0.5"/></div>
          <div class="field"><label>${L('Imposed Qk (kPa)', '活載 Qk (kPa)')}</label><input type="number" data-k="qk_kPa" value="${nv(d.qk_kPa)}" step="0.5"/></div>
        </div>
        <div class="mini-note">${L('Factored UDL n = 1.4·Gk + 1.6·Qk (HK CoP 2013 Table 2.1)', '設計均佈荷載 n = 1.4·Gk + 1.6·Qk (香港守則表 2.1)')}</div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secRebar')}</div>
        <div class="grid-2">
          <div class="field"><label>${L('Short-Span X Ø', '短跨 X 筋徑')}</label><select data-k="diaX">${selectOptions([10,12,16,20,25], d.diaX, 'T')}</select></div>
          <div class="field"><label>${L('Spacing X (mm)', 'X 向間距 (mm)')}</label><input type="number" data-k="spacingX" value="${nv(d.spacingX)}" step="25" min="75"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Long-Span Y Ø', '長跨 Y 筋徑')}</label><select data-k="diaY">${selectOptions([10,12,16,20,25], d.diaY, 'T')}</select></div>
          <div class="field"><label>${L('Spacing Y (mm)', 'Y 向間距 (mm)')}</label><input type="number" data-k="spacingY" value="${nv(d.spacingY)}" step="25" min="75"/></div>
        </div>
      </div>
    `;
  } else if (mod === 'column') {
    formHtml = `
      <div class="input-group-card">
        <div class="input-group-title">${t('secMaterial')}</div>
        <div class="grid-2">
          <div class="field"><label>${t('labelGrade')}</label><select data-k="fcu">${selectOptions(CONCRETE_GRADES, d.fcu, 'C')}</select></div>
          <div class="field"><label>${t('labelProjectRef')}</label><input type="text" data-k="ref" value="${escHtml(d.ref)}"/></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>${L('fy (MPa)', '主筋 fy (MPa)')}</label><input type="number" data-k="fy" value="${nv(d.fy)}" step="10"/></div>
          <div class="field"><label>${L('fyv (MPa)', '箍筋 fyv (MPa)')}</label><input type="number" data-k="fyv" value="${nv(d.fyv)}" step="10"/></div>
          <div class="field"><label>${L('Cover (mm)', '保護層 (mm)')}</label><input type="number" data-k="cover" value="${nv(d.cover)}" step="5"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secGeometry')}</div>
        <div class="grid-3">
          <div class="field"><label>${L('Width b (mm)', '柱寬 b (mm)')}</label><input type="number" data-k="b" value="${nv(d.b)}" step="50"/></div>
          <div class="field"><label>${L('Depth h (mm)', '柱高 h (mm)')}</label><input type="number" data-k="h" value="${nv(d.h)}" step="50"/></div>
          <div class="field"><label>${L('Height l0 (m)', '淨高 l0 (m)')}</label><input type="number" data-k="l0_m" value="${nv(d.l0_m)}" step="0.2"/></div>
        </div>
        <div class="grid-3">
          <div class="field">
            <label>${L('Bracing', '支撐條件')}</label>
            <select data-k="bracing">
              <option value="braced" ${d.bracing === 'braced' ? 'selected' : ''}>${t('braced')}</option>
              <option value="unbraced" ${d.bracing === 'unbraced' ? 'selected' : ''}>${t('unbraced')}</option>
            </select>
          </div>
          <div class="field"><label>${L('βx Factor', '係數 βx')}</label><input type="number" data-k="betaX" value="${nv(d.betaX)}" step="0.05"/></div>
          <div class="field"><label>${L('βy Factor', '係數 βy')}</label><input type="number" data-k="betaY" value="${nv(d.betaY)}" step="0.05"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secLoads')}</div>
        <div class="grid-2">
          <div class="field"><label>${L('Axial N (kN)', '軸力 N (kN)')}</label><input type="number" data-k="N_kN" value="${nv(d.N_kN)}" step="100"/></div>
          <div class="field"><label>${L('Shear Vx (kN)', '剪力 Vx (kN)')}</label><input type="number" data-k="Vx_kN" value="${nv(d.Vx_kN)}" step="10"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Major Mx (kNm)', '強軸 Mx (kNm)')}</label><input type="number" data-k="Mx_kNm" value="${nv(d.Mx_kNm)}" step="10"/></div>
          <div class="field"><label>${L('Minor My (kNm)', '弱軸 My (kNm)')}</label><input type="number" data-k="My_kNm" value="${nv(d.My_kNm)}" step="10"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secRebar')}</div>
        <div class="grid-3">
          <div class="field"><label>${L('Bars on b (nX)', 'b 邊筋數 nX')}</label><input type="number" data-k="nX" value="${nv(d.nX)}" min="2" max="8"/></div>
          <div class="field"><label>${L('Bars on h (nY)', 'h 邊筋數 nY')}</label><input type="number" data-k="nY" value="${nv(d.nY)}" min="2" max="8"/></div>
          <div class="field"><label>${L('Main Ø', '主筋直徑')}</label><select data-k="barDia">${selectOptions([16,20,25,32,40], d.barDia, 'T')}</select></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Link Ø', '箍筋直徑')}</label><select data-k="linkDia">${selectOptions([8,10,12,16], d.linkDia, 'T')}</select></div>
          <div class="field"><label>${L('Link Spacing (mm)', '箍筋間距 (mm)')}</label><input type="number" data-k="linkSpacing" value="${nv(d.linkSpacing)}" step="25" min="75"/></div>
        </div>
      </div>
    `;
  } else if (mod === 'circol') {
    formHtml = `
      <div class="input-group-card">
        <div class="input-group-title">${t('secMaterial')}</div>
        <div class="grid-2">
          <div class="field"><label>${t('labelGrade')}</label><select data-k="fcu">${selectOptions(CONCRETE_GRADES, d.fcu, 'C')}</select></div>
          <div class="field"><label>${t('labelProjectRef')}</label><input type="text" data-k="ref" value="${escHtml(d.ref)}"/></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>${L('fy (MPa)', '主筋 fy (MPa)')}</label><input type="number" data-k="fy" value="${nv(d.fy)}" step="10"/></div>
          <div class="field"><label>${L('fyv (MPa)', '箍筋 fyv (MPa)')}</label><input type="number" data-k="fyv" value="${nv(d.fyv)}" step="10"/></div>
          <div class="field"><label>${L('Cover (mm)', '保護層 (mm)')}</label><input type="number" data-k="cover" value="${nv(d.cover)}" step="5"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secGeometry')}</div>
        <div class="grid-2">
          <div class="field"><label>${L('Diameter D (mm)', '柱直徑 D (mm)')}</label><input type="number" data-k="D" value="${nv(d.D)}" step="50"/></div>
          <div class="field"><label>${L('Height l0 (m)', '淨高 l0 (m)')}</label><input type="number" data-k="l0_m" value="${nv(d.l0_m)}" step="0.2"/></div>
        </div>
        <div class="grid-3">
          <div class="field">
            <label>${L('Bracing', '支撐條件')}</label>
            <select data-k="bracing">
              <option value="braced" ${d.bracing === 'braced' ? 'selected' : ''}>${t('braced')}</option>
              <option value="unbraced" ${d.bracing === 'unbraced' ? 'selected' : ''}>${t('unbraced')}</option>
            </select>
          </div>
          <div class="field"><label>${L('βx Factor', '係數 βx')}</label><input type="number" data-k="betaX" value="${nv(d.betaX)}" step="0.05"/></div>
          <div class="field"><label>${L('βy Factor', '係數 βy')}</label><input type="number" data-k="betaY" value="${nv(d.betaY)}" step="0.05"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secLoads')}</div>
        <div class="field"><label>${L('Axial Load N (kN)', '軸力 N (kN)')}</label><input type="number" data-k="N_kN" value="${nv(d.N_kN)}" step="100"/></div>
        <div class="grid-2">
          <div class="field"><label>${L('Moment Mx (kNm)', '彎矩 Mx (kNm)')}</label><input type="number" data-k="Mx_kNm" value="${nv(d.Mx_kNm)}" step="10"/></div>
          <div class="field"><label>${L('Moment My (kNm)', '彎矩 My (kNm)')}</label><input type="number" data-k="My_kNm" value="${nv(d.My_kNm)}" step="10"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Shear Vx (kN)', '剪力 Vx (kN)')}</label><input type="number" data-k="Vx_kN" value="${nv(d.Vx_kN)}" step="10"/></div>
          <div class="field"><label>${L('Shear Vy (kN)', '剪力 Vy (kN)')}</label><input type="number" data-k="Vy_kN" value="${nv(d.Vy_kN)}" step="10"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secRebar')}</div>
        <div class="grid-2">
          <div class="field"><label>${L('Total Bars (n ≥ 6)', '縱筋總數 (n ≥ 6)')}</label><input type="number" data-k="nBars" value="${nv(d.nBars)}" min="4" max="32" step="1"/></div>
          <div class="field"><label>${L('Main Ø', '主筋直徑')}</label><select data-k="barDia">${selectOptions([12,16,20,25,32,40], d.barDia, 'T')}</select></div>
        </div>
        <div class="field">
          <label>${t('cirLinkType')}</label>
          <select data-k="linkType">
            <option value="links" ${d.linkType === 'links' ? 'selected' : ''}>${t('cirLinks')}</option>
            <option value="helix" ${d.linkType === 'helix' ? 'selected' : ''}>${t('cirHelix')}</option>
          </select>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Link / Helix Ø', '箍筋／螺旋直徑')}</label><select data-k="linkDia">${selectOptions([8,10,12,16], d.linkDia, 'T')}</select></div>
          <div class="field"><label>${L('Spacing / Pitch (mm)', '間距／螺距 (mm)')}</label><input type="number" data-k="linkSpacing" value="${nv(d.linkSpacing)}" step="25" min="50"/></div>
        </div>
      </div>
    `;
  } else if (mod === 'wall') {
    formHtml = `
      <div class="input-group-card">
        <div class="input-group-title">${t('secMaterial')}</div>
        <div class="grid-2">
          <div class="field"><label>${t('labelGrade')}</label><select data-k="fcu">${selectOptions(CONCRETE_GRADES, d.fcu, 'C')}</select></div>
          <div class="field"><label>${t('labelProjectRef')}</label><input type="text" data-k="ref" value="${escHtml(d.ref)}"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('fy (MPa)', '鋼筋 fy (MPa)')}</label><input type="number" data-k="fy" value="${nv(d.fy)}" step="10"/></div>
          <div class="field"><label>${L('Cover c (mm)', '保護層 c (mm)')}</label><input type="number" data-k="cover" value="${nv(d.cover)}" step="5"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secGeometry')}</div>
        <div class="grid-3">
          <div class="field"><label>${L('Thick hw (mm)', '牆厚 hw (mm)')}</label><input type="number" data-k="hw" value="${nv(d.hw)}" step="25"/></div>
          <div class="field"><label>${L('Length Lw (mm)', '牆長 Lw (mm)')}</label><input type="number" data-k="Lw" value="${nv(d.Lw)}" step="200"/></div>
          <div class="field"><label>${L('Height l0 (m)', '淨高 l0 (m)')}</label><input type="number" data-k="l0_m" value="${nv(d.l0_m)}" step="0.2"/></div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>${t('wallBracing')}</label>
            <select data-k="bracing">
              <option value="braced" ${d.bracing === 'braced' ? 'selected' : ''}>${t('braced')}</option>
              <option value="unbraced" ${d.bracing === 'unbraced' ? 'selected' : ''}>${t('unbraced')}</option>
            </select>
          </div>
          <div class="field"><label>${L('Eff. Height β', '有效高度係數 β')}</label><input type="number" data-k="beta" value="${nv(d.beta)}" step="0.05"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secLoads')}</div>
        <div class="grid-2">
          <div class="field"><label>${L('Total Axial N (kN)', '總軸力 N (kN)')}</label><input type="number" data-k="N_kN" value="${nv(d.N_kN)}" step="200"/></div>
          <div class="field"><label>${L('In-Plane M (kNm)', '平面內彎矩 (kNm)')}</label><input type="number" data-k="Min_kNm" value="${nv(d.Min_kNm)}" step="200"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Out-of-Plane (kNm/m)', '平面外彎矩 (kNm/m)')}</label><input type="number" data-k="Mout_kNm_m" value="${nv(d.Mout_kNm_m)}" step="5"/></div>
          <div class="field"><label>${L('In-Plane V (kN)', '平面內剪力 V (kN)')}</label><input type="number" data-k="V_kN" value="${nv(d.V_kN)}" step="50"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secRebar')} ${L('(2 Layers)', '(雙層雙向)')}</div>
        <div class="grid-2">
          <div class="field"><label>${L('Vertical Ø (2L)', '豎向筋徑 (雙層)')}</label><select data-k="vertDia">${selectOptions([10,12,16,20,25,32], d.vertDia, 'T')}</select></div>
          <div class="field"><label>${L('Vert Spacing (mm)', '豎向間距 (mm)')}</label><input type="number" data-k="vertSpacing" value="${nv(d.vertSpacing)}" step="25" min="75"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Horizontal Ø (2L)', '水平筋徑 (雙層)')}</label><select data-k="horizDia">${selectOptions([10,12,16,20,25], d.horizDia, 'T')}</select></div>
          <div class="field"><label>${L('Horiz Spacing (mm)', '水平間距 (mm)')}</label><input type="number" data-k="horizSpacing" value="${nv(d.horizSpacing)}" step="25" min="75"/></div>
        </div>
      </div>
    `;
  } else if (mod === 'punching') {
    formHtml = `
      <div class="input-group-card">
        <div class="input-group-title">${t('secMaterial')}</div>
        <div class="grid-2">
          <div class="field"><label>${t('labelGrade')}</label><select data-k="fcu">${selectOptions(CONCRETE_GRADES, d.fcu, 'C')}</select></div>
          <div class="field"><label>${t('labelProjectRef')}</label><input type="text" data-k="ref" value="${escHtml(d.ref)}"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Link fyv (MPa)', '箍筋 fyv (MPa)')}</label><input type="number" data-k="fyv" value="${nv(d.fyv)}" step="10"/></div>
          <div class="field"><label>${L('Cover c (mm)', '保護層 c (mm)')}</label><input type="number" data-k="cover" value="${nv(d.cover)}" step="5"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secGeometry')}</div>
        <div class="grid-2">
          <div class="field">
            <label>${L('Column Location', '柱位置')}</label>
            <select data-k="colLocation">
              <option value="interior" ${d.colLocation === 'interior' ? 'selected' : ''}>${L('Interior (β ≥ 1.15)', '中柱 (β ≥ 1.15)')}</option>
              <option value="edge" ${d.colLocation === 'edge' ? 'selected' : ''}>${L('Edge (β ≥ 1.40)', '邊柱 (β ≥ 1.40)')}</option>
              <option value="corner" ${d.colLocation === 'corner' ? 'selected' : ''}>${L('Corner (β ≥ 1.50)', '角柱 (β ≥ 1.50)')}</option>
            </select>
          </div>
          <div class="field">
            <label>${L('Column Shape', '柱截面形狀')}</label>
            <select data-k="colShape">
              <option value="rect" ${d.colShape === 'rect' ? 'selected' : ''}>${L('Rectangular', '矩形柱')}</option>
              <option value="circular" ${d.colShape === 'circular' ? 'selected' : ''}>${L('Circular (Øcx)', '圓柱 (Øcx)')}</option>
            </select>
          </div>
        </div>
        <div class="grid-3">
          <div class="field"><label>${L('Slab h (mm)', '板厚 h (mm)')}</label><input type="number" data-k="h" value="${nv(d.h)}" step="25"/></div>
          <div class="field"><label>${L('Col cx (mm)', '柱寬 cx (mm)')}</label><input type="number" data-k="cx" value="${nv(d.cx)}" step="50"/></div>
          <div class="field"><label>${L('Col cy (mm)', '柱深 cy (mm)')}</label><input type="number" data-k="cy" value="${nv(d.cy)}" step="50"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secLoads')}</div>
        <div class="grid-2">
          <div class="field"><label>${L('Punching Load V (kN)', '沖切荷載 V (kN)')}</label><input type="number" data-k="V_kN" value="${nv(d.V_kN)}" step="25"/></div>
          <div class="field"><label>${L('Moment Mt (kNm)', '不平衡彎矩 Mt (kNm)')}</label><input type="number" data-k="Mt_kNm" value="${nv(d.Mt_kNm)}" step="10"/></div>
        </div>
        <div class="mini-note">${L('Set Mt = 0 to use simplified HK CoP Cl. 6.1.5.6 β factors (1.15 / 1.40 / 1.50).', '設 Mt = 0 時採用香港守則 Cl. 6.1.5.6 簡化係數 β (1.15 / 1.40 / 1.50)。')}</div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${L('Top Slab Steel & Shear Links', '板頂鋼筋與抗沖切箍筋')}</div>
        <div class="grid-2">
          <div class="field"><label>${L('Top X Bar Ø', '頂層 X 筋徑')}</label><select data-k="diaX">${selectOptions([12,16,20,25], d.diaX, 'T')}</select></div>
          <div class="field"><label>${L('Spacing X (mm)', 'X 向間距 (mm)')}</label><input type="number" data-k="spacingX" value="${nv(d.spacingX)}" step="25"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Top Y Bar Ø', '頂層 Y 筋徑')}</label><select data-k="diaY">${selectOptions([12,16,20,25], d.diaY, 'T')}</select></div>
          <div class="field"><label>${L('Spacing Y (mm)', 'Y 向間距 (mm)')}</label><input type="number" data-k="spacingY" value="${nv(d.spacingY)}" step="25"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Punch Link Ø', '沖切箍筋徑')}</label><select data-k="linkDia">${selectOptions([8,10,12,16], d.linkDia, 'T')}</select></div>
          <div class="field"><label>${L('Legs / Perimeter', '每圈箍筋肢數')}</label><input type="number" data-k="linksPerPerim" value="${nv(d.linksPerPerim)}" step="2" min="4"/></div>
        </div>
      </div>
    `;
  } else if (mod === 'footing') {
    formHtml = `
      <div class="input-group-card">
        <div class="input-group-title">${t('secMaterial')} ${L('& Soil', '與地基')}</div>
        <div class="grid-2">
          <div class="field"><label>${t('labelGrade')}</label><select data-k="fcu">${selectOptions(CONCRETE_GRADES, d.fcu, 'C')}</select></div>
          <div class="field"><label>${t('labelProjectRef')}</label><input type="text" data-k="ref" value="${escHtml(d.ref)}"/></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>${L('fy (MPa)', '鋼筋 fy (MPa)')}</label><input type="number" data-k="fy" value="${nv(d.fy)}" step="10"/></div>
          <div class="field"><label>${L('Cover (mm)', '保護層 (mm)')}</label><input type="number" data-k="cover" value="${nv(d.cover)}" step="5"/></div>
          <div class="field"><label>${L('q_allow (kPa)', '容許承載力 (kPa)')}</label><input type="number" data-k="qAllow_kPa" value="${nv(d.qAllow_kPa)}" step="25"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${t('secGeometry')}</div>
        <div class="grid-3">
          <div class="field"><label>${L('Lx (m)', '基礎長 Lx (m)')}</label><input type="number" data-k="Lx_m" value="${nv(d.Lx_m)}" step="0.2"/></div>
          <div class="field"><label>${L('Ly (m)', '基礎寬 Ly (m)')}</label><input type="number" data-k="Ly_m" value="${nv(d.Ly_m)}" step="0.2"/></div>
          <div class="field"><label>${L('Thick h (mm)', '基厚 h (mm)')}</label><input type="number" data-k="h" value="${nv(d.h)}" step="50"/></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>${L('Col cx (mm)', '柱寬 cx (mm)')}</label><input type="number" data-k="cx" value="${nv(d.cx)}" step="50"/></div>
          <div class="field"><label>${L('Col cy (mm)', '柱深 cy (mm)')}</label><input type="number" data-k="cy" value="${nv(d.cy)}" step="50"/></div>
          <div class="field"><label>${L('Soil (m)', '覆土深 (m)')}</label><input type="number" data-k="soilDepth_m" value="${nv(d.soilDepth_m)}" step="0.1"/></div>
        </div>
        <hr class="sub-divider" />
        <label class="check-toggle-row">
          <input type="checkbox" data-k="eccentric" ${d.eccentric ? 'checked' : ''} />
          <span>${L('Column Not at Center (Eccentric Offset)', '柱身偏心（柱不位於基礎中心）')}</span>
        </label>
        ${d.eccentric ? `
          <div class="grid-2">
            <div class="field"><label>${L('Offset ex (mm, +R/−L)', 'X 向偏心 ex (mm)')}</label><input type="number" data-k="ex_col_mm" value="${nv(d.ex_col_mm)}" step="25"/></div>
            <div class="field"><label>${L('Offset ey (mm, +T/−B)', 'Y 向偏心 ey (mm)')}</label><input type="number" data-k="ey_col_mm" value="${nv(d.ey_col_mm)}" step="25"/></div>
          </div>
          <div class="mini-note">${L(
            `Offset from footing center. Max ±${Math.round(Math.max(0, (d.Lx_m * 1000 - d.cx) / 2))} mm (X), ±${Math.round(Math.max(0, (d.Ly_m * 1000 - d.cy) / 2))} mm (Y).`,
            `相對基礎中心偏心距。最大 ±${Math.round(Math.max(0, (d.Lx_m * 1000 - d.cx) / 2))} mm (X)、±${Math.round(Math.max(0, (d.Ly_m * 1000 - d.cy) / 2))} mm (Y)。`
          )}</div>
        ` : ''}
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${L('SLS & ULS Column Actions', '柱底 SLS 與 ULS 荷載')}</div>
        <div class="grid-3">
          <div class="field"><label>${L('N_SLS (kN)', '軸力 N_SLS (kN)')}</label><input type="number" data-k="Nsls_kN" value="${nv(d.Nsls_kN)}" step="50"/></div>
          <div class="field"><label>${L('Mx_SLS (kNm)', '彎矩 Mx_SLS')}</label><input type="number" data-k="Mxsls_kNm" value="${nv(d.Mxsls_kNm)}" step="10"/></div>
          <div class="field"><label>${L('My_SLS (kNm)', '彎矩 My_SLS')}</label><input type="number" data-k="Mysls_kNm" value="${nv(d.Mysls_kNm)}" step="10"/></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>${L('N_ULS (kN)', '軸力 N_ULS (kN)')}</label><input type="number" data-k="Nuls_kN" value="${nv(d.Nuls_kN)}" step="50"/></div>
          <div class="field"><label>${L('Mx_ULS (kNm)', '彎矩 Mx_ULS')}</label><input type="number" data-k="Mxuls_kNm" value="${nv(d.Mxuls_kNm)}" step="10"/></div>
          <div class="field"><label>${L('My_ULS (kNm)', '彎矩 My_ULS')}</label><input type="number" data-k="Myuls_kNm" value="${nv(d.Myuls_kNm)}" step="10"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${L('Bottom Footing Rebar Mesh', '基礎底層配筋網')}</div>
        <div class="grid-2">
          <div class="field"><label>${L('X-Dir Bar Ø', 'X 向筋徑')}</label><select data-k="diaX">${selectOptions([12,16,20,25,32], d.diaX, 'T')}</select></div>
          <div class="field"><label>${L('Spacing X (mm)', 'X 向間距 (mm)')}</label><input type="number" data-k="spacingX" value="${nv(d.spacingX)}" step="25"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Y-Dir Bar Ø', 'Y 向筋徑')}</label><select data-k="diaY">${selectOptions([12,16,20,25,32], d.diaY, 'T')}</select></div>
          <div class="field"><label>${L('Spacing Y (mm)', 'Y 向間距 (mm)')}</label><input type="number" data-k="spacingY" value="${nv(d.spacingY)}" step="25"/></div>
        </div>
      </div>
    `;
  } else if (mod === 'stair') {
    // Staircase
    formHtml = `
      <div class="input-group-card">
        <div class="input-group-title">${t('secMaterial')}</div>
        <div class="grid-2">
          <div class="field"><label>${t('labelGrade')}</label><select data-k="fcu">${selectOptions(CONCRETE_GRADES, d.fcu, 'C')}</select></div>
          <div class="field"><label>${t('labelProjectRef')}</label><input type="text" data-k="ref" value="${escHtml(d.ref)}"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('fy (MPa)', '鋼筋 fy (MPa)')}</label><input type="number" data-k="fy" value="${nv(d.fy)}" step="10"/></div>
          <div class="field"><label>${L('Cover c (mm)', '保護層 c (mm)')}</label><input type="number" data-k="cover" value="${nv(d.cover)}" step="5"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${L('Stair Flight & Landing Geometry', '梯段與平台幾何尺寸')}</div>
        <div class="field">
          <label>${L('Support Condition', '支座條件')}</label>
          <select data-k="support">
            <option value="simple" ${d.support === 'simple' ? 'selected' : ''}>${L('Simply Supported (M = Mss, L/d = 20)', '簡支梯段 (M = Mss, L/d = 20)')}</option>
            <option value="continuous" ${d.support === 'continuous' ? 'selected' : ''}>${L('Continuous Flight (0.8·Mss, L/d = 26)', '連續梯段 (0.8·Mss, L/d = 26)')}</option>
          </select>
        </div>
        <div class="grid-3">
          <div class="field"><label>${L('Waist hw (mm)', '腰板厚 hw (mm)')}</label><input type="number" data-k="hw" value="${nv(d.hw)}" step="25"/></div>
          <div class="field"><label>${L('Riser R (mm)', '級高 R (mm)')}</label><input type="number" data-k="riser" value="${nv(d.riser)}" step="5"/></div>
          <div class="field"><label>${L('Going G (mm)', '級深 G (mm)')}</label><input type="number" data-k="going" value="${nv(d.going)}" step="10"/></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>${L('Treads (n)', '踏步數 (n)')}</label><input type="number" data-k="nTreads" value="${nv(d.nTreads)}" min="2" max="24"/></div>
          <div class="field"><label>${L('Land 1 (m)', '下平台 L1 (m)')}</label><input type="number" data-k="Lland1_m" value="${nv(d.Lland1_m)}" step="0.1"/></div>
          <div class="field"><label>${L('Land 2 (m)', '上平台 L2 (m)')}</label><input type="number" data-k="Lland2_m" value="${nv(d.Lland2_m)}" step="0.1"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${L('Finishes & Imposed Load', '飾面恒載與活載')}</div>
        <div class="grid-2">
          <div class="field"><label>${L('Finishes (kPa)', '飾面恒載 (kPa)')}</label><input type="number" data-k="finishes_kPa" value="${nv(d.finishes_kPa)}" step="0.2"/></div>
          <div class="field"><label>${L('Live Qk (kPa)', '活載 Qk (kPa)')}</label><input type="number" data-k="qk_kPa" value="${nv(d.qk_kPa)}" step="0.5"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${L('Waist Slab Reinforcement', '腰板配筋配置')}</div>
        <div class="grid-2">
          <div class="field"><label>${L('Midspan Bot Ø', '跨中底筋徑')}</label><select data-k="diaMain">${selectOptions([10,12,16,20,25], d.diaMain, 'T')}</select></div>
          <div class="field"><label>${L('Bot Spacing (mm)', '底筋間距 (mm)')}</label><input type="number" data-k="spacingMain" value="${nv(d.spacingMain)}" step="25"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Support Top Ø', '支座面筋徑')}</label><select data-k="diaTop">${selectOptions([10,12,16,20,25], d.diaTop, 'T')}</select></div>
          <div class="field"><label>${L('Top Spacing (mm)', '面筋間距 (mm)')}</label><input type="number" data-k="spacingTop" value="${nv(d.spacingTop)}" step="25"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Dist. Bar Ø', '分佈筋直徑')}</label><select data-k="diaDist">${selectOptions([10,12,16], d.diaDist, 'T')}</select></div>
          <div class="field"><label>${L('Dist. Spacing (mm)', '分佈筋間距 (mm)')}</label><input type="number" data-k="spacingDist" value="${nv(d.spacingDist)}" step="25"/></div>
        </div>
      </div>
    `;
  } else {
    // Water Tank (HK CoP 2013 + BS 8007)
    formHtml = `
      <div class="input-group-card">
        <div class="input-group-title">${t('secMaterial')} ${L('(BS 8007)', '(BS 8007)')}</div>
        <div class="grid-2">
          <div class="field"><label>${t('labelGrade')}</label><select data-k="fcu">${selectOptions(CONCRETE_GRADES, d.fcu, 'C')}</select></div>
          <div class="field"><label>${t('labelProjectRef')}</label><input type="text" data-k="ref" value="${escHtml(d.ref)}"/></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>${L('fy (MPa)', '鋼筋 fy (MPa)')}</label><input type="number" data-k="fy" value="${nv(d.fy)}" step="10"/></div>
          <div class="field"><label>${L('Cover (mm)', '保護層 (mm)')}</label><input type="number" data-k="cover" value="${nv(d.cover)}" step="5"/></div>
          <div class="field"><label>${L('γw (kN/m³)', '液體重度 γw')}</label><input type="number" data-k="gammaW" value="${nv(d.gammaW)}" step="0.1"/></div>
        </div>
        <div class="field">
          <label>${t('tankCrackLim')}</label>
          <select data-k="wMax_mm">
            <option value="0.2" ${Number(d.wMax_mm) >= 0.15 ? 'selected' : ''}>${L('0.20 mm — Severe / Liquid Retaining (Standard HK)', '0.20 mm — 嚴峻／標準儲水結構 (香港常用)')}</option>
            <option value="0.1" ${Number(d.wMax_mm) < 0.15 ? 'selected' : ''}>${L('0.10 mm — Critical Watertightness / Aesthetic', '0.10 mm — 高抗滲／關鍵防水部位')}</option>
          </select>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${L('Tank Geometry & Wall Support', '水缸尺寸與池壁支承')}</div>
        <div class="field">
          <label>${t('tankTopCond')}</label>
          <select data-k="topCond">
            <option value="propped" ${d.topCond === 'propped' ? 'selected' : ''}>${t('tankPropped')}</option>
            <option value="open" ${d.topCond === 'open' ? 'selected' : ''}>${t('tankOpen')}</option>
          </select>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Length Lx (m)', '內長 Lx (m)')}</label><input type="number" data-k="Lx_m" value="${nv(d.Lx_m)}" step="0.5"/></div>
          <div class="field"><label>${L('Width Ly (m)', '內寬 Ly (m)')}</label><input type="number" data-k="Ly_m" value="${nv(d.Ly_m)}" step="0.5"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Wall Ht H (m)', '池壁高 H (m)')}</label><input type="number" data-k="H_m" value="${nv(d.H_m)}" step="0.2"/></div>
          <div class="field"><label>${L('Water Hw (m)', '設計水深 Hw (m)')}</label><input type="number" data-k="Hw_m" value="${nv(d.Hw_m)}" step="0.2"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Wall tw (mm)', '壁厚 tw (mm)')}</label><input type="number" data-k="tw" value="${nv(d.tw)}" step="25"/></div>
          <div class="field"><label>${L('Base tb (mm)', '底板厚 tb (mm)')}</label><input type="number" data-k="tb" value="${nv(d.tb)}" step="25"/></div>
        </div>
      </div>

      <div class="input-group-card">
        <div class="input-group-title">${L('Reinforcement (Each Face, 2 Faces)', '雙面配筋配置 (每面 E.F.)')}</div>
        <div class="grid-2">
          <div class="field"><label>${L('Wall Vert Ø (E.F.)', '壁豎筋 Ø (每面)')}</label><select data-k="vertDia">${selectOptions([10,12,16,20,25], d.vertDia, 'T')}</select></div>
          <div class="field"><label>${L('Vert Spacing (mm)', '豎筋間距 (mm)')}</label><input type="number" data-k="vertSpacing" value="${nv(d.vertSpacing)}" step="25"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Wall Horiz Ø (E.F.)', '壁水平筋 Ø (每面)')}</label><select data-k="horizDia">${selectOptions([10,12,16,20,25], d.horizDia, 'T')}</select></div>
          <div class="field"><label>${L('Horiz Spacing (mm)', '水平間距 (mm)')}</label><input type="number" data-k="horizSpacing" value="${nv(d.horizSpacing)}" step="25"/></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>${L('Base Slab Ø (E.F.)', '底板筋 Ø (每面)')}</label><select data-k="baseDia">${selectOptions([10,12,16,20,25], d.baseDia, 'T')}</select></div>
          <div class="field"><label>${L('Base Spacing (mm)', '底板間距 (mm)')}</label><input type="number" data-k="baseSpacing" value="${nv(d.baseSpacing)}" step="25"/></div>
        </div>
      </div>
    `;
  }

  $('sidebarPanel').innerHTML = `
    <div class="input-group-card">
      <div class="input-group-title">${t('secPresets')}</div>
      <div class="preset-grid">${presetBtns}</div>
    </div>
    ${formHtml}
  `;

  // Bind preset clicks
  $('sidebarPanel').querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.pidx, 10);
      state[mod] = { ...PRESETS[mod][idx].data };
      saveAppState();
      renderSidebar();
      recalculateAndRender();
    });
  });

  // Bind all inputs/selects — clearing a numeric field stores NaN instead of silently retaining stale values
  $('sidebarPanel').querySelectorAll('[data-k]').forEach(el => {
    const key = el.dataset.k;
    const evt = (el.tagName === 'SELECT' || el.type === 'checkbox') ? 'change' : 'input';
    el.addEventListener(evt, () => {
      if (el.type === 'checkbox') {
        state[mod][key] = el.checked;
      } else if (el.type === 'number') {
        const raw = el.value.trim();
        state[mod][key] = raw === '' ? NaN : parseFloat(raw);
      } else if (el.tagName === 'SELECT' && !isNaN(Number(el.value))) {
        const val = parseFloat(el.value);
        state[mod][key] = Number.isFinite(val) ? val : NaN;
      } else {
        state[mod][key] = el.value;
      }
      if (key === 'beamType' || key === 'slabType' || key === 'eccentric') renderSidebar();
      saveAppState();
      recalculateAndRender();
    });
  });
}

// ==================== STRICT INPUT VALIDATION ====================
function validateModuleInputs(mod, d) {
  const isZh = state.lang === 'zh';
  const L = (en, zh) => (isZh ? zh : en);
  const errs = [];
  const reqPos = (k, lbl) => {
    if (!Number.isFinite(d[k]) || d[k] <= 0) errs.push(L(`${lbl} must be > 0`, `${lbl} 必須大於 0`));
  };
  const reqNonNeg = (k, lbl) => {
    if (!Number.isFinite(d[k]) || d[k] < 0) errs.push(L(`${lbl} must be ≥ 0`, `${lbl} 必須 ≥ 0`));
  };
  const reqFin = (k, lbl) => {
    if (!Number.isFinite(d[k])) errs.push(L(`${lbl} is required`, `${lbl} 不可留空`));
  };

  if (mod === 'beam') {
    reqPos('fy', 'fy'); reqPos('fyv', 'fyv'); reqNonNeg('cover', L('Cover', '保護層'));
    reqPos('bw', 'bw'); reqPos('h', 'h'); reqPos('span_m', L('Span L', '跨度 L'));
    if (d.beamType === 'flanged') {
      reqPos('bf', 'bf'); reqPos('hf', 'hf');
      if (Number.isFinite(d.hf) && Number.isFinite(d.h) && d.hf >= d.h) errs.push(L('hf must be < h', '翼緣厚 hf 必須小於梁高 h'));
    }
    reqFin('M_kNm', 'M'); reqFin('V_kN', 'V'); reqNonNeg('T_kNm', 'T');
    reqPos('nBot', 'nBot'); reqPos('nTop', 'nTop'); reqPos('linkSpacing', L('Link Spacing', '箍筋間距'));
    if (Number.isFinite(d.h) && Number.isFinite(d.cover) && d.h - d.cover - d.linkDia - d.diaBot / 2 <= 20) {
      errs.push(L('Effective depth d must be > 20 mm', '有效高度 d 必須大於 20 mm'));
    }
  } else if (mod === 'slab') {
    reqPos('fy', 'fy'); reqNonNeg('cover', L('Cover', '保護層'));
    reqPos('h', 'h'); reqPos('lx_m', 'lx'); reqPos('ly_m', 'ly');
    reqNonNeg('gk_kPa', 'Gk'); reqNonNeg('qk_kPa', 'Qk');
    reqPos('spacingX', 's_x'); reqPos('spacingY', 's_y');
    if (Number.isFinite(d.h) && Number.isFinite(d.cover) && d.h - d.cover - d.diaX - d.diaY / 2 <= 10) {
      errs.push(L('Slab effective depth must be > 10 mm', '樓板有效高度必須大於 10 mm'));
    }
  } else if (mod === 'column') {
    reqPos('fy', 'fy'); reqPos('fyv', 'fyv'); reqNonNeg('cover', L('Cover', '保護層'));
    reqPos('b', 'b'); reqPos('h', 'h'); reqPos('l0_m', 'l0');
    reqPos('betaX', 'βx'); reqPos('betaY', 'βy');
    reqFin('N_kN', 'N'); reqFin('Mx_kNm', 'Mx'); reqFin('My_kNm', 'My'); reqFin('Vx_kN', 'Vx');
    reqPos('nX', 'nX'); reqPos('nY', 'nY'); reqPos('linkSpacing', L('Link Spacing', '箍筋間距'));
  } else if (mod === 'circol') {
    reqPos('fy', 'fy'); reqPos('fyv', 'fyv'); reqNonNeg('cover', L('Cover', '保護層'));
    reqPos('D', 'D'); reqPos('l0_m', 'l0');
    reqPos('betaX', 'βx'); reqPos('betaY', 'βy');
    reqFin('N_kN', 'N'); reqFin('Mx_kNm', 'Mx'); reqFin('My_kNm', 'My');
    reqFin('Vx_kN', 'Vx'); reqFin('Vy_kN', 'Vy');
    reqPos('nBars', L('Total Bars n', '縱筋數 n')); reqPos('linkSpacing', L('Link Spacing', '箍筋間距'));
    if (Number.isFinite(d.D) && Number.isFinite(d.cover) && d.D / 2 - d.cover - d.linkDia - d.barDia / 2 <= 20) {
      errs.push(L('Pitch circle radius rs must be > 20 mm (increase D)', '鋼筋節圓半徑 rs 必須大於 20 mm（請增大柱直徑 D）'));
    }
  } else if (mod === 'wall') {
    reqPos('fy', 'fy'); reqNonNeg('cover', L('Cover', '保護層'));
    reqPos('hw', 'hw'); reqPos('Lw', 'Lw'); reqPos('l0_m', 'l0'); reqPos('beta', 'β');
    reqFin('N_kN', 'N'); reqFin('Min_kNm', 'Min'); reqFin('Mout_kNm_m', 'Mout'); reqFin('V_kN', 'V');
    reqPos('vertSpacing', 's_v'); reqPos('horizSpacing', 's_h');
  } else if (mod === 'punching') {
    reqPos('fyv', 'fyv'); reqNonNeg('cover', L('Cover', '保護層'));
    reqPos('h', 'h'); reqPos('cx', 'cx'); reqPos('cy', 'cy');
    reqNonNeg('V_kN', 'V'); reqFin('Mt_kNm', 'Mt');
    reqPos('spacingX', 's_x'); reqPos('spacingY', 's_y'); reqPos('linksPerPerim', L('Legs/Perim', '每圈箍筋數'));
  } else if (mod === 'footing') {
    reqPos('fy', 'fy'); reqNonNeg('cover', L('Cover', '保護層')); reqPos('qAllow_kPa', 'q_allow');
    reqPos('Lx_m', 'Lx'); reqPos('Ly_m', 'Ly'); reqPos('h', 'h');
    reqPos('cx', 'cx'); reqPos('cy', 'cy'); reqNonNeg('soilDepth_m', L('Soil Depth', '覆土深'));
    if (d.eccentric) { reqFin('ex_col_mm', 'ex'); reqFin('ey_col_mm', 'ey'); }
    reqFin('Nsls_kN', 'N_SLS'); reqFin('Mxsls_kNm', 'Mx_SLS'); reqFin('Mysls_kNm', 'My_SLS');
    reqFin('Nuls_kN', 'N_ULS'); reqFin('Mxuls_kNm', 'Mx_ULS'); reqFin('Myuls_kNm', 'My_ULS');
    reqPos('spacingX', 's_x'); reqPos('spacingY', 's_y');
  } else if (mod === 'stair') {
    reqPos('fy', 'fy'); reqNonNeg('cover', L('Cover', '保護層'));
    reqPos('hw', 'hw'); reqPos('riser', 'R'); reqPos('going', 'G'); reqPos('nTreads', 'n');
    reqNonNeg('Lland1_m', 'L1'); reqNonNeg('Lland2_m', 'L2');
    reqNonNeg('finishes_kPa', L('Finishes', '飾面恒載')); reqNonNeg('qk_kPa', 'Qk');
    reqPos('spacingMain', 's_main'); reqPos('spacingTop', 's_top'); reqPos('spacingDist', 's_dist');
  } else {
    reqPos('fy', 'fy'); reqNonNeg('cover', L('Cover', '保護層')); reqPos('gammaW', 'γw');
    reqPos('Lx_m', 'Lx'); reqPos('Ly_m', 'Ly'); reqPos('H_m', 'H'); reqPos('Hw_m', 'Hw');
    reqPos('tw', 'tw'); reqPos('tb', 'tb');
    reqPos('vertSpacing', 's_v'); reqPos('horizSpacing', 's_h'); reqPos('baseSpacing', 's_b');
    if (Number.isFinite(d.Hw_m) && Number.isFinite(d.H_m) && d.Hw_m > d.H_m) {
      errs.push(L('Water depth Hw cannot exceed wall height H', '設計水深 Hw 不可大於池壁高度 H'));
    }
    if (Number.isFinite(d.tw) && Number.isFinite(d.cover) && d.tw - d.cover - d.vertDia - d.horizDia / 2 <= 40) {
      errs.push(L('Wall effective depth dh must be > 40 mm', '池壁有效高度 dh 必須大於 40 mm'));
    }
  }
  return errs;
}

function renderInvalidInputState(errors) {
  const isZh = state.lang === 'zh';
  const btnEx = $('btnExportExcel');
  const btnPr = $('btnPrint');
  if (btnEx) btnEx.disabled = true;
  if (btnPr) btnPr.disabled = true;

  $('statusBannerWrap').innerHTML = `
    <div class="status-banner fail">
      <div class="status-left">
        <div class="status-pill">${isZh ? '輸入無效' : 'INVALID INPUT'}</div>
        <div>
          <div class="status-title">${isZh ? '請檢查空白或無效的數值輸入' : 'Invalid or Missing Numeric Inputs'}</div>
          <div class="status-sub">${errors.join(' · ')}</div>
        </div>
      </div>
    </div>
  `;
  $('overviewGrid').innerHTML = '';
  $('checksGrid').innerHTML = '';
}

function getModuleWarnings(mod, d) {
  const isZh = state.lang === 'zh';
  const L = (en, zh) => (isZh ? zh : en);
  const w = [];
  if (Number.isFinite(d.cover) && d.cover < 20) {
    w.push(L(`Nominal cover (${d.cover} mm) is below typical HK CoP 2013 minimum durability cover (≥ 25 mm).`, `保護層 (${d.cover} mm) 低於香港混凝土守則一般最小耐久性要求 (≥ 25 mm)。`));
  }
  if (mod === 'beam') {
    if (Number.isFinite(d.bw) && d.bw > 3000) w.push(L(`Beam width bw = ${d.bw} mm is unusually large — verify input units (mm).`, `梁寬 bw = ${d.bw} mm 偏大，請確認單位是否為 mm。`));
    if (Number.isFinite(d.h) && d.h > 4000) w.push(L(`Beam depth h = ${d.h} mm is unusually large — verify input units (mm).`, `梁高 h = ${d.h} mm 偏大，請確認單位是否為 mm。`));
    if (Number.isFinite(d.M_kNm) && d.M_kNm < 0) w.push(L(`Hogging moment (M = ${d.M_kNm} kNm): top bars checked in tension, bottom bars in compression.`, `負彎矩 (M = ${d.M_kNm} kNm)：已切換為面筋受拉、底筋受壓計算。`));
  } else if (mod === 'tank') {
    if (Number.isFinite(d.tw) && d.tw > 2000) w.push(L(`Wall thickness tw = ${d.tw} mm is unusually large — verify input units (mm).`, `池壁厚 tw = ${d.tw} mm 偏大，請確認單位是否為 mm。`));
    if (Number.isFinite(d.tb) && d.tb > 2500) w.push(L(`Base thickness tb = ${d.tb} mm is unusually large — verify input units (mm).`, `底板厚 tb = ${d.tb} mm 偏大，請確認單位是否為 mm。`));
  } else if (mod === 'column' && ((Number.isFinite(d.b) && d.b > 3000) || (Number.isFinite(d.h) && d.h > 3000))) {
    w.push(L('Column dimension > 3000 mm is unusually large — verify input units (mm).', '柱截面尺寸 > 3000 mm 偏大，請確認單位是否為 mm。'));
  } else if (mod === 'circol' && Number.isFinite(d.D) && d.D > 4000) {
    w.push(L(`Column diameter D = ${d.D} mm is unusually large — verify input units (mm).`, `圓柱直徑 D = ${d.D} mm 偏大，請確認單位是否為 mm。`));
  }
  return w;
}

const ZH_PHRASES = [
  // Module check card titles (1..6)
  ['Flexural Capacity (Bending)', '抗彎承載力驗算 (Bending)'],
  ['Shear Capacity & Links', '抗剪承載力與箍筋驗算'],
  ['Torsion & Combined Shear-Torsion Design', '抗扭與剪扭共同作用設計'],
  ['Deflection Control (Span/Depth)', '撓度控制檢核 (跨高比 L/d)'],
  ['Crack Control, Bar Spacing & Anchorage', '裂縫控制、鋼筋間距與錨固'],
  ['Short-Span Flexure (X-Direction)', '短跨抗彎設計 (X 向)'],
  ['Long-Span / Distribution Steel (Y-Direction)', '長跨／分佈筋設計 (Y 向)'],
  ['Solid Slab Shear (No Links)', '樓板無箍筋抗剪驗算'],
  ['Deflection Control & Bar Spacing Limits', '撓度控制與鋼筋間距限值'],
  ['Slenderness Classification & Additional Moments', '長細比分類與二階附加彎矩'],
  ['Slenderness Classification & Resultant Design Moment', '長細比分類與合成設計彎矩'],
  ['Biaxial Bending & Exact Strain-Compatibility N–M Check', '雙向壓彎與應變協調 N–M 驗算'],
  ['Exact Circular-Segment Strain-Compatibility N–M Check', '精確圓缺應變協調 N–M 驗算'],
  ['Column Shear Check (Axial-Compression Enhanced)', '柱抗剪驗算 (軸壓增強)'],
  ['Circular Column Shear Check (Axial-Compression Enhanced)', '圓形柱抗剪驗算 (軸壓增強)'],
  ['HK CoP Concrete 2013 Circular Column Detailing', '香港混凝土守則 2013 圓形柱構造檢核'],
  ['HK CoP Concrete 2013 Column Detailing', '香港混凝土守則 2013 柱構造檢核'],
  ['In-Plane Combined Axial & Bending (N, M_in)', '平面內壓彎組合驗算 (N, M_in)'],
  ['Out-of-Plane Axial, Slenderness & Transverse Bending', '平面外軸壓、長細比與橫向彎矩'],
  ['In-Plane Horizontal Shear Check', '平面內水平抗剪驗算'],
  ['HK Wall Detailing & Slenderness Limits', '香港剪力牆構造與長細比限值'],
  ['Column Face Shear Stress (v0 ≤ vmax)', '柱邊最大剪應力驗算 (v0 ≤ vmax)'],
  ['Basic Perimeter u1 (1.5d) & Punching Shear Links', '基本周界 u1 (1.5d) 與抗沖切箍筋'],
  ['Successive Outer Control Perimeters (Spaced at 0.75d)', '外圍連續控制周界檢核 (間距 0.75d)'],
  ['SLS Soil Bearing Pressure, Eccentricity & Uplift Check', 'SLS 地基承載力、偏心與上拔驗算'],
  ['ULS Flexural Design at Column Faces (All 4 Faces Checked)', 'ULS 柱邊抗彎配筋設計 (四面全檢)'],
  ['ULS One-Way Beam Shear Check (at 1.0d from Column Faces)', 'ULS 單向梁式抗剪驗算 (柱邊 1.0d)'],
  ['ULS Two-Way Punching Shear (Column Face u0 & Clipped 1.5d Perimeter u1)', 'ULS 雙向沖切驗算 (柱邊 u0 與截斷周界 u1)'],
  ['Anchorage Length, Rebar Banding & Spacing Detailing', '錨固長度、鋼筋集中佈置與間距構造'],
  ['Staircase Geometry & Sloped Dead / Live Loading', '樓梯幾何尺寸與斜板恒／活荷載'],
  ['3-Segment Static Analysis (Reactions, Zero-Shear x0 & Moments)', '三段式靜力分析 (反力、零剪力點與彎矩)'],
  ['Waist Slab Flexure — Midspan Bottom, Support Top & Distribution Steel', '腰板抗彎 — 跨中底筋、支座面筋與分佈筋'],
  ['Waist Slab Shear Check (No Shear Links)', '腰板無箍筋抗剪驗算'],
  ['Deflection Control Check (Span / Effective Depth)', '撓度控制檢核 (跨度／有效高度)'],
  ['Anchorage Length, Bar Spacing & Re-Entrant Throat Detailing', '錨固長度、鋼筋間距與內凹角構造'],
  ['Hydrostatic Liquid Pressure & Two-Way Tank Wall Analysis', '靜水壓力與雙向池壁分析'],
  ['ULS Flexural & Direct Tension Design (Wall & Base Continuity)', 'ULS 抗彎與直接拉力設計 (池壁與底板連續)'],
  ['ULS Wall Base Shear Check (No Shear Links)', 'ULS 池壁底部抗剪驗算 (無箍筋)'],
  ['SLS Flexural Crack Width Check (Watertightness Control)', 'SLS 抗彎裂縫寬度驗算 (抗滲控制)'],
  ['BS 8007 Early Thermal Cracking, Durability & Detailing', 'BS 8007 早期溫縮、耐久性與構造檢核'],
  // Banner KPIs & common labels
  ['EFF. DEPTH D', '有效高度 D'], ['EFF. DEPTH d', '有效高度 d'], ['Eff. Depth d', '有效高度 d'],
  ['BOT STEEL', '底層主筋'], ['Bot Steel', '底層主筋'],
  ['TOP STEEL', '面層鋼筋'], ['Top Steel', '面層鋼筋'],
  ['LINKS', '箍筋'], ['Links', '箍筋'],
  ['CAPACITY', '儲水容量'], ['Capacity', '儲水容量'],
  ['MAX CRACK WK', '最大裂縫 wk'], ['Max Crack wk', '最大裂縫 wk'],
  ['WALL STEEL (E.F.)', '池壁配筋 (每面)'], ['Wall Steel (E.F.)', '池壁配筋 (每面)'],
  ['Singly Reinforced', '單筋截面'], ['Doubly Reinforced', '雙筋截面'],
  ['Hogging (Top Tension)', '負彎矩 (面筋受拉)'],
  ['Mode', '計算模式'], ['Lever Arm z', '內力臂 z'], ['Shear v / vc', '剪應力 v / vc'],
  ['Torsion vt / vtu', '扭剪應力 vt / vtu'], ['L/d Actual / Allow', '實配／容許跨高比'],
  ['Anchorage lbd', '錨固長度 lbd'], ['Storage Volume', '有效儲水量'],
  ['Aspect Ratio L/H', '長高比 L/H'], ['Hydrostatic p (SLS/ULS)', '靜水壓力 p (SLS/ULS)'],
  ['Wall Shear v / vc', '池壁剪應力 v / vc'], ['Crack wk (V / H)', '裂縫寬度 wk (豎／水平)'],
  ['Punching Perimeters (Plan)', '沖切控制周界 (平面圖)'],
  ['Water Tank Section & Plan (CAD)', '水缸剖面與平面圖 (CAD)'],
  ['Staircase Elevation & Rebar Detail', '樓梯立面與配筋大樣'],
  ['Footings Plan & Elevation (CAD)', '獨立基礎平面與立面圖 (CAD)'],
  ['Footing Plan & Elevation (CAD)', '獨立基礎平面與立面圖 (CAD)'],
  ['Flexure (Cl. 6.1.2.4)', '抗彎驗算 (Cl. 6.1.2.4)'],
  ['Shear (Cl. 6.1.2.5)', '抗剪驗算 (Cl. 6.1.2.5)'],
  ['Deflection (Tbl. 7.3–7.5)', '撓度驗算 (表 7.3–7.5)'],
  ['Bar Spacing / Cracking (Cl. 7.2)', '鋼筋間距／裂縫控制 (Cl. 7.2)'],
  ['Torsion & Shear-Torsion (Cl. 6.3)', '抗扭與剪扭 (Cl. 6.3)'],
  ['ULS Flexure (Wall & Base)', 'ULS 抗彎 (池壁與底板)'],
  ['Materials & Cover', '材料與保護層'], ['Materials & Durability', '材料與耐久性'],
  ['Provided Reinforcement', '實配鋼筋'], ['Factored Actions (ULS)', '設計內力 (ULS)'],
  ['Beam Geometry', '梁幾何尺寸'], ['Tank Geometry', '水缸尺寸']
];

function localizeResultsToZh() {
  if (state.lang !== 'zh') return;
  const targets = [$('statusBannerWrap'), $('overviewGrid'), $('checksGrid')].filter(Boolean);
  for (const root of targets) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        if (p.closest('.formula-eq, .formula-sub, .ur-num, .clause-tag')) return NodeFilter.FILTER_REJECT;
        if (!node.nodeValue || !/[A-Za-z]/.test(node.nodeValue)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let node;
    while ((node = walker.nextNode())) {
      let s = node.nodeValue;
      for (const [en, zh] of ZH_PHRASES) {
        if (s.includes(en)) s = s.split(en).join(zh);
      }
      if (s !== node.nodeValue) node.nodeValue = s;
    }
  }
}

// ==================== MAIN CALCULATION & RENDERING ====================
function recalculateAndRender() {
  const mod = state.activeModule;
  const d = state[mod];
  const now = new Date().toISOString().slice(0, 10);
  $('printMeta').innerHTML = `Ref: <strong>${escHtml(d.ref || mod.toUpperCase())}</strong><br/>Date: ${now}`;

  const errs = validateModuleInputs(mod, d);
  if (errs.length > 0) {
    renderInvalidInputState(errs);
    return;
  }
  const btnEx = $('btnExportExcel');
  const btnPr = $('btnPrint');
  if (btnEx) btnEx.disabled = false;
  if (btnPr) btnPr.disabled = false;

  try {
    if (mod === 'beam') renderBeamResults(d, checkBeamCoP2013(d));
    else if (mod === 'slab') renderSlabResults(d, checkSlabCoP2013(d));
    else if (mod === 'column') renderColumnResults(d, checkColumnCoP2013(d));
    else if (mod === 'circol') renderCircularColumnResults(d, checkCircularColumnCoP2013(d));
    else if (mod === 'wall') renderWallResults(d, checkWallCoP2013(d));
    else if (mod === 'punching') renderPunchingResults(d, checkPunchingCoP2013(d));
    else if (mod === 'footing') renderFootingResults(d, checkFootingCoP2013(d));
    else if (mod === 'stair') renderStairResults(d, checkStairCoP2013(d));
    else renderWaterTankResults(d, checkWaterTankCoP2013(d));

    const warns = getModuleWarnings(mod, d);
    if (warns.length > 0) {
      const lbl = state.lang === 'zh' ? '工程提示：' : 'Engineering Notice:';
      $('statusBannerWrap').insertAdjacentHTML('beforeend', `<div class="warn-strip"><strong>${lbl}</strong>${warns.map(escHtml).join(' · ')}</div>`);
    }
    localizeResultsToZh();
  } catch (err) {
    if (btnEx) btnEx.disabled = true;
    if (btnPr) btnPr.disabled = true;
    const isZh = state.lang === 'zh';
    $('statusBannerWrap').innerHTML = `
      <div class="status-banner fail">
        <div class="status-left">
          <div class="status-pill">${isZh ? '計算錯誤' : 'CALC ERROR'}</div>
          <div>
            <div class="status-title">${isZh ? '計算過程發生異常，請檢查輸入數值' : 'Calculation Failed — Check Input Values'}</div>
            <div class="status-sub">${escHtml(err && err.message ? err.message : String(err))}</div>
          </div>
        </div>
      </div>
    `;
    $('overviewGrid').innerHTML = '';
    $('checksGrid').innerHTML = '';
  }
}

function renderBanner(title, res, kpis) {
  const pass = res.summary.pass;
  const uCls = urClass(res.summary.maxUR);
  $('statusBannerWrap').innerHTML = `
    <div class="status-banner ${pass ? '' : 'fail'}">
      <div class="status-left">
        <div class="status-pill">${pass ? t('statusPass') : t('statusFail')}</div>
        <div>
          <div class="status-title">${escHtml(title)}</div>
          <div class="status-sub">${t('governingCheck')}: <strong class="mono">${escHtml(res.summary.governingCheck)}</strong></div>
        </div>
      </div>
      <div class="kpi-strip">
        <div class="kpi-item">
          <div class="kpi-label">${t('maxRatio')}</div>
          <div class="kpi-val ${uCls}">${res.summary.maxUR > 9.9 ? '>999%' : (res.summary.maxUR * 100).toFixed(1) + '%'}</div>
        </div>
        ${kpis.map(([lbl, val]) => `
          <div class="kpi-item">
            <div class="kpi-label">${escHtml(lbl)}</div>
            <div class="kpi-val">${escHtml(val)}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

// -------------------- BEAM VIEW (DETAILED HKBD CALCULATION SHEET) --------------------
function renderBeamResults(d, res) {
  const g = res.geometry, fl = res.flexure, sh = res.shear, tor = res.torsion, df = res.deflection, dt = res.detailing, fs = res.formulaSheets;
  renderBanner(
    `${d.ref} — ${g.bw}×${g.h}${g.beamType === 'flanged' ? ` (bf=${g.bf})` : ''} C${d.fcu}`,
    res,
    [['Eff. Depth d', `${g.d} mm`], ['Bot Steel', `${d.nBot}T${d.diaBot}`], ['Links', `${d.linkLegs}L-T${d.linkDia}@${d.linkSpacing}`]]
  );

  const summaryBoxes = [
    ['Mode', fl.mode.split('(')[0].trim(), ''],
    ['K / K\'', `${fl.K} / ${fl.kPrime}`, ''],
    ['Lever Arm z', fl.z, `mm (${fl.zOverD}d)`],
    ['As,req / prov', `${fl.AsDesignReq} / ${fl.AsProv}`, 'mm²'],
    ['As\',req / prov', `${fl.AsPrimeReq} / ${fl.AsPrimeProv}`, 'mm²'],
    ['Shear v / vc', `${sh.v} / ${sh.vc}`, 'MPa'],
    ['Torsion vt / vtu', tor.active ? `${tor.vt} / ${tor.vtu}` : '0 / ' + tor.vtu, 'MPa'],
    ['L/d Actual / Allow', `${df.actualSpanDepth} / ${df.allowSpanDepth}`, ''],
    ['Anchorage lbd', dt.lbdBot_mm, `mm (${Math.round(dt.lbdBot_mm / d.diaBot)}Ø)`]
  ];

  $('overviewGrid').innerHTML = `
    <div class="card">
      <div class="card-header"><h2 class="card-title">${t('cadTitle')}</h2><span class="clause-tag">C${d.fcu} / T${d.fy}</span></div>
      ${renderBeamSVG(d, res)}
    </div>
    <div class="card">
      <div class="card-header"><h2 class="card-title">${t('summaryTitle')}</h2><span class="clause-tag">HK CoP 2013 Cl. 6.1.2 &amp; 6.3</span></div>
      <div class="props-grid">
        ${summaryBoxes.map(([k, v, u]) => `<div class="prop-box"><div class="prop-name">${k}</div><div class="prop-val">${v} <span class="prop-unit">${u}</span></div></div>`).join('')}
      </div>
      <div class="print-only-block" style="margin-top:10px;">
        <table class="calc-table">
          <tr><td><strong>Materials &amp; Cover</strong></td><td>fcu = C${d.fcu}, fy = ${d.fy} MPa, fyv = ${d.fyv} MPa, cover = ${d.cover} mm</td></tr>
          <tr><td><strong>Beam Geometry</strong></td><td>${g.beamType === 'flanged' ? `Flanged: bw=${g.bw}, bf=${g.bf}, hf=${g.hf}` : `Rectangular: bw=${g.bw}`}, h = ${g.h} mm, Span L = ${g.span_m} m (${d.support})</td></tr>
          <tr><td><strong>Factored Actions (ULS)</strong></td><td>M = ${d.M_kNm} kNm, V = ${d.V_kN} kN, T = ${d.T_kNm || 0} kNm</td></tr>
          <tr><td><strong>Provided Reinforcement</strong></td><td>Bot: ${d.nBot}T${d.diaBot} (${fl.AsProv} mm²), Top: ${d.nTop}T${d.diaTop} (${fl.AsPrimeProv} mm²), Links: ${d.linkLegs}L-T${d.linkDia}@${d.linkSpacing}</td></tr>
        </table>
      </div>
    </div>
  `;

  $('checksGrid').innerHTML = `
    <div class="check-card full-span ${fl.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>1. Flexural Capacity (Bending)</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.1.2.4 — λs=${res.material.lambdaS}, K'=${fl.kPrime}</div></div>${badgeHtml(fl.pass)}</div>
      ${urBarHtml(fl.ur)}
      <table class="calc-table">
        <tr><td>Moment Factor K = M / (b·d²·fcu)</td><td>${fl.K} (K' = ${fl.kPrime})</td></tr>
        <tr><td>Neutral Axis Depth x / Stress Block s</td><td>${fl.x} mm (${fl.xOverD}d) / ${fl.sDepth} mm</td></tr>
        <tr><td>Tension Steel As,req / As,min / As,prov</td><td>${fl.AsReq} / ${fl.AsMin} / <strong>${fl.AsProv} mm²</strong></td></tr>
        <tr><td>Comp. Steel As',req / As',prov</td><td>${fl.AsPrimeReq} / <strong>${fl.AsPrimeProv} mm²</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.flexure)}
      <div class="calc-note">${fl.mode}. Suggested economical bars: <strong>${fl.suggestedBot}</strong> (bot), <strong>${fl.suggestedTop}</strong> (top).</div>
    </div>

    <div class="check-card full-span ${sh.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>2. Shear Capacity &amp; Links</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.1.2.5 &amp; Table 6.3</div></div>${badgeHtml(sh.pass)}</div>
      ${urBarHtml(sh.ur)}
      <table class="calc-table">
        <tr><td>Design Shear Stress v = V / (bw·d)</td><td>${sh.v} N/mm² (vmax = ${sh.vMax})</td></tr>
        <tr><td>Concrete Shear Stress vc (Table 6.3)</td><td>${sh.vc} N/mm²</td></tr>
        <tr><td>Links Asv/sv Required / Provided</td><td>${sh.AsvSvReq} / <strong>${sh.AsvSvProv} mm²/mm</strong> (sv = ${sh.linkSpacing}/${sh.maxLinkSpacing} mm)</td></tr>
      </table>
      ${formulaBlockHtml(fs.shear)}
      <div class="calc-note">${sh.regime}</div>
    </div>

    <div class="check-card full-span ${tor.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>3. Torsion &amp; Combined Shear-Torsion Design</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.3 — Tables 6.17 &amp; 6.18</div></div>${tor.active ? badgeHtml(tor.pass) : `<span class="badge badge-info">N/A</span>`}</div>
      ${tor.active ? urBarHtml(tor.ur) : ''}
      <table class="calc-table">
        <tr><td>Torsional Stress vt / Threshold vt,min (Table 6.17)</td><td>${tor.vt} / ${tor.vtMin} N/mm² (Cage x₁×y₁ = ${tor.x1}×${tor.y1} mm)</td></tr>
        <tr><td>Combined Stress (v + vt) vs Ceiling vtu</td><td>${tor.vComb} / ${tor.vtu} N/mm²${tor.y1 < 550 ? ` (Small-sec lim = ${tor.smallSectionLim} MPa)` : ''}</td></tr>
        <tr><td>Torsion Links (Asv/sv)_tors / Combined Required / Prov</td><td>${tor.AsvSvTorsReq} / <strong>${tor.AsvSvCombReq}</strong> / ${sh.AsvSvProv} mm²/mm (sv ≤ ${tor.maxTorsLinkSpacing} mm)</td></tr>
        <tr><td>Longitudinal Torsion Steel As,tors / Total Long. Req vs Prov</td><td>${tor.AsTorsReq} mm² / <strong>${tor.AsLongTotalReq}</strong> vs ${tor.AsLongTotalProv} mm²</td></tr>
      </table>
      ${formulaBlockHtml(fs.torsion)}
      <div class="calc-note">${tor.regime}${tor.needsReinf ? ' Distribute As,tors evenly around link cage perimeter (≥1 bar at each corner, clear spacing ≤ 300 mm per Cl. 6.3.6).' : ''}</div>
    </div>

    <div class="check-card full-span ${df.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>4. Deflection Control (Span/Depth)</h3><div class="check-clause">HK CoP Concrete 2013 Section 7.3 — Tables 7.3, 7.4 &amp; 7.5</div></div>${badgeHtml(df.pass)}</div>
      ${urBarHtml(df.ur)}
      <table class="calc-table">
        <tr><td>Basic L/d × Mft × Mfc (${df.basicRatio} × ${df.Mft} × ${df.Mfc})</td><td>Allowable = <strong>${df.allowSpanDepth}</strong></td></tr>
        <tr><td>Actual L/d vs Allowable L/d</td><td>${df.actualSpanDepth} vs <strong>${df.allowSpanDepth}</strong> (fs = ${df.fs} MPa)</td></tr>
      </table>
      ${formulaBlockHtml(fs.deflection)}
    </div>

    <div class="check-card full-span ${dt.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>5. Crack Control, Bar Spacing &amp; Anchorage</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 7.2, Cl. 8.4 (Table 8.3) &amp; Cl. 9.2</div></div>${badgeHtml(dt.pass)}</div>
      <table class="calc-table">
        <tr><td>Single-Layer Clear Spacing vs Limits</td><td>${dt.clearSpacing} mm (Min ≥ ${dt.minClearSpacing}, Max ≤ ${dt.maxCrackSpacing} mm)</td></tr>
        <tr><td>Tension Anchorage Length lbd (T${d.diaBot})</td><td><strong>${dt.lbdBot_mm} mm</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.detailing)}
      ${dt.spacingCongested
        ? `<div class="calc-note fail">Congested single layer (${dt.clearSpacing} mm < ${dt.minClearSpacing} mm) — arrange bars in 2 layers or increase bw.</div>`
        : dt.spacingTooWide
        ? `<div class="calc-note warn">Clear spacing exceeds crack control limit (${dt.maxCrackSpacing} mm) — add more smaller bars.</div>`
        : `<div class="calc-note">Bar arrangement satisfies HK CoP Concrete 2013 minimum &amp; crack control spacing limits.</div>`
      }
    </div>
  `;
}

// -------------------- SLAB VIEW (DETAILED HKBD CALCULATION SHEET) --------------------
function renderSlabResults(d, res) {
  const g = res.geometry, ld = res.loading, fx = res.flexure.x, fyRes = res.flexure.y, sh = res.shear, df = res.deflection, dt = res.detailing, fs = res.formulaSheets;
  renderBanner(
    `${d.ref} — h=${g.h}mm (${g.slabType === 'two_way' ? 'Two-Way' : 'One-Way'}) C${d.fcu}`,
    res,
    [['Factored n', `${ld.n_kPa} kPa`], ['Short X', `T${d.diaX}-${d.spacingX}`], ['Long Y', `T${d.diaY}-${d.spacingY}`]]
  );

  const summaryBoxes = [
    ['ly / lx Ratio', g.aspectRatio, g.slabType === 'two_way' ? 'Two-Way' : 'One-Way'],
    ['Eff. Depth dx / dy', `${g.dx} / ${g.dy}`, 'mm'],
    ['Design UDL n', ld.n_kPa, 'kN/m²'],
    ['Msx (+ / −)', `${ld.MsxPos} / ${ld.MsxNeg}`, 'kNm/m'],
    ['Msy (+ / −)', `${ld.MsyPos} / ${ld.MsyNeg}`, 'kNm/m'],
    ['Edge Shear Vx', ld.Vx_kN_m, 'kN/m'],
    ['Suggested X', fx.suggested, ''],
    ['Suggested Y', fyRes.suggested, ''],
    ['L/d Actual / Allow', `${df.actualSpanDepth} / ${df.allowSpanDepth}`, '']
  ];

  $('overviewGrid').innerHTML = `
    <div class="card">
      <div class="card-header"><h2 class="card-title">${t('cadTitle')}</h2><span class="clause-tag">h = ${g.h} mm</span></div>
      ${renderSlabSVG(d, res)}
    </div>
    <div class="card">
      <div class="card-header"><h2 class="card-title">${t('summaryTitle')}</h2><span class="clause-tag">HK CoP 2013 Table 6.6</span></div>
      <div class="props-grid">
        ${summaryBoxes.map(([k, v, u]) => `<div class="prop-box"><div class="prop-name">${k}</div><div class="prop-val">${v} <span class="prop-unit">${u}</span></div></div>`).join('')}
      </div>
      <div class="print-only-block" style="margin-top:10px;">
        <table class="calc-table">
          <tr><td><strong>Materials &amp; Cover</strong></td><td>fcu = C${d.fcu}, fy = ${d.fy} MPa, cover = ${d.cover} mm</td></tr>
          <tr><td><strong>Slab Geometry</strong></td><td>${g.slabType === 'two_way' ? `Two-Way (${d.edgeCase})` : `One-Way (${d.oneWaySupport})`}, h = ${g.h} mm, lx = ${g.lx_m} m, ly = ${g.ly_m} m (ly/lx = ${g.aspectRatio})</td></tr>
          <tr><td><strong>Loading</strong></td><td>Dead Gk = ${d.gk_kPa} kPa, Imposed Qk = ${d.qk_kPa} kPa → n = ${ld.n_kPa} kPa</td></tr>
          <tr><td><strong>Provided Reinforcement</strong></td><td>Short X: T${d.diaX}-${d.spacingX} (${fx.AsProv} mm²/m), Long Y: T${d.diaY}-${d.spacingY} (${fyRes.AsProv} mm²/m)</td></tr>
        </table>
      </div>
    </div>
  `;

  $('checksGrid').innerHTML = `
    <div class="check-card full-span ${fx.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>1. Short-Span Flexure (X-Direction)</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.1.2.4 &amp; Table 6.6 (βsx+=${ld.betaSxPos}, βsx−=${ld.betaSxNeg})</div></div>${badgeHtml(fx.pass)}</div>
      ${urBarHtml(fx.ur)}
      <table class="calc-table">
        <tr><td>Governing Moment Msx</td><td>${fx.Mgov} kNm/m (K = ${fx.K}, zx = ${fx.z} mm)</td></tr>
        <tr><td>As,req / As,min / As,prov</td><td>${fx.AsReq} / ${res.flexure.AsMin} / <strong>${fx.AsProv} mm²/m</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.flexureX)}
      <div class="calc-note">Recommended short-span mesh: <strong>${fx.suggested}</strong></div>
    </div>

    <div class="check-card full-span ${fyRes.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>2. Long-Span / Distribution Steel (Y-Direction)</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.1.2.4 &amp; Cl. 9.3 (βsy+=${ld.betaSyPos}, βsy−=${ld.betaSyNeg})</div></div>${badgeHtml(fyRes.pass)}</div>
      ${urBarHtml(fyRes.ur)}
      <table class="calc-table">
        <tr><td>Governing Moment Msy</td><td>${fyRes.Mgov} kNm/m (dy = ${g.dy} mm, zy = ${fyRes.z} mm)</td></tr>
        <tr><td>As,req / As,min / As,prov</td><td>${fyRes.AsReq} / ${res.flexure.AsMin} / <strong>${fyRes.AsProv} mm²/m</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.flexureY)}
      <div class="calc-note">Recommended long-span / distribution: <strong>${fyRes.suggested}</strong></div>
    </div>

    <div class="check-card full-span ${sh.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>3. Solid Slab Shear (No Links)</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.1.3 &amp; Table 6.3</div></div>${badgeHtml(sh.pass)}</div>
      ${urBarHtml(sh.ur)}
      <table class="calc-table">
        <tr><td>Design Edge Shear Vx &amp; Stress v</td><td>${ld.Vx_kN_m} kN/m → ${sh.v} N/mm²</td></tr>
        <tr><td>Concrete Capacity vc (Table 6.3)</td><td><strong>${sh.vc} N/mm²</strong> (vmax=${sh.vMax})</td></tr>
      </table>
      ${formulaBlockHtml(fs.shear)}
    </div>

    <div class="check-card full-span ${df.pass && dt.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>4. Deflection Control &amp; Bar Spacing Limits</h3><div class="check-clause">HK CoP Concrete 2013 Tables 7.3–7.4 &amp; Cl. 9.3.1.1</div></div>${badgeHtml(df.pass && dt.pass)}</div>
      ${urBarHtml(df.ur)}
      <table class="calc-table">
        <tr><td>Basic L/d × Mft (${df.basicRatio} × ${df.Mft}) vs Actual lx/dx</td><td>Allow = <strong>${df.allowSpanDepth}</strong> vs Actual = ${df.actualSpanDepth}</td></tr>
        <tr><td>Spacing X / Y vs Max Limits</td><td>${dt.spacingX}/${dt.maxSpacingMain} mm &amp; ${dt.spacingY}/${dt.maxSpacingSec} mm</td></tr>
      </table>
      ${formulaBlockHtml(fs.deflection)}
    </div>
  `;
}

// -------------------- COLUMN VIEW (DETAILED HKBD CALCULATION SHEET) --------------------
function renderColumnResults(d, res) {
  const g = res.geometry, sl = res.slenderness, bx = res.biaxial, sh = res.shear, dt = res.detailing, fs = res.formulaSheets;
  renderBanner(
    `${d.ref} — ${g.b}×${g.h} C${d.fcu} (${sl.isSlender ? 'Slender' : 'Short'} ${g.bracing})`,
    res,
    [['Main Steel', `${res.rebar.totalBars}T${d.barDia} (${res.rebar.rhoPct}%)`], ['Ncap (Short)', `${Math.round(bx.Ncap_kN)} kN`], ['Biaxial Meq', `${bx.Meq_kNm} kNm`]]
  );

  $('overviewGrid').innerHTML = `
    <div class="card">
      <div class="card-header"><h2 class="card-title">${t('cadTitle')}</h2><span class="clause-tag">${res.rebar.totalBars}T${d.barDia} (ρ=${res.rebar.rhoPct}%)</span></div>
      ${renderColumnSVG(d, res)}
    </div>
    <div class="card">
      <div class="card-header"><h2 class="card-title">${t('nmChartTitle')}</h2><span class="clause-tag">${bx.biaxialAxis}</span></div>
      ${renderNMChartSVG(bx.activeEnv, bx.N_kN, bx.Meq_kNm, bx.biaxialAxis, bx.pass)}
      <div class="print-only-block" style="margin-top:8px;">
        <table class="calc-table">
          <tr><td><strong>Materials &amp; Geometry</strong></td><td>C${d.fcu}, fy=${d.fy}, fyv=${d.fyv}, c=${d.cover}mm; b×h=${g.b}×${g.h}mm, l0=${g.l0_m}m (${g.bracing}, βx=${g.betaX}, βy=${g.betaY})</td></tr>
          <tr><td><strong>Factored Actions (ULS)</strong></td><td>N = ${d.N_kN} kN, Mx = ${d.Mx_kNm} kNm, My = ${d.My_kNm} kNm, Vx = ${d.Vx_kN} kN</td></tr>
          <tr><td><strong>Provided Reinforcement</strong></td><td>${res.rebar.totalBars}T${d.barDia} (${res.rebar.Asc} mm², ρ=${res.rebar.rhoPct}%), Links: T${d.linkDia}@${d.linkSpacing} mm</td></tr>
        </table>
      </div>
    </div>
  `;

  $('checksGrid').innerHTML = `
    <div class="check-card full-span">
      <div class="check-top"><div class="check-title-wrap"><h3>1. Slenderness Classification &amp; Additional Moments</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.2.1.1, Cl. 6.2.1.2 &amp; Cl. 6.2.1.3</div></div><span class="badge ${sl.isSlender ? 'badge-warn' : 'badge-info'}">${sl.isSlender ? 'SLENDER' : 'SHORT'}</span></div>
      <table class="calc-table">
        <tr><td>Slenderness lex/h &amp; ley/b (Short Limit ≤ ${sl.shortLimit})</td><td>${sl.slendX} &amp; ${sl.slendY}</td></tr>
        <tr><td>Total Design Moments Mdes,x / Mdes,y</td><td><strong>${sl.MdesX} / ${sl.MdesY} kNm</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.slenderness)}
    </div>

    <div class="check-card full-span ${bx.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>2. Biaxial Bending &amp; Exact Strain-Compatibility N–M Check</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.2.1.4 &amp; Table 6.11</div></div>${badgeHtml(bx.pass)}</div>
      ${urBarHtml(bx.ur)}
      <table class="calc-table">
        <tr><td>Applied Axial N vs Ncap (Nuz = ${bx.Nuz_kN} kN)</td><td>${bx.N_kN} / ${bx.Ncap_kN} kN</td></tr>
        <tr><td>Equivalent Uniaxial Moment Meq vs Capacity Mcap(N)</td><td>${bx.Meq_kNm} / <strong>${bx.Mcap_kNm} kNm</strong> (β = ${bx.betaBiax})</td></tr>
      </table>
      ${formulaBlockHtml(fs.biaxial)}
    </div>

    <div class="check-card full-span ${sh.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>3. Column Shear Check (Axial-Compression Enhanced)</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.2.1.5 &amp; Table 6.3</div></div>${badgeHtml(sh.pass)}</div>
      ${urBarHtml(sh.ur)}
      <table class="calc-table">
        <tr><td>Shear Stress v vs Enhanced vc' (vmax = ${sh.vMax})</td><td>${sh.v} vs <strong>${sh.vcPrime} N/mm²</strong> (base vc=${sh.vcBase})</td></tr>
        <tr><td>Links Asv/sv Required / Provided</td><td>${sh.AsvSvReq} / ${sh.AsvSvProv} mm²/mm</td></tr>
      </table>
      ${formulaBlockHtml(fs.shear)}
    </div>

    <div class="check-card full-span ${dt.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>4. HK CoP Concrete 2013 Column Detailing</h3><div class="check-clause">Clause 9.5 (HK 0.8% Min Longitudinal Steel Rule)</div></div>${badgeHtml(dt.pass)}</div>
      <table class="calc-table">
        <tr><td>Longitudinal Steel Ratio ρ (0.8% – 6.0%, Cl. 9.5.1)</td><td><strong>${res.rebar.rhoPct}%</strong> (Asc = ${res.rebar.Asc} mm²)</td></tr>
        <tr><td>Link Diameter &amp; Spacing vs Limits</td><td>T${d.linkDia}@${d.linkSpacing} mm (≥T${dt.minLinkDia}, ≤${dt.maxLinkSp} mm)</td></tr>
      </table>
      ${formulaBlockHtml(fs.detailing)}
      ${dt.issues.length ? `<div class="calc-note fail">${dt.issues.join(' • ')}</div>` : `<div class="calc-note">Satisfies HK BD CoP Concrete 2013 Clause 9.5 column detailing requirements.</div>`}
    </div>
  `;
}

// -------------------- CIRCULAR COLUMN VIEW (DETAILED HKBD CALCULATION SHEET) --------------------
function renderCircularColumnResults(d, res) {
  const g = res.geometry, rb = res.rebar, sl = res.slenderness, nm = res.interaction, sh = res.shear, dt = res.detailing, fs = res.formulaSheets;
  const linkLabel = d.linkType === 'helix' ? 'Helical Spiral' : 'Circular Links';
  renderBanner(
    `${d.ref} — Ø${g.D}mm C${d.fcu} (${sl.isSlender ? 'Slender' : 'Short'} ${g.bracing})`,
    res,
    [['Main Steel', `${rb.totalBars}T${d.barDia} (${rb.rhoPct}%)`], ['Ncap (Short)', `${Math.round(nm.Ncap_kN)} kN`], ['Resultant Mdes', `${nm.Mdes_kNm} kNm`]]
  );

  $('overviewGrid').innerHTML = `
    <div class="card">
      <div class="card-header"><h2 class="card-title">${t('cadTitle')}</h2><span class="clause-tag">Ø${g.D} · ${rb.totalBars}T${d.barDia} (ρ=${rb.rhoPct}%)</span></div>
      ${renderCircularColumnSVG(d, res)}
    </div>
    <div class="card">
      <div class="card-header"><h2 class="card-title">${t('nmChartTitle')}</h2><span class="clause-tag">Circular Segment (Axisymmetric)</span></div>
      ${renderNMChartSVG(nm.env, nm.N_kN, nm.Mdes_kNm, 'Resultant M', nm.pass)}
      <div class="print-only-block" style="margin-top:8px;">
        <table class="calc-table">
          <tr><td><strong>Materials &amp; Geometry</strong></td><td>C${d.fcu}, fy=${d.fy}, fyv=${d.fyv}, c=${d.cover}mm; ØD=${g.D}mm (Ac=${g.Ac}mm², rs=${g.rs}mm), l0=${g.l0_m}m (${g.bracing}, βx=${g.betaX}, βy=${g.betaY})</td></tr>
          <tr><td><strong>Factored Actions (ULS)</strong></td><td>N = ${d.N_kN} kN, Mx = ${d.Mx_kNm} kNm, My = ${d.My_kNm} kNm, Vx = ${d.Vx_kN} kN, Vy = ${d.Vy_kN} kN</td></tr>
          <tr><td><strong>Provided Reinforcement</strong></td><td>${rb.totalBars}T${d.barDia} (${rb.Asc} mm², ρ=${rb.rhoPct}%), ${linkLabel}: T${d.linkDia}@${d.linkSpacing} mm (ρ_vol=${rb.rhoVolPct}%)</td></tr>
        </table>
      </div>
    </div>
  `;

  $('checksGrid').innerHTML = `
    <div class="check-card full-span">
      <div class="check-top"><div class="check-title-wrap"><h3>1. Slenderness Classification &amp; Resultant Design Moment</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.2.1.1, Cl. 6.2.1.2 &amp; Cl. 6.2.1.3</div></div><span class="badge ${sl.isSlender ? 'badge-warn' : 'badge-info'}">${sl.isSlender ? 'SLENDER' : 'SHORT'}</span></div>
      <table class="calc-table">
        <tr><td>Slenderness lex/D &amp; ley/D (Short Limit ≤ ${sl.shortLimit})</td><td>${sl.slendX} &amp; ${sl.slendY} (K = ${sl.K})</td></tr>
        <tr><td>Orthogonal Moments Mtot,x / Mtot,y (incl. Madd = ${sl.MaddX_kNm} / ${sl.MaddY_kNm})</td><td>${sl.MtotX} / ${sl.MtotY} kNm</td></tr>
        <tr><td>Resultant Vector Moment Mvec vs Mmin → Design Moment Mdes</td><td>${sl.Mvec_kNm} vs ${sl.Mmin_kNm} → <strong>${sl.Mdes_kNm} kNm</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.slenderness)}
    </div>

    <div class="check-card full-span ${nm.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>2. Exact Circular-Segment Strain-Compatibility N–M Check</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.1.2.4 (Fig. 6.1) &amp; Cl. 6.2.1.4</div></div>${badgeHtml(nm.pass)}</div>
      ${urBarHtml(nm.ur)}
      <table class="calc-table">
        <tr><td>Applied Axial N vs Short Cap Ncap (Squash Nuz = ${nm.Nuz_kN} kN)</td><td>${nm.N_kN} / ${nm.Ncap_kN} kN (Nbal = ${nm.Nbal_kN} kN)</td></tr>
        <tr><td>Resultant Design Moment Mdes vs Capacity Mcap(N)</td><td>${nm.Mdes_kNm} / <strong>${nm.Mcap_kNm} kNm</strong> (Mmax = ${nm.Mmax_kNm} kNm)</td></tr>
      </table>
      ${formulaBlockHtml(fs.interaction)}
    </div>

    <div class="check-card full-span ${sh.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>3. Circular Column Shear Check (Axial-Compression Enhanced)</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.2.1.5 &amp; Table 6.3 (bv,eff = πD/4, deff = R + 2rs/π)</div></div>${badgeHtml(sh.pass)}</div>
      ${urBarHtml(sh.ur)}
      <table class="calc-table">
        <tr><td>Resultant Shear Vres &amp; Effective Shear Section (bv,eff × deff)</td><td>${sh.Vres_kN} kN on ${sh.bvEff} × ${sh.dEff} mm</td></tr>
        <tr><td>Shear Stress v vs Enhanced vc' (vmax = ${sh.vMax})</td><td>${sh.v} vs <strong>${sh.vcPrime} N/mm²</strong> (base vc=${sh.vcBase})</td></tr>
        <tr><td>${linkLabel} (Asv/sv) Required / Effective Provided (π/2·Alink/sv)</td><td>${sh.AsvSvReq} / <strong>${sh.AsvSvProv} mm²/mm</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.shear)}
    </div>

    <div class="check-card full-span ${dt.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>4. HK CoP Concrete 2013 Circular Column Detailing</h3><div class="check-clause">Clause 9.5 &amp; Clause 8.2 (Min 6 Bars, 0.8%–6.0%, Congestion &amp; Confinement)</div></div>${badgeHtml(dt.pass)}</div>
      <table class="calc-table">
        <tr><td>Longitudinal Bars &amp; Steel Ratio ρ (n ≥ 6, 0.8% – 6.0%)</td><td><strong>${rb.totalBars}T${d.barDia} (${rb.rhoPct}%)</strong> (Asc = ${rb.Asc} mm²)</td></tr>
        <tr><td>Circumferential Clear Bar Spacing vs Min Limit</td><td>${dt.clearBarSpacing} mm (c/c = ${rb.chordSpacing} mm, min ≥ ${dt.minClearSpacing} mm)</td></tr>
        <tr><td>${linkLabel} Ø &amp; Spacing/Pitch vs Limits (Confinement ρ_vol)</td><td>T${d.linkDia}@${d.linkSpacing} mm (≥T${dt.minLinkDia}, ≤${dt.maxLinkSp} mm, ρ_vol=${rb.rhoVolPct}%)</td></tr>
      </table>
      ${formulaBlockHtml(fs.detailing)}
      ${dt.issues.length ? `<div class="calc-note fail">${dt.issues.join(' • ')}</div>` : `<div class="calc-note">Satisfies HK BD CoP Concrete 2013 Clause 9.5 circular column detailing &amp; bar spacing requirements.</div>`}
    </div>
  `;
}

// -------------------- WALL VIEW (DETAILED HKBD CALCULATION SHEET) --------------------
function renderWallResults(d, res) {
  const g = res.geometry, sl = res.slenderness, ip = res.inPlane, op = res.outOfPlane, sh = res.shear, dt = res.detailing, fs = res.formulaSheets;
  renderBanner(
    `${d.ref} — ${g.hw}×${g.Lw} C${d.fcu} (${sl.isSlender ? 'Slender' : 'Stocky'} ${g.bracing})`,
    res,
    [['Vert Steel', `2L-T${d.vertDia}-${d.vertSpacing} (${res.rebar.rhoVertPct}%)`], ['Horiz Steel', `2L-T${d.horizDia}-${d.horizSpacing} (${res.rebar.rhoHorizPct}%)`], ['le / hw', `${sl.slenderness}`]]
  );

  $('overviewGrid').innerHTML = `
    <div class="card">
      <div class="card-header"><h2 class="card-title">${t('cadTitle')} (Plan)</h2><span class="clause-tag">hw=${g.hw} × Lw=${g.Lw}</span></div>
      ${renderWallSVG(d, res)}
    </div>
    <div class="card">
      <div class="card-header"><h2 class="card-title">In-Plane ${t('nmChartTitle')}</h2><span class="clause-tag">Distributed 2L Bars</span></div>
      ${renderNMChartSVG(ip.envIn, ip.N_kN, ip.Min_kNm, 'In-Plane M', ip.pass)}
      <div class="print-only-block" style="margin-top:8px;">
        <table class="calc-table">
          <tr><td><strong>Materials &amp; Geometry</strong></td><td>C${d.fcu}, fy=${d.fy}, c=${d.cover}mm; hw×Lw=${g.hw}×${g.Lw}mm, l0=${g.l0_m}m (${g.bracing}, β=${g.beta})</td></tr>
          <tr><td><strong>Factored Actions (ULS)</strong></td><td>N = ${d.N_kN} kN, M_in = ${d.Min_kNm} kNm, M_out = ${d.Mout_kNm_m} kNm/m, V = ${d.V_kN} kN</td></tr>
          <tr><td><strong>Provided Reinforcement</strong></td><td>Vert: 2L-T${d.vertDia}-${d.vertSpacing} (${res.rebar.rhoVertPct}%), Horiz: 2L-T${d.horizDia}-${d.horizSpacing} (${res.rebar.rhoHorizPct}%)</td></tr>
        </table>
      </div>
    </div>
  `;

  $('checksGrid').innerHTML = `
    <div class="check-card full-span ${ip.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>1. In-Plane Combined Axial &amp; Bending (N, M_in)</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.2.2 (Exact Multi-Bar Strain Compatibility)</div></div>${badgeHtml(ip.pass)}</div>
      ${urBarHtml(ip.ur)}
      <table class="calc-table">
        <tr><td>Applied Axial N / In-Plane M_in</td><td>${ip.N_kN} kN / ${ip.Min_kNm} kNm (Nuz = ${ip.Nuz_kN} kN)</td></tr>
        <tr><td>In-Plane Moment Capacity Mcap,in(N)</td><td><strong>${ip.McapIn_kNm} kNm</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.inPlane)}
    </div>

    <div class="check-card full-span ${op.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>2. Out-of-Plane Axial, Slenderness &amp; Transverse Bending</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.2.2.1, Cl. 6.2.2.3 &amp; Cl. 6.2.2.4</div></div>${badgeHtml(op.pass)}</div>
      ${urBarHtml(op.ur)}
      <table class="calc-table">
        <tr><td>Axial per Meter nw vs Braced Simple Cap</td><td>${op.Nw_kN_m} / ${op.nwSimpleCap_kN_m} kN/m (le/hw = ${sl.slenderness})</td></tr>
        <tr><td>Design M_out vs Out-of-Plane Capacity Mcap,out</td><td>${op.MdesOut_kNm_m} / <strong>${op.McapOut_kNm_m} kNm/m</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.outOfPlane)}
    </div>

    <div class="check-card full-span ${sh.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>3. In-Plane Horizontal Shear Check</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.1.2.5 (d_eff = 0.8·Lw)</div></div>${badgeHtml(sh.pass)}</div>
      ${urBarHtml(sh.ur)}
      <table class="calc-table">
        <tr><td>Shear Stress v vs Enhanced vc,wall (vmax = ${sh.vMax})</td><td>${sh.v} vs <strong>${sh.vcWall} N/mm²</strong></td></tr>
        <tr><td>Horizontal Steel Ash/sh Req / Prov</td><td>${sh.AshSvReq} / <strong>${sh.AshSvProv} mm²/mm</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.shear)}
    </div>

    <div class="check-card full-span ${dt.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>4. HK Wall Detailing &amp; Slenderness Limits</h3><div class="check-clause">HK CoP Concrete 2013 Clause 9.6 &amp; Cl. 6.2.2.1</div></div>${badgeHtml(dt.pass, dt.needsLinks)}</div>
      <table class="calc-table">
        <tr><td>Vertical ρv (0.40–4.00%) / Horizontal ρh (≥ 0.25%)</td><td><strong>${res.rebar.rhoVertPct}%</strong> / <strong>${res.rebar.rhoHorizPct}%</strong></td></tr>
        <tr><td>Slenderness le/hw (≤ ${sl.maxSlendLimit}) &amp; Spacing (≤ ${dt.maxBarSp} mm)</td><td>${sl.slenderness} · V@${d.vertSpacing} / H@${d.horizSpacing} mm</td></tr>
      </table>
      ${formulaBlockHtml(fs.detailing)}
      ${dt.issues.length ? `<div class="calc-note fail">${dt.issues.join(' • ')}</div>`
        : dt.needsLinks ? `<div class="calc-note warn">ρv > 2.0%: Provide transverse links through wall thickness per Clause 9.6.4.</div>`
        : `<div class="calc-note">Satisfies HK BD CoP Concrete 2013 Clause 9.6 wall detailing limits.</div>`
      }
    </div>
  `;
}

// -------------------- PUNCHING SHEAR VIEW (DETAILED HKBD CALCULATION SHEET) --------------------
function renderPunchingResults(d, res) {
  const g = res.geometry, f = res.forces, fa = res.face, p1 = res.perimeter1, fs = res.formulaSheets;
  renderBanner(
    `${d.ref} — Slab h=${g.h}mm, ${g.colLocation} ${g.colShape === 'circular' ? `Ø${g.cx}` : `${g.cx}×${g.cy}`} C${d.fcu}`,
    res,
    [['Veff (β·V)', `${f.Veff_kN} kN (β=${f.beta})`], ['v1 / vc', `${p1.v1} / ${p1.vc} MPa`], ['Link Rings', p1.needsLinks ? `${p1.totalReinforcedPerimeters} rings` : 'None Req.']]
  );

  const summaryBoxes = [
    ['Avg Eff. Depth d', g.d, 'mm'],
    ['Avg Top Steel ρ', `${g.rhoAvg}%`, '(√(ρx·ρy))'],
    ['Face Perim u0', g.u0, 'mm'],
    ['Crit. Perim u1', g.u1, 'mm (at 1.5d)'],
    ['Face Shear v0', fa.v0, `MPa (≤${fa.vMax})`],
    ['Crit. Shear v1', p1.v1, `MPa (vc=${p1.vc})`],
    ['2·vc Limit', p1.twoVc, 'MPa'],
    ['ΣAsv Req / Prov', `${p1.AsvReq1} / ${p1.AsvProvPerPerim}`, 'mm²/ring'],
    ['Reinforced Rings', p1.totalReinforcedPerimeters, p1.needsLinks ? '@ 0.75d' : 'Not Req.']
  ];

  $('overviewGrid').innerHTML = `
    <div class="card">
      <div class="card-header"><h2 class="card-title">Punching Perimeters (Plan)</h2><span class="clause-tag">Cl. 6.1.5</span></div>
      ${renderPunchingSVG(d, res)}
    </div>
    <div class="card">
      <div class="card-header"><h2 class="card-title">${t('summaryTitle')}</h2><span class="clause-tag">HK CoP 2013 Cl. 6.1.5</span></div>
      <div class="props-grid">
        ${summaryBoxes.map(([k, v, u]) => `<div class="prop-box"><div class="prop-name">${k}</div><div class="prop-val">${v} <span class="prop-unit">${u}</span></div></div>`).join('')}
      </div>
      <div class="print-only-block" style="margin-top:10px;">
        <table class="calc-table">
          <tr><td><strong>Materials &amp; Slab</strong></td><td>C${d.fcu}, fyv=${d.fyv} MPa, cover=${d.cover} mm, Flat Slab h=${g.h} mm (d=${g.d} mm)</td></tr>
          <tr><td><strong>Column &amp; Loads</strong></td><td>${g.colLocation} ${g.colShape} (${g.cx}×${g.cy} mm), V = ${f.V_kN} kN, Mt = ${f.Mt_kNm} kNm → β = ${f.beta}</td></tr>
          <tr><td><strong>Reinforcement</strong></td><td>Top Mesh: T${d.diaX}-${d.spacingX} / T${d.diaY}-${d.spacingY} (ρ=${g.rhoAvg}%); Links: ${d.linksPerPerim}-T${d.linkDia}/ring</td></tr>
        </table>
      </div>
    </div>
  `;

  const outerRows = p1.outerPerimeters.length
    ? p1.outerPerimeters.map(o => `<tr><td>Outer Ring +${o.step} (${o.distFromFace_d}d, u=${o.u_mm}mm)</td><td>v = ${o.v} MPa → <strong>${o.needsReinf ? 'Links Req.' : 'OK (≤ vc)'}</strong></td></tr>`).join('')
    : `<tr><td>Outer Perimeters</td><td>No outer shear link rings required.</td></tr>`;

  $('checksGrid').innerHTML = `
    <div class="check-card full-span ${fa.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>1. Column Face Shear Stress (v0 ≤ vmax)</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.1.5.6 &amp; Cl. 6.1.5.7(b)</div></div>${badgeHtml(fa.pass)}</div>
      ${urBarHtml(fa.ur)}
      <table class="calc-table">
        <tr><td>Effective Load Veff = β · V</td><td>${f.beta} × ${f.V_kN} = <strong>${f.Veff_kN} kN</strong></td></tr>
        <tr><td>Column Face Perimeter u0 &amp; Stress v0 vs vmax</td><td>u0 = ${g.u0} mm → ${fa.v0} vs <strong>${fa.vMax} N/mm²</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.face)}
    </div>

    <div class="check-card full-span ${p1.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>2. Basic Perimeter u1 (1.5d) &amp; Punching Shear Links</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.1.5.6 &amp; Cl. 6.1.5.7</div></div>${badgeHtml(p1.pass)}</div>
      ${urBarHtml(p1.ur)}
      <table class="calc-table">
        <tr><td>Critical Stress v1 vs vc / 2·vc</td><td>${p1.v1} vs ${p1.vc} / ${p1.twoVc} N/mm²</td></tr>
        <tr><td>Links ΣAsv Required / Provided (${d.linksPerPerim}-T${d.linkDia})</td><td>${p1.AsvReq1} / <strong>${p1.AsvProvPerPerim} mm²/ring</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.perimeter1)}
      <div class="calc-note ${p1.exceeds2vc || p1.thinSlabWarn ? 'fail' : ''}">${p1.thinSlabWarn ? 'Slab thickness h < 200 mm: Punching shear links are not permitted (Cl. 6.1.5.7). ' : ''}${p1.linkFormula}</div>
    </div>

    <div class="check-card full-span">
      <div class="check-top"><div class="check-title-wrap"><h3>3. Successive Outer Control Perimeters (Spaced at 0.75d)</h3><div class="check-clause">Cl. 6.1.5.7 — Inner links at 0.5d &amp; 1.25d, outer rings at 0.75d intervals until v ≤ vc</div></div><span class="badge badge-info">${p1.totalReinforcedPerimeters} Rings</span></div>
      <table class="calc-table">${outerRows}</table>
    </div>
  `;
}

// Helper: render symbolic formula + numeric substitution steps (visible in UI & PDF print)
function formulaBlockHtml(steps) {
  if (!steps || !steps.length) return '';
  return `
    <div class="formula-list">
      ${steps.map(s => `
        <div class="formula-step">
          <div class="formula-label">${s.label}</div>
          <div class="formula-eq">${s.formula}</div>
          <div class="formula-sub">= ${s.sub}</div>
        </div>
      `).join('')}
    </div>
  `;
}

// -------------------- PAD FOOTING VIEW (DETAILED HKBD CALCULATION SHEET) --------------------
function renderFootingResults(d, res) {
  const g = res.geometry, br = res.bearing, fl = res.flexure, ow = res.oneWayShear, pn = res.punching, dt = res.detailing, fs = res.formulaSheets;
  renderBanner(
    `${d.ref} — ${g.Lx_m}m × ${g.Ly_m}m × ${g.h}mm C${d.fcu}${g.eccentric ? ` (Eccentric ex=${g.ex_mm}, ey=${g.ey_mm}mm)` : ' (Concentric)'}`,
    res,
    [['qmax (SLS)', `${br.qMax_sls}/${br.qAllow_kPa} kPa`], ['Mesh X/Y', `T${d.diaX}-${d.spacingX} / T${d.diaY}-${d.spacingY}`], ['Punch v1/vc', `${pn.v1}/${pn.vcPunch} MPa`]]
  );

  const summaryBoxes = [
    ['Col Offset (ex, ey)', `${g.ex_mm}, ${g.ey_mm}`, 'mm'],
    ['Projections aX (L/R)', `${g.aX_left} / ${g.aX_right}`, 'm'],
    ['Projections aY (B/T)', `${g.aY_bot} / ${g.aY_top}`, 'm'],
    ['Self-Weight + Soil', g.Wself_kN, 'kN'],
    ['SLS qmax / qmin', `${br.qMax_sls} / ${br.qMin_sls}`, 'kPa'],
    ['Kern Ratio (≤1.0)', br.kernRatio, br.hasUplift ? 'UPLIFT' : 'OK'],
    ['Eff. Depth dx / dy', `${g.dx} / ${g.dy}`, 'mm'],
    ['Face Mx / My', `${fl.MxFace} / ${fl.MyFace}`, 'kNm/m'],
    ['Anchorage lbd (X/Y)', `${dt.lbdX_mm} / ${dt.lbdY_mm}`, 'mm']
  ];

  $('overviewGrid').innerHTML = `
    <div class="card">
      <div class="card-header"><h2 class="card-title">Footing Elevation, Pressure &amp; Plan</h2><span class="clause-tag">Cl. 6.7</span></div>
      ${renderFootingSVG(d, res)}
    </div>
    <div class="card">
      <div class="card-header"><h2 class="card-title">${t('summaryTitle')}</h2><span class="clause-tag">HK CoP 2013 Cl. 6.7</span></div>
      <div class="props-grid">
        ${summaryBoxes.map(([k, v, u]) => `<div class="prop-box"><div class="prop-name">${k}</div><div class="prop-val">${v} <span class="prop-unit">${u}</span></div></div>`).join('')}
      </div>
      <div class="print-only-block" style="margin-top:10px;">
        <table class="calc-table">
          <tr><td><strong>Design Inputs (Materials &amp; Soil)</strong></td><td>fcu = C${d.fcu}, fy = ${d.fy} MPa, cover = ${d.cover} mm, q_allow = ${d.qAllow_kPa} kPa, soil = ${d.soilDepth_m} m</td></tr>
          <tr><td><strong>Footing &amp; Column Geometry</strong></td><td>Lx = ${g.Lx_m} m, Ly = ${g.Ly_m} m, h = ${g.h} mm; Col = ${g.cx}×${g.cy} mm; Offset (ex, ey) = (${g.ex_mm}, ${g.ey_mm}) mm</td></tr>
          <tr><td><strong>SLS Column Actions</strong></td><td>N_SLS = ${d.Nsls_kN} kN, Mx_SLS = ${d.Mxsls_kNm} kNm, My_SLS = ${d.Mysls_kNm} kNm</td></tr>
          <tr><td><strong>ULS Column Actions</strong></td><td>N_ULS = ${d.Nuls_kN} kN, Mx_ULS = ${d.Mxuls_kNm} kNm, My_ULS = ${d.Myuls_kNm} kNm</td></tr>
          <tr><td><strong>Bottom Rebar Provision</strong></td><td>X-dir: T${d.diaX}-${d.spacingX} (${fl.flexX.AsProv} mm²/m), Y-dir: T${d.diaY}-${d.spacingY} (${fl.flexY.AsProv} mm²/m)</td></tr>
        </table>
      </div>
    </div>
  `;

  $('checksGrid').innerHTML = `
    <div class="check-card full-span ${br.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>1. SLS Soil Bearing Pressure, Eccentricity &amp; Uplift Check</h3><div class="check-clause">Geotechnical Serviceability — 4-Corner Pressure &amp; Middle-Third Kern</div></div>${badgeHtml(br.pass)}</div>
      ${urBarHtml(br.ur)}
      <table class="calc-table">
        <tr><td>Total SLS Moments (incl. N·e_col) Mx,tot / My,tot</td><td>${br.Mxtot_sls} / ${br.Mytot_sls} kNm</td></tr>
        <tr><td>Maximum Bearing Pressure qmax vs qallow</td><td><strong>${br.qMax_sls} kPa</strong> (≤ ${br.qAllow_kPa} kPa)</td></tr>
        <tr><td>Minimum Corner Pressure qmin (Kern Ratio = ${br.kernRatio})</td><td>${br.qMin_sls} kPa (${br.hasUplift ? 'UPLIFT!' : 'Full Compression'})</td></tr>
      </table>
      ${formulaBlockHtml(fs.bearing)}
      <div class="calc-note ${br.hasUplift ? 'fail' : ''}">${br.upliftNote}</div>
    </div>

    <div class="check-card full-span ${fl.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>2. ULS Flexural Design at Column Faces (All 4 Faces Checked)</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.7.2, Cl. 6.1.2.4 &amp; Table 9.1 (As,min = ${fl.AsMin} mm²/m)</div></div>${badgeHtml(fl.pass)}</div>
      ${urBarHtml(fl.ur)}
      <table class="calc-table">
        <tr><td>X-Dir (${fl.govSideX} Face): Mx = ${fl.MxFace} kNm/m → As,design / As,prov</td><td>${fl.flexX.AsDesign} / <strong>${fl.flexX.AsProv} mm²/m</strong> (UR=${fl.flexX.ur})</td></tr>
        <tr><td>Y-Dir (${fl.govSideY} Face): My = ${fl.MyFace} kNm/m → As,design / As,prov</td><td>${fl.flexY.AsDesign} / <strong>${fl.flexY.AsProv} mm²/m</strong> (UR=${fl.flexY.ur})</td></tr>
        <tr><td>Suggested Economical X / Y Mesh</td><td>${fl.flexX.suggested} / ${fl.flexY.suggested}</td></tr>
      </table>
      ${formulaBlockHtml(fs.flexure)}
    </div>

    <div class="check-card full-span ${ow.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>3. ULS One-Way Beam Shear Check (at 1.0d from Column Faces)</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.7.3 &amp; Table 6.3</div></div>${badgeHtml(ow.pass)}</div>
      ${urBarHtml(ow.ur)}
      <table class="calc-table">
        <tr><td>X-Dir (${ow.govShearSideX} Face, 1.0dx): v1x vs vc,x</td><td>${ow.v1x} vs <strong>${ow.vcX} N/mm²</strong> (V1x = ${ow.V1x_kN_m} kN/m)</td></tr>
        <tr><td>Y-Dir (${ow.govShearSideY} Face, 1.0dy): v1y vs vc,y</td><td>${ow.v1y} vs <strong>${ow.vcY} N/mm²</strong> (V1y = ${ow.V1y_kN_m} kN/m)</td></tr>
      </table>
      ${formulaBlockHtml(fs.oneWayShear)}
    </div>

    <div class="check-card full-span ${pn.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>4. ULS Two-Way Punching Shear (Column Face u0 &amp; Clipped 1.5d Perimeter u1)</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.7.3 &amp; Cl. 6.1.5</div></div>${badgeHtml(pn.pass)}</div>
      ${urBarHtml(pn.ur)}
      <table class="calc-table">
        <tr><td>Column Face (u0 = ${pn.u0} mm): v0 vs vmax</td><td>${pn.v0} vs <strong>${pn.vMax} N/mm²</strong></td></tr>
        <tr><td>Clipped 1.5d Perimeter (active u1 = ${pn.u1} mm): Net Vpunch</td><td>${pn.Vpunch_kN} kN (A_in = ${pn.A_inside_m2} m²)</td></tr>
        <tr><td>1.5d Punching Shear Stress v1 vs vc</td><td>${pn.v1} vs <strong>${pn.vcPunch} N/mm²</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.punching)}
    </div>

    <div class="check-card full-span ${dt.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>5. Anchorage Length, Rebar Banding &amp; Spacing Detailing</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 8.4 (Table 8.3), Cl. 6.7.2.2 &amp; Cl. 9.3</div></div>${badgeHtml(dt.pass, dt.needsHookX || dt.needsHookY || fl.needsBandX || fl.needsBandY)}</div>
      <table class="calc-table">
        <tr><td>Tension Anchorage lbd,x / lbd,y (fbu = ${dt.fbu} MPa)</td><td>${dt.lbdX_mm} / ${dt.lbdY_mm} mm (Avail: ${dt.availAnchX_mm} / ${dt.availAnchY_mm} mm)</td></tr>
        <tr><td>Bar Spacing X / Y vs Max Limit (≤ ${dt.maxSp} mm)</td><td>${d.spacingX} / ${d.spacingY} mm</td></tr>
      </table>
      ${formulaBlockHtml(fs.detailing)}
    </div>
  `;
}

// -------------------- RC STAIRCASE VIEW (DETAILED HKBD CALCULATION SHEET) --------------------
function renderStairResults(d, res) {
  const g = res.geometry, ld = res.loading, fl = res.flexure, sh = res.shear, df = res.deflection, dt = res.detailing, fs = res.formulaSheets;
  renderBanner(
    `${d.ref} — Waist hw=${g.hw}mm, Leff=${g.Leff_m}m (${g.support === 'continuous' ? 'Continuous' : 'Simply Supported'}) C${d.fcu}`,
    res,
    [['Slope θ', `${g.slopeDeg}° (${g.nTreads}T)`], ['Bot / Top', `T${d.diaMain}-${d.spacingMain} / T${d.diaTop}-${d.spacingTop}`], ['Cl. 6.6.2.1', df.stairBonus > 1 ? '+15% L/d Bonus' : 'Flight < 60%']]
  );

  const summaryBoxes = [
    ['Effective Span Leff', g.Leff_m, 'm'],
    ['Flight / Total Rise', `${g.Lflight_m}m / ${g.Hflight_m}m`, `(${g.flightPct}%)`],
    ['2R + G Comfort', g.twoRplusG, 'mm (550–700)'],
    ['Flight / Land ULS', `${ld.nFlight_kPa} / ${ld.nLand_kPa}`, 'kN/m²'],
    ['Reactions R1 / R2', `${ld.R1_kN_m} / ${ld.R2_kN_m}`, 'kN/m'],
    ['Design Mspan / Msup', `${ld.Mdes_kNm_m} / ${ld.Msup_kNm_m}`, 'kNm/m'],
    ['Eff. Depth d / d_top', `${g.d} / ${g.dTop}`, 'mm'],
    ['Shear v / vc', `${sh.v} / ${sh.vc}`, 'MPa'],
    ['Anchorage lbd (Main)', dt.lbdMain_mm, `mm (${Math.round(dt.lbdMain_mm / d.diaMain)}Ø)`]
  ];

  $('overviewGrid').innerHTML = `
    <div class="card">
      <div class="card-header"><h2 class="card-title">Staircase Elevation &amp; Rebar Detail</h2><span class="clause-tag">Cl. 6.6</span></div>
      ${renderStairSVG(d, res)}
    </div>
    <div class="card">
      <div class="card-header"><h2 class="card-title">${t('summaryTitle')}</h2><span class="clause-tag">HK CoP 2013 Cl. 6.6</span></div>
      <div class="props-grid">
        ${summaryBoxes.map(([k, v, u]) => `<div class="prop-box"><div class="prop-name">${k}</div><div class="prop-val">${v} <span class="prop-unit">${u}</span></div></div>`).join('')}
      </div>
      <div class="print-only-block" style="margin-top:10px;">
        <table class="calc-table">
          <tr><td><strong>Design Inputs (Materials &amp; Cover)</strong></td><td>fcu = C${d.fcu}, fy = ${d.fy} MPa, cover = ${d.cover} mm, Support = ${g.support}</td></tr>
          <tr><td><strong>Staircase Geometry</strong></td><td>hw = ${g.hw} mm, R/G = ${g.riser}/${g.going} mm (${g.nTreads} treads / ${g.nRisers} risers), L1 = ${g.Lland1_m} m, Lf = ${g.Lflight_m} m, L2 = ${g.Lland2_m} m</td></tr>
          <tr><td><strong>Applied Loads</strong></td><td>Finishes = ${d.finishes_kPa} kPa, Live Qk = ${d.qk_kPa} kPa, Concrete γc = 24.5 kN/m³</td></tr>
          <tr><td><strong>Provided Reinforcement</strong></td><td>Bot Main: T${d.diaMain}-${d.spacingMain} (${fl.AsProvMain} mm²/m), Support Top: T${d.diaTop}-${d.spacingTop} (${fl.AsProvTop} mm²/m), Dist: T${d.diaDist}-${d.spacingDist} (${fl.AsProvDist} mm²/m)</td></tr>
        </table>
      </div>
    </div>
  `;

  $('checksGrid').innerHTML = `
    <div class="check-card full-span">
      <div class="check-top"><div class="check-title-wrap"><h3>1. Staircase Geometry &amp; Sloped Dead / Live Loading</h3><div class="check-clause">HK CoP Dead &amp; Imposed Loads 2011 &amp; HK CoP Concrete 2013 Table 2.1</div></div><span class="badge badge-info">θ = ${g.slopeDeg}°</span></div>
      <table class="calc-table">
        <tr><td>Sloped Waist Concrete (24.5·hw/cosθ) &amp; Steps (24.5·R/2)</td><td>${ld.wWaist_kPa} + ${ld.wSteps_kPa} kN/m²</td></tr>
        <tr><td>Flight Dead Gk / Factored ULS n_flight</td><td>${ld.gkFlight_kPa} / <strong>${ld.nFlight_kPa} kN/m²</strong></td></tr>
        <tr><td>Landing Dead Gk / Factored ULS n_land</td><td>${ld.gkLand_kPa} / <strong>${ld.nLand_kPa} kN/m²</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.loading)}
    </div>

    <div class="check-card full-span">
      <div class="check-top"><div class="check-title-wrap"><h3>2. 3-Segment Static Analysis (Reactions, Zero-Shear x0 &amp; Moments)</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.6 (${g.support === 'continuous' ? 'Continuous: 0.80·Mss' : 'Simply Supported: 1.00·Mss'})</div></div><span class="badge badge-info">M_span = ${ld.Mdes_kNm_m} kNm/m</span></div>
      <table class="calc-table">
        <tr><td>End Support Reactions R1 (Bottom) / R2 (Top)</td><td>${ld.R1_kN_m} / ${ld.R2_kN_m} kN/m (Vmax = ${ld.Vmax_kN_m} kN/m)</td></tr>
        <tr><td>Zero-Shear Position x0 &amp; Simply-Supported Moment Mss</td><td>x0 = ${ld.x0_m} m → Mss = ${ld.Mss_kNm_m} kNm/m</td></tr>
        <tr><td>Design Midspan Moment Mspan / Support Hogging Msup</td><td><strong>${ld.Mdes_kNm_m} / ${ld.Msup_kNm_m} kNm/m</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.analysis)}
    </div>

    <div class="check-card full-span ${fl.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>3. Waist Slab Flexure — Midspan Bottom, Support Top &amp; Distribution Steel</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.1.2.4, Cl. 6.6 &amp; Table 9.1 (As,min = ${fl.AsMin} mm²/m)</div></div>${badgeHtml(fl.pass)}</div>
      ${urBarHtml(fl.ur)}
      <table class="calc-table">
        <tr><td>Midspan Bottom Steel (T${d.diaMain}-${d.spacingMain}): As,design / As,prov</td><td>${fl.AsDesignMain} / <strong>${fl.AsProvMain} mm²/m</strong> (UR=${fl.urMain})</td></tr>
        <tr><td>Support Top Steel (T${d.diaTop}-${d.spacingTop}): As,design / As,prov</td><td>${fl.AsDesignTop} / <strong>${fl.AsProvTop} mm²/m</strong> (UR=${fl.urTop})</td></tr>
        <tr><td>Distribution Steel (T${d.diaDist}-${d.spacingDist}): As,min / As,prov</td><td>${fl.AsMin} / <strong>${fl.AsProvDist} mm²/m</strong> (UR=${fl.urDist})</td></tr>
        <tr><td>Economical Suggestions (Bot / Top / Dist)</td><td>${fl.suggestedMain.split(' ')[0]} / ${fl.suggestedTop.split(' ')[0]} / ${fl.suggestedDist.split(' ')[0]}</td></tr>
      </table>
      ${formulaBlockHtml(fs.flexure)}
    </div>

    <div class="check-card full-span ${sh.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>4. Waist Slab Shear Check (No Shear Links)</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.1.3 &amp; Table 6.3</div></div>${badgeHtml(sh.pass)}</div>
      ${urBarHtml(sh.ur)}
      <table class="calc-table">
        <tr><td>Maximum End Shear Force Vmax</td><td>${ld.Vmax_kN_m} kN/m</td></tr>
        <tr><td>Design Shear Stress v vs Concrete Capacity vc (vmax = ${sh.vMax})</td><td>${sh.v} vs <strong>${sh.vc} N/mm²</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.shear)}
    </div>

    <div class="check-card full-span ${df.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>5. Deflection Control Check (Span / Effective Depth)</h3><div class="check-clause">HK CoP Concrete 2013 Tables 7.3–7.4 &amp; Cl. 6.6.2.1</div></div>${badgeHtml(df.pass)}</div>
      ${urBarHtml(df.ur)}
      <table class="calc-table">
        <tr><td>Basic L/d × Mft × Stair Bonus (${df.basicRatio} × ${df.Mft} × ${df.stairBonus})</td><td>Allowable = <strong>${df.allowSpanDepth}</strong></td></tr>
        <tr><td>Actual Span/Depth Leff / d (fs = ${df.fs} MPa)</td><td><strong>${df.actualSpanDepth}</strong> (UR = ${df.ur})</td></tr>
      </table>
      ${formulaBlockHtml(fs.deflection)}
    </div>

    <div class="check-card full-span ${dt.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>6. Anchorage Length, Bar Spacing &amp; Re-Entrant Throat Detailing</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 8.4 (Table 8.3) &amp; Cl. 9.3</div></div>${badgeHtml(dt.pass)}</div>
      <table class="calc-table">
        <tr><td>Tension Anchorage lbd (Main T${d.diaMain} / Top T${d.diaTop})</td><td><strong>${dt.lbdMain_mm} mm</strong> / <strong>${dt.lbdTop_mm} mm</strong> (fbu = ${dt.fbu} MPa)</td></tr>
        <tr><td>Bar Spacing (Main / Top / Dist) vs Max Limits</td><td>${dt.spacingMain}/${dt.maxMainSp}, ${dt.spacingTop}/${dt.maxMainSp}, ${dt.spacingDist}/${dt.maxDistSp} mm</td></tr>
      </table>
      ${formulaBlockHtml(fs.detailing)}
    </div>
  `;
}

// -------------------- RC WATER TANK VIEW (HKBD CoP 2013 + BS 8007 CALCULATION SHEET) --------------------
function renderWaterTankResults(d, res) {
  const g = res.geometry, ld = res.loading, fl = res.flexure, sh = res.shear, cr = res.cracking, dt = res.detailing, fs = res.formulaSheets;
  const maxWk = Math.max(cr.vert.wk, cr.horiz.wk).toFixed(3);
  renderBanner(
    `${d.ref} — ${g.Lx_m}m × ${g.Ly_m}m × H=${g.H_m}m (tw=${g.tw}mm, ${g.topCond === 'propped' ? 'Roof-Propped' : 'Open-Top'}) C${d.fcu}`,
    res,
    [['Capacity', `${g.volume_m3} m³`], ['Max Crack wk', `${maxWk}/${g.wMax_mm.toFixed(2)} mm`], ['Wall Steel (E.F.)', `V:T${d.vertDia}-${d.vertSpacing} / H:T${d.horizDia}-${d.horizSpacing}`]]
  );

  const summaryBoxes = [
    ['Storage Volume', g.volume_m3, `m³ (${g.waterWeight_kN} kN)`],
    ['Aspect Ratio L/H', g.ratioLH, g.topCond === 'propped' ? 'Propped' : 'Open-Top'],
    ['Hydrostatic p (SLS/ULS)', `${ld.pSls_kPa} / ${ld.pUls_kPa}`, 'kPa'],
    ['Vert Mv (SLS/ULS)', `${ld.MvGovSls} / ${ld.MvGovUls}`, 'kNm/m'],
    ['Horiz Mh (SLS/ULS)', `${ld.MhGovSls} / ${ld.MhGovUls}`, 'kNm/m'],
    ['Ring Tension Th (SLS/ULS)', `${ld.ThSls} / ${ld.ThUls}`, 'kN/m'],
    ['Eff. Depth dv / dh / db', `${g.dv} / ${g.dh} / ${g.db}`, 'mm'],
    ['Wall Shear v / vc', `${sh.v} / ${sh.vc}`, 'MPa'],
    ['Crack wk (V / H)', `${cr.vert.wk} / ${cr.horiz.wk}`, `mm (≤${g.wMax_mm.toFixed(2)})`]
  ];

  $('overviewGrid').innerHTML = `
    <div class="card">
      <div class="card-header"><h2 class="card-title">Water Tank Section &amp; Plan (CAD)</h2><span class="clause-tag">BS 8007 &amp; CoP 2013</span></div>
      ${renderWaterTankSVG(d, res)}
    </div>
    <div class="card">
      <div class="card-header"><h2 class="card-title">${t('summaryTitle')}</h2><span class="clause-tag">w_max = ${g.wMax_mm.toFixed(2)} mm</span></div>
      <div class="props-grid">
        ${summaryBoxes.map(([k, v, u]) => `<div class="prop-box"><div class="prop-name">${k}</div><div class="prop-val">${v} <span class="prop-unit">${u}</span></div></div>`).join('')}
      </div>
      <div class="print-only-block" style="margin-top:10px;">
        <table class="calc-table">
          <tr><td><strong>Materials &amp; Durability</strong></td><td>C${d.fcu}, fy=${d.fy} MPa, cover=${d.cover} mm, γw=${ld.gammaW} kN/m³, BS 8007 w_max=${g.wMax_mm.toFixed(2)} mm</td></tr>
          <tr><td><strong>Tank Geometry</strong></td><td>${g.Lx_m}m × ${g.Ly_m}m × H=${g.H_m}m (Hw=${g.Hw_m}m, Vol=${g.volume_m3} m³), tw=${g.tw}mm, tb=${g.tb}mm (${g.topCond})</td></tr>
          <tr><td><strong>Provided Reinforcement (E.F.)</strong></td><td>Wall Vert: T${d.vertDia}-${d.vertSpacing} (${fl.vert.AsProv}), Wall Horiz: T${d.horizDia}-${d.horizSpacing} (${fl.horiz.AsProv}), Base: T${d.baseDia}-${d.baseSpacing} (${fl.base.AsProv}) mm²/m/face</td></tr>
        </table>
      </div>
    </div>
  `;

  $('checksGrid').innerHTML = `
    <div class="check-card full-span">
      <div class="check-top"><div class="check-title-wrap"><h3>1. Hydrostatic Liquid Pressure &amp; Two-Way Tank Wall Analysis</h3><div class="check-clause">BS 8007 Cl. 2.6.2 (γf = 1.4) &amp; PCA / Reynolds Rectangular Tank Wall Coefficients (L/H = ${g.ratioLH})</div></div><span class="badge badge-info">p_sls = ${ld.pSls_kPa} kPa</span></div>
      <table class="calc-table">
        <tr><td>Vertical Wall Moments (Base Fixed / Mid-Height, SLS)</td><td>${ld.MvBaseSls} / ${ld.MvMidSls} kNm/m (αv = ${ld.coeffs.avBase} / ${ld.coeffs.avMid})</td></tr>
        <tr><td>Horizontal Wall Moments (Corner / Mid-Span, SLS)</td><td>${ld.MhCorSls} / ${ld.MhMidSls} kNm/m (αh = ${ld.coeffs.ahCor} / ${ld.coeffs.ahMid})</td></tr>
        <tr><td>Direct Ring Tension Th &amp; Base Shear V (SLS / ULS)</td><td>Th = ${ld.ThSls} / <strong>${ld.ThUls} kN/m</strong> · V = ${ld.VbaseSls} / <strong>${ld.VbaseUls} kN/m</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.hydrostatic)}
    </div>

    <div class="check-card full-span ${fl.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>2. ULS Flexural &amp; Direct Tension Design (Wall &amp; Base Continuity)</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.1.2.4 (As,min Wall = ${fl.AsMinWallFace}, Base = ${fl.AsMinBaseFace} mm²/m/face)</div></div>${badgeHtml(fl.pass)}</div>
      ${urBarHtml(fl.ur)}
      <table class="calc-table">
        <tr><td>Wall Vertical (T${d.vertDia}-${d.vertSpacing} E.F., dv=${g.dv}mm): As,des / As,prov</td><td>${fl.vert.AsDesign} / <strong>${fl.vert.AsProv} mm²/m</strong> (UR = ${fl.vert.ur})</td></tr>
        <tr><td>Wall Horizontal + Th/2 (T${d.horizDia}-${d.horizSpacing} E.F., dh=${g.dh}mm): As,des / As,prov</td><td>${fl.horiz.AsDesign} / <strong>${fl.horiz.AsProv} mm²/m</strong> (UR = ${fl.horiz.ur})</td></tr>
        <tr><td>Base Slab Continuity (T${d.baseDia}-${d.baseSpacing} E.F., db=${g.db}mm): As,des / As,prov</td><td>${fl.base.AsDesign} / <strong>${fl.base.AsProv} mm²/m</strong> (UR = ${fl.base.ur})</td></tr>
        <tr><td>Suggested Economical Bars (Vert / Horiz / Base E.F.)</td><td>${fl.vert.suggested.split(' ')[0]} / ${fl.horiz.suggested.split(' ')[0]} / ${fl.base.suggested.split(' ')[0]}</td></tr>
      </table>
      ${formulaBlockHtml(fs.flexure)}
    </div>

    <div class="check-card full-span ${sh.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>3. ULS Wall Base Shear Check (No Shear Links)</h3><div class="check-clause">HK CoP Concrete 2013 Cl. 6.1.3 &amp; Table 6.3</div></div>${badgeHtml(sh.pass)}</div>
      ${urBarHtml(sh.ur)}
      <table class="calc-table">
        <tr><td>Factored Base Shear Vbase,uls</td><td>${ld.VbaseUls} kN/m (αV = ${ld.coeffs.alphaV})</td></tr>
        <tr><td>Design Shear Stress v vs Concrete Capacity vc (vmax = ${sh.vMax})</td><td>${sh.v} vs <strong>${sh.vc} N/mm²</strong></td></tr>
      </table>
      ${formulaBlockHtml(fs.shear)}
    </div>

    <div class="check-card full-span ${cr.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>4. SLS Flexural Crack Width Check (Watertightness Control)</h3><div class="check-clause">BS 8007:1987 Appendix B (Eq. B.1–B.3, w_max = ${g.wMax_mm.toFixed(2)} mm, αe = ${cr.vert.alphaE})</div></div>${badgeHtml(cr.pass)}</div>
      ${urBarHtml(cr.ur)}
      <table class="calc-table">
        <tr><td>Vertical Inner Face (Base): fs / acr / wk vs w_max</td><td>${cr.vert.fs} MPa · ${cr.vert.acr} mm → <strong>${cr.vert.wk === 0 ? '0.000 mm (Uncracked)' : `${cr.vert.wk} mm`}</strong> (≤ ${g.wMax_mm.toFixed(2)}, UR=${cr.vert.ur})</td></tr>
        <tr><td>Horizontal Inner Face (Corner + Th): fs / acr / wk vs w_max</td><td>${cr.horiz.fs} MPa · ${cr.horiz.acr} mm → <strong>${cr.horiz.wk === 0 ? '0.000 mm (Uncracked)' : `${cr.horiz.wk} mm`}</strong> (≤ ${g.wMax_mm.toFixed(2)}, UR=${cr.horiz.ur})</td></tr>
      </table>
      ${formulaBlockHtml(fs.cracking)}
      ${cr.vert.wk === 0 && cr.horiz.wk === 0 ? '<div class="calc-note">Both faces have ε₁ ≤ ε₂ under SLS hydrostatic actions — wall remains uncracked in flexure (w_k = 0.000 mm per BS 8007 App. B).</div>' : ''}
    </div>

    <div class="check-card full-span ${dt.pass ? '' : 'fail-card'}">
      <div class="check-top"><div class="check-title-wrap"><h3>5. BS 8007 Early Thermal Cracking, Durability &amp; Detailing</h3><div class="check-clause">BS 8007 Cl. 5.3, Table 1 &amp; HK CoP Concrete 2013 Cl. 9.6</div></div>${badgeHtml(dt.pass)}</div>
      <table class="calc-table">
        <tr><td>Thermal Min Steel (0.35% Surface Zone): Wall / Base</td><td>${dt.AsMinWallFace} / ${dt.AsMinBaseFace} mm²/m per face</td></tr>
        <tr><td>Concrete Grade (≥ C35) &amp; Liquid-Face Cover (≥ 40 mm)</td><td>C${d.fcu} · c = ${d.cover} mm</td></tr>
        <tr><td>Bar Spacing (Vert / Horiz / Base) vs Max Limits</td><td>${d.vertSpacing}/${dt.maxWallSp}, ${d.horizSpacing}/${dt.maxWallSp}, ${d.baseSpacing}/${dt.maxBaseSp} mm</td></tr>
      </table>
      ${formulaBlockHtml(fs.detailing)}
      ${dt.issues.length ? `<div class="calc-note fail">${dt.issues.join(' • ')}</div>` : `<div class="calc-note">Satisfies BS 8007 &amp; HKBD CoP Concrete 2013 watertightness, durability, and early thermal detailing rules. Provide PVC waterbars at all construction/movement joints.</div>`}
    </div>
  `;
}

init();
