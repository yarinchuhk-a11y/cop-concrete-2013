// HK CoP for Structural Use of Concrete 2013 — RC Longitudinal Waist-Slab Staircase Design Engine
// Clause 6.6 (Sloped Dead Load on Plan, Flexure, Shear without Links,
// Clause 6.6.2.1 +15% Deflection Enhancement when Flight >= 60% of Span, and Distribution Steel)

import {
  areaPerMeter,
  getStressBlockParams,
  calcConcreteShearVc,
  getMaxShearStress,
  suggestSpacingBars
} from './rebar.js';

const GAMMA_CONC = 24.5; // kN/m3

export function checkStairCoP2013(inputs) {
  const {
    fcu = 35,
    fy = 500,
    cover = 25,
    support = 'simple',     // 'simple' | 'continuous'
    hw = 175,               // waist slab thickness (mm)
    riser = 165,            // riser R (mm)
    going = 250,            // going G (mm)
    nTreads = 10,           // number of goings/treads in flight
    Lland1_m = 1.2,         // bottom landing span (m)
    Lland2_m = 1.2,         // top landing span (m)
    finishes_kPa = 1.5,     // tiles + screed + handrail allowance (kN/m2)
    qk_kPa = 4.0,           // HK CoP Dead & Imposed Loads: 3.0 domestic / 4.0 escape/public stairs
    // Provided reinforcement
    diaMain = 12,
    spacingMain = 125,
    diaDist = 10,
    spacingDist = 200
  } = inputs;

  // Geometry
  const Lflight_m = (nTreads * going) / 1000;
  const Hflight_m = ((nTreads + 1) * riser) / 1000;
  const Leff_m = Lland1_m + Lflight_m + Lland2_m;
  const flightPct = (Lflight_m / Math.max(0.1, Leff_m)) * 100;

  const slopeRad = Math.atan2(riser, going);
  const slopeDeg = (slopeRad * 180) / Math.PI;
  const cosTheta = Math.cos(slopeRad);

  // Dead loads on horizontal plan (kN/m2)
  const wWaist_kPa = GAMMA_CONC * ((hw / 1000) / cosTheta);
  const wSteps_kPa = GAMMA_CONC * ((riser / 2) / 1000);
  const gkFlight_kPa = wWaist_kPa + wSteps_kPa + finishes_kPa;
  const gkLand_kPa = GAMMA_CONC * (hw / 1000) + finishes_kPa;

  // Factored ULS loads (1.4 Gk + 1.6 Qk)
  const nFlight_kPa = 1.4 * gkFlight_kPa + 1.6 * qk_kPa;
  const nLand_kPa = 1.4 * gkLand_kPa + 1.6 * qk_kPa;

  // Exact static reactions & maximum midspan moment for 3-segment beam (L1: nLand, Lf: nFlight, L2: nLand)
  const W1 = nLand_kPa * Lland1_m;
  const Wf = nFlight_kPa * Lflight_m;
  const W2 = nLand_kPa * Lland2_m;
  const x1 = Lland1_m / 2;
  const xf = Lland1_m + Lflight_m / 2;
  const x2 = Lland1_m + Lflight_m + Lland2_m / 2;

  const R2 = (W1 * x1 + Wf * xf + W2 * x2) / Leff_m;
  const R1 = W1 + Wf + W2 - R2;
  const Vmax_kN_m = Math.max(R1, R2);

  // Locate zero-shear point inside flight (or landings) for exact simply-supported M_ss
  let Mss_kNm_m = 0;
  if (R1 <= W1) {
    const x0 = R1 / Math.max(0.01, nLand_kPa);
    Mss_kNm_m = R1 * x0 - 0.5 * nLand_kPa * x0 * x0;
  } else if (R1 <= W1 + Wf) {
    const dxF = (R1 - W1) / Math.max(0.01, nFlight_kPa);
    const x0 = Lland1_m + dxF;
    Mss_kNm_m = R1 * x0 - W1 * (x0 - x1) - 0.5 * nFlight_kPa * dxF * dxF;
  } else {
    const x0 = R2 / Math.max(0.01, nLand_kPa);
    Mss_kNm_m = R2 * x0 - 0.5 * nLand_kPa * x0 * x0;
  }

  // Continuous flight reduction (Cl. 6.6: M_span = 0.8 * M_ss, i.e., ~nL^2/10 vs nL^2/8)
  const Mdes_kNm_m = support === 'continuous' ? 0.80 * Mss_kNm_m : Mss_kNm_m;

  // Flexural Design (1m strip of waist slab hw)
  const d = hw - cover - diaMain / 2;
  const sb = getStressBlockParams(fcu);
  const fyd = 0.87 * fy;
  const M_Nmm = Mdes_kNm_m * 1e6;
  const K = M_Nmm / (1000 * d * d * fcu);
  const tooThin = K > sb.kPrime;
  const denom = 2 * (sb.fcd / fcu);
  const inner = Math.max(0.001, 0.25 - Math.min(K, sb.kPrime) / denom);
  const z = Math.min(0.95 * d, d * (0.5 + Math.sqrt(inner)));
  const AsReq = M_Nmm / (fyd * z);
  const AsMin = 0.0013 * 1000 * hw; // Table 9.1: 0.13% b*hw
  const AsDesignMain = Math.max(AsReq, AsMin);

  const AsProvMain = areaPerMeter(diaMain, spacingMain, 1);
  const AsProvDist = areaPerMeter(diaDist, spacingDist, 1);

  const urFlexMain = tooThin ? Math.max(1.05, K / sb.kPrime) : AsDesignMain / Math.max(1, AsProvMain);
  const urDist = AsMin / Math.max(1, AsProvDist);
  const urFlex = Math.max(urFlexMain, urDist);

  // Shear Check (without links — Table 6.3)
  const v = (Vmax_kN_m * 1000) / (1000 * d);
  const vMax = getMaxShearStress(fcu);
  const vc = calcConcreteShearVc(AsProvMain, 1000, d, fcu, false).vc;
  const urShear = Math.max(v / vc, v / vMax);

  // Deflection Check (Tables 7.3–7.4 + Cl. 6.6.2.1 +15% enhancement if flight >= 60% of span)
  const basicRatio = support === 'continuous' ? 26 : 20;
  const fs = (2 / 3) * fy * Math.min(1.0, AsReq / Math.max(1, AsProvMain));
  const M_bd2 = M_Nmm / (1000 * d * d);
  const Mft = Math.min(2.0, Math.max(0.55, 0.55 + (477 - fs) / (120 * (0.9 + M_bd2))));
  const stairBonus = flightPct >= 60 ? 1.15 : 1.00;
  const allowSpanDepth = basicRatio * Mft * stairBonus;
  const actualSpanDepth = (Leff_m * 1000) / d;
  const urDeflection = actualSpanDepth / allowSpanDepth;

  // Bar spacing detailing
  const maxMainSp = Math.min(3 * d, 300);
  const maxDistSp = Math.min(3 * d, 350);
  const spacingPass = spacingMain <= maxMainSp && spacingDist <= maxDistSp;
  const urSpacing = Math.max(spacingMain / maxMainSp, spacingDist / maxDistSp);

  const checks = [
    { key: 'Main Flexure (Cl. 6.1.2.4)', ur: urFlexMain },
    { key: 'Distribution Steel (Table 9.1)', ur: urDist },
    { key: 'Waist Shear v ≤ vc (Table 6.3)', ur: urShear },
    { key: 'Deflection Leff/d (Cl. 6.6.2.1)', ur: urDeflection },
    { key: 'Bar Spacing Limits (Cl. 9.3)', ur: spacingPass ? Math.min(0.95, urSpacing) : Math.max(1.01, urSpacing) }
  ];
  let governing = checks[0];
  for (const c of checks) if (c.ur > governing.ur) governing = c;

  return {
    element: 'stair',
    geometry: {
      hw, riser, going, nTreads, cover, support,
      Lland1_m, Lflight_m: +Lflight_m.toFixed(2), Lland2_m,
      Hflight_m: +Hflight_m.toFixed(2),
      Leff_m: +Leff_m.toFixed(2),
      flightPct: +flightPct.toFixed(1),
      slopeDeg: +slopeDeg.toFixed(1),
      d: +d.toFixed(1)
    },
    loading: {
      wWaist_kPa: +wWaist_kPa.toFixed(2),
      wSteps_kPa: +wSteps_kPa.toFixed(2),
      gkFlight_kPa: +gkFlight_kPa.toFixed(2),
      gkLand_kPa: +gkLand_kPa.toFixed(2),
      nFlight_kPa: +nFlight_kPa.toFixed(2),
      nLand_kPa: +nLand_kPa.toFixed(2),
      Mss_kNm_m: +Mss_kNm_m.toFixed(2),
      Mdes_kNm_m: +Mdes_kNm_m.toFixed(2),
      Vmax_kN_m: +Vmax_kN_m.toFixed(1)
    },
    flexure: {
      K: +K.toFixed(4),
      kPrime: sb.kPrime,
      z: +z.toFixed(1),
      AsReq: Math.round(AsReq),
      AsMin: Math.round(AsMin),
      AsDesignMain: Math.round(AsDesignMain),
      AsProvMain: Math.round(AsProvMain),
      AsProvDist: Math.round(AsProvDist),
      suggestedMain: suggestSpacingBars(AsDesignMain, maxMainSp, 1),
      suggestedDist: suggestSpacingBars(AsMin, maxDistSp, 1),
      ur: +urFlex.toFixed(3),
      pass: urFlex <= 1.0
    },
    shear: {
      v: +v.toFixed(3),
      vc, vMax,
      ur: +urShear.toFixed(3),
      pass: urShear <= 1.0
    },
    deflection: {
      basicRatio,
      fs: +fs.toFixed(1),
      Mft: +Mft.toFixed(3),
      stairBonus,
      allowSpanDepth: +allowSpanDepth.toFixed(1),
      actualSpanDepth: +actualSpanDepth.toFixed(1),
      ur: +urDeflection.toFixed(3),
      pass: urDeflection <= 1.0
    },
    detailing: {
      spacingMain, spacingDist,
      maxMainSp: Math.round(maxMainSp),
      maxDistSp: Math.round(maxDistSp),
      pass: spacingPass
    },
    summary: {
      pass: governing.ur <= 1.0,
      maxUR: +governing.ur.toFixed(3),
      governingCheck: governing.key
    }
  };
}
