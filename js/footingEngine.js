// HK CoP for Structural Use of Concrete 2013 — Detailed Pad Footing Design Engine
// Supports Concentric & Eccentric Column Placement (ex_col, ey_col from Footing Center)
// Covers:
//  1. Geometry, Self-Weight, Eccentricity & Kern Check
//  2. SLS 4-Corner Soil Bearing Pressure & Uplift / Redistributed Pressure
//  3. ULS Flexure at All 4 Column Faces (Cl. 6.7.2 & Cl. 6.1.2.4) + Banding Check (Cl. 6.7.2.2)
//  4. ULS One-Way Beam Shear at 1.0d from All 4 Column Faces (Cl. 6.7.3 & Table 6.3)
//  5. ULS Two-Way Punching Shear at Column Face u0 & Clipped 1.5d Perimeter u1 (Cl. 6.7.3 & Cl. 6.1.5)
//  6. Detailing, Min/Max Steel (Table 9.1), Bar Spacing & Tension Anchorage Length (Cl. 8.4)
//  + Complete step-by-step symbolic formulas & numeric substitutions for PDF/Print Calc Sheets

import {
  areaPerMeter,
  getStressBlockParams,
  calcConcreteShearVc,
  getMaxShearStress,
  suggestSpacingBars
} from './rebar.js';

const GAMMA_CONC = 24.5; // kN/m3 (HK BD CoP Dead & Imposed Loads)
const GAMMA_SOIL = 19.0; // kN/m3

function fmt(n, dec = 2) {
  return Number.isFinite(n) ? Number(n).toFixed(dec) : '0';
}

