// Automated Verification Suite for HK CoP Concrete 2013 Designer (Beam, Slab, Column, Wall)
import { getStressBlockParams, calcConcreteShearVc, getMaxShearStress } from './js/rebar.js';
import { checkBeamCoP2013 } from './js/beamEngine.js';
import { checkSlabCoP2013 } from './js/slabEngine.js';
import { checkColumnCoP2013, getBiaxialBeta } from './js/columnEngine.js';
import { checkCircularColumnCoP2013 } from './js/circularColumnEngine.js';
import { checkWallCoP2013 } from './js/wallEngine.js';
import { checkPunchingCoP2013 } from './js/punchingEngine.js';
import { checkFootingCoP2013 } from './js/footingEngine.js';
import { checkStairCoP2013 } from './js/stairEngine.js';
import { checkWaterTankCoP2013 } from './js/waterTankEngine.js';
import {
  renderBeamSVG, renderSlabSVG, renderColumnSVG, renderCircularColumnSVG, renderWallSVG,
  renderNMChartSVG, renderPunchingSVG, renderFootingSVG, renderStairSVG, renderWaterTankSVG
} from './js/rcSvg.js';
import { I18N } from './js/i18n.js';
import { buildConcreteCalcXlsx } from './js/exportExcel.js';
import { buildCalcSheetPdf } from './js/exportPdf.js';

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) passed++;
  else { failed++; print('FAIL:', msg); }
}

function approx(actual, expected, tolPct, label) {
  const err = Math.abs(actual - expected) / Math.max(Math.abs(expected), 1e-9) * 100;
  if (err <= tolPct) passed++;
  else { failed++; print(`FAIL: ${label} — actual=${actual}, expected=${expected} (err=${err.toFixed(2)}%)`); }
}

// 1. Stress Block & Material Parameters (HK CoP Concrete 2013 Cl. 6.1.2.4)
assert(getStressBlockParams(40).kPrime === 0.156 && getStressBlockParams(40).lambdaS === 0.90, 'C40 K\'=0.156, λs=0.90');
assert(getStressBlockParams(60).kPrime === 0.120 && getStressBlockParams(60).lambdaS === 0.80, 'C60 K\'=0.120, λs=0.80');
assert(getStressBlockParams(80).kPrime === 0.094 && getStressBlockParams(80).lambdaS === 0.72, 'C80 K\'=0.094, λs=0.72');
assert(getMaxShearStress(40) === 5.06, `C40 vmax = 5.06 (got ${getMaxShearStress(40)})`);
assert(getMaxShearStress(80) === 7.00, `C80 vmax capped at 7.0 (got ${getMaxShearStress(80)})`);

// 2. Table 6.3 Concrete Shear Stress vc Benchmark (100As/bd = 1.0, d = 400, fcu = 40 -> 0.79/1.25 * 1 * 1 * (40/25)^(1/3) = 0.739)
approx(calcConcreteShearVc(1000, 250, 400, 40, true).vc, 0.739, 1.0, 'Table 6.3 vc benchmark (C40, ρ=1%, d=400)');
// Verify fcu > 40 is capped at 40 in Table 6.3
assert(calcConcreteShearVc(1000, 250, 400, 60, true).vc === calcConcreteShearVc(1000, 250, 400, 40, true).vc, 'Table 6.3 vc caps fcu at 40 MPa');

// 3. RC BEAM TESTS (Singly, Doubly, Flanged T-Beam)
const beam1In = { beamType: 'rect', fcu: 40, fy: 500, fyv: 500, cover: 35, bw: 350, bf: 1200, hf: 150, h: 650, span_m: 7.0, support: 'continuous', M_kNm: 320, V_kN: 240, nBot: 4, diaBot: 25, nTop: 2, diaTop: 16, linkLegs: 2, linkDia: 10, linkSpacing: 175 };
const beam1 = checkBeamCoP2013(beam1In);
// Hand calc: d = 650-35-10-12.5 = 592.5mm, K = 320e6/(350*592.5^2*40) = 0.0651, z = 592.5*(0.5+sqrt(0.25-0.0651/0.8933))=545.6mm, As = 320e6/(435*545.6)=1348 mm2
approx(beam1.geometry.d, 592.5, 0.1, 'Beam d');
approx(beam1.flexure.K, 0.0651, 1.0, 'Beam K');
approx(beam1.flexure.AsReq, 1348, 2.0, 'Beam As,req');
assert(beam1.summary.pass === true, `Typical Floor Beam passes (UR=${beam1.summary.maxUR})`);
assert(!renderBeamSVG(beam1In, beam1).includes('NaN'), 'Beam SVG valid');

const beam2In = { beamType: 'rect', fcu: 50, fy: 500, fyv: 500, cover: 40, bw: 500, bf: 1500, hf: 200, h: 1000, span_m: 9.0, support: 'simple', M_kNm: 2650, V_kN: 1250, nBot: 8, diaBot: 32, nTop: 4, diaTop: 32, linkLegs: 4, linkDia: 12, linkSpacing: 125 };
const beam2 = checkBeamCoP2013(beam2In);
assert(beam2.flexure.K > 0.120 && beam2.flexure.AsPrimeReq > 0, `Heavy C50 transfer beam triggers doubly reinforced (K=${beam2.flexure.K}, As'=${beam2.flexure.AsPrimeReq})`);
approx(beam2.detailing.ur, 1.600, 0.5, 'Transfer beam detailing UR = 32 / 20 = 1.600 (matches Excel live formula)');

