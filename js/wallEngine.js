// HK CoP for Structural Use of Concrete 2013 — RC Wall & Shear Wall Design Engine
// Covers Stocky/Slender Braced & Unbraced Walls (Cl. 6.2.2), In-Plane N–M Interaction,
// Out-of-Plane Axial + Bending, In-Plane Shear, and HK Detailing (Cl. 9.6)

import {
  barArea,
  areaPerMeter,
  calcConcreteShearVc,
  getMaxShearStress
} from './rebar.js';
import { computeNMEnvelope, getMomentCapacityAtN } from './columnEngine.js';

export function checkWallCoP2013(inputs) {
  const {
    fcu = 45,
    fy = 500,
    cover = 35,
    hw = 300,              // wall thickness (mm)
    Lw = 3600,             // wall length (mm)
    l0_m = 3.8,            // clear height (m)
    bracing = 'braced',    // 'braced' | 'unbraced'
    beta = 0.75,           // effective height factor (Cl. 6.2.2.1)
    N_kN = 5200,           // factored total axial compression on wall (kN)
    Min_kNm = 4800,        // factored in-plane bending moment (kNm)
    Mout_kNm_m = 25,       // factored out-of-plane moment per meter length (kNm/m)
    V_kN = 1450,           // factored in-plane shear force (kN)
    // Reinforcement (2 faces — each face has bars at spacing)
    vertDia = 16,
    vertSpacing = 150,
    horizDia = 12,
    horizSpacing = 200
  } = inputs;

  const Ac = hw * Lw; // total wall cross-sectional area (mm2)

  // Vertical bars along wall length (2 faces)
  const nStations = Math.max(2, Math.floor((Lw - 2 * cover) / Math.max(50, vertSpacing)) + 1);
  const aSingleVert = barArea(vertDia);
  const AscTotal = nStations * 2 * aSingleVert;
  const AscPerM = areaPerMeter(vertDia, vertSpacing, 2);
  const AshPerM = areaPerMeter(horizDia, horizSpacing, 2);

  const rhoVertPct = (100 * AscPerM) / (hw * 1000);
  const rhoHorizPct = (100 * AshPerM) / (hw * 1000);

  // =========================================================================
  // 1. WALL SLENDERNESS & OUT-OF-PLANE BENDING (Cl. 6.2.2.1 – 6.2.2.4)
  // =========================================================================
  const le_mm = beta * l0_m * 1000;
  const slenderness = le_mm / hw;
  const stockyLimit = bracing === 'braced' ? 15 : 10;
  const maxSlendLimit = bracing === 'braced' ? 40 : 30;
  const isSlender = slenderness > stockyLimit;

  // Out-of-plane 1m strip N-M envelope (width=1000, depth=hw)
  const dVertOut = cover + horizDia + vertDia / 2;
  const outBars = [
    { dist: dVertOut, area: AscPerM / 2 },
    { dist: hw - dVertOut, area: AscPerM / 2 }
  ];
  const envOut = computeNMEnvelope(1000, hw, outBars, fcu, fy);

  const Nw_kN_m = N_kN / (Lw / 1000); // axial load per meter run (kN/m)
  const Kout = Math.min(1.0, Math.max(0.1, (envOut.Nuz_kN - Nw_kN_m) / Math.max(1, envOut.Nuz_kN - envOut.Nbal_kN)));
  const auOut = isSlender ? ((1 / 2000) * Math.pow(le_mm / hw, 2) * Kout * hw) : 0;
  const MaddOut_kNm_m = (Nw_kN_m * auOut) / 1000;

  // Minimum eccentricity (Cl. 6.2.2.3: e_min = max(0.05*hw, 20mm) — conservatively max or 0.05*hw)
  const eMinOut = Math.max(0.05 * hw, 20);
  const MminOut_kNm_m = (Nw_kN_m * eMinOut) / 1000;
  const MdesOut_kNm_m = Math.max(Math.abs(Mout_kNm_m) + MaddOut_kNm_m, MminOut_kNm_m);

  const McapOut_kNm_m = getMomentCapacityAtN(envOut, Nw_kN_m);
  // Simplified braced stocky wall capacity (Cl. 6.2.2.3: nw <= 0.35*fcu*Ac + 0.67*fy*Asc)
  const nwSimpleCap_kN_m = (0.35 * fcu * (1000 * hw - AscPerM) + 0.67 * fy * AscPerM) / 1000;
  const urOutOfPlane = Nw_kN_m > envOut.Nuz_kN ? 9.99 : (McapOut_kNm_m > 0.1 ? MdesOut_kNm_m / McapOut_kNm_m : 9.99);

  // =========================================================================
  // 2. IN-PLANE COMBINED AXIAL & BENDING (Exact Distributed Rebar N–M Curve)
  // =========================================================================
  const endClear = cover + horizDia + vertDia / 2;
  const inPlaneBars = [];
  for (let i = 0; i < nStations; i++) {
    const dist = endClear + (i / (nStations - 1)) * (Lw - 2 * endClear);
    inPlaneBars.push({ dist, area: 2 * aSingleVert }); // both faces combined at station i
  }
  const envIn = computeNMEnvelope(hw, Lw, inPlaneBars, fcu, fy);
  const McapIn_kNm = getMomentCapacityAtN(envIn, N_kN);
  const urInPlane = N_kN > envIn.Nuz_kN ? 9.99 : (McapIn_kNm > 0.1 ? Math.abs(Min_kNm) / McapIn_kNm : (Math.abs(Min_kNm) > 0 ? 9.99 : N_kN / envIn.Ncap_kN));

  // =========================================================================
  // 3. IN-PLANE HORIZONTAL SHEAR CHECK (Cl. 6.1.2.5 & Shear Wall Provisions)
  // =========================================================================
  const dEffShear = 0.8 * Lw; // effective depth for wall shear = 0.8 * Lw
  const v = (Math.abs(V_kN) * 1000) / (hw * dEffShear);
  const vMax = getMaxShearStress(fcu);

  // Tension zone vertical steel ~ 25% of total vertical steel in end zone
  const AsTensShear = 0.25 * AscTotal;
  const vcBase = calcConcreteShearVc(AsTensShear, hw, Math.min(dEffShear, 1000), fcu, true).vc;
  // Axial compression enhancement on wall shear (conservative 0.6 * 0.5 * N/Ac capped)
  const axialStress = (N_kN * 1000) / Ac;
  const vcEnh = Math.min(vMax - vcBase, 0.2 * axialStress);
  const vcWall = +(vcBase + Math.max(0, vcEnh)).toFixed(3);

  const fyvd = 0.87 * fy;
  const AshSvProv = (2 * barArea(horizDia)) / Math.max(1, horizSpacing); // mm2/mm
  const AshSvReq = v > vcWall + 0.4 ? (hw * (v - vcWall)) / fyvd : (0.4 * hw) / fyvd;
  const urShearCrush = v / vMax;
  const urShearSteel = v > vcWall ? AshSvReq / Math.max(0.01, AshSvProv) : 0;
  const urShear = Math.max(urShearCrush, urShearSteel);

  // =========================================================================
  // 4. HK COP CONCRETE 2013 WALL DETAILING RULES (Cl. 9.6)
  // =========================================================================
  const minVertPct = 0.40;   // Cl. 9.6.2
  const maxVertPct = 4.00;   // Cl. 9.6.2
  const minHorizPct = 0.25;  // Cl. 9.6.3 (for fy = 500)
  const maxBarSp = Math.min(3 * hw, 400);
  const detIssues = [];
  if (rhoVertPct < minVertPct) detIssues.push(`Vertical ρv = ${rhoVertPct.toFixed(2)}% < min 0.40%`);
  if (rhoVertPct > maxVertPct) detIssues.push(`Vertical ρv = ${rhoVertPct.toFixed(2)}% > max 4.00%`);
  if (rhoHorizPct < minHorizPct) detIssues.push(`Horizontal ρh = ${rhoHorizPct.toFixed(2)}% < min 0.25%`);
  if (vertSpacing > maxBarSp) detIssues.push(`Vert spacing ${vertSpacing} > max ${maxBarSp} mm`);
  if (horizSpacing > maxBarSp) detIssues.push(`Horiz spacing ${horizSpacing} > max ${maxBarSp} mm`);
  if (slenderness > maxSlendLimit) detIssues.push(`Slenderness le/hw = ${slenderness.toFixed(1)} > max ${maxSlendLimit}`);
  const needsLinks = rhoVertPct > 2.0; // Cl. 9.6.4 transverse links required if ρv > 2%
  const detailingPass = detIssues.length === 0;

  const checks = [
    { key: 'In-Plane N–M Interaction (Cl. 6.2.2)', ur: urInPlane },
    { key: 'Out-of-Plane Axial + Bending (Cl. 6.2.2.4)', ur: urOutOfPlane },
    { key: 'In-Plane Horizontal Shear (Cl. 6.1.2.5)', ur: urShear },
    { key: 'HK Wall Detailing & Slenderness (Cl. 9.6)', ur: detailingPass ? Math.min(0.95, slenderness / maxSlendLimit) : 1.05 }
  ];
  let governing = checks[0];
  for (const c of checks) if (c.ur > governing.ur) governing = c;

  return {
    element: 'wall',
    geometry: { hw, Lw, cover, l0_m, bracing, beta, Ac, nStations },
    rebar: {
      vertDia, vertSpacing, horizDia, horizSpacing,
      AscTotal: Math.round(AscTotal),
      AscPerM: Math.round(AscPerM),
      AshPerM: Math.round(AshPerM),
      rhoVertPct: +rhoVertPct.toFixed(2),
      rhoHorizPct: +rhoHorizPct.toFixed(2),
      needsLinks
    },
    slenderness: {
      le_mm: Math.round(le_mm),
      slenderness: +slenderness.toFixed(1),
      stockyLimit,
      maxSlendLimit,
      isSlender
    },
    inPlane: {
      N_kN,
      Min_kNm: Math.abs(Min_kNm),
      McapIn_kNm: +McapIn_kNm.toFixed(1),
      Nuz_kN: envIn.Nuz_kN,
      Ncap_kN: envIn.Ncap_kN,
      envIn,
      ur: +urInPlane.toFixed(3),
      pass: urInPlane <= 1.0
    },
    outOfPlane: {
      Nw_kN_m: +Nw_kN_m.toFixed(1),
      nwSimpleCap_kN_m: +nwSimpleCap_kN_m.toFixed(1),
      MaddOut_kNm_m: +MaddOut_kNm_m.toFixed(1),
      MminOut_kNm_m: +MminOut_kNm_m.toFixed(1),
      MdesOut_kNm_m: +MdesOut_kNm_m.toFixed(1),
      McapOut_kNm_m: +McapOut_kNm_m.toFixed(1),
      ur: +urOutOfPlane.toFixed(3),
      pass: urOutOfPlane <= 1.0
    },
    shear: {
      v: +v.toFixed(2),
      vMax,
      vcWall,
      AshSvReq: +AshSvReq.toFixed(3),
      AshSvProv: +AshSvProv.toFixed(3),
      ur: +urShear.toFixed(3),
      pass: urShear <= 1.0
    },
    detailing: {
      pass: detailingPass,
      issues: detIssues,
      minVertPct, maxVertPct, minHorizPct, maxBarSp, needsLinks
    },
    summary: {
      pass: governing.ur <= 1.0 && detailingPass,
      maxUR: +governing.ur.toFixed(3),
      governingCheck: governing.key
    }
  };
}
