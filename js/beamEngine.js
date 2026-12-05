// HK CoP for Structural Use of Concrete 2013 — RC Beam Design Engine
// Covers Rectangular & Flanged (T/L) Beams: Flexure (Cl. 6.1.2.4), Shear (Cl. 6.1.2.5 / Tbl 6.3),
// Deflection (Tbl 7.3–7.5), Crack Control & Detailing (Section 9)

import {
  barsArea,
  barArea,
  getStressBlockParams,
  calcConcreteShearVc,
  getMaxShearStress,
  suggestBeamBars
} from './rebar.js';

export function checkBeamCoP2013(inputs) {
  const {
    beamType = 'rect',     // 'rect' | 'flanged'
    fcu = 40,
    fy = 500,
    fyv = 500,
    cover = 35,
    bw = 350,              // web width (mm)
    bf = 1200,             // flange width (mm, used if flanged)
    hf = 150,              // flange thickness (mm, used if flanged)
    h = 650,               // overall depth (mm)
    span_m = 7.0,          // effective span (m)
    support = 'continuous',// 'simple' | 'continuous' | 'cantilever'
    M_kNm = 320,           // design bending moment (kNm)
    V_kN = 240,            // design shear force (kN)
    // Provided reinforcement
    nBot = 4,
    diaBot = 25,
    nTop = 2,
    diaTop = 16,
    linkLegs = 2,
    linkDia = 10,
    linkSpacing = 175
  } = inputs;

  const bEff = beamType === 'flanged' ? Math.max(bw, bf) : bw;
  const d = h - cover - linkDia - diaBot / 2;
  const dPrime = cover + linkDia + diaTop / 2;
  const fyd = 0.87 * fy;
  const fyvd = 0.87 * fyv;
  const sb = getStressBlockParams(fcu);

  const AsProv = barsArea(nBot, diaBot);
  const AsPrimeProv = barsArea(nTop, diaTop);
  const M_Nmm = Math.abs(M_kNm) * 1e6;
  const V_N = Math.abs(V_kN) * 1e3;

  // =========================================================================
  // 1. FLEXURAL DESIGN (Clause 6.1.2.4 — Singly / Doubly / Flanged T-Beam)
  // =========================================================================
  let K = M_Nmm / (bEff * d * d * fcu);
  let z = 0, x = 0, sDepth = 0;
  let AsReq = 0, AsPrimeReq = 0;
  let mode = 'Singly Reinforced';
  let flangeGovernsWeb = false;

  // For flanged beam, check if stress block lies inside flange (M <= Mf)
  const Mf_Nmm = beamType === 'flanged' ? sb.fcd * bEff * hf * (d - hf / 2) : Infinity;

  if (beamType === 'flanged' && M_Nmm > Mf_Nmm) {
    // Neutral axis below flange: concrete compression in flange overhangs + web
    flangeGovernsWeb = true;
    const M_overhang = sb.fcd * (bEff - bw) * hf * (d - hf / 2);
    const M_web = M_Nmm - M_overhang;
    const K_web = M_web / (bw * d * d * fcu);
    K = K_web;
    if (K_web <= sb.kPrime) {
      mode = 'Flanged (NA in Web — Singly Reinforced)';
      // Exact lever arm for web part using stress block fcd = 0.4467 fcu
      const term = Math.max(0.001, 0.25 - K_web / (2 * (sb.fcd / fcu)));
      const z_web = Math.min(0.95 * d, d * (0.5 + Math.sqrt(term)));
      sDepth = 2 * (d - z_web);
      x = sDepth / sb.lambdaS;
      z = z_web;
      const As_overhang = M_overhang / (fyd * (d - hf / 2));
      const As_web = M_web / (fyd * z_web);
      AsReq = As_overhang + As_web;
      AsPrimeReq = 0;
    } else {
      mode = 'Flanged (NA in Web — Doubly Reinforced)';
      x = sb.xOverDMax * d;
      sDepth = sb.lambdaS * x;
      const zLim = d - sDepth / 2;
      z = zLim;
      const M_webMax = sb.kPrime * fcu * bw * d * d;
      // Compression steel stress check (check yield: eps_sc = ecu*(x - d')/x)
      const epsSc = sb.ecu * (x - dPrime) / Math.max(1, x);
      const fsc = Math.min(fyd, epsSc * 200000);
      AsPrimeReq = Math.max(0, (M_web - M_webMax) / Math.max(1, fsc * (d - dPrime)));
      AsReq = M_overhang / (fyd * (d - hf / 2)) + M_webMax / (fyd * zLim) + (AsPrimeReq * fsc) / fyd;
    }
  } else {
    // Rectangular beam or flanged beam with stress block inside flange
    if (K <= sb.kPrime) {
      mode = beamType === 'flanged' ? 'Flanged (NA in Flange — Singly Reinforced)' : 'Singly Reinforced';
      // HK CoP 2013: z = d * (0.5 + sqrt(0.25 - K / 0.9)) <= 0.95d (generalized with 2*fcd/fcu = 0.8933 ~ 0.9)
      const denom = 2 * (sb.fcd / fcu); // ~0.8933
      const inner = Math.max(0, 0.25 - K / denom);
      z = Math.min(0.95 * d, d * (0.5 + Math.sqrt(inner)));
      sDepth = 2 * (d - z);
      x = sDepth / sb.lambdaS;
      AsReq = M_Nmm / (fyd * z);
      AsPrimeReq = 0;
    } else {
      mode = 'Doubly Reinforced (K > K\')';
      x = sb.xOverDMax * d;
      sDepth = sb.lambdaS * x;
      z = d - sDepth / 2;
      const M_concMax = sb.kPrime * fcu * bEff * d * d;
      const epsSc = sb.ecu * (x - dPrime) / Math.max(1, x);
      const fsc = Math.min(fyd, Math.max(0, epsSc * 200000));
      AsPrimeReq = Math.max(0, (M_Nmm - M_concMax) / Math.max(1, fsc * (d - dPrime)));
      AsReq = M_concMax / (fyd * z) + (AsPrimeReq * fsc) / fyd;
    }
  }

  // Min / Max tension steel (Table 9.1: 0.13% bh for rect, 0.18% bw*h for flanged web in tension)
  const minPct = beamType === 'flanged' ? 0.18 : 0.13;
  const AsMin = (minPct / 100) * bw * h;
  const AsMax = 0.04 * bw * h;
  const AsDesignReq = Math.max(AsReq, AsMin);

  // Moment capacity of provided bars (simplified check)
  const urTension = AsProv > 0 ? AsDesignReq / AsProv : 9.99;
  const urComp = AsPrimeReq > 0 ? (AsPrimeProv > 0 ? AsPrimeReq / AsPrimeProv : 9.99) : 0;
  const urMaxSteel = AsProv / AsMax;
  const urFlexure = Math.max(urTension, urComp, urMaxSteel > 1.0 ? urMaxSteel : 0);

  // =========================================================================
  // 2. SHEAR DESIGN (Clause 6.1.2.5 & Table 6.3)
  // =========================================================================
  const v = V_N / (bw * d);
  const vMax = getMaxShearStress(fcu);
  const vcCalc = calcConcreteShearVc(AsProv, bw, d, fcu, true);
  const vc = vcCalc.vc;

  const AsvSvMin = (0.4 * bw) / fyvd;
  let AsvSvReq = AsvSvMin;
  let shearRegime = 'Minimum links (v ≤ vc + 0.4)';
  if (v > vMax) {
    shearRegime = 'FAIL: Concrete diagonal crushing (v > vmax)';
    AsvSvReq = (bw * (v - vc)) / fyvd;
  } else if (v > vc + 0.4) {
    shearRegime = 'Design shear links required (v > vc + 0.4)';
    AsvSvReq = Math.max(AsvSvMin, (bw * (v - vc)) / fyvd);
  } else if (v < 0.5 * vc) {
    shearRegime = 'Nominal / minimum links (v < 0.5·vc)';
    AsvSvReq = AsvSvMin;
  }

  const AsvSvProv = (linkLegs * barArea(linkDia)) / Math.max(1, linkSpacing);
  const maxLinkSpacing = Math.min(0.75 * d, 300);
  const urShearCrush = v / vMax;
  const urShearLinks = AsvSvProv > 0 ? AsvSvReq / AsvSvProv : 9.99;
  const urLinkSpacing = linkSpacing / maxLinkSpacing;
  const urShear = Math.max(urShearCrush, urShearLinks, urLinkSpacing > 1.0 ? urLinkSpacing : 0);

  // =========================================================================
  // 3. DEFLECTION CHECK (Section 7.3 — Tables 7.3, 7.4, 7.5)
  // =========================================================================
  const baseRect = support === 'cantilever' ? 7 : support === 'simple' ? 20 : 26;
  let basicRatio = baseRect;
  if (beamType === 'flanged') {
    const ratioBwBf = bw / bEff;
    const flangeFactor = ratioBwBf <= 0.3 ? 0.8 : 0.8 + 0.2 * ((ratioBwBf - 0.3) / 0.7);
    basicRatio = +(baseRect * flangeFactor).toFixed(2);
  }

  // Table 7.4 tension modification factor
  const fs = (2 / 3) * fy * Math.min(1.0, AsReq / Math.max(1, AsProv));
  const M_bd2 = M_Nmm / (bEff * d * d);
  const Mft = Math.min(2.0, Math.max(0.55, 0.55 + (477 - fs) / (120 * (0.9 + M_bd2))));

  // Table 7.5 compression modification factor
  const compPct = (100 * AsPrimeProv) / (bEff * d);
  const Mfc = Math.min(1.5, 1 + compPct / (3 + compPct));

  const allowSpanDepth = basicRatio * Mft * Mfc;
  const actualSpanDepth = (span_m * 1000) / d;
  const urDeflection = actualSpanDepth / allowSpanDepth;

  // =========================================================================
  // 4. CRACK CONTROL & BAR SPACING (Section 7.2 / Table 9.2)
  // =========================================================================
  const innerWidth = bw - 2 * cover - 2 * linkDia;
  const clearSpacing = nBot > 1 ? (innerWidth - nBot * diaBot) / (nBot - 1) : innerWidth - diaBot;
  const minClearSpacing = Math.max(diaBot, 25); // agg + 5mm ~ 25mm
  // Max clear spacing for crack control (Table 7.2 / Cl. 9.2.1.4 for fy=500 -> ~150-160mm at full stress, up to 300mm)
  const maxCrackSpacing = Math.min(300, Math.max(150, Math.round(47000 / Math.max(160, fs))));
  const spacingCongested = clearSpacing < minClearSpacing;
  const spacingTooWide = clearSpacing > maxCrackSpacing;
  const urCrack = spacingTooWide ? clearSpacing / maxCrackSpacing : (spacingCongested ? minClearSpacing / Math.max(1, clearSpacing) : clearSpacing / maxCrackSpacing);

  // =========================================================================
  // OVERALL SUMMARY
  // =========================================================================
  const checks = [
    { key: 'Flexure (Cl. 6.1.2.4)', ur: urFlexure },
    { key: 'Shear (Cl. 6.1.2.5)', ur: urShear },
    { key: 'Deflection (Tbl. 7.3–7.5)', ur: urDeflection },
    { key: 'Bar Spacing / Cracking (Cl. 7.2)', ur: (spacingCongested || spacingTooWide) ? Math.max(1.01, urCrack) : Math.min(0.95, urCrack) }
  ];
  let governing = checks[0];
  for (const c of checks) if (c.ur > governing.ur) governing = c;

  return {
    element: 'beam',
    geometry: {
      beamType, bw, bf: bEff, hf, h, cover,
      d: +d.toFixed(1),
      dPrime: +dPrime.toFixed(1),
      span_m
    },
    material: { fcu, fy, fyv, fcd: +sb.fcd.toFixed(2), lambdaS: sb.lambdaS, kPrime: sb.kPrime },
    flexure: {
      mode,
      flangeGovernsWeb,
      K: +K.toFixed(4),
      kPrime: sb.kPrime,
      x: +x.toFixed(1),
      xOverD: +(x / d).toFixed(3),
      sDepth: +sDepth.toFixed(1),
      z: +z.toFixed(1),
      zOverD: +(z / d).toFixed(3),
      AsReq: Math.round(AsReq),
      AsMin: Math.round(AsMin),
      AsMax: Math.round(AsMax),
      AsDesignReq: Math.round(AsDesignReq),
      AsProv: Math.round(AsProv),
      AsPrimeReq: Math.round(AsPrimeReq),
      AsPrimeProv: Math.round(AsPrimeProv),
      rhoBotPct: +((100 * AsProv) / (bw * h)).toFixed(2),
      suggestedBot: suggestBeamBars(AsDesignReq, bw, cover, linkDia),
      suggestedTop: suggestBeamBars(AsPrimeReq, bw, cover, linkDia),
      ur: +urFlexure.toFixed(3),
      pass: urFlexure <= 1.0
    },
    shear: {
      v: +v.toFixed(2),
      vMax,
      vc,
      regime: shearRegime,
      AsvSvReq: +AsvSvReq.toFixed(3),
      AsvSvProv: +AsvSvProv.toFixed(3),
      maxLinkSpacing: Math.round(maxLinkSpacing),
      linkSpacing,
      ur: +urShear.toFixed(3),
      pass: urShear <= 1.0
    },
    deflection: {
      basicRatio,
      fs: +fs.toFixed(1),
      M_bd2: +M_bd2.toFixed(2),
      Mft: +Mft.toFixed(3),
      Mfc: +Mfc.toFixed(3),
      allowSpanDepth: +allowSpanDepth.toFixed(1),
      actualSpanDepth: +actualSpanDepth.toFixed(1),
      ur: +urDeflection.toFixed(3),
      pass: urDeflection <= 1.0
    },
    detailing: {
      clearSpacing: +clearSpacing.toFixed(1),
      minClearSpacing,
      maxCrackSpacing,
      spacingCongested,
      spacingTooWide,
      pass: !spacingCongested && !spacingTooWide
    },
    summary: {
      pass: governing.ur <= 1.0,
      maxUR: +governing.ur.toFixed(3),
      governingCheck: governing.key
    }
  };
}
