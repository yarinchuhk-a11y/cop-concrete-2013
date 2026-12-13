// HK CoP for Structural Use of Concrete 2013 — RC Column Design Engine
// Covers Short & Slender (Cl. 6.2.1.1 / 6.2.1.3), Exact Strain-Compatibility N–M Interaction,
// Biaxial Bending (Cl. 6.2.1.4 / Table 6.11), Column Shear (Cl. 6.2.1.5), and HK Detailing (Cl. 9.5)

import {
  barArea,
  getStressBlockParams,
  calcConcreteShearVc,
  getMaxShearStress
} from './rebar.js';

const ES = 200000; // N/mm2

// Build symmetrical perimeter rebar coordinates (xPos from left, yPos from top)
export function buildColumnBarLayout(b, h, cover, linkDia, barDia, nX, nY) {
  // nX = bars along top & bottom faces (>=2); nY = total bars along left & right faces (>=2)
  const bars = [];
  const dEdge = cover + linkDia + barDia / 2;
  const xMin = dEdge, xMax = b - dEdge;
  const yMin = dEdge, yMax = h - dEdge;
  const aBar = barArea(barDia);

  // Top & bottom rows (nX bars each)
  for (let i = 0; i < nX; i++) {
    const x = nX === 1 ? b / 2 : xMin + (i / (nX - 1)) * (xMax - xMin);
    bars.push({ x, y: yMin, area: aBar });
    bars.push({ x, y: yMax, area: aBar });
  }
  // Intermediate side bars (nY - 2 on left & right)
  const nMid = Math.max(0, nY - 2);
  for (let j = 1; j <= nMid; j++) {
    const y = yMin + (j / (nMid + 1)) * (yMax - yMin);
    bars.push({ x: xMin, y, area: aBar });
    bars.push({ x: xMax, y, area: aBar });
  }
  return bars;
}

// Exact Strain-Compatibility N-M Interaction Envelope about a chosen axis
// widthB = section width parallel to bending axis; depthH = section depth perpendicular to axis
// barCoords = array of { distFromCompEdge, area }
export function computeNMEnvelope(widthB, depthH, barCoords, fcu, fy) {
  const sb = getStressBlockParams(fcu);
  const fyd = 0.87 * fy;
  const Asc = barCoords.reduce((acc, b) => acc + b.area, 0);
  const Ac = widthB * depthH;

  // Squash load Nuz = 0.45*fcu*Ac + 0.87*fy*Asc (with exact fcd = 0.67/1.5*fcu)
  const Nuz_kN = (sb.fcd * (Ac - Asc) + fyd * Asc) / 1000;
  // Short axially loaded column cap (Cl. 6.2.1.2: 0.4*fcu*Ac + 0.75*fy*Asc)
  const Ncap_kN = (0.4 * fcu * (Ac - Asc) + 0.75 * fy * Asc) / 1000;

  const points = [];
  // Pure tension anchor
  points.push({ N: -(fyd * Asc) / 1000, M: 0 });

  // Sweep neutral axis depth x from 0.05*depthH up to 2.5*depthH
  const xRatios = [
    0.06, 0.10, 0.14, 0.18, 0.22, 0.26, 0.30, 0.35, 0.40, 0.45,
    0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.82, 0.90, 1.00, 1.15,
    1.35, 1.65, 2.20
  ];

  let Nbal_kN = 0.25 * fcu * Ac / 1000;
  let maxM = 0;

  for (const r of xRatios) {
    const x = r * depthH;
    const s = Math.min(depthH, sb.lambdaS * x);
    // Concrete compression force & moment about geometric centroid (depthH / 2)
    const Fc = sb.fcd * widthB * s;
    const Mc = Fc * (depthH / 2 - s / 2);

    let FsTotal = 0;
    let MsTotal = 0;
    for (const bar of barCoords) {
      const eps = sb.ecu * ((x - bar.dist) / x);
      const rawStress = eps * ES;
      const stress = Math.max(-fyd, Math.min(fyd, rawStress));
      // Subtract displaced concrete stress if bar lies inside compression stress block s
      const concDisp = bar.dist <= s ? sb.fcd : 0;
      const Fbar = bar.area * (stress - concDisp);
      FsTotal += Fbar;
      MsTotal += Fbar * (depthH / 2 - bar.dist);
    }

    const N_kN = (Fc + FsTotal) / 1000;
    const M_kNm = Math.max(0, (Mc + MsTotal) / 1e6);

    if (M_kNm > maxM) {
      maxM = M_kNm;
      Nbal_kN = Math.max(0, N_kN);
    }
    points.push({ N: +N_kN.toFixed(1), M: +M_kNm.toFixed(1) });
  }

  // Cap pure axial end at Nuz
  points.push({ N: +Nuz_kN.toFixed(1), M: 0 });
  // Sort ascending by N for clean interpolation & plotting
  points.sort((a, b) => a.N - b.N);

  return {
    points,
    Nuz_kN: +Nuz_kN.toFixed(1),
    Ncap_kN: +Ncap_kN.toFixed(1),
    Nbal_kN: +Nbal_kN.toFixed(1),
    Mmax_kNm: +maxM.toFixed(1)
  };
}