// Audit Regression: Table 6.2 Note 2 for fcu > 40 -> vr = 0.4 * (fcu/40)^(2/3)
const beamC50LowV = checkBeamCoP2013({ ...beam2In, M_kNm: 400, V_kN: 100, nBot: 4, diaBot: 25, nTop: 2, diaTop: 16 });
approx(beamC50LowV.shear.vr, 0.4 * Math.pow(50 / 40, 2 / 3), 0.3, 'C50 Table 6.2 Note 2 vr = 0.4*(50/40)^(2/3) = 0.464 MPa');
approx(beamC50LowV.shear.AsvSvReq, 0.5335, 0.5, 'C50 bw=500 fyv=500 low-shear Asv/sv_min ≈ 0.534 mm2/mm (not 0.460)');

const beam3In = { beamType: 'flanged', fcu: 40, fy: 500, fyv: 500, cover: 35, bw: 300, bf: 1500, hf: 160, h: 600, span_m: 8.0, support: 'simple', M_kNm: 410, V_kN: 260, nBot: 4, diaBot: 25, nTop: 2, diaTop: 16, linkLegs: 2, linkDia: 10, linkSpacing: 150 };
const beam3 = checkBeamCoP2013(beam3In);
assert(beam3.summary.pass === true, `Flanged T-Beam passes (UR=${beam3.summary.maxUR})`);
assert(!renderBeamSVG(beam3In, beam3).includes('NaN'), 'Flanged Beam SVG valid');

// 4. RC SLAB TESTS (Two-Way Table 6.6 & Cantilever One-Way)
const slab1In = { slabType: 'two_way', edgeCase: 'case1', oneWaySupport: 'continuous', fcu: 35, fy: 500, cover: 25, h: 175, lx_m: 5.2, ly_m: 6.4, gk_kPa: 5.8, qk_kPa: 3.0, diaX: 12, spacingX: 150, diaY: 10, spacingY: 200 };
const slab1 = checkSlabCoP2013(slab1In);
// n = 1.4*5.8 + 1.6*3.0 = 8.12 + 4.80 = 12.92 kPa
approx(slab1.loading.n_kPa, 12.92, 0.2, 'Slab factored UDL n');
assert(slab1.geometry.slabType === 'two_way', 'Slab is two-way (ly/lx=1.23)');
assert(slab1.summary.pass === true, `Two-way interior slab passes (UR=${slab1.summary.maxUR})`);
assert(!renderSlabSVG(slab1In, slab1).includes('NaN'), 'Slab SVG valid');

const slabCantIn = { slabType: 'one_way', edgeCase: 'case1', oneWaySupport: 'cantilever', fcu: 40, fy: 500, cover: 30, h: 200, lx_m: 1.8, ly_m: 5.0, gk_kPa: 6.4, qk_kPa: 4.0, diaX: 12, spacingX: 150, diaY: 10, spacingY: 200 };
const slabCant = checkSlabCoP2013(slabCantIn);
// Cantilever M = 0.5 * (1.4*6.4 + 1.6*4.0) * 1.8^2 = 0.5 * 15.36 * 3.24 = 24.88 kNm/m
approx(slabCant.loading.MsxNeg, 24.88, 0.5, 'Cantilever slab moment');
assert(slabCant.summary.pass === true, `Cantilever balcony slab passes (UR=${slabCant.summary.maxUR})`);

// 5. RC COLUMN TESTS (Table 6.11 beta, Short Braced Biaxial & Slender Unbraced)
approx(getBiaxialBeta(0, 500, 600, 45), 1.00, 0.5, 'Table 6.11 beta at 0');
approx(getBiaxialBeta(4050, 500, 600, 45), 0.65, 0.5, 'Table 6.11 beta at N/(bhfcu)=0.30');
approx(getBiaxialBeta(9000, 500, 600, 45), 0.30, 0.5, 'Table 6.11 beta at >=0.60');

const col1In = { fcu: 45, fy: 500, fyv: 500, cover: 40, b: 500, h: 600, l0_m: 4.2, bracing: 'braced', betaX: 0.85, betaY: 0.85, N_kN: 3400, Mx_kNm: 210, My_kNm: 110, Vx_kN: 120, nX: 4, nY: 4, barDia: 25, linkDia: 10, linkSpacing: 200 };
const col1 = checkColumnCoP2013(col1In);
assert(col1.rebar.totalBars === 12, `4x4 perimeter column has 12 bars (got ${col1.rebar.totalBars})`);
assert(col1.slenderness.isSlender === false, 'Typical 500x600 column is short');
assert(col1.summary.pass === true, `Typical braced column passes (UR=${col1.summary.maxUR})`);
assert(!renderColumnSVG(col1In, col1).includes('NaN'), 'Column CAD SVG valid');
assert(!renderNMChartSVG(col1.biaxial.activeEnv, col1.biaxial.N_kN, col1.biaxial.Meq_kNm, 'x-x', true).includes('NaN'), 'Column N-M Chart SVG valid');

const colSlenderIn = { fcu: 45, fy: 500, fyv: 500, cover: 40, b: 450, h: 450, l0_m: 6.0, bracing: 'unbraced', betaX: 1.2, betaY: 1.2, N_kN: 1450, Mx_kNm: 120, My_kNm: 60, Vx_kN: 75, nX: 4, nY: 4, barDia: 25, linkDia: 10, linkSpacing: 175 };
const colSlender = checkColumnCoP2013(colSlenderIn);
assert(colSlender.slenderness.isSlender === true && colSlender.slenderness.MaddX_kNm > 0, `Unbraced slender column computes Madd (${colSlender.slenderness.MaddX_kNm} kNm)`);

