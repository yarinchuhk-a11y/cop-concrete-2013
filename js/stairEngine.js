// HK CoP for Structural Use of Concrete 2013 — Detailed RC Staircase Design Engine
// Clause 6.6 (Sloped Dead Load on Plan, Exact 3-Segment Static Analysis,
// Midspan & Continuous Support Hogging Flexure, Distribution Steel, Waist Shear Table 6.3,
// Clause 6.6.2.1 +15% Deflection Bonus when Flight >= 60%, Anchorage lbd & Throat Detailing)
// + Complete step-by-step symbolic formulas & numeric substitutions for PDF/Print Calc Sheets

import {
  areaPerMeter,
  getStressBlockParams,
  calcConcreteShearVc,
  getMaxShearStress,
  suggestSpacingBars
} from './rebar.js';

const GAMMA_CONC = 24.5; // kN/m3 (HK BD CoP Dead & Imposed Loads)

function fmt(n, dec = 2) {
  return Number.isFinite(n) ? Number(n).toFixed(dec) : '0';
}

export function checkStairCoP2013(inputs) {
  const {
    fcu = 35,
    fy = 500,
    cover = 25,
    support = 'simple',     // 'simple' | 'continuous'
    hw = 225,               // waist slab thickness (mm)
    riser = 165,            // riser R (mm)
    going = 250,            // going G (mm)
    nTreads = 10,           // number of goings/treads in flight
    Lland1_m = 0.8,         // bottom landing span (m)
    Lland2_m = 0.8,         // top landing span (m)
    finishes_kPa = 1.5,     // tiles + screed + handrail allowance (kN/m2)
    qk_kPa = 4.0,           // HK CoP Dead & Imposed Loads: 3.0 domestic / 4.0 escape / 5.0 public
    // Provided reinforcement
    diaMain = 16,           // midspan bottom main bar diameter (mm)
    spacingMain = 150,      // midspan bottom main bar spacing (mm)
    diaTop = 12,            // support top hogging / anti-crack bar diameter (mm)
    spacingTop = 150,       // support top bar spacing (mm)
    diaDist = 10,           // transverse distribution bar diameter (mm)
    spacingDist = 200       // transverse distribution bar spacing (mm)
  } = inputs;

  // =========================================================================
  // 1. GEOMETRY, SLOPE & HK ERGONOMIC CHECK
  // =========================================================================
  const nRisers = nTreads + 1;
  const Lflight_m = (nTreads * going) / 1000;
  const Hflight_m = (nRisers * riser) / 1000;
  const Leff_m = Lland1_m + Lflight_m + Lland2_m;
  const flightPct = (Lflight_m / Math.max(0.1, Leff_m)) * 100;

  const slopeRad = Math.atan2(riser, going);
  const slopeDeg = (slopeRad * 180) / Math.PI;
  const cosTheta = Math.cos(slopeRad);
  const twoRplusG = 2 * riser + going; // HK ergonomic guideline: 550–700mm, pitch <= 38° (escape) / 42°

  // =========================================================================
  // 2. SLOPED DEAD LOAD ON PLAN & ULS LOADING (Table 2.1: 1.4 Gk + 1.6 Qk)
  // =========================================================================
  const wWaist_kPa = GAMMA_CONC * ((hw / 1000) / cosTheta);
  const wSteps_kPa = GAMMA_CONC * ((riser / 2) / 1000);
  const gkFlight_kPa = wWaist_kPa + wSteps_kPa + finishes_kPa;
  const wLandConc_kPa = GAMMA_CONC * (hw / 1000);
  const gkLand_kPa = wLandConc_kPa + finishes_kPa;

  const nFlight_kPa = 1.4 * gkFlight_kPa + 1.6 * qk_kPa;
  const nLand_kPa = 1.4 * gkLand_kPa + 1.6 * qk_kPa;

  // =========================================================================
  // 3. EXACT 3-SEGMENT STATIC ANALYSIS (REACTIONS, ZERO-SHEAR x0 & MOMENTS)
  // =========================================================================
  const W1 = nLand_kPa * Lland1_m;
  const Wf = nFlight_kPa * Lflight_m;
  const W2 = nLand_kPa * Lland2_m;
  const Wtot = W1 + Wf + W2;
  const x1 = Lland1_m / 2;
  const xf = Lland1_m + Lflight_m / 2;
  const x2 = Lland1_m + Lflight_m + Lland2_m / 2;

  const R2 = (W1 * x1 + Wf * xf + W2 * x2) / Leff_m;
  const R1 = Wtot - R2;
  const Vmax_kN_m = Math.max(R1, R2);

  // Locate zero-shear coordinate x0 measured from Support 1 (left)
  let x0_m = Leff_m / 2;
  let Mss_kNm_m = 0;
  if (R1 <= W1 && nLand_kPa > 0.01) {
    x0_m = R1 / nLand_kPa;
    Mss_kNm_m = R1 * x0_m - 0.5 * nLand_kPa * x0_m * x0_m;
  } else if (R1 <= W1 + Wf && nFlight_kPa > 0.01) {
    const dxF = (R1 - W1) / nFlight_kPa;
    x0_m = Lland1_m + dxF;
    Mss_kNm_m = R1 * x0_m - W1 * (x0_m - x1) - 0.5 * nFlight_kPa * dxF * dxF;
  } else if (nLand_kPa > 0.01) {
    const xFromRight = R2 / nLand_kPa;
    x0_m = Leff_m - xFromRight;
    Mss_kNm_m = R2 * xFromRight - 0.5 * nLand_kPa * xFromRight * xFromRight;
  }

  // Design moments per HK CoP Concrete 2013 Cl. 6.6:
  // Simply supported: M_span = 1.0 * M_ss; nominal top anti-crack steel at supports
  // Continuous flight: M_span = 0.80 * M_ss (~ nL^2/10); Support hogging M_sup = 0.80 * M_ss (or >= 0.5*M_ss)
  const Mspan_kNm_m = support === 'continuous' ? 0.80 * Mss_kNm_m : Mss_kNm_m;
  const Msup_kNm_m  = support === 'continuous' ? 0.80 * Mss_kNm_m : 0;

  // =========================================================================
  // 4. FLEXURAL DESIGN: MIDSPAN BOTTOM, SUPPORT TOP & DISTRIBUTION STEEL
  // =========================================================================
  const d = hw - cover - diaMain / 2;
  const dTop = hw - cover - diaTop / 2;
  const sb = getStressBlockParams(fcu);
  const fyd = 0.87 * fy;
  const AsMin = 0.0013 * 1000 * hw; // Table 9.1: 0.13% b*hw

  const designFlex = (M_kNm_m, d_mm) => {
    const M_Nmm = M_kNm_m * 1e6;
    const K = M_Nmm / (1000 * d_mm * d_mm * fcu);
    const tooThin = K > sb.kPrime;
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
      tooThin
    };
  };

  const botFlex = designFlex(Mspan_kNm_m, d);
  const topFlex = Msup_kNm_m > 0.01
    ? designFlex(Msup_kNm_m, dTop)
    : { K: 0, kPrime: sb.kPrime, z: +(0.95 * dTop).toFixed(1), x: 0, AsReq: 0, tooThin: false };

  const AsDesignMain = Math.max(botFlex.AsReq, AsMin);
  // Top support steel: for continuous = max(AsReq_top, AsMin); for simple = max(0.5*AsReq_bot, AsMin) anti-crack nominal
  const AsDesignTop = support === 'continuous'
    ? Math.max(topFlex.AsReq, AsMin)
    : Math.max(Math.round(0.5 * botFlex.AsReq), Math.round(AsMin));

  const AsProvMain = areaPerMeter(diaMain, spacingMain, 1);
  const AsProvTop  = areaPerMeter(diaTop, spacingTop, 1);
  const AsProvDist = areaPerMeter(diaDist, spacingDist, 1);

  const urFlexMain = botFlex.tooThin ? Math.max(1.05, botFlex.K / sb.kPrime) : AsDesignMain / Math.max(1, AsProvMain);
  const urFlexTop  = topFlex.tooThin ? Math.max(1.05, topFlex.K / sb.kPrime) : AsDesignTop / Math.max(1, AsProvTop);
  const urDist     = AsMin / Math.max(1, AsProvDist);
  const urFlex     = Math.max(urFlexMain, urFlexTop, urDist);

  // =========================================================================
  // 5. WAIST SLAB SHEAR CHECK (Cl. 6.1.3 & Table 6.3 — No Shear Links)
  // =========================================================================
  const v = (Vmax_kN_m * 1000) / (1000 * d);
  const vMax = getMaxShearStress(fcu);
  const vcCalc = calcConcreteShearVc(AsProvMain, 1000, d, fcu, false);
  const vc = vcCalc.vc;
  const urShear = Math.max(v / vc, v / vMax);

  // =========================================================================
  // 6. DEFLECTION CHECK (Tables 7.3–7.4 + Cl. 6.6.2.1 +15% Flight Bonus)
  // =========================================================================
  const basicRatio = support === 'continuous' ? 26 : 20;
  const fs = (2 / 3) * fy * Math.min(1.0, botFlex.AsReq / Math.max(1, AsProvMain));
  const M_bd2 = (Mspan_kNm_m * 1e6) / (1000 * d * d);
  const Mft = Math.min(2.0, Math.max(0.55, 0.55 + (477 - fs) / (120 * (0.9 + M_bd2))));
  const stairBonus = flightPct >= 60 ? 1.15 : 1.00;
  const allowSpanDepth = basicRatio * Mft * stairBonus;
  const actualSpanDepth = (Leff_m * 1000) / d;
  const urDeflection = actualSpanDepth / allowSpanDepth;

  // =========================================================================
  // 7. ANCHORAGE LENGTH (Cl. 8.4 Table 8.3), SPACING & THROAT DETAILING
  // =========================================================================
  const fbu = 0.50 * Math.sqrt(fcu); // Type 2 deformed bar in tension
  const lbdMain_mm = Math.round((0.87 * fy * diaMain) / (4 * fbu));
  const lbdTop_mm  = Math.round((0.87 * fy * diaTop) / (4 * fbu));

  const maxMainSp = Math.min(3 * d, 300);
  const maxDistSp = Math.min(3 * d, 350);
  const spacingPass = spacingMain <= maxMainSp && spacingTop <= maxMainSp && spacingDist <= maxDistSp;
  const urSpacing = Math.max(spacingMain / maxMainSp, spacingTop / maxMainSp, spacingDist / maxDistSp);

  // =========================================================================
  // 8. FULL HKBD SUBMISSION-GRADE STEP-BY-STEP FORMULA SHEETS (UI & PDF)
  // =========================================================================
  const formulaSheets = {
    loading: [
      {
        label: 'Flight Slope Angle & Horizontal Geometry',
        formula: 'θ = arctan(R / G) ;  L_flight = n_T · G ;  L_eff = L_1 + L_flight + L_2',
        sub: `θ = arctan(${riser}/${going}) = ${fmt(slopeDeg, 1)}° (cosθ = ${fmt(cosTheta, 3)}); L_flight = ${nTreads}×${going} = ${fmt(Lflight_m, 2)} m; L_eff = ${Lland1_m} + ${fmt(Lflight_m, 2)} + ${Lland2_m} = ${fmt(Leff_m, 2)} m (${fmt(flightPct, 1)}% flight)`
      },
      {
        label: 'Flight Sloped Concrete Dead Load Projected on Horizontal Plan',
        formula: 'g_waist = γ_c·(hw / cosθ) ;  g_steps = γ_c·(R / 2) ;  Gk,flight = g_waist + g_steps + g_fin',
        sub: `g_waist = ${GAMMA_CONC}×(${fmt(hw / 1000, 3)}/${fmt(cosTheta, 3)}) = ${fmt(wWaist_kPa, 2)} kPa; g_steps = ${GAMMA_CONC}×${fmt(riser / 2000, 3)} = ${fmt(wSteps_kPa, 2)} kPa; Gk,flight = ${fmt(gkFlight_kPa, 2)} kPa`
      },
      {
        label: 'ULS Factored Loads on Flight & Landings (Table 2.1)',
        formula: 'n_flight = 1.4·Gk,flight + 1.6·Qk ;  n_land = 1.4·(γ_c·hw + g_fin) + 1.6·Qk',
        sub: `n_flight = 1.4×${fmt(gkFlight_kPa, 2)} + 1.6×${qk_kPa} = ${fmt(nFlight_kPa, 2)} kN/m²;  n_land = 1.4×${fmt(gkLand_kPa, 2)} + 1.6×${qk_kPa} = ${fmt(nLand_kPa, 2)} kN/m²`
      }
    ],
    analysis: [
      {
        label: '3-Segment Total Factored Loads (1 m Strip)',
        formula: 'W_1 = n_land·L_1 ;  W_f = n_flight·L_flight ;  W_2 = n_land·L_2',
        sub: `W_1 = ${fmt(W1, 1)} kN/m, W_f = ${fmt(Wf, 1)} kN/m, W_2 = ${fmt(W2, 1)} kN/m → W_tot = ${fmt(Wtot, 1)} kN/m`
      },
      {
        label: 'End Support Reactions R1 & R2 (Equilibrium about Support 1)',
        formula: 'R_2 = (W_1·x_1 + W_f·x_f + W_2·x_2) / L_eff ;  R_1 = W_tot − R_2',
        sub: `R_2 = (${fmt(W1, 1)}×${fmt(x1, 2)} + ${fmt(Wf, 1)}×${fmt(xf, 2)} + ${fmt(W2, 1)}×${fmt(x2, 2)}) / ${fmt(Leff_m, 2)} = ${fmt(R2, 1)} kN/m;  R_1 = ${fmt(R1, 1)} kN/m → V_max = ${fmt(Vmax_kN_m, 1)} kN/m`
      },
      {
        label: `Zero-Shear Coordinate x0 & Design Moments (${support === 'continuous' ? 'Continuous Cl. 6.6' : 'Simply Supported'})`,
        formula: support === 'continuous'
          ? 'M_ss = M(x_0) ;  M_span = 0.80·M_ss ;  M_sup = 0.80·M_ss'
          : 'M_ss = R_1·x_0 − W_1·(x_0 − x_1) − 0.5·n_flight·(x_0 − L_1)² ;  M_span = M_ss',
        sub: `x_0 = ${fmt(x0_m, 2)} m from left support → M_ss = ${fmt(Mss_kNm_m, 2)} kNm/m → M_span = ${fmt(Mspan_kNm_m, 2)} kNm/m${support === 'continuous' ? `, M_sup = ${fmt(Msup_kNm_m, 2)} kNm/m` : ''}`
      }
    ],
    flexure: [
      {
        label: 'Effective Depth & Midspan Flexural Factor K (Cl. 6.1.2.4)',
        formula: 'd = hw − c − Ø/2 ;  K = M_span / (b·d²·fcu) ≤ K\'',
        sub: `d = ${hw} − ${cover} − ${diaMain / 2} = ${fmt(d, 1)} mm;  K = (${fmt(Mspan_kNm_m, 2)}×10⁶) / (1000×${fmt(d, 1)}²×${fcu}) = ${botFlex.K} ≤ ${sb.kPrime}`
      },
      {
        label: 'Lever Arm z & Midspan Bottom Steel As,main',
        formula: 'z = d·[0.5 + √(0.25 − K/0.893)] ≤ 0.95d ;  As,req = M_span / (0.87·fy·z)',
        sub: `z = ${botFlex.z} mm (x = ${botFlex.x} mm) → As,req = ${botFlex.AsReq} mm²/m (min 0.13%·bh = ${Math.round(AsMin)}) vs Prov T${diaMain}-${spacingMain} (${Math.round(AsProvMain)} mm²/m)`
      },
      {
        label: support === 'continuous' ? 'Continuous Support Top Hogging Steel As,top' : 'Nominal Support Top Anti-Crack Steel As,top',
        formula: support === 'continuous'
          ? 'As,top = M_sup / (0.87·fy·z_top) ≥ As,min'
          : 'As,top,nom = max(0.5·As,req, As,min) (Cl. 6.6 partial restraint anti-crack)',
        sub: `Required = ${AsDesignTop} mm²/m vs Prov T${diaTop}-${spacingTop} (${Math.round(AsProvTop)} mm²/m, UR = ${fmt(urFlexTop, 3)})`
      },
      {
        label: 'Transverse Distribution Steel As,dist (Table 9.1)',
        formula: 'As,dist ≥ 0.13% · b · hw (fy = 500 MPa)',
        sub: `0.0013 × 1000 × ${hw} = ${Math.round(AsMin)} mm²/m vs Prov T${diaDist}-${spacingDist} (${Math.round(AsProvDist)} mm²/m, UR = ${fmt(urDist, 3)})`
      }
    ],
    shear: [
      {
        label: 'Waist Slab Design Shear Stress v (Cl. 6.1.3)',
        formula: 'v = V_max / (b·d) ≤ v_max = min(0.8·√fcu, 7.0)',
        sub: `v = (${fmt(Vmax_kN_m, 1)}×10³) / (1000×${fmt(d, 1)}) = ${fmt(v, 3)} N/mm² (≤ v_max = ${vMax} N/mm²)`
      },
      {
        label: 'Concrete Shear Resistance vc without Links (Table 6.3)',
        formula: 'vc = (0.79/1.25)·(100As/bd)^(1/3)·(400/d)^(1/4)·(min(fcu,40)/25)^(1/3)',
        sub: `0.632 × (${vcCalc.rhoPct})^(1/3) × ${vcCalc.depthFactor} × ${vcCalc.fcuFactor} = ${vc} N/mm² (v/vc = ${fmt(v / vc, 3)} ≤ 1.0)`
      }
    ],
    deflection: [
      {
        label: 'Service Steel Stress fs & Tension Modification Factor Mft (Table 7.4)',
        formula: 'fs = (2/3)·fy·(As,req / As,prov) ;  Mft = 0.55 + (477 − fs) / [120·(0.9 + M/bd²)] ≤ 2.0',
        sub: `fs = ${fmt(fs, 1)} N/mm², M/bd² = ${fmt(M_bd2, 2)} → Mft = ${fmt(Mft, 3)}`
      },
      {
        label: 'HK CoP Concrete 2013 Cl. 6.6.2.1 Staircase Enhancement & L/d Check',
        formula: '(L/d)_allow = Basic · Mft · k_stair  (k_stair = 1.15 if L_flight/L_eff ≥ 60%, else 1.00)',
        sub: `Flight = ${fmt(flightPct, 1)}% → k_stair = ${stairBonus}; (L/d)_allow = ${basicRatio}×${fmt(Mft, 3)}×${stairBonus} = ${fmt(allowSpanDepth, 1)} vs Actual ${fmt(Leff_m * 1000, 0)}/${fmt(d, 1)} = ${fmt(actualSpanDepth, 1)} (UR = ${fmt(urDeflection, 3)})`
      }
    ],
    detailing: [
      {
        label: 'Tension Anchorage Bond Stress & Length (Cl. 8.4, Table 8.3)',
        formula: 'f_bu = 0.50·√fcu ;  l_bd = (0.87·fy·Ø) / (4·f_bu)',
        sub: `f_bu = ${fmt(fbu, 2)} N/mm² → Main T${diaMain}: l_bd = ${lbdMain_mm} mm (${Math.round(lbdMain_mm / diaMain)}Ø); Top T${diaTop}: l_bd = ${lbdTop_mm} mm (${Math.round(lbdTop_mm / diaTop)}Ø)`
      },
      {
        label: 'Re-Entrant Throat Corner & HK Ergonomic Pitch Check',
        formula: 'Cross bottom bars at re-entrant landing-flight throat by ≥ l_bd ;  550 ≤ 2R + G ≤ 700 mm',
        sub: `2R + G = 2×${riser} + ${going} = ${twoRplusG} mm, Pitch θ = ${fmt(slopeDeg, 1)}°; Extend crossed throat bars ≥ ${lbdMain_mm} mm into compression face to prevent cover spalling.`
      }
    ]
  };

  const checks = [
    { key: 'Main Midspan Flexure (Cl. 6.1.2.4)', ur: urFlexMain },
    { key: support === 'continuous' ? 'Support Hogging Top Steel (Cl. 6.6)' : 'Support Nominal Top Steel (Cl. 6.6)', ur: urFlexTop },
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
      hw, riser, going, nTreads, nRisers, cover, support,
      Lland1_m, Lflight_m: +Lflight_m.toFixed(2), Lland2_m,
      Hflight_m: +Hflight_m.toFixed(2),
      Leff_m: +Leff_m.toFixed(2),
      flightPct: +flightPct.toFixed(1),
      slopeDeg: +slopeDeg.toFixed(1),
      cosTheta: +cosTheta.toFixed(3),
      twoRplusG,
      d: +d.toFixed(1),
      dTop: +dTop.toFixed(1)
    },
    loading: {
      wWaist_kPa: +wWaist_kPa.toFixed(2),
      wSteps_kPa: +wSteps_kPa.toFixed(2),
      gkFlight_kPa: +gkFlight_kPa.toFixed(2),
      gkLand_kPa: +gkLand_kPa.toFixed(2),
      nFlight_kPa: +nFlight_kPa.toFixed(2),
      nLand_kPa: +nLand_kPa.toFixed(2),
      R1_kN_m: +R1.toFixed(1),
      R2_kN_m: +R2.toFixed(1),
      x0_m: +x0_m.toFixed(2),
      Mss_kNm_m: +Mss_kNm_m.toFixed(2),
      Mdes_kNm_m: +Mspan_kNm_m.toFixed(2),
      Msup_kNm_m: +Msup_kNm_m.toFixed(2),
      Vmax_kN_m: +Vmax_kN_m.toFixed(1)
    },
    flexure: {
      ...botFlex,
      topFlex,
      AsMin: Math.round(AsMin),
      AsDesignMain: Math.round(AsDesignMain),
      AsDesignTop: Math.round(AsDesignTop),
      AsProvMain: Math.round(AsProvMain),
      AsProvTop: Math.round(AsProvTop),
      AsProvDist: Math.round(AsProvDist),
      urMain: +urFlexMain.toFixed(3),
      urTop: +urFlexTop.toFixed(3),
      urDist: +urDist.toFixed(3),
      suggestedMain: suggestSpacingBars(AsDesignMain, maxMainSp, 1),
      suggestedTop: suggestSpacingBars(AsDesignTop, maxMainSp, 1),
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
      M_bd2: +M_bd2.toFixed(2),
      Mft: +Mft.toFixed(3),
      stairBonus,
      allowSpanDepth: +allowSpanDepth.toFixed(1),
      actualSpanDepth: +actualSpanDepth.toFixed(1),
      ur: +urDeflection.toFixed(3),
      pass: urDeflection <= 1.0
    },
    detailing: {
      fbu: +fbu.toFixed(2),
      lbdMain_mm, lbdTop_mm,
      spacingMain, spacingTop, spacingDist,
      maxMainSp: Math.round(maxMainSp),
      maxDistSp: Math.round(maxDistSp),
      pass: spacingPass
    },
    formulaSheets,
    summary: {
      pass: governing.ur <= 1.0,
      maxUR: +governing.ur.toFixed(3),
      governingCheck: governing.key
    }
  };
}