// Interpolate moment resistance M_cap(N) from N-M envelope
export function getMomentCapacityAtN(envelope, N_kN) {
  const pts = envelope.points;
  if (N_kN > envelope.Nuz_kN || N_kN < pts[0].N) return 0;
  // Find maximum M envelope boundary at given N
  let bestM = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i], p2 = pts[i + 1];
    if ((N_kN >= p1.N && N_kN <= p2.N) || (N_kN >= p2.N && N_kN <= p1.N)) {
      const denom = p2.N - p1.N;
      const mVal = Math.abs(denom) < 1e-6 ? Math.max(p1.M, p2.M) : p1.M + ((N_kN - p1.N) / denom) * (p2.M - p1.M);
      if (mVal > bestM) bestM = mVal;
    }
  }
  return Math.max(0, bestM);
}

// HK CoP Concrete 2013 Table 6.11 — Biaxial Bending Coefficient beta
export function getBiaxialBeta(N_kN, b, h, fcu) {
  const ratio = (N_kN * 1000) / Math.max(1, b * h * fcu);
  if (ratio <= 0) return 1.0;
  if (ratio >= 0.6) return 0.30;
  // Exact linear interpolation of Table 6.11: (0->1.00, 0.1->0.88, 0.2->0.77, 0.3->0.65, 0.4->0.53, 0.5->0.42, 0.6->0.30)
  const tbl = [
    [0.0, 1.00], [0.1, 0.88], [0.2, 0.77], [0.3, 0.65],
    [0.4, 0.53], [0.5, 0.42], [0.6, 0.30]
  ];
  for (let i = 0; i < tbl.length - 1; i++) {
    if (ratio >= tbl[i][0] && ratio <= tbl[i + 1][0]) {
      const t = (ratio - tbl[i][0]) / (tbl[i + 1][0] - tbl[i][0]);
      return +(tbl[i][1] + t * (tbl[i + 1][1] - tbl[i][1])).toFixed(3);
    }
  }
  return 0.30;
}

