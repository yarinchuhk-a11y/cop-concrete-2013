// HK CoP for Structural Use of Concrete 2013 — Circular RC Column Design Engine
// Covers Short & Slender (Cl. 6.2.1.1 / 6.2.1.3), Exact Circular-Segment Strain-Compatibility N–M Interaction,
// Vectorial Biaxial Resultant Moment (Axisymmetric Section), Circular Column Shear (Cl. 6.2.1.5),
// and HK Circular Column Detailing (Cl. 9.5 — min 6 bars, 0.8%–6.0%, circular links / helical spiral).

import {
  barArea,
  getStressBlockParams,
  calcConcreteShearVc,
  getMaxShearStress
} from './rebar.js';
import { getMomentCapacityAtN } from './columnEngine.js';

const ES = 200000; // N/mm2

// Build symmetrical circular perimeter rebar coordinates (origin at top-left of D x D bounding box)
// Uses symmetric half-step offset theta_i = 2*pi*(i + 0.5)/n (conservative orientation for arbitrary moment axis)
export function buildCircularBarLayout(D, cover, linkDia, barDia, nBars) {
  const R = D / 2;
  const rs = Math.max(10, R - cover - linkDia - barDia / 2);
  const aBar = barArea(barDia);
  const count = Math.max(1, Math.round(nBars));
  const bars = [];
  for (let i = 0; i < count; i++) {
    const theta = (2 * Math.PI * (i + 0.5)) / count;
    const x = R + rs * Math.sin(theta);
    const y = R - rs * Math.cos(theta); // distance from extreme compression fiber (top)
    bars.push({ x, y, dist: y, theta, area: aBar });
  }
  return { bars, R, rs };
}

// Exact Circular-Segment Strain-Compatibility N-M Interaction Envelope (HK CoP 2013 Cl. 6.1.2.4 / Fig. 6.1)
// Concrete compression zone of depth s = min(D, lambdaS * x) is a circular segment of half-angle phi = acos(1 - s/R):
//   Area Acc = R^2 * (phi - sin(phi)*cos(phi))
//   First moment about circle centroid Qc = (2/3) * R^3 * sin^3(phi)
export function computeCircularNMEnvelope(D, bars, fcu, fy) {
  const R = D / 2;
  const sb = getStressBlockParams(fcu);
  const fyd = 0.87 * fy;
  const Ac = (Math.PI * D * D) / 4;
  const Asc = bars.reduce((acc, b) => acc + b.area, 0);

  // Squash load Nuz & short axially loaded column cap (Cl. 6.2.1.2)
  const Nuz_kN = (sb.fcd * (Ac - Asc) + fyd * Asc) / 1000;
  const Ncap_kN = (0.4 * fcu * (Ac - Asc) + 0.75 * fy * Asc) / 1000;

  const points = [];
  // Pure tension anchor
  points.push({ N: +(-(fyd * Asc) / 1000).toFixed(1), M: 0 });

  const xRatios = [
    0.06, 0.10, 0.14, 0.18, 0.22, 0.26, 0.30, 0.35, 0.40, 0.45,
    0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.82, 0.90, 1.00, 1.15,
    1.35, 1.65, 2.20
  ];

  let Nbal_kN = (0.25 * fcu * Ac) / 1000;
  let maxM = 0;

  for (const r of xRatios) {
    const x = r * D;
    const s = Math.min(D, sb.lambdaS * x);
    const cosPhi = Math.max(-1, Math.min(1, 1 - s / R));
    const phi = Math.acos(cosPhi);
    const sinPhi = Math.sin(phi);

    // Exact circular segment area & centroidal moment
    const Acc = R * R * (phi - sinPhi * cosPhi);
    const Qc = (2 / 3) * R * R * R * sinPhi * sinPhi * sinPhi;
    const Fc = sb.fcd * Acc;
    const Mc = sb.fcd * Qc;

    let FsTotal = 0;
    let MsTotal = 0;
    for (const bar of bars) {
      const eps = sb.ecu * ((x - bar.dist) / x);
      const rawStress = eps * ES;
      const stress = Math.max(-fyd, Math.min(fyd, rawStress));
      const concDisp = bar.dist <= s ? sb.fcd : 0;
      const Fbar = bar.area * (stress - concDisp);
      FsTotal += Fbar;
      MsTotal += Fbar * (R - bar.dist);
    }

    const N_kN = (Fc + FsTotal) / 1000;
    const M_kNm = Math.max(0, (Mc + MsTotal) / 1e6);

    if (M_kNm > maxM) {
      maxM = M_kNm;
      Nbal_kN = Math.max(0, N_kN);
    }
    points.push({ N: +N_kN.toFixed(1), M: +M_kNm.toFixed(1) });
  }

  // Pure axial squash anchor
  points.push({ N: +Nuz_kN.toFixed(1), M: 0 });
  points.sort((a, b) => a.N - b.N);

  return {
    points,
    Nuz_kN: +Nuz_kN.toFixed(1),
    Ncap_kN: +Ncap_kN.toFixed(1),
    Nbal_kN: +Nbal_kN.toFixed(1),
    Mmax_kNm: +maxM.toFixed(1)
  };
}

