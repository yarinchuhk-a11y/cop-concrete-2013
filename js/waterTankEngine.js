// HK CoP for Structural Use of Concrete 2013 & BS 8007:1987 — Rectangular RC Water Tank Design Engine
// Covers Open-Top & Roof-Propped Tank Walls (PCA / Reynolds Two-Way Plate Hydrostatic Coefficients),
// Direct Horizontal Ring Tension, ULS Flexure & Base Shear (CoP 2013 Cl. 6.1.2.4 & Table 6.3, gamma_f = 1.4),
// SLS Flexural Crack Width Check (BS 8007 Appendix B: 0.20 mm / 0.10 mm), Base Slab Continuity,
// and BS 8007 Early Thermal & Shrinkage Detailing (0.35% surface zone, C35+, cover >= 40 mm).

import {
  areaPerMeter,
  getStressBlockParams,
  calcConcreteShearVc,
  getMaxShearStress,
  suggestSpacingBars
} from './rebar.js';

const ES = 200000; // N/mm2

// PCA / Reynolds Rectangular Tank Wall Moment & Base Shear Coefficients under Triangular Hydrostatic Load
// Ratios r = L_long / H_wall; Moment M = coeff * p * Hw^2, Base Shear V = alphaV * p * Hw
export const TANK_COEFFS = {
  open: [
    // [L/H, avBase (inner), avMid (outer), ahCor (inner), ahMid (outer), alphaV]
    [0.5, 0.015, 0.002, 0.018, 0.009, 0.19],
    [1.0, 0.044, 0.009, 0.046, 0.021, 0.30],
    [1.5, 0.077, 0.014, 0.068, 0.032, 0.38],
    [2.0, 0.106, 0.015, 0.080, 0.038, 0.43],
    [2.5, 0.128, 0.012, 0.086, 0.040, 0.46],
    [3.0, 0.144, 0.008, 0.089, 0.040, 0.48],
    [4.0, 0.167, 0.000, 0.090, 0.040, 0.50]
  ],
  propped: [
    // Top Hinged/Propped by Roof Slab, Base & Vertical Edges Fixed
    [0.5, 0.014, 0.004, 0.015, 0.008, 0.18],
    [1.0, 0.036, 0.013, 0.034, 0.017, 0.27],
    [1.5, 0.052, 0.021, 0.044, 0.022, 0.33],
    [2.0, 0.060, 0.026, 0.049, 0.024, 0.37],
    [2.5, 0.064, 0.028, 0.052, 0.025, 0.39],
    [3.0, 0.066, 0.029, 0.054, 0.025, 0.40],
    [4.0, 0.067, 0.030, 0.055, 0.025, 0.40]
  ]
};

export function interpolateTankCoeffs(topCond, ratioLH) {
  const tbl = topCond === 'propped' ? TANK_COEFFS.propped : TANK_COEFFS.open;
  const r = Math.max(tbl[0][0], Math.min(tbl[tbl.length - 1][0], ratioLH));
  let rowA = tbl[0], rowB = tbl[tbl.length - 1];
  for (let i = 0; i < tbl.length - 1; i++) {
    if (r >= tbl[i][0] && r <= tbl[i + 1][0]) {
      rowA = tbl[i];
      rowB = tbl[i + 1];
      break;
    }
  }
  const t = rowB[0] === rowA[0] ? 0 : (r - rowA[0]) / (rowB[0] - rowA[0]);
  const lerp = idx => +(rowA[idx] + t * (rowB[idx] - rowA[idx])).toFixed(4);
  return {
    avBase: lerp(1),
    avMid: lerp(2),
    ahCor: lerp(3),
    ahMid: lerp(4),
    alphaV: +(rowA[5] + t * (rowB[5] - rowA[5])).toFixed(3)
  };
}