export function checkColumnCoP2013(inputs) {
  const {
    fcu = 45,
    fy = 500,
    fyv = 500,
    cover = 40,
    b = 500,                // width (mm, parallel to x-x)
    h = 600,                // depth (mm, perpendicular to x-x)
    l0_m = 4.2,             // clear height (m)
    bracing = 'braced',     // 'braced' | 'unbraced'
    betaX = 0.85,           // effective length factor about major axis (bending in h plane)
    betaY = 0.85,           // effective length factor about minor axis (bending in b plane)
    N_kN = 3200,            // factored axial load (kN)
    Mx_kNm = 180,           // factored major-axis moment (kNm)
    My_kNm = 95,            // factored minor-axis moment (kNm)
    Vx_kN = 120,            // factored shear (kN)
    // Reinforcement
    nX = 4,                 // bars along b face (top & bottom)
    nY = 4,                 // total bars along h face (left & right)
    barDia = 25,
    linkDia = 10,
    linkSpacing = 200
  } = inputs;

  const Ac = b * h;
  const bars = buildColumnBarLayout(b, h, cover, linkDia, barDia, nX, nY);
  const totalBars = bars.length;
  const Asc = bars.reduce((s, x) => s + x.area, 0);
  const rhoPct = (100 * Asc) / Ac;

  // Build exact N-M envelopes about x-x (depth=h, width=b) and y-y (depth=b, width=h)
  const barsForX = bars.map(p => ({ dist: p.y, area: p.area }));
  const barsForY = bars.map(p => ({ dist: p.x, area: p.area }));
  const envX = computeNMEnvelope(b, h, barsForX, fcu, fy);
  const envY = computeNMEnvelope(h, b, barsForY, fcu, fy);

  // =========================================================================
  // 1. SLENDERNESS & ADDITIONAL MOMENTS (Cl. 6.2.1.1 & Cl. 6.2.1.3)
  // =========================================================================
  const lex_mm = betaX * l0_m * 1000;
  const ley_mm = betaY * l0_m * 1000;
  const slendX = lex_mm / h;
  const slendY = ley_mm / b;
  const shortLimit = bracing === 'braced' ? 15 : 10;
  const maxSlendLimit = 60;
  const isSlenderX = slendX > shortLimit;
  const isSlenderY = slendY > shortLimit;
  const isSlender = isSlenderX || isSlenderY;

  // Reduction factor K (Cl. 6.2.1.3 Eq. 6.45)
  const Kx = Math.min(1.0, Math.max(0.1, (envX.Nuz_kN - N_kN) / Math.max(1, envX.Nuz_kN - envX.Nbal_kN)));
  const Ky = Math.min(1.0, Math.max(0.1, (envY.Nuz_kN - N_kN) / Math.max(1, envY.Nuz_kN - envY.Nbal_kN)));

  const betaAx = (1 / 2000) * Math.pow(lex_mm / Math.min(b, h), 2);
  const betaAy = (1 / 2000) * Math.pow(ley_mm / Math.min(b, h), 2);
  const aux = isSlenderX ? betaAx * Kx * h : 0;
  const auy = isSlenderY ? betaAy * Ky * b : 0;
  const MaddX_kNm = (N_kN * aux) / 1000;
  const MaddY_kNm = (N_kN * auy) / 1000;

  // Minimum eccentricity moments (Cl. 6.2.1.2: e_min = min(0.05h, 20mm))
  const eminX = Math.min(0.05 * h, 20);
  const eminY = Math.min(0.05 * b, 20);
  const MminX_kNm = (N_kN * eminX) / 1000;
  const MminY_kNm = (N_kN * eminY) / 1000;

  // Total design moments
  const MdesX = Math.max(Math.abs(Mx_kNm) + MaddX_kNm, MminX_kNm);
  const MdesY = Math.max(Math.abs(My_kNm) + MaddY_kNm, MminY_kNm);

  // =========================================================================
  // 2. BIAXIAL BENDING INTERACTION (Cl. 6.2.1.4 & Table 6.11)
  // =========================================================================
  const dEdge = cover + linkDia + barDia / 2;
  const hPrime = h - dEdge;
  const bPrime = b - dEdge;
  const betaBiax = getBiaxialBeta(N_kN, b, h, fcu);

  let biaxialAxis = 'x-x';
  let Meq_kNm = MdesX;
  let Mcap_kNm = getMomentCapacityAtN(envX, N_kN);
  let activeEnv = envX;

  if (MdesX / hPrime >= MdesY / bPrime) {
    biaxialAxis = 'x-x (Major)';
    Meq_kNm = MdesX + betaBiax * (hPrime / bPrime) * MdesY;
    Mcap_kNm = getMomentCapacityAtN(envX, N_kN);
    activeEnv = envX;
  } else {
    biaxialAxis = 'y-y (Minor)';
    Meq_kNm = MdesY + betaBiax * (bPrime / hPrime) * MdesX;
    Mcap_kNm = getMomentCapacityAtN(envY, N_kN);
    activeEnv = envY;
  }

  const urAxialMax = N_kN / Math.max(1, envX.Ncap_kN);
  const urBending = N_kN > envX.Nuz_kN ? 9.99 : (Mcap_kNm > 0.1 ? Meq_kNm / Mcap_kNm : (Meq_kNm > 0 ? 9.99 : urAxialMax));
  const urNM = Math.max(urAxialMax > 1.0 && Meq_kNm <= MminX_kNm ? urAxialMax : 0, urBending);

  // =========================================================================
  // 3. COLUMN SHEAR CHECK (Cl. 6.2.1.5)
  // =========================================================================
  const dCol = h - dEdge;
  const v = (Math.abs(Vx_kN) * 1000) / (b * dCol);
  const vMax = getMaxShearStress(fcu);
  // Tension steel approx half of total bars
  const vcBase = calcConcreteShearVc(Asc / 2, b, dCol, fcu, true).vc;
  // Axial compression enhancement (Cl. 6.2.1.5): vc' = vc + 0.6*(N/Ac)*(Vh/M) capped at +0.6*N/Ac
  const mhRatio = MdesX > 1 ? Math.min(1.0, (Math.abs(Vx_kN) * (h / 1000)) / MdesX) : 0;
  const vcEnh = Math.min(vMax - vcBase, 0.6 * ((N_kN * 1000) / Ac) * mhRatio);
  const vcPrime = +(vcBase + Math.max(0, vcEnh)).toFixed(3);

  const AsvSvProv = (2 * barArea(linkDia)) / Math.max(1, linkSpacing);
  const AsvSvReq = v > vcPrime + 0.4 ? (b * (v - vcPrime)) / (0.87 * fyv) : 0;
  const urShear = Math.max(v / vMax, AsvSvReq > 0 ? AsvSvReq / Math.max(0.01, AsvSvProv) : v / Math.max(0.1, vcPrime + 0.4));

  // =========================================================================
  // 4. HK COP CONCRETE 2013 DETAILING RULES (Cl. 9.5)
  // =========================================================================
  const minRho = 0.8;  // HK BD CoP 2013 Cl. 9.5.1.1: 0.8% minimum
  const maxRho = 6.0;  // HK BD CoP 2013 Cl. 9.5.1: 6.0% max for vertically cast columns (10% at laps)
  const minLinkDia = Math.max(6, Math.ceil(barDia / 4));
  const maxLinkSp = Math.min(12 * barDia, b, h, 300);
  const detIssues = [];
  if (rhoPct < minRho) detIssues.push(`ρ = ${rhoPct.toFixed(2)}% < HK min 0.8%`);
  if (rhoPct > maxRho) detIssues.push(`ρ = ${rhoPct.toFixed(2)}% > max 6.0% (Cl. 9.5.1)`);
  if (linkDia < minLinkDia) detIssues.push(`Link Ø${linkDia} < min Ø${minLinkDia}`);
  if (linkSpacing > maxLinkSp) detIssues.push(`Link spacing ${linkSpacing} > max ${maxLinkSp} mm`);
  if (Math.max(slendX, slendY) > maxSlendLimit) detIssues.push(`Slenderness > max ${maxSlendLimit}`);
  const detailingPass = detIssues.length === 0;

  const nRatioBiax = (N_kN * 1000) / Math.max(1, b * h * fcu);
  const formulaSheets = {
    slenderness: [
      {
        label: 'Effective Heights & Slenderness Classification (Cl. 6.2.1.1)',
        formula: 'l_ex = β_x·l_0 ;  l_ey = β_y·l_0 ;  Short if l_e/h ≤ 15 (braced) or 10 (unbraced)',
        sub: `l_ex = ${Math.round(lex_mm)} mm (l_ex/h = ${slendX.toFixed(1)}), l_ey = ${Math.round(ley_mm)} mm (l_ey/b = ${slendY.toFixed(1)}) vs limit ${shortLimit} → ${isSlender ? 'SLENDER' : 'SHORT'}`
      },
      {
        label: 'Additional Slender Moments & Reduction Factor K (Cl. 6.2.1.3)',
        formula: 'K = (N_uz − N)/(N_uz − N_bal) ≤ 1.0 ;  a_u = β_a·K·h ;  M_add = N·a_u',
        sub: `Kx = ${Kx.toFixed(3)}, Ky = ${Ky.toFixed(3)} → M_add,x = ${MaddX_kNm.toFixed(1)} kNm, M_add,y = ${MaddY_kNm.toFixed(1)} kNm`
      },
      {
        label: 'Minimum Eccentricity & Total Design Moments (Cl. 6.2.1.2)',
        formula: 'e_min = min(0.05·h, 20 mm) ;  M_des = max(|M| + M_add, N·e_min)',
        sub: `M_min,x = ${MminX_kNm.toFixed(1)}, M_min,y = ${MminY_kNm.toFixed(1)} → M_des,x = ${MdesX.toFixed(1)} kNm, M_des,y = ${MdesY.toFixed(1)} kNm`
      }
    ],
    biaxial: [
      {
        label: 'Squash Load Nuz & Short Column Axial Cap (Cl. 6.2.1.2)',
        formula: 'N_uz = f_cd·(Ac − Asc) + 0.87·fy·Asc ;  N_cap = 0.4·fcu·Ac + 0.75·fy·Asc',
        sub: `Ac = ${Ac} mm², Asc = ${Math.round(Asc)} mm² (${totalBars}T${barDia}) → N_uz = ${envX.Nuz_kN} kN, N_cap = ${envX.Ncap_kN} kN`
      },
      {
        label: 'Biaxial Bending Coefficient β (Table 6.11) & Equivalent Uniaxial Moment (Cl. 6.2.1.4)',
        formula: biaxialAxis.startsWith('x')
          ? 'N/(b·h·fcu) → β ;  M_eq,x = M_des,x + β·(h\'/b\')·M_des,y ≤ M_cap,x(N)'
          : 'N/(b·h·fcu) → β ;  M_eq,y = M_des,y + β·(b\'/h\')·M_des,x ≤ M_cap,y(N)',
        sub: `N/(b·h·fcu) = ${nRatioBiax.toFixed(3)} → β = ${betaBiax}; h' = ${hPrime.toFixed(1)}, b' = ${bPrime.toFixed(1)} mm → M_eq = ${Meq_kNm.toFixed(1)} kNm vs M_cap(N) = ${Mcap_kNm.toFixed(1)} kNm (UR = ${urNM.toFixed(3)})`
      }
    ],
    shear: [
      {
        label: 'Column Shear Stress & Axial-Enhanced Concrete Capacity vc\' (Cl. 6.2.1.5)',
        formula: 'v = V / (b·d) ≤ v_max ;  v_c\' = v_c + 0.6·(N/Ac)·(V·h/M)',
        sub: `v = (${Math.abs(Vx_kN)}×10³)/(${b}×${dCol.toFixed(1)}) = ${v.toFixed(2)} MPa (≤ ${vMax}); v_c = ${vcBase} → v_c' = ${vcPrime} MPa; Links Req/Prov = ${AsvSvReq.toFixed(3)}/${AsvSvProv.toFixed(3)} mm²/mm`
      }
    ],
    detailing: [
      {
        label: 'HK CoP Concrete 2013 Column Steel Ratio & Link Limits (Cl. 9.5.1)',
        formula: '0.8% ≤ ρ = 100·Asc/(b·h) ≤ 6.0% (vertically cast) ;  Ø_link ≥ max(Ø/4, 6) ;  s_v ≤ min(12·Ø, b, h, 300)',
        sub: `ρ = ${rhoPct.toFixed(2)}% (${Math.round(Asc)}/${Ac} mm²); Links T${linkDia}@${linkSpacing} mm (min Ø${minLinkDia}, max s_v=${maxLinkSp} mm)`
      }
    ]
  };

  const checks = [
    { key: `N–M Biaxial (${biaxialAxis}) (Cl. 6.2.1.4)`, ur: urNM },
    { key: 'Column Shear (Cl. 6.2.1.5)', ur: urShear },
    { key: 'HK Detailing & Slenderness (Cl. 9.5)', ur: detailingPass ? Math.min(0.95, rhoPct / maxRho) : 1.05 }
  ];
  let governing = checks[0];
  for (const c of checks) if (c.ur > governing.ur) governing = c;

  return {
    element: 'column',
    geometry: { b, h, cover, l0_m, bracing, betaX, betaY, Ac, hPrime: +hPrime.toFixed(1), bPrime: +bPrime.toFixed(1) },
    rebar: {
      bars, totalBars, barDia, linkDia, linkSpacing,
      Asc: Math.round(Asc),
      rhoPct: +rhoPct.toFixed(2),
      minLinkDia, maxLinkSp
    },
    slenderness: {
      lex_mm: Math.round(lex_mm),
      ley_mm: Math.round(ley_mm),
      slendX: +slendX.toFixed(1),
      slendY: +slendY.toFixed(1),
      shortLimit,
      isSlenderX, isSlenderY, isSlender,
      Kx: +Kx.toFixed(3),
      Ky: +Ky.toFixed(3),
      MaddX_kNm: +MaddX_kNm.toFixed(1),
      MaddY_kNm: +MaddY_kNm.toFixed(1),
      MminX_kNm: +MminX_kNm.toFixed(1),
      MminY_kNm: +MminY_kNm.toFixed(1),
      MdesX: +MdesX.toFixed(1),
      MdesY: +MdesY.toFixed(1)
    },
    biaxial: {
      N_kN,
      betaBiax,
      biaxialAxis,
      Meq_kNm: +Meq_kNm.toFixed(1),
      Mcap_kNm: +Mcap_kNm.toFixed(1),
      Nuz_kN: envX.Nuz_kN,
      Ncap_kN: envX.Ncap_kN,
      Nbal_kN: activeEnv.Nbal_kN,
      activeEnv,
      envX,
      envY,
      ur: +urNM.toFixed(3),
      pass: urNM <= 1.0
    },
    shear: {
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
      minRho, maxRho, minLinkDia, maxLinkSp
    },
    formulaSheets,
    summary: {
      pass: governing.ur <= 1.0 && detailingPass,
      maxUR: +governing.ur.toFixed(3),
      governingCheck: governing.key
    }
  };
}