// Audit Regression: Cl. 9.5.1 vertically cast column max longitudinal steel = 6.0% (not 4.0%)
const col5Pct = checkColumnCoP2013({ ...col1In, b: 450, h: 450, nX: 4, nY: 4, barDia: 32, N_kN: 3000, Mx_kNm: 100, My_kNm: 50 }); // 12*804.25/(450*450) = 4.77%
assert(col5Pct.rebar.rhoPct > 4.0 && col5Pct.rebar.rhoPct <= 6.0 && col5Pct.detailing.pass === true, `Cl. 9.5.1 allows column ρ = ${col5Pct.rebar.rhoPct}% (4%–6%)`);
const colOver6 = checkColumnCoP2013({ ...col1In, b: 400, h: 400, nX: 4, nY: 4, barDia: 32 }); // 12*804.25/160000 = 6.03%
assert(colOver6.rebar.rhoPct > 6.0 && colOver6.detailing.pass === false, `Cl. 9.5.1 rejects column ρ = ${colOver6.rebar.rhoPct}% (> 6.0%)`);

// 5B. CIRCULAR RC COLUMN TESTS (Exact Circular Segment N-M, Vectorial Biaxial, Slender, Helical, Cl. 9.5)
const cir1In = { fcu: 45, fy: 500, fyv: 500, cover: 40, D: 600, l0_m: 4.2, bracing: 'braced', betaX: 0.85, betaY: 0.85, N_kN: 3200, Mx_kNm: 160, My_kNm: 90, Vx_kN: 120, Vy_kN: 0, nBars: 10, barDia: 25, linkType: 'links', linkDia: 10, linkSpacing: 200 };
const cir1 = checkCircularColumnCoP2013(cir1In);
approx(cir1.geometry.Ac, 282743, 0.2, 'Circular Col Ac = pi*600^2/4');
approx(cir1.geometry.rs, 237.5, 0.1, 'Circular Col pitch radius rs = 237.5 mm');
approx(cir1.slenderness.Mdes_kNm, 183.6, 0.3, 'Circular Col resultant moment sqrt(160^2+90^2) = 183.6 kNm');
approx(cir1.interaction.Nuz_kN, 7719.9, 0.3, 'Circular Col squash load Nuz = 7719.9 kN');
approx(cir1.interaction.Ncap_kN, 6841.9, 0.3, 'Circular Col short axial cap Ncap = 6841.9 kN');
approx(cir1.shear.bvEff, 471.2, 0.2, 'Circular Col effective shear width bv,eff = pi*D/4');
approx(cir1.shear.dEff, 451.2, 0.2, 'Circular Col effective shear depth deff = R + 2*rs/pi');
assert(cir1.slenderness.isSlender === false, 'Typical Ø600 circular column is short (le/D = 6.0)');
assert(cir1.summary.pass === true, `Typical Ø600 circular column passes (UR=${cir1.summary.maxUR})`);
assert(!renderCircularColumnSVG(cir1In, cir1).includes('NaN'), 'Circular Column CAD SVG valid');
assert(!renderNMChartSVG(cir1.interaction.env, cir1.interaction.N_kN, cir1.interaction.Mdes_kNm, 'Resultant M', cir1.interaction.pass).includes('NaN'), 'Circular Column N-M Chart SVG valid');

const cir2In = { fcu: 60, fy: 500, fyv: 500, cover: 40, D: 900, l0_m: 5.0, bracing: 'braced', betaX: 0.80, betaY: 0.80, N_kN: 11500, Mx_kNm: 650, My_kNm: 380, Vx_kN: 300, Vy_kN: 120, nBars: 16, barDia: 32, linkType: 'helix', linkDia: 12, linkSpacing: 150 };
const cir2 = checkCircularColumnCoP2013(cir2In);
approx(cir2.shear.Vres_kN, 323.1, 0.2, 'C60 Circular Pier resultant shear sqrt(300^2+120^2) = 323.1 kN');
assert(cir2.summary.pass === true, `High-rise C60 helical Ø900 circular pier passes (UR=${cir2.summary.maxUR})`);
assert(!renderCircularColumnSVG(cir2In, cir2).includes('NaN'), 'Helical Circular Column CAD SVG valid');

const cirSlenderIn = { fcu: 45, fy: 500, fyv: 500, cover: 40, D: 500, l0_m: 6.2, bracing: 'unbraced', betaX: 1.2, betaY: 1.2, N_kN: 1200, Mx_kNm: 95, My_kNm: 55, Vx_kN: 65, Vy_kN: 25, nBars: 10, barDia: 25, linkType: 'helix', linkDia: 10, linkSpacing: 175 };
const cirSlender = checkCircularColumnCoP2013(cirSlenderIn);
assert(cirSlender.slenderness.isSlender === true && cirSlender.slenderness.MaddX_kNm > 0 && cirSlender.slenderness.MaddY_kNm > 0, `Unbraced slender circular column computes Madd (${cirSlender.slenderness.MaddX_kNm} kNm)`);

const cirTooFewBars = checkCircularColumnCoP2013({ ...cir1In, nBars: 5 });
assert(cirTooFewBars.detailing.pass === false, 'Cl. 9.5.1.1 rejects circular column with < 6 bars');
const cirCongested = checkCircularColumnCoP2013({ ...cir1In, D: 350, nBars: 16, barDia: 25 });
assert(cirCongested.detailing.pass === false, 'Cl. 8.2 rejects congested circular column clear spacing < 25 mm');

// 6. RC WALL TESTS (Core Shear Wall & Slender Basement Wall)
const wall1In = { fcu: 45, fy: 500, cover: 35, hw: 300, Lw: 3600, l0_m: 3.8, bracing: 'braced', beta: 0.75, N_kN: 5200, Min_kNm: 4800, Mout_kNm_m: 25, V_kN: 1450, vertDia: 16, vertSpacing: 150, horizDia: 12, horizSpacing: 175 };
const wall1 = checkWallCoP2013(wall1In);
assert(wall1.slenderness.isSlender === false, 'Core wall le/hw = 9.5 is stocky');
assert(wall1.summary.pass === true, `Core shear wall passes (UR=${wall1.summary.maxUR})`);
assert(!renderWallSVG(wall1In, wall1).includes('NaN'), 'Wall CAD SVG valid');
assert(!renderNMChartSVG(wall1.inPlane.envIn, wall1.inPlane.N_kN, wall1.inPlane.Min_kNm, 'In-Plane', true).includes('NaN'), 'Wall In-Plane N-M SVG valid');