export function checkCircularColumnCoP2013(inputs) {
  const {
    fcu = 45,
    fy = 500,
    fyv = 500,
    cover = 40,
    D = 600,                  // column diameter (mm)
    l0_m = 4.2,               // clear height (m)
    bracing = 'braced',       // 'braced' | 'unbraced'
    betaX = 0.85,             // effective length factor X
    betaY = 0.85,             // effective length factor Y
    N_kN = 3200,              // factored axial load (kN)
    Mx_kNm = 180,             // factored moment Mx (kNm)
    My_kNm = 90,              // factored moment My (kNm)
    Vx_kN = 120,              // factored shear Vx (kN)
    Vy_kN = 0,                // factored shear Vy (kN)
    // Reinforcement
    nBars = 10,               // total longitudinal bars around perimeter (min 6)
    barDia = 25,
    linkType = 'links',       // 'links' (circular links) | 'helix' (continuous helical spiral)
    linkDia = 10,
    linkSpacing = 200
  } = inputs;

  const R = D / 2;
  const Ac = (Math.PI * D * D) / 4;
  const { bars, rs } = buildCircularBarLayout(D, cover, linkDia, barDia, nBars);
  const totalBars = bars.length;
  const Asc = bars.reduce((s, b) => s + b.area, 0);
  const rhoPct = (100 * Asc) / Ac;
  const dEdge = cover + linkDia + barDia / 2;
  const Dcore = Math.max(10, D - 2 * cover - linkDia);

  // Exact axisymmetric circular N-M envelope
  const env = computeCircularNMEnvelope(D, bars, fcu, fy);

  // =========================================================================
  // 1. SLENDERNESS & ADDITIONAL MOMENTS (Cl. 6.2.1.1 & Cl. 6.2.1.3)
  // =========================================================================
  const lex_mm = betaX * l0_m * 1000;
  const ley_mm = betaY * l0_m * 1000;
  const slendX = lex_mm / D;
  const slendY = ley_mm / D;
  const slendMax = Math.max(slendX, slendY);
  const shortLimit = bracing === 'braced' ? 15 : 10;
  const maxSlendLimit = 60;
  const isSlenderX = slendX > shortLimit;
  const isSlenderY = slendY > shortLimit;
  const isSlender = isSlenderX || isSlenderY;

  // Reduction factor K (Cl. 6.2.1.3 Eq. 6.45)
  const K = Math.min(1.0, Math.max(0.1, (env.Nuz_kN - N_kN) / Math.max(1, env.Nuz_kN - env.Nbal_kN)));

  const betaAx = (1 / 2000) * Math.pow(lex_mm / D, 2);
  const betaAy = (1 / 2000) * Math.pow(ley_mm / D, 2);
  const aux = isSlenderX ? betaAx * K * D : 0;
  const auy = isSlenderY ? betaAy * K * D : 0;
  const MaddX_kNm = (N_kN * aux) / 1000;
  const MaddY_kNm = (N_kN * auy) / 1000;

  // Minimum eccentricity moment (Cl. 6.2.1.2: e_min = min(0.05*D, 20mm))
  const emin = Math.min(0.05 * D, 20);
  const Mmin_kNm = (N_kN * emin) / 1000;

  // Axisymmetric vectorial combination of orthogonal design moments
  const MtotX = Math.abs(Mx_kNm) + MaddX_kNm;
  const MtotY = Math.abs(My_kNm) + MaddY_kNm;
  const Mvec_kNm = Math.hypot(MtotX, MtotY);
  const Mdes_kNm = Math.max(Mvec_kNm, Mmin_kNm);

  // =========================================================================
  // 2. EXACT CIRCULAR SECTION N-M INTERACTION CHECK (Cl. 6.2.1.4)
  // =========================================================================
  const Mcap_kNm = getMomentCapacityAtN(env, N_kN);
  const urAxialMax = N_kN / Math.max(1, env.Ncap_kN);
  const urBending = N_kN > env.Nuz_kN
    ? 9.99
    : (Mcap_kNm > 0.1 ? Mdes_kNm / Mcap_kNm : (Mdes_kNm > 0 ? 9.99 : urAxialMax));
  const urNM = Math.max(urAxialMax > 1.0 && Mdes_kNm <= Mmin_kNm ? urAxialMax : 0, urBending);

  // =========================================================================
  // 3. CIRCULAR COLUMN SHEAR CHECK (Cl. 6.2.1.5)
  // =========================================================================
  // Effective shear depth d_eff = R + (2/pi)*r_s (centroid of tension half-ring)
  // Effective web width bv_eff = Ac / D = (pi/4)*D (exact average chord width)
  const Vres_kN = Math.hypot(Math.abs(Vx_kN), Math.abs(Vy_kN));
  const dEff = R + (2 / Math.PI) * rs;
  const bvEff = (Math.PI / 4) * D;
  const Acv = bvEff * dEff;

  const v = (Vres_kN * 1000) / Math.max(1, Acv);
  const vMax = getMaxShearStress(fcu);
  // Half of perimeter bars act as tension reinforcement in shear zone
  const vcBase = calcConcreteShearVc(Asc / 2, bvEff, dEff, fcu, true).vc;
  // Axial compression enhancement (Cl. 6.2.1.5): vc' = vc + 0.6*(N/Ac)*(V*D/M) capped at +0.6*N/Ac
  const mhRatio = Mdes_kNm > 1 ? Math.min(1.0, (Vres_kN * (D / 1000)) / Mdes_kNm) : 0;
  const vcEnh = Math.min(vMax - vcBase, 0.6 * ((N_kN * 1000) / Ac) * mhRatio);
  const vcPrime = +(vcBase + Math.max(0, vcEnh)).toFixed(3);

  // Circular link / helical spiral shear efficiency factor = pi/4 on 2 legs => (pi/2)*A_link/sv
  const AsvSvProv = ((Math.PI / 2) * barArea(linkDia)) / Math.max(1, linkSpacing);
  const AsvSvReq = v > vcPrime + 0.4 ? (bvEff * (v - vcPrime)) / (0.87 * fyv) : 0;
  const urShear = Math.max(
    v / vMax,
    AsvSvReq > 0 ? AsvSvReq / Math.max(0.01, AsvSvProv) : v / Math.max(0.1, vcPrime + 0.4)
  );

  // Volumetric confinement ratio of circular links / helix: rho_vol = 4*A_link / (Dcore * sv)
  const rhoVolPct = (100 * 4 * barArea(linkDia)) / Math.max(1, Dcore * linkSpacing);

  // =========================================================================
  // 4. HK COP CONCRETE 2013 CIRCULAR COLUMN DETAILING (Cl. 9.5 & Cl. 8.2)
  // =========================================================================
  const minBars = 6;   // HK BD CoP 2013 Cl. 9.5.1.1: circular columns require >= 6 longitudinal bars
  const minBarDia = 12;
  const minRho = 0.8;  // HK BD CoP 2013 Cl. 9.5.1.1: 0.8% minimum
  const maxRho = 6.0;  // HK BD CoP 2013 Cl. 9.5.1: 6.0% max for vertically cast columns (10% at laps)
  const minLinkDia = Math.max(6, Math.ceil(barDia / 4));
  const maxLinkSp = Math.min(12 * barDia, D, 300);

  // Circumferential chord spacing & clear spacing between adjacent bars
  const chordSpacing = totalBars > 1 ? 2 * rs * Math.sin(Math.PI / totalBars) : 2 * rs;
  const clearBarSpacing = chordSpacing - barDia;
  const minClearSpacing = Math.max(barDia, 25); // Cl. 8.2 (h_agg + 5 = 25 mm for 20 mm agg)

  const detIssues = [];
  if (totalBars < minBars) detIssues.push(`n = ${totalBars} < HK min ${minBars} bars for circular columns (Cl. 9.5.1.1)`);
  if (barDia < minBarDia) detIssues.push(`Main bar Ø${barDia} < min Ø${minBarDia} mm`);
  if (rhoPct < minRho) detIssues.push(`ρ = ${rhoPct.toFixed(2)}% < HK min 0.8%`);
  if (rhoPct > maxRho) detIssues.push(`ρ = ${rhoPct.toFixed(2)}% > max 6.0% (Cl. 9.5.1)`);
  if (clearBarSpacing < minClearSpacing) detIssues.push(`Clear bar spacing ${clearBarSpacing.toFixed(0)} mm < min ${minClearSpacing} mm (congested)`);
  if (linkDia < minLinkDia) detIssues.push(`${linkType === 'helix' ? 'Helix' : 'Link'} Ø${linkDia} < min Ø${minLinkDia}`);
  if (linkSpacing > maxLinkSp) detIssues.push(`${linkType === 'helix' ? 'Helix pitch' : 'Link spacing'} ${linkSpacing} > max ${maxLinkSp} mm`);
  if (slendMax > maxSlendLimit) detIssues.push(`Slenderness ${slendMax.toFixed(1)} > max ${maxSlendLimit}`);
  const detailingPass = detIssues.length === 0;

  const linkLabel = linkType === 'helix' ? 'Helical Spiral' : 'Circular Links';
  const formulaSheets = {
    slenderness: [
      {
        label: 'Effective Heights & Slenderness Classification (Cl. 6.2.1.1)',
        formula: 'l_ex = β_x·l_0 ;  l_ey = β_y·l_0 ;  Short if l_e/D ≤ 15 (braced) or 10 (unbraced)',
        sub: `l_ex = ${Math.round(lex_mm)} mm (l_ex/D = ${slendX.toFixed(1)}), l_ey = ${Math.round(ley_mm)} mm (l_ey/D = ${slendY.toFixed(1)}) vs limit ${shortLimit} → ${isSlender ? 'SLENDER' : 'SHORT'}`
      },
      {
        label: 'Additional Slender Moments & Reduction Factor K (Cl. 6.2.1.3)',
        formula: 'K = (N_uz − N)/(N_uz − N_bal) ≤ 1.0 ;  a_u = (1/2000)·(l_e/D)²·K·D ;  M_add = N·a_u',
        sub: `K = ${K.toFixed(3)} → M_add,x = ${MaddX_kNm.toFixed(1)} kNm, M_add,y = ${MaddY_kNm.toFixed(1)} kNm`
      },
      {
        label: 'Resultant Biaxial Moment & Minimum Eccentricity (Cl. 6.2.1.2)',
        formula: 'e_min = min(0.05·D, 20 mm) ;  M_des = max(√((|Mx|+M_add,x)² + (|My|+M_add,y)²), N·e_min)',
        sub: `M_tot,x = ${MtotX.toFixed(1)}, M_tot,y = ${MtotY.toFixed(1)} → M_vec = ${Mvec_kNm.toFixed(1)} kNm vs M_min = ${Mmin_kNm.toFixed(1)} kNm → M_des = ${Mdes_kNm.toFixed(1)} kNm`
      }
    ],
    interaction: [
      {
        label: 'Circular Section Area, Squash Load Nuz & Short Axial Cap (Cl. 6.2.1.2)',
        formula: 'Ac = π·D²/4 ;  N_uz = f_cd·(Ac − Asc) + 0.87·fy·Asc ;  N_cap = 0.4·fcu·(Ac − Asc) + 0.75·fy·Asc',
        sub: `Ac = ${Math.round(Ac)} mm², Asc = ${Math.round(Asc)} mm² (${totalBars}T${barDia}, r_s = ${rs.toFixed(1)} mm) → N_uz = ${env.Nuz_kN} kN, N_cap = ${env.Ncap_kN} kN`
      },
      {
        label: 'Exact Circular-Segment Strain-Compatibility N–M Resistance (Cl. 6.1.2.4 & Cl. 6.2.1.4)',
        formula: 'φ = acos(1 − s/R) ;  A_cc = R²(φ − sinφ·cosφ) ;  M_c = (2/3)·f_cd·R³·sin³φ ;  M_des ≤ M_cap(N)',
        sub: `At N = ${N_kN} kN: M_des = ${Mdes_kNm.toFixed(1)} kNm vs M_cap(N) = ${Mcap_kNm.toFixed(1)} kNm (N_bal = ${env.Nbal_kN} kN, M_max = ${env.Mmax_kNm} kNm) → UR = ${urNM.toFixed(3)}`
      }
    ],
    shear: [
      {
        label: 'Effective Circular Shear Section (bv,eff & deff) & Shear Stress v (Cl. 6.2.1.5)',
        formula: 'V_res = √(Vx² + Vy²) ;  bv,eff = (π/4)·D ;  d_eff = R + (2/π)·r_s ;  v = V_res / (bv,eff · d_eff) ≤ v_max',
        sub: `V_res = ${Vres_kN.toFixed(1)} kN, bv,eff = ${bvEff.toFixed(1)} mm, d_eff = ${dEff.toFixed(1)} mm → v = ${v.toFixed(2)} N/mm² (≤ v_max = ${vMax} N/mm²)`
      },
      {
        label: `Axial-Enhanced vc' & ${linkLabel} Shear Resistance (π/4 Circular Factor)`,
        formula: 'v_c\' = v_c + 0.6·(N/Ac)·min(1, V_res·D/M_des) ;  (Asv/sv)_prov = (π/2)·A_link / s_v',
        sub: `v_c = ${vcBase} → v_c' = ${vcPrime} N/mm² ; (Asv/sv)_req = ${AsvSvReq.toFixed(3)} vs prov = ${AsvSvProv.toFixed(3)} mm²/mm (UR = ${urShear.toFixed(3)})`
      }
    ],
    detailing: [
      {
        label: 'HK CoP Concrete 2013 Circular Column Steel Ratio & Bar Spacing (Cl. 9.5.1 & Cl. 8.2)',
        formula: 'n ≥ 6 bars ;  0.8% ≤ ρ = 100·Asc/Ac ≤ 6.0% ;  s_clear = 2·r_s·sin(π/n) − Ø ≥ max(Ø, 25 mm)',
        sub: `n = ${totalBars}T${barDia} (ρ = ${rhoPct.toFixed(2)}%), s_clear = ${clearBarSpacing.toFixed(1)} mm (min ≥ ${minClearSpacing} mm)`
      },
      {
        label: `${linkLabel} Diameter, Pitch/Spacing & Confinement Ratio (Cl. 9.5.2)`,
        formula: 'Ø_link ≥ max(6, Ø/4) ;  s_v ≤ min(12·Ø, D, 300 mm) ;  ρ_vol = 4·A_link / (D_core · s_v)',
        sub: `${linkLabel}: T${linkDia}@${linkSpacing} mm (min Ø${minLinkDia}, max s_v = ${maxLinkSp} mm, ρ_vol = ${rhoVolPct.toFixed(2)}%)`
      }
    ]
  };

  const checks = [
    { key: 'Circular N–M Interaction (Cl. 6.2.1.4)', ur: urNM },
    { key: 'Circular Column Shear (Cl. 6.2.1.5)', ur: urShear },
    { key: 'HK Detailing & Slenderness (Cl. 9.5)', ur: detailingPass ? Math.min(0.95, rhoPct / maxRho) : 1.05 }
  ];
  let governing = checks[0];
  for (const c of checks) if (c.ur > governing.ur) governing = c;

  return {
    element: 'circol',
    geometry: {
      D, R, cover, l0_m, bracing, betaX, betaY,
      Ac: Math.round(Ac),
      rs: +rs.toFixed(1),
      dEdge: +dEdge.toFixed(1),
      Dcore: +Dcore.toFixed(1),
      bvEff: +bvEff.toFixed(1),
      dEff: +dEff.toFixed(1)
    },
    rebar: {
      bars, totalBars, barDia, linkType, linkDia, linkSpacing,
      Asc: Math.round(Asc),
      rhoPct: +rhoPct.toFixed(2),
      rhoVolPct: +rhoVolPct.toFixed(2),
      chordSpacing: +chordSpacing.toFixed(1),
      clearBarSpacing: +clearBarSpacing.toFixed(1),
      minClearSpacing,
      minBars, minLinkDia, maxLinkSp
    },
    slenderness: {
      lex_mm: Math.round(lex_mm),
      ley_mm: Math.round(ley_mm),
      slendX: +slendX.toFixed(1),
      slendY: +slendY.toFixed(1),
      slendMax: +slendMax.toFixed(1),
      shortLimit,
      isSlenderX, isSlenderY, isSlender,
      K: +K.toFixed(3),
      MaddX_kNm: +MaddX_kNm.toFixed(1),
      MaddY_kNm: +MaddY_kNm.toFixed(1),
      Mmin_kNm: +Mmin_kNm.toFixed(1),
      MtotX: +MtotX.toFixed(1),
      MtotY: +MtotY.toFixed(1),
      Mvec_kNm: +Mvec_kNm.toFixed(1),
      Mdes_kNm: +Mdes_kNm.toFixed(1)
    },
    interaction: {
      N_kN,
      Mdes_kNm: +Mdes_kNm.toFixed(1),
      Mcap_kNm: +Mcap_kNm.toFixed(1),
      Nuz_kN: env.Nuz_kN,
      Ncap_kN: env.Ncap_kN,
      Nbal_kN: env.Nbal_kN,
      Mmax_kNm: env.Mmax_kNm,
      env,
      ur: +urNM.toFixed(3),
      pass: urNM <= 1.0
    },
    shear: {
      Vres_kN: +Vres_kN.toFixed(1),
      bvEff: +bvEff.toFixed(1),
      dEff: +dEff.toFixed(1),
      v: +v.toFixed(2),
      vMax,
      vcBase,
      vcPrime,
      AsvSvReq: +AsvSvReq.toFixed(3),
      AsvSvProv: +AsvSvProv.toFixed(3),
      ur: +urShear.toFixed(3),
      pass: urShear <= 1.0
    },
    detailing: {
      pass: detailingPass,
      issues: detIssues,
      minBars, minBarDia, minRho, maxRho,
      minLinkDia, maxLinkSp,
      clearBarSpacing: +clearBarSpacing.toFixed(1),
      minClearSpacing
    },
    formulaSheets,
    summary: {
      pass: governing.ur <= 1.0 && detailingPass,
      maxUR: +governing.ur.toFixed(3),
      governingCheck: governing.key
    }
  };
}