// BS 8007:1987 Appendix B — Exact Flexural (with optional Direct Tension) Surface Crack Width Calculation
export function calcBS8007CrackWidth({ Msls_kNm_m, Tsls_kN_m = 0, h_mm, d_mm, cFace_mm, barDia, barSpacing, AsProv_mm2_m, fcu, fy, wMax_mm }) {
  const b = 1000;
  // HK CoP 2013 Table 3.2 short-term Ec (GPa) -> long-term Ec_eff = Ec / 2 -> modular ratio alpha_e = 2*Es / Ec
  const Ec_GPa = 3.46 * Math.sqrt(Math.max(25, fcu)) + 3.21;
  const alphaE = (2 * (ES / 1000)) / Ec_GPa;

  const rhoT = Math.max(1e-5, AsProv_mm2_m / (b * d_mm));
  const xeOverD = -alphaE * rhoT + Math.sqrt(alphaE * alphaE * rhoT * rhoT + 2 * alphaE * rhoT);
  const xe = Math.min(h_mm * 0.9, Math.max(5, xeOverD * d_mm));

  // Service steel stress (combining bending M_sls + half of direct tension T_sls carried by tension face)
  const zElas = Math.max(10, d_mm - xe / 3);
  const fsBend = (Msls_kNm_m * 1e6) / (Math.max(1, AsProv_mm2_m) * zElas);
  const fsTens = ((Tsls_kN_m / 2) * 1000) / Math.max(1, AsProv_mm2_m);
  const fs = fsBend + fsTens;
  const fsLimit = 0.8 * fy;

  // Surface strain eps_1 extrapolated to tension face (a' = h_mm)
  const eps1 = (fs / ES) * ((h_mm - xe) / Math.max(10, d_mm - xe));

  // BS 8007 Eq. B.2 (0.20mm -> 1.0/3 => denom 3.0) / Eq. B.3 (0.10mm -> 1.5/3 => denom 2.0)
  const stiffFactor = wMax_mm <= 0.12 ? 2.0 : 3.0;
  const eps2 = (b * (h_mm - xe) * (h_mm - xe)) / (stiffFactor * ES * Math.max(1, AsProv_mm2_m) * Math.max(10, d_mm - xe));
  const epsM = Math.max(0, eps1 - eps2);

  // Distance acr from surface midpoint between bars to nearest bar surface
  const cBarCenter = cFace_mm + barDia / 2;
  const acr = Math.max(cFace_mm, Math.sqrt(Math.pow(barSpacing / 2, 2) + Math.pow(cBarCenter, 2)) - barDia / 2);

  // BS 8007 Eq. B.1
  const wk = (3 * acr * epsM) / (1 + (2 * (acr - cFace_mm)) / Math.max(10, h_mm - xe));

  const urCrack = wk / Math.max(0.05, wMax_mm);
  const urStress = fs / Math.max(1, fsLimit);
  const ur = Math.max(urCrack, urStress);

  return {
    Ec_GPa: +Ec_GPa.toFixed(2),
    alphaE: +alphaE.toFixed(2),
    xe: +xe.toFixed(1),
    fs: +fs.toFixed(1),
    fsLimit: +fsLimit.toFixed(1),
    eps1: +(eps1 * 1e6).toFixed(1), // microstrain
    eps2: +(eps2 * 1e6).toFixed(1), // microstrain
    epsM: +(epsM * 1e6).toFixed(1), // microstrain
    acr: +acr.toFixed(1),
    wk: +wk.toFixed(3),
    wMax_mm,
    urCrack: +urCrack.toFixed(3),
    urStress: +urStress.toFixed(3),
    ur: +ur.toFixed(3),
    pass: wk <= wMax_mm && fs <= fsLimit
  };
}