const wallSlenderIn = { fcu: 40, fy: 500, cover: 40, hw: 250, Lw: 4000, l0_m: 5.2, bracing: 'braced', beta: 0.85, N_kN: 2400, Min_kNm: 1200, Mout_kNm_m: 38, V_kN: 650, vertDia: 16, vertSpacing: 150, horizDia: 12, horizSpacing: 200 };
const wallSlender = checkWallCoP2013(wallSlenderIn);
assert(wallSlender.slenderness.isSlender === true && wallSlender.outOfPlane.MaddOut_kNm_m > 0, `Slender basement wall computes Madd,out (${wallSlender.outOfPlane.MaddOut_kNm_m} kNm/m)`);

// 7. PUNCHING SHEAR TESTS (Cl. 6.1.5 — Interior No Links, Heavy Links, Edge Column)
const punch1In = { fcu: 40, fyv: 500, cover: 25, h: 275, colLocation: 'interior', colShape: 'rect', cx: 500, cy: 500, V_kN: 820, Mt_kNm: 0, diaX: 16, spacingX: 150, diaY: 16, spacingY: 150, linkDia: 10, linksPerPerim: 16 };
const punch1 = checkPunchingCoP2013(punch1In);
// Hand calc: dx = 275-25-8 = 242, dy = 226, d = 234mm; u0 = 2000mm; u1 = 2000 + 12*234 = 4808mm; beta = 1.15; Veff = 943kN
approx(punch1.geometry.d, 234, 0.2, 'Punching avg d');
approx(punch1.geometry.u1, 4808, 0.2, 'Punching critical perimeter u1 (1.5d)');
approx(punch1.forces.Veff_kN, 943.0, 0.2, 'Punching Veff = 1.15*820');
assert(!renderPunchingSVG(punch1In, punch1).includes('NaN'), 'Punching CAD SVG valid');

const punch2In = { fcu: 45, fyv: 500, cover: 30, h: 300, colLocation: 'interior', colShape: 'rect', cx: 600, cy: 600, V_kN: 1550, Mt_kNm: 85, diaX: 20, spacingX: 150, diaY: 20, spacingY: 150, linkDia: 12, linksPerPerim: 20 };
const punch2 = checkPunchingCoP2013(punch2In);
assert(punch2.perimeter1.needsLinks === true && punch2.perimeter1.totalReinforcedPerimeters >= 2, `Heavy interior triggers punching links (${punch2.perimeter1.totalReinforcedPerimeters} rings)`);
assert(punch2.summary.pass === true, `Heavy interior punching with 20-T12 links passes (UR=${punch2.summary.maxUR})`);

// 8. PAD FOOTING TESTS (Cl. 6.7 — Concentric, Eccentric, Moment-Balanced, Clipped 1.5d, Formula Sheets)
const ftg1In = { fcu: 40, fy: 500, cover: 50, Lx_m: 3.2, Ly_m: 3.2, h: 750, soilDepth_m: 0.5, cx: 500, cy: 500, eccentric: false, ex_col_mm: 0, ey_col_mm: 0, qAllow_kPa: 250, Nsls_kN: 1650, Mxsls_kNm: 120, Mysls_kNm: 60, Nuls_kN: 2400, Mxuls_kNm: 175, Myuls_kNm: 90, diaX: 20, spacingX: 150, diaY: 20, spacingY: 150 };
const ftg1 = checkFootingCoP2013(ftg1In);
approx(ftg1.geometry.Wself_kN, 285.4, 0.5, 'Footing self-weight + soil');
approx(ftg1.bearing.qMax_sls, 222.0, 0.5, 'Footing SLS qmax');
assert(ftg1.bearing.hasUplift === false, 'Footing has no uplift');
assert(ftg1.summary.pass === true, `Typical square pad footing passes (UR=${ftg1.summary.maxUR})`);
assert(ftg1.formulaSheets.bearing.length === 4 && ftg1.formulaSheets.flexure.length === 4 && ftg1.formulaSheets.punching.length === 3, 'Footing formulaSheets populated for PDF output');
assert(!renderFootingSVG(ftg1In, ftg1).includes('NaN'), 'Concentric Footing CAD SVG valid');

// Eccentric off-center column (ex = +350 mm)
const ftgEccIn = { fcu: 40, fy: 500, cover: 50, Lx_m: 3.8, Ly_m: 3.0, h: 850, soilDepth_m: 0.5, cx: 500, cy: 500, eccentric: true, ex_col_mm: 350, ey_col_mm: 0, qAllow_kPa: 280, Nsls_kN: 1500, Mxsls_kNm: -180, Mysls_kNm: 40, Nuls_kN: 2200, Mxuls_kNm: -260, Myuls_kNm: 60, diaX: 20, spacingX: 125, diaY: 20, spacingY: 150 };
const ftgEcc = checkFootingCoP2013(ftgEccIn);
approx(ftgEcc.geometry.aX_left, 2.00, 0.5, 'Eccentric footing left projection aX_left=2.0m');
approx(ftgEcc.geometry.aX_right, 1.30, 0.5, 'Eccentric footing right projection aX_right=1.3m');
approx(ftgEcc.bearing.Mxtot_sls, 345.0, 0.5, 'Eccentric induced total SLS moment = -180 + 1500*0.35 = 345 kNm');
assert(ftgEcc.summary.pass === true, `Eccentric column footing passes (UR=${ftgEcc.summary.maxUR})`);
assert(!renderFootingSVG(ftgEccIn, ftgEcc).includes('NaN'), 'Eccentric Footing CAD SVG valid');

