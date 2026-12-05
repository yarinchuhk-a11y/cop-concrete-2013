// HK CoP for Structural Use of Concrete 2013 — Pad Footing Design Engine
// Clause 6.7 (SLS Bearing Pressure & Uplift, ULS Flexure X/Y at Column Face,
// One-Way Shear at 1.0d, Two-Way Punching Shear at Column Face & 1.5d Perimeter)

import {
  areaPerMeter,
  getStressBlockParams,
  calcConcreteShearVc,
  getMaxShearStress,
  suggestSpacingBars
} from './rebar.js';

const GAMMA_CONC = 24.5; // kN/m3 (HK BD CoP Dead & Imposed Loads)
const GAMMA_SOIL = 19.0; // kN/m3

export function checkFootingCoP2013(inputs) {
  const {
    fcu = 40,
    fy = 500,
    cover = 50,            // bottom cover to blinding (mm, HK durability >= 50mm on blinding / 75mm cast against earth)
    Lx_m = 3.2,            // footing length along X (m)
    Ly_m = 3.2,            // footing width along Y (m)
    h = 750,               // footing thickness (mm)
    soilDepth_m = 0.5,     // backfill soil depth above footing top (m)
    cx = 500,              // column width along X (mm)
    cy = 500,              // column depth along Y (mm)
    qAllow_kPa = 250,      // allowable bearing capacity (kPa)
    // SLS unfactored loads
    Nsls_kN = 1650,
    Mxsls_kNm = 120,
    Mysls_kNm = 60,
    // ULS factored loads
    Nuls_kN = 2400,
    Mxuls_kNm = 175,
    Myuls_kNm = 90,
    // Bottom reinforcement mesh
    diaX = 20,
    spacingX = 150,
    diaY = 20,
    spacingY = 150
  } = inputs;

  const Lx_mm = Lx_m * 1000;
  const Ly_mm = Ly_m * 1000;
  const A_ftg = Lx_m * Ly_m; // m2

  // Self-weight & overburden (SLS)
  const wConc_kPa = GAMMA_CONC * (h / 1000);
  const wSoil_kPa = GAMMA_SOIL * soilDepth_m;
  const Wself_kN = (wConc_kPa + wSoil_kPa) * A_ftg;

  // =========================================================================
  // 1. SLS BEARING PRESSURE & UPLIFT CHECK
  // =========================================================================
  const qAvg_sls = (Nsls_kN + Wself_kN) / A_ftg;
  const qMx_sls = (6 * Math.abs(Mxsls_kNm)) / (Ly_m * Lx_m * Lx_m);
  const qMy_sls = (6 * Math.abs(Mysls_kNm)) / (Lx_m * Ly_m * Ly_m);
  const qMax_sls = qAvg_sls + qMx_sls + qMy_sls;
  const qMin_sls = qAvg_sls - qMx_sls - qMy_sls;
  const hasUplift = qMin_sls < 0;
  const urBearing = qMax_sls / Math.max(1, qAllow_kPa);

  // =========================================================================
  // 2. ULS NET UPWARD SOIL PRESSURE & FLEXURE AT COLUMN FACE (Cl. 6.7.2)
  // =========================================================================
  const qu_avg = Nuls_kN / A_ftg;
  const qu_Mx = (6 * Math.abs(Mxuls_kNm)) / (Ly_m * Lx_m * Lx_m);
  const qu_My = (6 * Math.abs(Myuls_kNm)) / (Lx_m * Ly_m * Ly_m);
  const qu_maxX = qu_avg + qu_Mx;
  const qu_maxY = qu_avg + qu_My;
  const qu_peak = qu_avg + qu_Mx + qu_My;

  const dx = h - cover - diaX / 2;
  const dy = h - cover - diaX - diaY / 2;
  const dAvg = (dx + dy) / 2;

  // Cantilever projections from column face (m)
  const cantX_m = Math.max(0.05, (Lx_m - cx / 1000) / 2);
  const cantY_m = Math.max(0.05, (Ly_m - cy / 1000) / 2);

  // Trapezoidal cantilever bending moment per meter width at column face
  // Pressure at column face (distance cx/2 from center)
  const qFaceX = qu_avg + qu_Mx * ((cx / 1000) / Lx_m);
  const qFaceY = qu_avg + qu_My * ((cy / 1000) / Ly_m);
  // M = qFace * cant^2 / 2 + (qMax - qFace) * cant^2 / 3
  const MxFace_kNm_m = qFaceX * (cantX_m * cantX_m) / 2 + (qu_maxX - qFaceX) * (cantX_m * cantX_m) / 3;
  const MyFace_kNm_m = qFaceY * (cantY_m * cantY_m) / 2 + (qu_maxY - qFaceY) * (cantY_m * cantY_m) / 3;

  const sb = getStressBlockParams(fcu);
  const fyd = 0.87 * fy;
  const AsMin = 0.0013 * 1000 * h; // Table 9.1 min 0.13% bh

  const calcFlex = (M_kNm_m, d_mm) => {
    const M_Nmm = M_kNm_m * 1e6;
    const K = M_Nmm / (1000 * d_mm * d_mm * fcu);
    const denom = 2 * (sb.fcd / fcu);
    const inner = Math.max(0.001, 0.25 - Math.min(K, sb.kPrime) / denom);
    const z = Math.min(0.95 * d_mm, d_mm * (0.5 + Math.sqrt(inner)));
    const AsReq = M_Nmm / (fyd * z);
    return { K: +K.toFixed(4), z: +z.toFixed(1), AsReq: Math.round(AsReq), AsDesign: Math.round(Math.max(AsReq, AsMin)), tooThin: K > sb.kPrime };
  };

  const flexX = calcFlex(MxFace_kNm_m, dx);
  const flexY = calcFlex(MyFace_kNm_m, dy);
  const AsProvX = areaPerMeter(diaX, spacingX, 1);
  const AsProvY = areaPerMeter(diaY, spacingY, 1);

  const urFlexX = flexX.tooThin ? Math.max(1.05, flexX.K / sb.kPrime) : flexX.AsDesign / Math.max(1, AsProvX);
  const urFlexY = flexY.tooThin ? Math.max(1.05, flexY.K / sb.kPrime) : flexY.AsDesign / Math.max(1, AsProvY);
  const urFlex = Math.max(urFlexX, urFlexY);

  // =========================================================================
  // 3. ONE-WAY BEAM SHEAR AT 1.0d FROM COLUMN FACE (Cl. 6.7.3)
  // =========================================================================
  const remX_m = Math.max(0, cantX_m - dx / 1000);
  const remY_m = Math.max(0, cantY_m - dy / 1000);
  const V1x_kN_m = remX_m > 0 ? ((qu_maxX + (qu_avg + qu_Mx * ((Lx_m - 2 * remX_m) / Lx_m))) / 2) * remX_m : 0;
  const V1y_kN_m = remY_m > 0 ? ((qu_maxY + (qu_avg + qu_My * ((Ly_m - 2 * remY_m) / Ly_m))) / 2) * remY_m : 0;

  const v1x = (V1x_kN_m * 1000) / (1000 * dx);
  const v1y = (V1y_kN_m * 1000) / (1000 * dy);
  const vcX = calcConcreteShearVc(AsProvX, 1000, dx, fcu, false).vc;
  const vcY = calcConcreteShearVc(AsProvY, 1000, dy, fcu, false).vc;
  const urOneWay = Math.max(v1x / vcX, v1y / vcY);

  // =========================================================================
  // 4. TWO-WAY PUNCHING SHEAR (COLUMN FACE u0 & 1.5d PERIMETER u1 — Cl. 6.7.3)
  // =========================================================================
  const vMax = getMaxShearStress(fcu);
  const u0 = 2 * (cx + cy);
  const v0 = (Nuls_kN * 1000) / (u0 * dAvg);
  const urFace = v0 / vMax;

  // 1.5d perimeter clipped to footing boundary
  const px1 = Math.min(Lx_mm, cx + 3 * dAvg);
  const py1 = Math.min(Ly_mm, cy + 3 * dAvg);
  const outsideFtg = (cx + 3 * dAvg >= Lx_mm) && (cy + 3 * dAvg >= Ly_mm);
  const A_inside_m2 = (px1 / 1000) * (py1 / 1000);
  const u1 = 2 * (px1 + py1);
  const Vpunch_kN = outsideFtg ? 0 : Math.max(0, Nuls_kN - qu_avg * A_inside_m2);
  const v1 = outsideFtg ? 0 : (Vpunch_kN * 1000) / (u1 * dAvg);

  const AsAvg = Math.sqrt(AsProvX * AsProvY);
  const vcPunch = calcConcreteShearVc(AsAvg, 1000, dAvg, fcu, false).vc;
  const urPunch15 = outsideFtg ? 0 : v1 / vcPunch;
  const urPunch = Math.max(urFace, urPunch15);

  const checks = [
    { key: 'SLS Bearing Pressure (qmax ≤ qallow)', ur: hasUplift ? Math.max(1.01, urBearing) : urBearing },
    { key: 'ULS Flexure X & Y (Cl. 6.7.2)', ur: urFlex },
    { key: 'One-Way Shear at 1.0d (Cl. 6.7.3)', ur: urOneWay },
    { key: 'Punching Shear Face & 1.5d (Cl. 6.7.3)', ur: urPunch }
  ];
  let governing = checks[0];
  for (const c of checks) if (c.ur > governing.ur) governing = c;

  return {
    element: 'footing',
    geometry: {
      Lx_m, Ly_m, h, cover, cx, cy, soilDepth_m,
      dx: +dx.toFixed(1), dy: +dy.toFixed(1), dAvg: +dAvg.toFixed(1),
      cantX_m: +cantX_m.toFixed(2), cantY_m: +cantY_m.toFixed(2),
      Wself_kN: +Wself_kN.toFixed(1)
    },
    bearing: {
      qAllow_kPa,
      qMax_sls: +qMax_sls.toFixed(1),
      qMin_sls: +qMin_sls.toFixed(1),
      qAvg_sls: +qAvg_sls.toFixed(1),
      qu_peak: +qu_peak.toFixed(1),
      hasUplift,
      ur: +urBearing.toFixed(3),
      pass: urBearing <= 1.0 && !hasUplift
    },
    flexure: {
      MxFace: +MxFace_kNm_m.toFixed(1),
      MyFace: +MyFace_kNm_m.toFixed(1),
      flexX: { ...flexX, AsProv: Math.round(AsProvX), suggested: suggestSpacingBars(flexX.AsDesign, 300, 1), ur: +urFlexX.toFixed(3), pass: urFlexX <= 1.0 },
      flexY: { ...flexY, AsProv: Math.round(AsProvY), suggested: suggestSpacingBars(flexY.AsDesign, 300, 1), ur: +urFlexY.toFixed(3), pass: urFlexY <= 1.0 },
      AsMin: Math.round(AsMin),
      ur: +urFlex.toFixed(3),
      pass: urFlex <= 1.0
    },
    oneWayShear: {
      V1x_kN_m: +V1x_kN_m.toFixed(1),
      V1y_kN_m: +V1y_kN_m.toFixed(1),
      v1x: +v1x.toFixed(3),
      v1y: +v1y.toFixed(3),
      vcX, vcY,
      ur: +urOneWay.toFixed(3),
      pass: urOneWay <= 1.0
    },
    punching: {
      u0: Math.round(u0),
      v0: +v0.toFixed(3),
      vMax,
      u1: Math.round(u1),
      A_inside_m2: +A_inside_m2.toFixed(2),
      Vpunch_kN: +Vpunch_kN.toFixed(1),
      v1: +v1.toFixed(3),
      vcPunch,
      outsideFtg,
      ur: +urPunch.toFixed(3),
      pass: urPunch <= 1.0
    },
    summary: {
      pass: governing.ur <= 1.0 && !hasUplift,
      maxUR: +governing.ur.toFixed(3),
      governingCheck: governing.key
    }
  };
}