export function checkFootingCoP2013(inputs) {
  const {
    fcu = 40,
    fy = 500,
    cover = 50,            // bottom cover to blinding (mm, >=50mm blinding / 75mm earth)
    Lx_m = 3.2,            // footing length along X (m)
    Ly_m = 3.2,            // footing width along Y (m)
    h = 750,               // footing thickness (mm)
    soilDepth_m = 0.5,     // backfill soil depth above footing top (m)
    cx = 500,              // column width along X (mm)
    cy = 500,              // column depth along Y (mm)
    eccentric = false,     // enable off-center column
    ex_col_mm = 0,         // column center X-offset from footing center (+right / -left, mm)
    ey_col_mm = 0,         // column center Y-offset from footing center (+top / -bottom, mm)
    qAllow_kPa = 250,      // allowable bearing capacity (kPa)
    // SLS unfactored column actions
    Nsls_kN = 1650,
    Mxsls_kNm = 120,       // moment causing pressure variation along X (about Y-axis)
    Mysls_kNm = 60,        // moment causing pressure variation along Y (about X-axis)
    // ULS factored column actions
    Nuls_kN = 2400,
    Mxuls_kNm = 175,
    Myuls_kNm = 90,
    // Bottom reinforcement mesh
    diaX = 20,
    spacingX = 150,
    diaY = 20,
    spacingY = 150
  } = inputs;

  const Lx_mm = Math.max(500, Lx_m * 1000);
  const Ly_mm = Math.max(500, Ly_m * 1000);
  const A_ftg = Lx_m * Ly_m; // m2

  // Clamp column offset safely within footing boundaries
  const maxEx = Math.max(0, (Lx_mm - cx) / 2);
  const maxEy = Math.max(0, (Ly_mm - cy) / 2);
  const ex_mm = eccentric ? Math.max(-maxEx, Math.min(maxEx, ex_col_mm)) : 0;
  const ey_mm = eccentric ? Math.max(-maxEy, Math.min(maxEy, ey_col_mm)) : 0;
  const ex_m = ex_mm / 1000;
  const ey_m = ey_mm / 1000;
  const isEccentric = Math.abs(ex_mm) > 0.5 || Math.abs(ey_mm) > 0.5;

  // Four cantilever projections from column faces to footing edges (m)
  const aX_right = Math.max(0, Lx_m / 2 - ex_m - cx / 2000);
  const aX_left  = Math.max(0, Lx_m / 2 + ex_m - cx / 2000);
  const aY_top   = Math.max(0, Ly_m / 2 - ey_m - cy / 2000);
  const aY_bot   = Math.max(0, Ly_m / 2 + ey_m - cy / 2000);

  // Effective depths (mm)
  const dx = h - cover - diaX / 2;
  const dy = h - cover - diaX - diaY / 2;
  const dAvg = (dx + dy) / 2;

  // Self-weight & soil overburden (SLS)
  const wConc_kPa = GAMMA_CONC * (h / 1000);
  const wSoil_kPa = GAMMA_SOIL * soilDepth_m;
  const Wself_kN = (wConc_kPa + wSoil_kPa) * A_ftg;
  const Ptot_sls = Nsls_kN + Wself_kN;

  // =========================================================================
  // 1. SLS TOTAL MOMENTS, ECCENTRICITY, 4-CORNER BEARING PRESSURE & UPLIFT
  // =========================================================================
  // Moment about footing centroid = applied column moment + N * column_offset
  const Mxtot_sls = Mxsls_kNm + Nsls_kN * ex_m;
  const Mytot_sls = Mysls_kNm + Nsls_kN * ey_m;

  const ex_tot_m = Ptot_sls > 0.1 ? Mxtot_sls / Ptot_sls : 0;
  const ey_tot_m = Ptot_sls > 0.1 ? Mytot_sls / Ptot_sls : 0;
  const kernRatio = (6 * Math.abs(ex_tot_m)) / Lx_m + (6 * Math.abs(ey_tot_m)) / Ly_m; // <= 1.0 means no tension anywhere

  // Elastic stress distribution: q(x,y) = P/A + (12*Mx_tot/(Ly*Lx^3))*x + (12*My_tot/(Lx*Ly^3))*y
  const Zx_soil = (Ly_m * Lx_m * Lx_m) / 6; // m3
  const Zy_soil = (Lx_m * Ly_m * Ly_m) / 6; // m3
  const qAvg_sls = Ptot_sls / A_ftg;
  const dqX_sls = Mxtot_sls / Zx_soil; // signed: + at x = +Lx/2 (right), - at x = -Lx/2 (left)
  const dqY_sls = Mytot_sls / Zy_soil; // signed: + at y = +Ly/2 (top), - at y = -Ly/2 (bottom)

  // Pressures along X centerline (for elevation pressure diagram)
  const qRight_sls = qAvg_sls + dqX_sls;
  const qLeft_sls  = qAvg_sls - dqX_sls;

  // Exact 4 corner pressures (kPa)
  const qCorners_sls = [
    qAvg_sls + dqX_sls + dqY_sls,
    qAvg_sls + dqX_sls - dqY_sls,
    qAvg_sls - dqX_sls + dqY_sls,
    qAvg_sls - dqX_sls - dqY_sls
  ];
  const qMax_elastic = Math.max(...qCorners_sls);
  const qMin_sls = Math.min(...qCorners_sls);
  const hasUplift = qMin_sls < -0.05;

  // If uniaxial uplift occurs (e.g. |ex_tot| > Lx/6 and ey_tot ~ 0), also estimate triangular redistributed qmax
  let qMax_sls = qMax_elastic;
  let upliftNote = 'No base tension (q_min ≥ 0, resultant within middle-third kern)';
  if (hasUplift) {
    const effLx = Math.max(0.2 * Lx_m, 3 * (Lx_m / 2 - Math.abs(ex_tot_m)));
    const effLy = Math.max(0.2 * Ly_m, 3 * (Ly_m / 2 - Math.abs(ey_tot_m)));
    if (Math.abs(ey_tot_m) < 0.005 && Math.abs(ex_tot_m) > Lx_m / 6) {
      qMax_sls = (2 * Ptot_sls) / (Ly_m * effLx);
      upliftNote = `Uniaxial uplift (|e_x| = ${fmt(Math.abs(ex_tot_m), 3)}m > Lx/6 = ${fmt(Lx_m / 6, 3)}m): cracked triangular contact length = ${fmt(effLx, 2)}m, redistributed q_max = ${fmt(qMax_sls, 1)} kPa`;
    } else if (Math.abs(ex_tot_m) < 0.005 && Math.abs(ey_tot_m) > Ly_m / 6) {
      qMax_sls = (2 * Ptot_sls) / (Lx_m * effLy);
      upliftNote = `Uniaxial uplift (|e_y| = ${fmt(Math.abs(ey_tot_m), 3)}m > Ly/6 = ${fmt(Ly_m / 6, 3)}m): cracked triangular contact length = ${fmt(effLy, 2)}m, redistributed q_max = ${fmt(qMax_sls, 1)} kPa`;
    } else {
      upliftNote = `Biaxial base uplift (q_min = ${fmt(qMin_sls, 1)} kPa < 0, kern ratio = ${fmt(kernRatio, 2)} > 1.0): enlarge footing or reduce column offset.`;
    }
  }
  const urBearing = qMax_sls / Math.max(1, qAllow_kPa);

  // =========================================================================
  // 2. ULS NET UPWARD SOIL PRESSURE & EXACT 4-FACE FLEXURE (Cl. 6.7.2 & 6.1.2.4)
  // =========================================================================
  const Mxtot_uls = Mxuls_kNm + Nuls_kN * ex_m;
  const Mytot_uls = Myuls_kNm + Nuls_kN * ey_m;
  const qu_avg = Nuls_kN / A_ftg;
  const dqu_X = Mxtot_uls / Zx_soil; // signed: + at right (+Lx/2), - at left (-Lx/2)
  const dqu_Y = Mytot_uls / Zy_soil; // signed: + at top (+Ly/2), - at bottom (-Ly/2)
  const qu_peak = qu_avg + Math.abs(dqu_X) + Math.abs(dqu_Y);

  // Pressure function along X (averaged over Ly): qx(x) = qu_avg + (2*dqu_X/Lx)*x
  const qxAt = x_m => Math.max(0, qu_avg + (2 * dqu_X / Lx_m) * x_m);
  const qyAt = y_m => Math.max(0, qu_avg + (2 * dqu_Y / Ly_m) * y_m);

  // Cantilever moment at column face for trapezoidal upward pressure from face (qFace) to edge (qEdge) over span a:
  // M = qFace * a^2 / 2 + (qEdge - qFace) * a^2 / 3  = (a^2 / 6) * (qFace + 2 * qEdge)
  const xFaceR = ex_m + cx / 2000;
  const xFaceL = ex_m - cx / 2000;
  const yFaceT = ey_m + cy / 2000;
  const yFaceB = ey_m - cy / 2000;

  const qFaceXR = qxAt(xFaceR), qEdgeXR = qxAt(Lx_m / 2);
  const qFaceXL = qxAt(xFaceL), qEdgeXL = qxAt(-Lx_m / 2);
  const MxRight = (aX_right * aX_right / 6) * (qFaceXR + 2 * qEdgeXR);
  const MxLeft  = (aX_left  * aX_left  / 6) * (qFaceXL + 2 * qEdgeXL);
  const govSideX = MxRight >= MxLeft ? 'Right' : 'Left';
  const MxFace_kNm_m = Math.max(MxRight, MxLeft);
  const aX_gov = govSideX === 'Right' ? aX_right : aX_left;
  const qFaceX_gov = govSideX === 'Right' ? qFaceXR : qFaceXL;
  const qEdgeX_gov = govSideX === 'Right' ? qEdgeXR : qEdgeXL;

  const qFaceYT = qyAt(yFaceT), qEdgeYT = qyAt(Ly_m / 2);
  const qFaceYB = qyAt(yFaceB), qEdgeYB = qyAt(-Ly_m / 2);
  const MyTop = (aY_top * aY_top / 6) * (qFaceYT + 2 * qEdgeYT);
  const MyBot = (aY_bot * aY_bot / 6) * (qFaceYB + 2 * qEdgeYB);
  const govSideY = MyTop >= MyBot ? 'Top' : 'Bottom';
  const MyFace_kNm_m = Math.max(MyTop, MyBot);
  const aY_gov = govSideY === 'Top' ? aY_top : aY_bot;
  const qFaceY_gov = govSideY === 'Top' ? qFaceYT : qFaceYB;
  const qEdgeY_gov = govSideY === 'Top' ? qEdgeYT : qEdgeYB;

  // Flexural calculation per HK CoP Concrete 2013 Cl. 6.1.2.4
  const sb = getStressBlockParams(fcu);
  const fyd = 0.87 * fy;
  const AsMin = 0.0013 * 1000 * h; // Table 9.1: 0.13% bh

  const calcFlex = (M_kNm_m, d_mm) => {
    const M_Nmm = M_kNm_m * 1e6;
    const K = M_Nmm / (1000 * d_mm * d_mm * fcu);
    const denom = 2 * (sb.fcd / fcu);
    const inner = Math.max(0.001, 0.25 - Math.min(K, sb.kPrime) / denom);
    const z = Math.min(0.95 * d_mm, d_mm * (0.5 + Math.sqrt(inner)));
    const x_na = (2 * (d_mm - z)) / sb.lambdaS;
    const AsReq = M_Nmm / (fyd * z);
    return {
      K: +K.toFixed(4),
      kPrime: sb.kPrime,
      z: +z.toFixed(1),
      x: +x_na.toFixed(1),
      AsReq: Math.round(AsReq),
      AsDesign: Math.round(Math.max(AsReq, AsMin)),
      tooThin: K > sb.kPrime
    };
  };

  const flexX = calcFlex(MxFace_kNm_m, dx);
  const flexY = calcFlex(MyFace_kNm_m, dy);
  const AsProvX = areaPerMeter(diaX, spacingX, 1);
  const AsProvY = areaPerMeter(diaY, spacingY, 1);

  const urFlexX = flexX.tooThin ? Math.max(1.05, flexX.K / sb.kPrime) : flexX.AsDesign / Math.max(1, AsProvX);
  const urFlexY = flexY.tooThin ? Math.max(1.05, flexY.K / sb.kPrime) : flexY.AsDesign / Math.max(1, AsProvY);
  const urFlex = Math.max(urFlexX, urFlexY);

  // Cl. 6.7.2.2 Rebar concentration band check: if L > 1.5*(c + 3d)
  const bandWidthY_mm = cy + 3 * dx;
  const needsBandX = Ly_mm > 1.5 * bandWidthY_mm;
  const bandWidthX_mm = cx + 3 * dy;
  const needsBandY = Lx_mm > 1.5 * bandWidthX_mm;

  // =========================================================================
  // 3. ULS ONE-WAY BEAM SHEAR AT 1.0d FROM ALL 4 COLUMN FACES (Cl. 6.7.3)
  // =========================================================================
  const remXR = Math.max(0, aX_right - dx / 1000);
  const remXL = Math.max(0, aX_left  - dx / 1000);
  const V1xR = remXR > 0 ? 0.5 * (qxAt(xFaceR + dx / 1000) + qEdgeXR) * remXR : 0;
  const V1xL = remXL > 0 ? 0.5 * (qxAt(xFaceL - dx / 1000) + qEdgeXL) * remXL : 0;
  const govShearSideX = V1xR >= V1xL ? 'Right' : 'Left';
  const V1x_kN_m = Math.max(V1xR, V1xL);
  const remX_gov = govShearSideX === 'Right' ? remXR : remXL;

  const remYT = Math.max(0, aY_top - dy / 1000);
  const remYB = Math.max(0, aY_bot - dy / 1000);
  const V1yT = remYT > 0 ? 0.5 * (qyAt(yFaceT + dy / 1000) + qEdgeYT) * remYT : 0;
  const V1yB = remYB > 0 ? 0.5 * (qyAt(yFaceB - dy / 1000) + qEdgeYB) * remYB : 0;
  const govShearSideY = V1yT >= V1yB ? 'Top' : 'Bottom';
  const V1y_kN_m = Math.max(V1yT, V1yB);
  const remY_gov = govShearSideY === 'Top' ? remYT : remYB;

  const v1x = (V1x_kN_m * 1000) / (1000 * dx);
  const v1y = (V1y_kN_m * 1000) / (1000 * dy);
  const vcXCalc = calcConcreteShearVc(AsProvX, 1000, dx, fcu, false);
  const vcYCalc = calcConcreteShearVc(AsProvY, 1000, dy, fcu, false);
  const vcX = vcXCalc.vc;
  const vcY = vcYCalc.vc;
  const urOneWay = Math.max(v1x / vcX, v1y / vcY);

  // =========================================================================
  // 4. ULS TWO-WAY PUNCHING SHEAR (FACE u0 & CLIPPED 1.5d PERIMETER u1)
  // =========================================================================
  const vMax = getMaxShearStress(fcu);
  // Column face perimeter u0 (clipped if column flush with footing edge)
  const flushRight = aX_right < 0.005;
  const flushLeft  = aX_left  < 0.005;
  const flushTop   = aY_top   < 0.005;
  const flushBot   = aY_bot   < 0.005;
  const u0 = (flushRight ? 0 : cy) + (flushLeft ? 0 : cy) + (flushTop ? 0 : cx) + (flushBot ? 0 : cx);
  const u0Safe = Math.max(cx + cy, u0);
  const v0 = (Nuls_kN * 1000) / (u0Safe * dAvg);
  const urFace = v0 / vMax;

  // 1.5d control box in footing coordinates (origin at footing center)
  const d15_mm = 1.5 * dAvg;
  const rawXL = ex_mm - cx / 2 - d15_mm;
  const rawXR = ex_mm + cx / 2 + d15_mm;
  const rawYB = ey_mm - cy / 2 - d15_mm;
  const rawYT = ey_mm + cy / 2 + d15_mm;

  const clipXL = Math.max(-Lx_mm / 2, rawXL);
  const clipXR = Math.min( Lx_mm / 2, rawXR);
  const clipYB = Math.max(-Ly_mm / 2, rawYB);
  const clipYT = Math.min( Ly_mm / 2, rawYT);

  const actLeft  = rawXL > -Lx_mm / 2 + 1;
  const actRight = rawXR <  Lx_mm / 2 - 1;
  const actBot   = rawYB > -Ly_mm / 2 + 1;
  const actTop   = rawYT <  Ly_mm / 2 - 1;

  const clipW_mm = Math.max(0, clipXR - clipXL);
  const clipH_mm = Math.max(0, clipYT - clipYB);
  // Active punching perimeter u1 only sums interior sides inside the footing boundary
  const u1 = (actLeft ? clipH_mm : 0) + (actRight ? clipH_mm : 0) + (actBot ? clipW_mm : 0) + (actTop ? clipW_mm : 0);
  const outsideFtg = u1 < 1;

  // Upward soil force inside clipped 1.5d area (evaluated at centroid of clipped box)
  const A_inside_m2 = (clipW_mm / 1000) * (clipH_mm / 1000);
  const xBarClip_m = (clipXL + clipXR) / 2000;
  const yBarClip_m = (clipYB + clipYT) / 2000;
  const qu_clipAvg = Math.max(0, qu_avg + (2 * dqu_X / Lx_m) * xBarClip_m + (2 * dqu_Y / Ly_m) * yBarClip_m);
  const Vup_inside_kN = qu_clipAvg * A_inside_m2;
  const Vpunch_kN = outsideFtg ? 0 : Math.max(0, Nuls_kN - Vup_inside_kN);
  const v1 = outsideFtg ? 0 : (Vpunch_kN * 1000) / (u1 * dAvg);

  const AsAvg = Math.sqrt(AsProvX * AsProvY);
  const vcPunchCalc = calcConcreteShearVc(AsAvg, 1000, dAvg, fcu, false);
  const vcPunch = vcPunchCalc.vc;
  const urPunch15 = outsideFtg ? 0 : v1 / vcPunch;
  const urPunch = Math.max(urFace, urPunch15);

  // =========================================================================
  // 5. DETAILING, SPACING & TENSION ANCHORAGE LENGTH (Cl. 8.4 & Table 8.4)
  // =========================================================================
  // Design ultimate anchorage bond stress fbu = beta * sqrt(fcu), beta = 0.50 for Type 2 deformed bars in tension (Table 8.3)
  const fbu = 0.50 * Math.sqrt(fcu);
  const lbdX_mm = Math.round((0.87 * fy * diaX) / (4 * fbu));
  const lbdY_mm = Math.round((0.87 * fy * diaY) / (4 * fbu));
  // Straight length available from column face to footing end (less end cover)
  const availAnchX_mm = Math.round(Math.min(aX_left, aX_right) * 1000 - cover);
  const availAnchY_mm = Math.round(Math.min(aY_bot, aY_top) * 1000 - cover);
  const needsHookX = availAnchX_mm < lbdX_mm;
  const needsHookY = availAnchY_mm < lbdY_mm;

  const maxSp = Math.min(3 * dAvg, 300);
  const spacingPass = spacingX <= maxSp && spacingY <= maxSp;

  // =========================================================================
  // 6. FULL SUBMISSION-GRADE STEP-BY-STEP FORMULA SHEETS (FOR UI & PDF PRINT)
  // =========================================================================
  const formulaSheets = {
    bearing: [
      {
        label: 'Footing Area & Self-Weight + Overburden (SLS)',
        formula: 'W_self = (γ_c·h + γ_s·h_s)·Lx·Ly',
        sub: `(${GAMMA_CONC}×${fmt(h / 1000, 3)} + ${GAMMA_SOIL}×${fmt(soilDepth_m, 2)}) × ${Lx_m}×${Ly_m} = ${fmt(Wself_kN, 1)} kN;  P_tot = ${Nsls_kN} + ${fmt(Wself_kN, 1)} = ${fmt(Ptot_sls, 1)} kN`
      },
      {
        label: 'Total SLS Moments about Footing Centroid',
        formula: 'M_x,tot = M_x + N·e_xc ;  M_y,tot = M_y + N·e_yc',
        sub: `M_x,tot = ${Mxsls_kNm} + ${Nsls_kN}×(${fmt(ex_m, 3)}) = ${fmt(Mxtot_sls, 1)} kNm;  M_y,tot = ${Mysls_kNm} + ${Nsls_kN}×(${fmt(ey_m, 3)}) = ${fmt(Mytot_sls, 1)} kNm`
      },
      {
        label: 'Resultant Eccentricity & Middle-Third Kern Check',
        formula: 'e_x = M_x,tot / P_tot ;  6|e_x|/Lx + 6|e_y|/Ly ≤ 1.0',
        sub: `e_x = ${fmt(ex_tot_m * 1000, 1)} mm, e_y = ${fmt(ey_tot_m * 1000, 1)} mm;  Kern ratio = ${fmt(kernRatio, 3)} ${hasUplift ? '> 1.0 (UPLIFT)' : '≤ 1.0 (Full Contact)'}`
      },
      {
        label: 'SLS 4-Corner Bearing Pressure',
        formula: 'q = P_tot/(Lx·Ly) ± 6·M_x,tot/(Ly·Lx²) ± 6·M_y,tot/(Lx·Ly²)',
        sub: `${fmt(qAvg_sls, 1)} ± ${fmt(Math.abs(dqX_sls), 1)} ± ${fmt(Math.abs(dqY_sls), 1)} → q_max = ${fmt(qMax_sls, 1)} kPa (≤ ${qAllow_kPa} kPa), q_min = ${fmt(qMin_sls, 1)} kPa`
      }
    ],
    flexure: [
      {
        label: 'ULS Total Moments & Net Upward Soil Pressure',
        formula: 'q_u(x,y) = N_ULS/(Lx·Ly) + (12·M_x,u/(Ly·Lx³))·x + (12·M_y,u/(Lx·Ly³))·y',
        sub: `M_x,u = ${fmt(Mxtot_uls, 1)} kNm, M_y,u = ${fmt(Mytot_uls, 1)} kNm → q_u,avg = ${fmt(qu_avg, 1)} kPa, Δq_x = ±${fmt(Math.abs(dqu_X), 1)}, Δq_y = ±${fmt(Math.abs(dqu_Y), 1)} kPa`
      },
      {
        label: `Governing X-Dir Cantilever Moment (${govSideX} Face, a_x = ${fmt(aX_gov, 2)} m)`,
        formula: 'M_x = (a_x² / 6)·(q_face + 2·q_edge)',
        sub: `(${fmt(aX_gov, 2)}² / 6)×(${fmt(qFaceX_gov, 1)} + 2×${fmt(qEdgeX_gov, 1)}) = ${fmt(MxFace_kNm_m, 1)} kNm/m (dx = ${fmt(dx, 1)} mm)`
      },
      {
        label: 'X-Dir Flexural Steel (Cl. 6.1.2.4)',
        formula: 'K = M/(b·d²·fcu);  z = d·[0.5 + √(0.25 − K/0.893)] ≤ 0.95d;  As = M/(0.87·fy·z)',
        sub: `K = ${flexX.K} (≤ ${sb.kPrime}), z = ${flexX.z} mm → As,req = ${flexX.AsReq} mm²/m (min ${Math.round(AsMin)}) vs Prov T${diaX}-${spacingX} (${Math.round(AsProvX)} mm²/m)`
      },
      {
        label: `Governing Y-Dir Cantilever Moment (${govSideY} Face, a_y = ${fmt(aY_gov, 2)} m)`,
        formula: 'M_y = (a_y² / 6)·(q_face + 2·q_edge);  As = M_y / (0.87·fy·z_y)',
        sub: `M_y = ${fmt(MyFace_kNm_m, 1)} kNm/m (dy = ${fmt(dy, 1)} mm), K = ${flexY.K}, z = ${flexY.z} mm → As,req = ${flexY.AsReq} vs Prov T${diaY}-${spacingY} (${Math.round(AsProvY)} mm²/m)`
      }
    ],
    oneWayShear: [
      {
        label: `X-Dir Shear at 1.0·dx from ${govShearSideX} Face (rem = ${fmt(remX_gov, 2)} m)`,
        formula: 'V_1x = 0.5·(q_1d + q_edge)·(a_x − d_x);  v_1x = V_1x / (1000·d_x)',
        sub: `V_1x = ${fmt(V1x_kN_m, 1)} kN/m → v_1x = (${fmt(V1x_kN_m, 1)}×10³)/(1000×${fmt(dx, 1)}) = ${fmt(v1x, 3)} N/mm²`
      },
      {
        label: 'X-Dir Concrete Shear Resistance vc (Table 6.3)',
        formula: 'vc = (0.79/1.25)·(100As/bd)^(1/3)·(400/d)^(1/4)·(min(fcu,40)/25)^(1/3)',
        sub: `0.632 × (${vcXCalc.rhoPct})^(1/3) × ${vcXCalc.depthFactor} × ${vcXCalc.fcuFactor} = ${vcX} N/mm² (v_1x/vc = ${fmt(v1x / vcX, 3)})`
      },
      {
        label: `Y-Dir Shear at 1.0·dy from ${govShearSideY} Face (rem = ${fmt(remY_gov, 2)} m)`,
        formula: 'v_1y = V_1y / (1000·d_y) ≤ v_c,y',
        sub: `V_1y = ${fmt(V1y_kN_m, 1)} kN/m → v_1y = ${fmt(v1y, 3)} N/mm² vs v_c,y = ${vcY} N/mm² (UR = ${fmt(v1y / vcY, 3)})`
      }
    ],
    punching: [
      {
        label: 'Column Face Shear Check (Cl. 6.7.3 & Cl. 6.1.5.7)',
        formula: 'v_0 = N_ULS / (u_0·d_avg) ≤ v_max = min(0.8·√fcu, 7.0)',
        sub: `u_0 = ${Math.round(u0Safe)} mm, d_avg = ${fmt(dAvg, 1)} mm → v_0 = (${Nuls_kN}×10³)/(${Math.round(u0Safe)}×${fmt(dAvg, 1)}) = ${fmt(v0, 3)} N/mm² ≤ ${vMax} N/mm²`
      },
      {
        label: '1.5d Clipped Control Perimeter & Net Upward Soil Deduction',
        formula: 'V_punch = N_ULS − q_u,clip · A_1.5d ;  v_1 = V_punch / (u_1 · d_avg)',
        sub: outsideFtg
          ? `1.5d perimeter extends outside all footing edges → punching at 1.5d does not govern`
          : `Box ${Math.round(clipW_mm)}×${Math.round(clipH_mm)} mm (A = ${fmt(A_inside_m2, 2)} m², active u_1 = ${Math.round(u1)} mm); V_punch = ${Nuls_kN} − ${fmt(qu_clipAvg, 1)}×${fmt(A_inside_m2, 2)} = ${fmt(Vpunch_kN, 1)} kN`
      },
      {
        label: '1.5d Punching Stress vs Concrete Capacity vc (Table 6.3)',
        formula: 'v_1 = V_punch / (u_1·d_avg) ≤ v_c (using ρ_avg = √(ρ_x·ρ_y))',
        sub: outsideFtg
          ? `v_1 = 0.000 ≤ v_c = ${vcPunch} N/mm²`
          : `v_1 = (${fmt(Vpunch_kN, 1)}×10³)/(${Math.round(u1)}×${fmt(dAvg, 1)}) = ${fmt(v1, 3)} N/mm² ≤ v_c = ${vcPunch} N/mm² (UR = ${fmt(urPunch15, 3)})`
      }
    ],
    detailing: [
      {
        label: 'Tension Anchorage Bond Stress & Length (Cl. 8.4, Table 8.3)',
        formula: 'f_bu = 0.50·√fcu ;  l_bd = (0.87·fy·Ø) / (4·f_bu)',
        sub: `f_bu = ${fmt(fbu, 2)} N/mm² → l_bd,x = ${lbdX_mm} mm (avail ${availAnchX_mm} mm${needsHookX ? ' — provide 90° bob/hook' : ' — straight OK'}), l_bd,y = ${lbdY_mm} mm (avail ${availAnchY_mm} mm${needsHookY ? ' — provide 90° bob/hook' : ' — straight OK'})`
      },
      {
        label: 'Rebar Concentration Band Check (Cl. 6.7.2.2)',
        formula: 'Band width = c + 3·d; concentrate 2/3 steel if L > 1.5·(c + 3·d)',
        sub: `X-bars: Ly=${Ly_mm} vs 1.5×${Math.round(bandWidthY_mm)}=${Math.round(1.5 * bandWidthY_mm)} mm (${needsBandX ? 'Concentrate 2/3 in central band' : 'Uniform distribution OK'}); Y-bars: ${needsBandY ? 'Concentrate 2/3 in central band' : 'Uniform OK'}`
      }
    ]
  };

  const checks = [
    { key: 'SLS Bearing Pressure (qmax ≤ qallow)', ur: hasUplift ? Math.max(1.01, urBearing) : urBearing },
    { key: 'ULS Flexure X & Y (Cl. 6.7.2)', ur: urFlex },
    { key: 'One-Way Shear at 1.0d (Cl. 6.7.3)', ur: urOneWay },
    { key: 'Punching Shear Face & 1.5d (Cl. 6.7.3)', ur: urPunch },
    { key: 'Bar Spacing Limit (Cl. 9.3)', ur: spacingPass ? Math.min(0.95, Math.max(spacingX, spacingY) / maxSp) : 1.05 }
  ];
  let governing = checks[0];
  for (const c of checks) if (c.ur > governing.ur) governing = c;

  return {
    element: 'footing',
    geometry: {
      Lx_m, Ly_m, h, cover, cx, cy, soilDepth_m,
      eccentric: isEccentric,
      ex_mm: Math.round(ex_mm),
      ey_mm: Math.round(ey_mm),
      maxEx: Math.round(maxEx),
      maxEy: Math.round(maxEy),
      dx: +dx.toFixed(1), dy: +dy.toFixed(1), dAvg: +dAvg.toFixed(1),
      aX_left: +aX_left.toFixed(2), aX_right: +aX_right.toFixed(2),
      aY_bot: +aY_bot.toFixed(2), aY_top: +aY_top.toFixed(2),
      Wself_kN: +Wself_kN.toFixed(1)
    },
    bearing: {
      qAllow_kPa,
      Mxtot_sls: +Mxtot_sls.toFixed(1),
      Mytot_sls: +Mytot_sls.toFixed(1),
      ex_tot_mm: Math.round(ex_tot_m * 1000),
      ey_tot_mm: Math.round(ey_tot_m * 1000),
      kernRatio: +kernRatio.toFixed(3),
      qMax_sls: +qMax_sls.toFixed(1),
      qMin_sls: +qMin_sls.toFixed(1),
      qAvg_sls: +qAvg_sls.toFixed(1),
      qLeft_sls: +qLeft_sls.toFixed(1),
      qRight_sls: +qRight_sls.toFixed(1),
      qu_peak: +qu_peak.toFixed(1),
      hasUplift,
      upliftNote,
      ur: +urBearing.toFixed(3),
      pass: urBearing <= 1.0 && !hasUplift
    },
    flexure: {
      govSideX, govSideY,
      MxFace: +MxFace_kNm_m.toFixed(1),
      MyFace: +MyFace_kNm_m.toFixed(1),
      flexX: { ...flexX, AsProv: Math.round(AsProvX), suggested: suggestSpacingBars(flexX.AsDesign, 300, 1), ur: +urFlexX.toFixed(3), pass: urFlexX <= 1.0 },
      flexY: { ...flexY, AsProv: Math.round(AsProvY), suggested: suggestSpacingBars(flexY.AsDesign, 300, 1), ur: +urFlexY.toFixed(3), pass: urFlexY <= 1.0 },
      AsMin: Math.round(AsMin),
      needsBandX, needsBandY,
      ur: +urFlex.toFixed(3),
      pass: urFlex <= 1.0
    },
    oneWayShear: {
      govShearSideX, govShearSideY,
      V1x_kN_m: +V1x_kN_m.toFixed(1),
      V1y_kN_m: +V1y_kN_m.toFixed(1),
      v1x: +v1x.toFixed(3),
      v1y: +v1y.toFixed(3),
      vcX, vcY,
      ur: +urOneWay.toFixed(3),
      pass: urOneWay <= 1.0
    },
    punching: {
      u0: Math.round(u0Safe),
      v0: +v0.toFixed(3),
      vMax,
      u1: Math.round(u1),
      clipBox: { clipXL, clipXR, clipYB, clipYT, actLeft, actRight, actBot, actTop },
      A_inside_m2: +A_inside_m2.toFixed(2),
      Vpunch_kN: +Vpunch_kN.toFixed(1),
      v1: +v1.toFixed(3),
      vcPunch,
      outsideFtg,
      ur: +urPunch.toFixed(3),
      pass: urPunch <= 1.0
    },
    detailing: {
      fbu: +fbu.toFixed(2),
      lbdX_mm, lbdY_mm,
      availAnchX_mm, availAnchY_mm,
      needsHookX, needsHookY,
      maxSp: Math.round(maxSp),
      spacingPass,
      pass: spacingPass
    },
    formulaSheets,
    summary: {
      pass: governing.ur <= 1.0 && !hasUplift,
      maxUR: +governing.ur.toFixed(3),
      governingCheck: governing.key
    }
  };
}