function solveSectionFlexure(Muls_kNm_m, TulsFace_kN_m, d_mm, fcu, fy, AsMinFace_mm2_m, AsProvFace_mm2_m) {
  const b = 1000;
  const sb = getStressBlockParams(fcu);
  const fyd = 0.87 * fy;
  const K = (Muls_kNm_m * 1e6) / (b * d_mm * d_mm * fcu);
  const Kcap = Math.min(K, sb.kPrime);
  const kDenom = 2 * sb.lambdaS * (sb.fcd / fcu);
  const disc = Math.max(0.0001, 0.25 - Kcap / kDenom);
  const z = d_mm * Math.min(0.95, 0.5 + Math.sqrt(disc));
  const AsBendReq = (Muls_kNm_m * 1e6) / (fyd * z);
  const AsTensReq = (TulsFace_kN_m * 1000) / fyd;
  const AsTotalReq = AsBendReq + AsTensReq;
  const AsDesign = Math.max(AsTotalReq, AsMinFace_mm2_m);
  const exceedsKPrime = K > sb.kPrime;
  const ur = Math.max(exceedsKPrime ? K / sb.kPrime : 0, AsDesign / Math.max(1, AsProvFace_mm2_m));
  return {
    K: +K.toFixed(4),
    kPrime: sb.kPrime,
    z: +z.toFixed(1),
    AsBendReq: Math.round(AsBendReq),
    AsTensReq: Math.round(AsTensReq),
    AsTotalReq: Math.round(AsTotalReq),
    AsDesign: Math.round(AsDesign),
    AsProv: Math.round(AsProvFace_mm2_m),
    exceedsKPrime,
    ur: +ur.toFixed(3),
    pass: ur <= 1.0 && !exceedsKPrime
  };
}