// Moment-balanced negative offset (ex = -220 mm cancels +320 kNm moment -> Mx_tot ~ 1 kNm)
const ftgBalIn = { fcu: 40, fy: 500, cover: 50, Lx_m: 4.0, Ly_m: 2.8, h: 800, soilDepth_m: 0.5, cx: 500, cy: 450, eccentric: true, ex_col_mm: -220, ey_col_mm: 0, qAllow_kPa: 220, Nsls_kN: 1450, Mxsls_kNm: 320, Mysls_kNm: 40, Nuls_kN: 2100, Mxuls_kNm: 465, Myuls_kNm: 60, diaX: 20, spacingX: 125, diaY: 16, spacingY: 150 };
const ftgBal = checkFootingCoP2013(ftgBalIn);
approx(ftgBal.bearing.Mxtot_sls, 1.0, 10.0, 'Moment-balanced offset reduces Mx_tot to ~1 kNm');
assert(ftgBal.summary.pass === true, `Moment-balanced eccentric footing passes (UR=${ftgBal.summary.maxUR})`);

// Edge-flush column test: clips right side of 1.5d punching perimeter cleanly
const ftgEdge = checkFootingCoP2013({ ...ftgEccIn, ex_col_mm: 1650 });
assert(ftgEdge.punching.clipBox.actRight === false && ftgEdge.punching.clipBox.actLeft === true, 'Edge-flush eccentric column clips open 1.5d punching perimeter');

// 9. RC STAIRCASE TESTS (Cl. 6.6, Support Top Hogging, Cl. 6.6.2.1 +15% Bonus, Anchorage & Formula Sheets)
const stair1In = { fcu: 35, fy: 500, cover: 25, support: 'simple', hw: 225, riser: 165, going: 250, nTreads: 10, Lland1_m: 0.8, Lland2_m: 0.8, finishes_kPa: 1.5, qk_kPa: 4.0, diaMain: 16, spacingMain: 150, diaTop: 12, spacingTop: 150, diaDist: 10, spacingDist: 200 };
const stair1 = checkStairCoP2013(stair1In);
approx(stair1.geometry.Leff_m, 4.1, 0.1, 'Staircase Leff');
approx(stair1.loading.R1_kN_m, stair1.loading.R2_kN_m, 0.5, 'Symmetric staircase R1 == R2');
assert(stair1.deflection.stairBonus === 1.15, `Staircase flight ${stair1.geometry.flightPct}% >= 60% gets +15% bonus (Cl. 6.6.2.1)`);
assert(stair1.detailing.lbdMain_mm > 500 && stair1.detailing.lbdMain_mm < 700, `Staircase T16 C35 anchorage lbd=${stair1.detailing.lbdMain_mm}mm`);
assert(stair1.formulaSheets.loading.length === 3 && stair1.formulaSheets.analysis.length === 3 && stair1.formulaSheets.flexure.length === 4, 'Staircase formulaSheets populated for PDF output');
assert(stair1.summary.pass === true, `HK Escape Stair passes (UR=${stair1.summary.maxUR})`);
assert(!renderStairSVG(stair1In, stair1).includes('NaN'), 'Staircase CAD SVG valid');

// Continuous flight checks support top hogging moment Msup = 0.80 * Mss
const stairContIn = { ...stair1In, support: 'continuous', hw: 175, nTreads: 9, Lland1_m: 0.9, Lland2_m: 0.9, qk_kPa: 3.0, diaMain: 12, spacingMain: 125, diaTop: 12, spacingTop: 125 };
const stairCont = checkStairCoP2013(stairContIn);
assert(stairCont.loading.Msup_kNm_m > 0 && stairCont.flexure.AsDesignTop >= stairCont.flexure.AsMin, `Continuous flight computes support hogging Msup=${stairCont.loading.Msup_kNm_m} kNm/m`);
assert(stairCont.summary.pass === true, `Continuous domestic stair passes (UR=${stairCont.summary.maxUR})`);
assert(!renderStairSVG(stairContIn, stairCont).includes('NaN'), 'Continuous thin-waist Staircase CAD SVG valid');
const stairNoLandIn = { ...stair1In, Lland1_m: 0, Lland2_m: 0 };
assert(!renderStairSVG(stairNoLandIn, checkStairCoP2013(stairNoLandIn)).includes('NaN'), 'Zero-landing Staircase CAD SVG valid');

// Verify flight < 60% does NOT receive +15% bonus
const stairNoBonus = checkStairCoP2013({ ...stair1In, Lland1_m: 1.2, Lland2_m: 1.2 }); // 2.5 / 4.9 = 51.0% < 60%
assert(stairNoBonus.deflection.stairBonus === 1.0, `Staircase flight ${stairNoBonus.geometry.flightPct}% < 60% gets 1.0 bonus`);

