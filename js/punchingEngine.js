// HK CoP for Structural Use of Concrete 2013 — Flat Slab Punching Shear Design Engine
// Clause 6.1.5 (Column Face vmax, Basic Control Perimeter u1 at 1.5d, Moment Magnification beta,
// Shear Links / Studs up to 2*vc, and Successive Outer Perimeters spaced at 0.75d)

import {
  barArea,
  areaPerMeter,
  calcConcreteShearVc,
  getMaxShearStress
} from './rebar.js';

export function checkPunchingCoP2013(inputs) {
  const {
    fcu = 40,
    fyv = 500,
    cover = 25,
    h = 275,                  // flat slab thickness (mm)
    colLocation = 'interior', // 'interior' | 'edge' | 'corner'
    colShape = 'rect',        // 'rect' | 'circular'
    cx = 500,                 // column dimension x (or diameter if circular) (mm)
    cy = 500,                 // column dimension y (mm)
    V_kN = 780,               // factored column reaction / punching load (kN)
    Mt_kNm = 0,               // unbalanced transferred moment (kNm, 0 = use simplified beta)
    // Top flexural reinforcement over column head
    diaX = 16,
    spacingX = 150,
    diaY = 16,
    spacingY = 150,
    // Provided punching shear links/studs per perimeter
    linkDia = 10,
    linksPerPerim = 16
  } = inputs;

  // Average effective depth d = (dx + dy) / 2
  const dx = h - cover - diaX / 2;
  const dy = h - cover - diaX - diaY / 2;
  const d = (dx + dy) / 2;

  const AsX = areaPerMeter(diaX, spacingX, 1);
  const AsY = areaPerMeter(diaY, spacingY, 1);
  const rhoX = (100 * AsX) / (1000 * dx);
  const rhoY = (100 * AsY) / (1000 * dy);
  const rhoAvg = Math.sqrt(Math.max(0.01, rhoX * rhoY));
  const AsAvgForVc = (rhoAvg / 100) * 1000 * d;

  // Concrete shear stress vc (Table 6.3, flat slab without links initially)
  const vcCalc = calcConcreteShearVc(AsAvgForVc, 1000, d, fcu, false);
  const vc = vcCalc.vc;
  const vMax = getMaxShearStress(fcu);

  // Perimeters u0 (column face) & u1 (at 1.5d from column face) — Cl. 6.1.5.6 & Fig. 6.7
  let u0 = 0, u1 = 0, xPerim = 0, perimIncrement = 0;
  if (colShape === 'circular' && colLocation === 'interior') {
    u0 = Math.PI * cx;
    u1 = Math.PI * (cx + 3 * d);
    xPerim = cx + 3 * d;
    perimIncrement = 1.5 * Math.PI * d; // delta u per 0.75d step
  } else {
    const c1 = cx;
    const c2 = colShape === 'circular' ? cx : cy;
    if (colLocation === 'interior') {
      u0 = 2 * (c1 + c2);
      u1 = 2 * (c1 + c2) + 12 * d;
      xPerim = c1 + 3 * d;
      perimIncrement = 6 * d; // 8 * 0.75d = 6d per outward step
    } else if (colLocation === 'edge') {
      u0 = c1 + 2 * c2;
      u1 = c1 + 2 * c2 + 6 * d;
      xPerim = c1 + 3 * d;
      perimIncrement = 3 * d;
    } else {
      // corner
      u0 = c1 + c2;
      u1 = c1 + c2 + 3 * d;
      xPerim = c1 + 1.5 * d;
      perimIncrement = 1.5 * d;
    }
  }

  // Moment transfer magnification factor beta (Cl. 6.1.5.6)
  const betaSimple = colLocation === 'interior' ? 1.15 : colLocation === 'edge' ? 1.40 : 1.50;
  let beta = betaSimple;
  let betaNote = `Simplified Cl. 6.1.5.6 (${colLocation} column)`;
  if (Math.abs(Mt_kNm) > 0.01 && V_kN > 0.1) {
    const betaCalc = 1 + (1.5 * Math.abs(Mt_kNm) * 1e6) / (V_kN * 1000 * xPerim);
    beta = Math.max(betaSimple, betaCalc);
    betaNote = `Moment transfer: max(${betaSimple}, 1 + 1.5·Mt/(V·x))`;
  }

  const Veff_N = beta * Math.abs(V_kN) * 1000;

  // 1. Check Column Face Shear Stress v0 <= vmax (Cl. 6.1.5.7(b))
  const v0 = Veff_N / (u0 * d);
  const urFace = v0 / vMax;

  // 2. Check Critical Perimeter u1 (at 1.5d) Shear Stress v1
  const v1 = Veff_N / (u1 * d);
  const needsLinks = v1 > vc;
  const exceeds2vc = v1 > 2.0 * vc;

  // 3. Punching Shear Reinforcement (Cl. 6.1.5.7)
  let AsvReq1 = 0;
  let linkFormula = 'v1 ≤ vc — No punching shear reinforcement required';
  const fyvd = 0.87 * fyv;
  if (needsLinks) {
    const minAsv = (0.4 * u1 * d) / fyvd;
    if (v1 <= 1.6 * vc) {
      AsvReq1 = Math.max(minAsv, ((v1 - vc) * u1 * d) / fyvd);
      linkFormula = 'vc < v1 ≤ 1.6·vc: ΣAsv ≥ (v1 − vc)·u1·d / (0.87·fyv)';
    } else if (v1 <= 2.0 * vc) {
      AsvReq1 = Math.max(minAsv, (5 * (0.7 * v1 - vc) * u1 * d) / fyvd);
      linkFormula = '1.6·vc < v1 ≤ 2.0·vc: ΣAsv ≥ 5(0.7·v1 − vc)·u1·d / (0.87·fyv)';
    } else {
      AsvReq1 = (5 * (0.7 * v1 - vc) * u1 * d) / fyvd;
      linkFormula = 'FAIL: v1 > 2.0·vc — Increase slab thickness h, fcu, or add drop panel';
    }
  }

  // Trace successive outer perimeters at 1.5d + 0.75d * k until vk <= vc
  const outerPerimeters = [];
  if (needsLinks && !exceeds2vc) {
    let k = 1;
    let uk = u1;
    let vk = v1;
    while (vk > vc && k <= 8) {
      uk = u1 + k * perimIncrement;
      vk = Veff_N / (uk * d);
      outerPerimeters.push({
        step: k,
        distFromFace_d: +(1.5 + 0.75 * k).toFixed(2),
        u_mm: Math.round(uk),
        v: +vk.toFixed(3),
        needsReinf: vk > vc
      });
      k++;
    }
  }

  const totalReinforcedPerimeters = needsLinks
    ? 2 + outerPerimeters.filter(p => p.needsReinf).length // inner 2 rings (0.5d & 1.25d) + outer rings
    : 0;

  const AsvProvPerPerim = linksPerPerim * barArea(linkDia);
  const urLinks = needsLinks ? (exceeds2vc ? Math.max(1.05, v1 / (2.0 * vc)) : AsvReq1 / Math.max(1, AsvProvPerPerim)) : v1 / vc;

  // Min slab thickness for punching links (Cl. 6.1.5.7: h >= 200mm for links!)
  const thinSlabWarn = needsLinks && h < 200;

  const formulaSheets = {
    face: [
      {
        label: 'Average Effective Depth d & Flexural Tension Ratio ρ_avg',
        formula: 'd = (d_x + d_y) / 2 ;  ρ_avg = √(ρ_x · ρ_y)',
        sub: `d_x = ${dx.toFixed(1)}, d_y = ${dy.toFixed(1)} → d = ${d.toFixed(1)} mm; ρ_x = ${rhoX.toFixed(2)}%, ρ_y = ${rhoY.toFixed(2)}% → ρ_avg = ${rhoAvg.toFixed(2)}%`
      },
      {
        label: 'Moment Magnification Factor β & Effective Load Veff (Cl. 6.1.5.6)',
        formula: Math.abs(Mt_kNm) > 0.01 ? 'β = max(β_min, 1 + 1.5·M_t/(V·x)) ;  V_eff = β · V' : 'V_eff = β · V  (β = 1.15 interior / 1.40 edge / 1.50 corner)',
        sub: `β = ${beta.toFixed(3)} → V_eff = ${beta.toFixed(3)} × ${V_kN} = ${(Veff_N / 1000).toFixed(1)} kN`
      },
      {
        label: 'Column Face Perimeter u0 & Maximum Shear Stress Check (Cl. 6.1.5.7)',
        formula: 'v_0 = V_eff / (u_0 · d) ≤ v_max = min(0.8·√fcu, 7.0)',
        sub: `u_0 = ${Math.round(u0)} mm → v_0 = (${(Veff_N / 1000).toFixed(1)}×10³) / (${Math.round(u0)}×${d.toFixed(1)}) = ${v0.toFixed(3)} MPa ≤ ${vMax} MPa (UR = ${urFace.toFixed(3)})`
      }
    ],
    perimeter1: [
      {
        label: 'Basic Control Perimeter u1 (at 1.5d) & Critical Shear Stress v1 (Cl. 6.1.5.6)',
        formula: colShape === 'circular' && colLocation === 'interior'
          ? 'u_1 = π·(D + 3·d) ;  v_1 = V_eff / (u_1 · d)'
          : 'u_1 = u_0 + k·d (12d int / 6d edge / 3d corner) ;  v_1 = V_eff / (u_1 · d)',
        sub: `u_1 = ${Math.round(u1)} mm → v_1 = (${(Veff_N / 1000).toFixed(1)}×10³) / (${Math.round(u1)}×${d.toFixed(1)}) = ${v1.toFixed(3)} MPa`
      },
      {
        label: 'Concrete Punching Capacity vc (Table 6.3) & 2·vc Ceiling',
        formula: 'vc = (0.79/1.25)·(ρ_avg)^(1/3)·(400/d)^(1/4)·(min(fcu,40)/25)^(1/3)',
        sub: `0.632 × (${vcCalc.rhoPct})^(1/3) × ${vcCalc.depthFactor} × ${vcCalc.fcuFactor} = ${vc} MPa (2·vc = ${(2 * vc).toFixed(3)} MPa)`
      },
      {
        label: 'Punching Shear Links ΣAsv per Perimeter (Cl. 6.1.5.7)',
        formula: needsLinks
          ? (v1 <= 1.6 * vc ? 'ΣAsv ≥ max[(v_1 − vc)·u_1·d / (0.87·fyv) , 0.4·u_1·d / (0.87·fyv)]' : 'ΣAsv ≥ 5·(0.7·v_1 − vc)·u_1·d / (0.87·fyv)  (for 1.6·vc < v_1 ≤ 2.0·vc)')
          : 'v_1 ≤ vc → No punching shear reinforcement required',
        sub: needsLinks
          ? `Required ΣAsv = ${Math.round(AsvReq1)} mm²/ring vs Provided ${linksPerPerim}-T${linkDia} (${Math.round(AsvProvPerPerim)} mm²/ring, UR = ${urLinks.toFixed(3)}); Total rings = ${totalReinforcedPerimeters}`
          : `v_1 = ${v1.toFixed(3)} ≤ vc = ${vc} MPa (UR = ${(v1 / vc).toFixed(3)})`
      }
    ]
  };

  const checks = [
    { key: 'Column Face Shear v0 ≤ vmax (Cl. 6.1.5.7)', ur: urFace },
    { key: needsLinks ? 'Punching Links ΣAsv & v1 ≤ 2vc (Cl. 6.1.5.7)' : 'Critical Perimeter v1 ≤ vc (Cl. 6.1.5.6)', ur: urLinks }
  ];
  if (thinSlabWarn) {
    checks.push({ key: 'Min Slab Thickness h ≥ 200mm for Links', ur: 200 / h });
  }
  let governing = checks[0];
  for (const c of checks) if (c.ur > governing.ur) governing = c;

  return {
    element: 'punching',
    geometry: {
      h, cover, colLocation, colShape, cx, cy: colShape === 'circular' ? cx : cy,
      dx: +dx.toFixed(1), dy: +dy.toFixed(1), d: +d.toFixed(1),
      u0: Math.round(u0), u1: Math.round(u1),
      rhoAvg: +rhoAvg.toFixed(2)
    },
    forces: {
      V_kN, Mt_kNm,
      beta: +beta.toFixed(3),
      betaNote,
      Veff_kN: +(Veff_N / 1000).toFixed(1)
    },
    face: {
      v0: +v0.toFixed(3),
      vMax,
      ur: +urFace.toFixed(3),
      pass: urFace <= 1.0
    },
    perimeter1: {
      v1: +v1.toFixed(3),
      vc,
      twoVc: +(2 * vc).toFixed(3),
      needsLinks,
      exceeds2vc,
      linkFormula,
      AsvReq1: Math.round(AsvReq1),
      AsvProvPerPerim: Math.round(AsvProvPerPerim),
      totalReinforcedPerimeters,
      outerPerimeters,
      thinSlabWarn,
      ur: +urLinks.toFixed(3),
      pass: !exceeds2vc && (!needsLinks || AsvProvPerPerim >= AsvReq1) && !thinSlabWarn
    },
    formulaSheets,
    summary: {
      pass: governing.ur <= 1.0 && !exceeds2vc && !thinSlabWarn,
      maxUR: +governing.ur.toFixed(3),
      governingCheck: governing.key
    }
  };
}