export function checkWaterTankCoP2013(inputs) {
  const {
    fcu = 40,
    fy = 500,
    cover = 40,
    topCond = 'propped',    // 'propped' (roof-covered) | 'open' (open-top)
    wMax_mm = 0.20,         // BS 8007 crack width limit: 0.20 mm (severe) | 0.10 mm (critical)
    Lx_m = 6.0,             // internal tank length (m)
    Ly_m = 4.0,             // internal tank width (m)
    H_m = 3.0,              // internal wall clear height (m)
    Hw_m = 2.8,             // design water depth (m, <= H_m)
    gammaW = 10.0,          // liquid unit weight (kN/m3 — HK standard 10.0, fresh water 9.81)
    tw = 300,               // wall thickness (mm)
    tb = 350,               // base slab thickness (mm)
    // Reinforcement (each face, 2 faces total)
    vertDia = 16,
    vertSpacing = 150,
    horizDia = 12,
    horizSpacing = 150,
    baseDia = 16,
    baseSpacing = 150
  } = inputs;

  const Llong = Math.max(Lx_m, Ly_m);
  const Lshort = Math.min(Lx_m, Ly_m);
  const HwEff = Math.min(H_m, Math.max(0.1, Hw_m));
  const ratioLH = Llong / Math.max(0.2, H_m);

  // Tank storage volume & total liquid weight
  const volume_m3 = Lx_m * Ly_m * HwEff;
  const waterWeight_kN = volume_m3 * gammaW;

  // =========================================================================
  // 1. HYDROSTATIC PRESSURE & TWO-WAY WALL ACTIONS (BS 8007 & PCA TABLES)
  // =========================================================================
  const gammaF = 1.4; // BS 8007 Cl. 2.6.2 & HKBD CoP 2013 Table 2.1 liquid load factor
  const pSls_kPa = gammaW * HwEff;
  const pUls_kPa = gammaF * pSls_kPa;

  const coeffs = interpolateTankCoeffs(topCond, ratioLH);
  const pHw2Sls = pSls_kPa * HwEff * HwEff;
  const pHw2Uls = pUls_kPa * HwEff * HwEff;

  // Vertical moments (kNm/m): base fixed hogging (inner face) & mid-height sagging (outer face)
  const MvBaseSls = coeffs.avBase * pHw2Sls;
  const MvMidSls = coeffs.avMid * pHw2Sls;
  const MvGovSls = Math.max(MvBaseSls, MvMidSls);
  const MvGovUls = gammaF * MvGovSls;

  // Horizontal moments (kNm/m): corner hogging (inner face) & mid-span sagging (outer face)
  const MhCorSls = coeffs.ahCor * pHw2Sls;
  const MhMidSls = coeffs.ahMid * pHw2Sls;
  const MhGovSls = Math.max(MhCorSls, MhMidSls);
  const MhGovUls = gammaF * MhGovSls;

  // Direct horizontal ring tension in long wall from perpendicular short wall reaction (BS 8007 / Anchor)
  const ThSls = 0.25 * pSls_kPa * Math.min(Lshort, 2.0 * HwEff);
  const ThUls = gammaF * ThSls;

  // Base shear force at wall-base joint (kN/m)
  const VbaseSls = coeffs.alphaV * pSls_kPa * HwEff;
  const VbaseUls = gammaF * VbaseSls;

  // Effective depths (vertical bars placed outer-most for primary vertical bending)
  const dv = Math.max(40, tw - cover - vertDia / 2);
  const dh = Math.max(40, tw - cover - vertDia - horizDia / 2);
  const db = Math.max(40, tb - cover - baseDia / 2);

  // Provided steel areas per face (mm2/m)
  const AsVertProv = areaPerMeter(vertDia, vertSpacing, 1);
  const AsHorizProv = areaPerMeter(horizDia, horizSpacing, 1);
  const AsBaseProv = areaPerMeter(baseDia, baseSpacing, 1);

  // BS 8007 Cl. 5.3.2 Early Thermal & Shrinkage Minimum Reinforcement per Face (rho_crit = 0.35% of surface zone)
  const wallSurfZone = Math.min(tw / 2, 250);
  const baseSurfZone = Math.min(tb / 2, 250);
  const AsMinWallFace = Math.round(0.0035 * 1000 * wallSurfZone);
  const AsMinBaseFace = Math.round(0.0035 * 1000 * baseSurfZone);

  // =========================================================================
  // 2. ULS FLEXURAL DESIGN (VERTICAL WALL, HORIZONTAL WALL + TENSION, BASE SLAB)
  // =========================================================================
  const flexVert = solveSectionFlexure(MvGovUls, 0, dv, fcu, fy, AsMinWallFace, AsVertProv);
  const flexHoriz = solveSectionFlexure(MhGovUls, ThUls / 2, dh, fcu, fy, AsMinWallFace, AsHorizProv);
  // Base slab continuity moment equals wall base fixed moment MvBaseUls
  const flexBase = solveSectionFlexure(gammaF * MvBaseSls, 0, db, fcu, fy, AsMinBaseFace, AsBaseProv);

  flexVert.suggested = suggestSpacingBars(flexVert.AsDesign, Math.min(300, tw), 1);
  flexHoriz.suggested = suggestSpacingBars(flexHoriz.AsDesign, Math.min(300, tw), 1);
  flexBase.suggested = suggestSpacingBars(flexBase.AsDesign, Math.min(300, tb), 1);

  const urFlexUls = Math.max(flexVert.ur, flexHoriz.ur, flexBase.ur);

  // =========================================================================
  // 3. ULS WALL BASE SHEAR CHECK (NO LINKS — HK CoP 2013 Table 6.3)
  // =========================================================================
  const vWall = (VbaseUls * 1000) / (1000 * dv);
  const vMax = getMaxShearStress(fcu);
  const vcRes = calcConcreteShearVc(AsVertProv, 1000, dv, fcu, false);
  const vcWall = vcRes.vc;
  const urShear = Math.max(vWall / vMax, vWall / Math.max(0.05, vcWall));

  // =========================================================================
  // 4. SLS FLEXURAL CRACK WIDTH CHECKS (BS 8007 APPENDIX B — VERT & HORIZ)
  // =========================================================================
  const crackVert = calcBS8007CrackWidth({
    Msls_kNm_m: MvGovSls,
    Tsls_kN_m: 0,
    h_mm: tw,
    d_mm: dv,
    cFace_mm: cover,
    barDia: vertDia,
    barSpacing: vertSpacing,
    AsProv_mm2_m: AsVertProv,
    fcu, fy, wMax_mm
  });
  const crackHoriz = calcBS8007CrackWidth({
    Msls_kNm_m: MhGovSls,
    Tsls_kN_m: ThSls,
    h_mm: tw,
    d_mm: dh,
    cFace_mm: cover + vertDia, // inner layer face distance
    barDia: horizDia,
    barSpacing: horizSpacing,
    AsProv_mm2_m: AsHorizProv,
    fcu, fy, wMax_mm
  });
  const urCrack = Math.max(crackVert.ur, crackHoriz.ur);
  const crackPass = crackVert.pass && crackHoriz.pass;

  // =========================================================================
  // 5. BS 8007 & HKBD WATER-RETAINING DETAILING CHECKS
  // =========================================================================
  const maxWallSp = Math.min(300, tw);
  const maxBaseSp = Math.min(300, tb);
  const detIssues = [];
  if (fcu < 35) detIssues.push(`Concrete C${fcu} < BS 8007 min C35A (35 MPa)`);
  if (cover < 40) detIssues.push(`Cover ${cover} mm < BS 8007 min 40 mm for liquid face`);
  if (tw < 200) detIssues.push(`Wall thickness ${tw} mm < recommended min 200 mm`);
  if (tb < 200) detIssues.push(`Base thickness ${tb} mm < recommended min 200 mm`);
  if (vertSpacing > maxWallSp) detIssues.push(`Vertical spacing ${vertSpacing} > max ${maxWallSp} mm`);
  if (horizSpacing > maxWallSp) detIssues.push(`Horizontal spacing ${horizSpacing} > max ${maxWallSp} mm`);
  if (baseSpacing > maxBaseSp) detIssues.push(`Base slab spacing ${baseSpacing} > max ${maxBaseSp} mm`);
  if (AsVertProv < AsMinWallFace) detIssues.push(`Vert steel ${Math.round(AsVertProv)} < BS 8007 thermal min ${AsMinWallFace} mm²/m`);
  if (AsHorizProv < AsMinWallFace) detIssues.push(`Horiz steel ${Math.round(AsHorizProv)} < BS 8007 thermal min ${AsMinWallFace} mm²/m`);
  if (AsBaseProv < AsMinBaseFace) detIssues.push(`Base steel ${Math.round(AsBaseProv)} < BS 8007 thermal min ${AsMinBaseFace} mm²/m`);
  const detailingPass = detIssues.length === 0;
  const urDetailing = detailingPass
    ? Math.min(0.95, Math.max(vertSpacing / maxWallSp, horizSpacing / maxWallSp, baseSpacing / maxBaseSp))
    : 1.05;

  const topCondText = topCond === 'propped' ? 'Roof-Covered (Propped Top)' : 'Open-Top (Free Top)';
  const formulaSheets = {
    hydrostatic: [
      {
        label: 'Hydrostatic Liquid Pressure & Tank Capacity (BS 8007 Cl. 2.6.2, γf = 1.4)',
        formula: 'p_sls = γ_w · H_w ;  p_uls = 1.4 · p_sls ;  Vol = L_x · L_y · H_w',
        sub: `p_sls = ${gammaW}×${HwEff.toFixed(2)} = ${pSls_kPa.toFixed(2)} kPa ; p_uls = ${pUls_kPa.toFixed(2)} kPa ; Vol = ${volume_m3.toFixed(1)} m³ (${waterWeight_kN.toFixed(0)} kN)`
      },
      {
        label: `Two-Way Plate Moments & Direct Ring Tension (${topCondText}, L/H = ${ratioLH.toFixed(2)})`,
        formula: 'M_v = α_v·p·H_w² ;  M_h = α_h·p·H_w² ;  T_h = 0.25·p·min(L_short, 2H_w) ;  V = α_V·p·H_w',
        sub: `αv,base=${coeffs.avBase}, αh,cor=${coeffs.ahCor}, αV=${coeffs.alphaV} → SLS: Mv=${MvGovSls.toFixed(2)}, Mh=${MhGovSls.toFixed(2)} kNm/m, Th=${ThSls.toFixed(1)} kN/m | ULS: Mv=${MvGovUls.toFixed(2)}, Mh=${MhGovUls.toFixed(2)} kNm/m, Th=${ThUls.toFixed(1)}, V=${VbaseUls.toFixed(1)} kN/m`
      }
    ],
    flexure: [
      {
        label: 'Wall Vertical Bending ULS (Inner Face at Base, Cl. 6.1.2.4)',
        formula: 'd_v = t_w − c − Ø_v/2 ;  K = M_v,uls/(b·d_v²·fcu) ≤ K\' ;  As,v = max(M_v,uls/(0.87·fy·z_v), As,min)',
        sub: `dv = ${dv.toFixed(1)} mm, K = ${flexVert.K} (≤ ${flexVert.kPrime}), zv = ${flexVert.z} mm → As,des = ${flexVert.AsDesign} vs prov ${flexVert.AsProv} mm²/m (T${vertDia}-${vertSpacing} E.F., UR = ${flexVert.ur})`
      },
      {
        label: 'Wall Horizontal Bending + Direct Tension ULS (Corner Inner Face)',
        formula: 'd_h = t_w − c − Ø_v − Ø_h/2 ;  As,h = max(M_h,uls/(0.87·fy·z_h) + (T_h,uls/2)/(0.87·fy), As,min)',
        sub: `dh = ${dh.toFixed(1)} mm, zh = ${flexHoriz.z} mm → Bend ${flexHoriz.AsBendReq} + Tens ${flexHoriz.AsTensReq} = ${flexHoriz.AsTotalReq} → As,des = ${flexHoriz.AsDesign} vs prov ${flexHoriz.AsProv} mm²/m (T${horizDia}-${horizSpacing} E.F., UR = ${flexHoriz.ur})`
      },
      {
        label: 'Base Slab Wall-Joint Continuity Moment ULS (Cl. 6.1.2.4)',
        formula: 'd_b = t_b − c − Ø_b/2 ;  M_base = M_v,base,uls ;  As,b = max(M_base/(0.87·fy·z_b), As,min,base)',
        sub: `db = ${db.toFixed(1)} mm, M_base = ${(gammaF * MvBaseSls).toFixed(2)} kNm/m → As,des = ${flexBase.AsDesign} vs prov ${flexBase.AsProv} mm²/m (T${baseDia}-${baseSpacing} E.F., UR = ${flexBase.ur})`
      }
    ],
    shear: [
      {
        label: 'Wall Base Shear Stress v vs Concrete Capacity vc (No Links, Table 6.3)',
        formula: 'v = (V_base,uls × 1000) / (1000 · d_v) ≤ min(v_c, v_max)',
        sub: `v = ${(VbaseUls * 1000).toFixed(0)} / (1000×${dv.toFixed(1)}) = ${vWall.toFixed(3)} MPa vs vc = ${vcWall} MPa (vmax = ${vMax}, UR = ${urShear.toFixed(3)})`
      }
    ],
    cracking: [
      {
        label: `Vertical Face SLS Flexural Crack Width (BS 8007 App. B, w_max = ${wMax_mm.toFixed(2)} mm)`,
        formula: 'α_e = 2·Es/Ec ;  x_e ;  ε_m = ε_1 − ε_2 ;  w_k = 3·a_cr·ε_m / [1 + 2(a_cr − c)/(t_w − x_e)] ≤ w_max',
        sub: `αe=${crackVert.alphaE}, xe=${crackVert.xe} mm, fs=${crackVert.fs} MPa (≤${crackVert.fsLimit}), acr=${crackVert.acr} mm, ε1=${crackVert.eps1}με, ε2=${crackVert.eps2}με → wk,v = ${crackVert.wk} mm (≤ ${wMax_mm.toFixed(2)} mm, UR = ${crackVert.ur})`
      },
      {
        label: `Horizontal Face SLS Crack Width incl. Direct Tension Th (BS 8007 App. B)`,
        formula: 'f_sh = M_h,sls/(As·(d_h−x_e/3)) + (T_h,sls/2)/As ;  w_k,h = 3·a_cr·ε_m / [1 + 2(a_cr − c_h)/(t_w − x_e)]',
        sub: `xe=${crackHoriz.xe} mm, fs=${crackHoriz.fs} MPa, acr=${crackHoriz.acr} mm, εm=${crackHoriz.epsM}με → wk,h = ${crackHoriz.wk} mm (≤ ${wMax_mm.toFixed(2)} mm, UR = ${crackHoriz.ur})`
      }
    ],
    detailing: [
      {
        label: 'BS 8007 Cl. 5.3 Early Thermal & Shrinkage Steel, Cover & Durability Limits',
        formula: 'As,min,face = 0.35% × 1000 × min(t/2, 250) ;  fcu ≥ C35 ;  c ≥ 40 mm ;  s ≤ min(300, t)',
        sub: `Wall thermal min = ${AsMinWallFace} mm²/m/face (Prov V=${Math.round(AsVertProv)}, H=${Math.round(AsHorizProv)}); Base min = ${AsMinBaseFace} mm²/m/face (Prov=${Math.round(AsBaseProv)}); C${fcu}, c=${cover} mm`
      }
    ]
  };

  const checks = [
    { key: 'ULS Flexure (Wall & Base) (Cl. 6.1.2.4)', ur: urFlexUls },
    { key: 'ULS Wall Base Shear (Table 6.3)', ur: urShear },
    { key: `SLS Crack Width (≤ ${wMax_mm.toFixed(2)} mm, BS 8007)`, ur: urCrack },
    { key: 'BS 8007 Thermal Min & Detailing', ur: urDetailing }
  ];
  let governing = checks[0];
  for (const c of checks) if (c.ur > governing.ur) governing = c;

  return {
    element: 'tank',
    geometry: {
      Lx_m, Ly_m, H_m, Hw_m: +HwEff.toFixed(2),
      Llong: +Llong.toFixed(2), Lshort: +Lshort.toFixed(2),
      ratioLH: +ratioLH.toFixed(2),
      topCond, wMax_mm, tw, tb, cover,
      dv: +dv.toFixed(1), dh: +dh.toFixed(1), db: +db.toFixed(1),
      volume_m3: +volume_m3.toFixed(1),
      waterWeight_kN: +waterWeight_kN.toFixed(0)
    },
    loading: {
      gammaW, gammaF,
      pSls_kPa: +pSls_kPa.toFixed(2),
      pUls_kPa: +pUls_kPa.toFixed(2),
      coeffs,
      MvBaseSls: +MvBaseSls.toFixed(2),
      MvMidSls: +MvMidSls.toFixed(2),
      MvGovSls: +MvGovSls.toFixed(2),
      MvGovUls: +MvGovUls.toFixed(2),
      MhCorSls: +MhCorSls.toFixed(2),
      MhMidSls: +MhMidSls.toFixed(2),
      MhGovSls: +MhGovSls.toFixed(2),
      MhGovUls: +MhGovUls.toFixed(2),
      ThSls: +ThSls.toFixed(1),
      ThUls: +ThUls.toFixed(1),
      VbaseSls: +VbaseSls.toFixed(1),
      VbaseUls: +VbaseUls.toFixed(1)
    },
    flexure: {
      AsMinWallFace,
      AsMinBaseFace,
      vert: flexVert,
      horiz: flexHoriz,
      base: flexBase,
      ur: +urFlexUls.toFixed(3),
      pass: flexVert.pass && flexHoriz.pass && flexBase.pass
    },
    shear: {
      v: +vWall.toFixed(3),
      vc: vcWall,
      vMax,
      ur: +urShear.toFixed(3),
      pass: urShear <= 1.0
    },
    cracking: {
      vert: crackVert,
      horiz: crackHoriz,
      wMax_mm,
      ur: +urCrack.toFixed(3),
      pass: crackPass
    },
    detailing: {
      pass: detailingPass,
      issues: detIssues,
      maxWallSp,
      maxBaseSp,
      AsMinWallFace,
      AsMinBaseFace,
      ur: +urDetailing.toFixed(3)
    },
    formulaSheets,
    summary: {
      pass: governing.ur <= 1.0 && detailingPass,
      maxUR: +governing.ur.toFixed(3),
      governingCheck: governing.key
    }
  };
}