// 9B. RC WATER TANK TESTS (HK CoP 2013 + BS 8007:1987 — Propped, Open-Top, 0.10mm Crack, Durability)
const tank1In = { fcu: 40, fy: 500, cover: 45, topCond: 'propped', wMax_mm: 0.20, Lx_m: 6.0, Ly_m: 4.0, H_m: 3.0, Hw_m: 2.8, gammaW: 10.0, tw: 300, tb: 350, vertDia: 16, vertSpacing: 150, horizDia: 12, horizSpacing: 150, baseDia: 16, baseSpacing: 150 };
const tank1 = checkWaterTankCoP2013(tank1In);
approx(tank1.geometry.volume_m3, 67.2, 0.2, 'Water Tank volume = 6*4*2.8 = 67.2 m3');
approx(tank1.loading.pSls_kPa, 28.0, 0.2, 'Water Tank p_sls = 28.0 kPa');
approx(tank1.loading.pUls_kPa, 39.2, 0.2, 'Water Tank p_uls = 1.4*28.0 = 39.2 kPa');
approx(tank1.loading.MvGovSls, 13.17, 0.5, 'Water Tank propped L/H=2.0 Mv,sls = 0.060*28*2.8^2 = 13.17 kNm/m');
approx(tank1.loading.ThSls, 28.0, 0.2, 'Water Tank direct ring tension Th,sls = 0.25*28*4.0 = 28.0 kN/m');
approx(tank1.flexure.AsMinWallFace, 525, 0.5, 'BS 8007 wall thermal min As = 0.35%*1000*150 = 525 mm2/m/face');
assert(tank1.cracking.pass === true && tank1.cracking.vert.wk <= 0.20 && tank1.cracking.horiz.wk <= 0.20, `Propped roof water tank passes 0.20mm crack check (wk=${tank1.cracking.vert.wk}/${tank1.cracking.horiz.wk}mm)`);
assert(tank1.summary.pass === true, `Roof F.S. & Potable Water Tank passes (UR=${tank1.summary.maxUR})`);
assert(!renderWaterTankSVG(tank1In, tank1).includes('NaN'), 'Propped Water Tank CAD SVG valid');

const tank2In = { fcu: 40, fy: 500, cover: 45, topCond: 'open', wMax_mm: 0.20, Lx_m: 5.0, Ly_m: 3.5, H_m: 2.6, Hw_m: 2.4, gammaW: 10.0, tw: 300, tb: 350, vertDia: 16, vertSpacing: 125, horizDia: 16, horizSpacing: 150, baseDia: 16, baseSpacing: 125 };
const tank2 = checkWaterTankCoP2013(tank2In);
assert(tank2.summary.pass === true, `Open-top water tank passes (UR=${tank2.summary.maxUR})`);
assert(!renderWaterTankSVG(tank2In, tank2).includes('NaN'), 'Open-Top Water Tank CAD SVG valid');

const tank3In = { fcu: 45, fy: 500, cover: 50, topCond: 'propped', wMax_mm: 0.10, Lx_m: 8.0, Ly_m: 5.0, H_m: 4.2, Hw_m: 4.0, gammaW: 10.0, tw: 400, tb: 450, vertDia: 20, vertSpacing: 125, horizDia: 16, horizSpacing: 125, baseDia: 20, baseSpacing: 125 };
const tank3 = checkWaterTankCoP2013(tank3In);
assert(tank3.cracking.pass === true && tank3.cracking.vert.wk <= 0.10 && tank3.cracking.horiz.wk <= 0.10, `Deep sprinkler tank passes strict 0.10mm BS 8007 crack check (wk=${tank3.cracking.vert.wk}/${tank3.cracking.horiz.wk}mm)`);
assert(tank3.summary.pass === true, `Deep 4m sprinkler water tank passes (UR=${tank3.summary.maxUR})`);

const tankLowDur = checkWaterTankCoP2013({ ...tank1In, fcu: 30, cover: 30 });
assert(tankLowDur.detailing.pass === false && tankLowDur.detailing.issues.length >= 2, 'BS 8007 rejects C30 concrete & <40mm cover in water tank');

// Deep open-top tank verifying non-zero cracked-section BS 8007 crack width (eps1 > eps2 -> wk > 0)
const tankCracked = checkWaterTankCoP2013({ ...tank2In, Lx_m: 8.0, Ly_m: 5.0, H_m: 4.5, Hw_m: 4.3, tw: 350, tb: 400, vertDia: 20, vertSpacing: 150, horizDia: 16, horizSpacing: 150 });
assert(tankCracked.cracking.vert.wk > 0.05 && tankCracked.cracking.vert.wk < 0.20, `Deep open-top tank computes non-zero cracked wk,v = ${tankCracked.cracking.vert.wk} mm`);

// 10. Formula Sheets Verification across all 7 Modules (No NaN/undefined in symbolic or substituted strings)
function verifyFormulaSheets(res, expectedKeys, label) {
  assert(res.formulaSheets && typeof res.formulaSheets === 'object', `${label} has formulaSheets`);
  for (const k of expectedKeys) {
    const steps = res.formulaSheets?.[k];
    assert(Array.isArray(steps) && steps.length >= 1, `${label}.formulaSheets.${k} has >= 1 step (got ${steps?.length})`);
    if (Array.isArray(steps)) {
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        const ok = s && typeof s.label === 'string' && s.label.length > 0
          && typeof s.formula === 'string' && s.formula.length > 0
          && typeof s.sub === 'string' && s.sub.length > 0
          && !s.sub.includes('NaN') && !s.sub.includes('undefined') && !s.formula.includes('undefined');
        assert(ok, `${label}.formulaSheets.${k}[${i}] valid (${s?.label})`);
      }
    }
  }
}

verifyFormulaSheets(beam1, ['flexure', 'shear', 'torsion', 'deflection', 'detailing'], 'Beam1');
verifyFormulaSheets(beam2, ['flexure', 'shear', 'torsion', 'deflection', 'detailing'], 'Beam2 (Doubly)');
verifyFormulaSheets(beam3, ['flexure', 'shear', 'torsion', 'deflection', 'detailing'], 'Beam3 (Flanged)');
verifyFormulaSheets(slab1, ['flexureX', 'flexureY', 'shear', 'deflection'], 'Slab1 (Two-way)');
verifyFormulaSheets(slabCant, ['flexureX', 'flexureY', 'shear', 'deflection'], 'SlabCant (One-way)');
verifyFormulaSheets(col1, ['slenderness', 'biaxial', 'shear', 'detailing'], 'Col1 (Short)');
verifyFormulaSheets(colSlender, ['slenderness', 'biaxial', 'shear', 'detailing'], 'ColSlender');
verifyFormulaSheets(cir1, ['slenderness', 'interaction', 'shear', 'detailing'], 'CirCol1 (Short)');
verifyFormulaSheets(cirSlender, ['slenderness', 'interaction', 'shear', 'detailing'], 'CirColSlender');
verifyFormulaSheets(wall1, ['inPlane', 'outOfPlane', 'shear', 'detailing'], 'Wall1 (Core)');
verifyFormulaSheets(wallSlender, ['inPlane', 'outOfPlane', 'shear', 'detailing'], 'WallSlender');
verifyFormulaSheets(punch1, ['face', 'perimeter1'], 'Punch1 (No links)');
verifyFormulaSheets(punch2, ['face', 'perimeter1'], 'Punch2 (With links)');
verifyFormulaSheets(ftg1, ['bearing', 'flexure', 'oneWayShear', 'punching', 'detailing'], 'Ftg1');
verifyFormulaSheets(stair1, ['loading', 'analysis', 'flexure', 'shear', 'deflection', 'detailing'], 'Stair1');
verifyFormulaSheets(tank1, ['hydrostatic', 'flexure', 'shear', 'cracking', 'detailing'], 'Tank1 (Propped)');
verifyFormulaSheets(tank2, ['hydrostatic', 'flexure', 'shear', 'cracking', 'detailing'], 'Tank2 (Open)');

// 11. RC BEAM TORSION BENCHMARK (HK CoP Concrete 2013 Cl. 6.3, Tables 6.17 & 6.18)
// Hand calc: bw=400, h=700, c=35, linkDia=12, fcu=40, fy=500, fyv=500, T=55 kNm:
// hmin=400, hmax=700 -> vt = 2*55e6 / (400^2 * (700 - 400/3)) = 110e6 / (160000 * 566.67) = 1.213 MPa
// vt,min = min(0.067*sqrt(40), 0.40) = 0.400 MPa -> needs torsion reinf!
// x1 = 400 - 70 - 12 = 318 mm, y1 = 700 - 70 - 12 = 618 mm
// (Asv/sv)_tors = 55e6 / (0.8 * 318 * 618 * 435) = 0.804 mm2/mm
// As_tors = 0.804 * (500/500) * (318 + 618) = 753 mm2
const beamTorIn = { ref: 'EB1 — Canopy Edge Beam', beamType: 'rect', fcu: 40, fy: 500, fyv: 500, cover: 35, bw: 400, bf: 1200, hf: 150, h: 700, span_m: 6.5, support: 'continuous', M_kNm: 280, V_kN: 220, T_kNm: 55, nBot: 4, diaBot: 25, nTop: 3, diaTop: 20, linkLegs: 2, linkDia: 12, linkSpacing: 125 };
const beamTor = checkBeamCoP2013(beamTorIn);
assert(beamTor.torsion.active === true && beamTor.torsion.needsReinf === true, 'Edge beam torsion active & requires closed links + long bars');
approx(beamTor.torsion.vt, 1.213, 0.5, 'Cl. 6.3 Eq. 6.53 vt = 1.213 MPa');
assert(beamTor.torsion.vtMin === 0.4, `Table 6.17 C40 vt,min = 0.40 MPa (got ${beamTor.torsion.vtMin})`);
approx(beamTor.torsion.x1, 318, 0.2, 'Cage x1 = 318 mm');
approx(beamTor.torsion.y1, 618, 0.2, 'Cage y1 = 618 mm');
approx(beamTor.torsion.AsvSvTorsReq, 0.804, 1.0, 'Cl. 6.3 Eq. 6.55 (Asv/sv)_tors = 0.804 mm2/mm');
approx(beamTor.torsion.AsTorsReq, 753, 1.0, 'Cl. 6.3 Eq. 6.56 As,tors = 753 mm2');
assert(beamTor.summary.pass === true, `Edge Beam with Torsion preset passes (UR=${beamTor.summary.maxUR})`);
assert(beam1.torsion.active === false && beam1.torsion.ur === 0, 'Zero-torsion beam torsion check inactive');
verifyFormulaSheets(beamTor, ['flexure', 'shear', 'torsion', 'deflection', 'detailing'], 'BeamTor');

// 12. Native Excel (.xlsx) Full-Formula Export Verification across ALL 7 RC Modules
function decodeAscii(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return s;
}
function extractStoreZipXmlText(bytes) {
  const dec = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;
  let out = '';
  let off = 0;
  while (off + 30 <= bytes.length) {
    if (bytes[off] !== 0x50 || bytes[off + 1] !== 0x4B || bytes[off + 2] !== 0x03 || bytes[off + 3] !== 0x04) break;
    const compSize = (bytes[off + 18] | (bytes[off + 19] << 8) | (bytes[off + 20] << 16) | (bytes[off + 21] << 24)) >>> 0;
    const nameLen = bytes[off + 26] | (bytes[off + 27] << 8);
    const extraLen = bytes[off + 28] | (bytes[off + 29] << 8);
    const dataStart = off + 30 + nameLen + extraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > bytes.length) break;
    const slice = bytes.subarray(dataStart, dataEnd);
    out += dec ? dec.decode(slice) : decodeAscii(slice);
    off = dataEnd;
  }
  return out;
}
const excelModules = [
  ['beam', beamTorIn, beamTor, 'en', 100],
  ['beam', beam2In, beam2, 'en', 100],
  ['beam', beam3In, beam3, 'zh', 100],
  ['slab', slab1In, slab1, 'en', 80],
  ['column', col1In, col1, 'en', 250],
  ['circol', cir1In, cir1, 'en', 450],
  ['circol', cir2In, cir2, 'zh', 650],
  ['wall', wall1In, wall1, 'zh', 400],
  ['punching', punch2In, punch2, 'en', 55],
  ['footing', ftgEccIn, ftgEcc, 'en', 95],
  ['stair', stair1In, stair1, 'zh', 80],
  ['tank', tank1In, tank1, 'en', 75],
  ['tank', tank3In, tank3, 'zh', 75]
];
for (const [mod, inp, res, lang, minFormulas] of excelModules) {
  const { bytes, filename, sheetNames } = buildConcreteCalcXlsx(mod, { ref: `${mod.toUpperCase()}-1`, ...inp }, res, lang);
  const isZip = bytes.length > 4000 && bytes[0] === 0x50 && bytes[1] === 0x4B && bytes[2] === 0x03 && bytes[3] === 0x04;
  const raw = decodeAscii(bytes);
  const fCount = (raw.match(/<f>/g) || []).length;
  assert(isZip, `XLSX valid ZIP header for ${mod} (${lang}, ${bytes.length} B)`);
  assert(filename.endsWith('.xlsx') && !/[\\/:*?"<>|]/.test(filename), `XLSX safe filename for ${mod}: ${filename}`);
  assert(sheetNames.length === 4 && fCount >= minFormulas, `XLSX ${mod} (${lang}) has 4 sheets & >=${minFormulas} live formulas (got ${sheetNames.length} sheets, ${fCount} formulas)`);
  assert(raw.includes('<c:scatterChart>') && (lang !== 'en' || raw.includes('Diagram Data')), `XLSX ${mod} (${lang}) embeds a live scatter-chart diagram`);
  assert(raw.includes('KEWISK') && raw.includes('showGridLines="0"') && raw.includes('_xlnm.Print_Area') && raw.includes('fullCalcOnLoad="1"') && raw.includes('FFEAF4FC') && raw.includes('O.K.'), `XLSX ${mod} (${lang}) conforms to YC Style A4 frame & formulas`);
  assert(!raw.includes('NaN') && !raw.includes('undefined') && !raw.includes('[object Object]'), `XLSX ${mod} (${lang}) has zero NaN/undefined/[object Object]`);
  if (lang === 'en') {
    const xmlText = extractStoreZipXmlText(bytes);
    assert(xmlText.length > 1000 && !/[\u4e00-\u9fff]/.test(xmlText), `XLSX ${mod} (en) has zero stray Chinese characters`);
  }
}

// 12B. YC Style Native PDF 1.4 Verification
const samplePdf = buildCalcSheetPdf({
  lang: 'en',
  filePrefix: 'CoP_Concrete_2013',
  moduleKey: 'circol',
  moduleLabel: 'RC Circular Column',
  projectRef: 'CC1 — Typical Circular Column',
  verdict: { pass: true, pillText: 'O.K.', title: 'CC1 — Ø600mm C45', subtitle: 'Governing: Circular N-M Interaction', kpis: [] },
  inputs: [{ label: 'Diameter D (mm)', value: '600' }, { label: 'Axial N (kN)', value: '3200' }],
  diagrams: [],
  cards: [{
    title: '1. Circular N-M Check',
    clause: 'Cl. 6.2.1.4',
    badge: 'PASS',
    badgeType: 'pass',
    ur: 0.300,
    rows: [['Mdes / Mcap', '183.6 / 611.6 kNm']],
    formulaSteps: [{ label: 'N-M Resistance', eq: 'M_des <= M_cap(N)', sub: '= 183.6 <= 611.6 kNm (UR = 0.300)' }]
  }]
});
const pdfStr = decodeAscii(samplePdf.bytes);
assert(pdfStr.startsWith('%PDF-1.4') && pdfStr.includes('%%EOF'), 'YC Style PDF valid PDF 1.4 structure');
assert(pdfStr.includes('(KEWISK)') && pdfStr.includes('(Project:)') && pdfStr.includes('(Structure:)') && pdfStr.includes('(Item)') && pdfStr.includes('(Calculation)') && pdfStr.includes('(Remark)') && pdfStr.includes('(O.K.)'), 'YC Style PDF contains KEWISK title block, Item|Calculation|Remark, and O.K. check');

// 13. i18n Parity
assert(Object.keys(I18N.en).length === Object.keys(I18N.zh).length, 'i18n EN and ZH key parity');

print(`\n=== CoP CONCRETE 2013 VERIFICATION COMPLETE: ${passed} passed, ${failed} failed ===`);
print(`Beam1:  UR=${beam1.summary.maxUR} (${beam1.summary.governingCheck})`);
print(`Slab1:  UR=${slab1.summary.maxUR} (${slab1.summary.governingCheck})`);
print(`Col1:   UR=${col1.summary.maxUR} (Meq=${col1.biaxial.Meq_kNm}/${col1.biaxial.Mcap_kNm} kNm)`);
print(`Cir1:   UR=${cir1.summary.maxUR} (Mdes=${cir1.interaction.Mdes_kNm}/${cir1.interaction.Mcap_kNm} kNm)`);
print(`Wall1:  UR=${wall1.summary.maxUR} (Min=${wall1.inPlane.Min_kNm}/${wall1.inPlane.McapIn_kNm} kNm)`);
print(`Punch2: UR=${punch2.summary.maxUR} (v1=${punch2.perimeter1.v1}/${punch2.perimeter1.vc} MPa, ${punch2.perimeter1.totalReinforcedPerimeters} rings)`);
print(`Ftg1:   UR=${ftg1.summary.maxUR} (qmax=${ftg1.bearing.qMax_sls}/${ftg1.bearing.qAllow_kPa} kPa, v1=${ftg1.punching.v1}/${ftg1.punching.vcPunch})`);
print(`Stair1: UR=${stair1.summary.maxUR} (M=${stair1.loading.Mdes_kNm_m} kNm/m, L/d=${stair1.deflection.actualSpanDepth}/${stair1.deflection.allowSpanDepth})`);
print(`Tank1:  UR=${tank1.summary.maxUR} (Vol=${tank1.geometry.volume_m3}m³, wk=${tank1.cracking.vert.wk}/${tank1.cracking.horiz.wk}mm)`);
