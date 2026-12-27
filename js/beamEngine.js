// HK CoP for Structural Use of Concrete 2013 — RC Beam Design Engine
// Covers Rectangular & Flanged (T/L) Beams: Flexure (Cl. 6.1.2.4), Shear (Cl. 6.1.2.5 / Tbl 6.3),
// Torsion (Cl. 6.3 / Tbl 6.17–6.18), Deflection (Tbl 7.3–7.5), Crack Control & Detailing (Section 9)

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
    T_kNm = 0,             // design torsion moment (kNm, Cl. 6.3)
    // Provided reinforcement
    nBot = 4,
    diaBot = 25,
    nTop = 2,
    diaTop = 16,
    linkLegs = 2,
    linkDia = 10,
    linkSpacing = 175
  } = inputs;

  const isHogging = M_kNm < 0;
  const effTensN = isHogging ? nTop : nBot;
  const effTensDia = isHogging ? diaTop : diaBot;
  const effCompN = isHogging ? nBot : nTop;
  const effCompDia = isHogging ? diaBot : diaTop;
  const bEff = (!isHogging && beamType === 'flanged') ? Math.max(bw, bf) : bw;
  const d = h - cover - linkDia - effTensDia / 2;
  const dPrime = cover + linkDia + effCompDia / 2;
  const fyd = 0.87 * fy;
  const fyvd = 0.87 * fyv;
  const sb = getStressBlockParams(fcu);

  const AsProv = barsArea(effTensN, effTensDia);
  const AsPrimeProv = barsArea(effCompN, effCompDia);
  const M_Nmm = Math.abs(M_kNm) * 1e6;
  const V_N = Math.abs(V_kN) * 1e3;
  const T_Nmm = Math.abs(T_kNm) * 1e6;

  // =========================================================================
  // 1. FLEXURAL DESIGN (Clause 6.1.2.4 — Singly / Doubly / Flanged T-Beam)
  // =========================================================================
  let K = M_Nmm / (bEff * d * d * fcu);
  let z = 0, x = 0, sDepth = 0;
  let AsReq = 0, AsPrimeReq = 0;
  let mode = 'Singly Reinforced';
  let flangeGovernsWeb = false;

  // For flanged beam, check if stress block lies inside flange (M <= Mf)
  const Mf_Nmm = (!isHogging && beamType === 'flanged') ? sb.fcd * bEff * hf * (d - hf / 2) : Infinity;

  if (!isHogging && beamType === 'flanged' && M_Nmm > Mf_Nmm) {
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

  // Table 6.2 Note 2: for fcu > 40 MPa, vr = 0.4 * (fcu/40)^(2/3)
  const vr = fcu > 40 ? 0.4 * Math.pow(fcu / 40, 2 / 3) : 0.4;
  const AsvSvMin = (vr * bw) / fyvd;
  let AsvSvReq = AsvSvMin;
  let shearRegime = `Minimum links (v ≤ vc + vr = ${(vc + vr).toFixed(2)} MPa)`;
  if (v > vMax) {
    shearRegime = 'FAIL: Concrete diagonal crushing (v > vmax)';
    AsvSvReq = (bw * (v - vc)) / fyvd;
  } else if (v > vc + vr) {
    shearRegime = `Design shear links required (v > vc + vr = ${(vc + vr).toFixed(2)} MPa)`;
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
  // 2B. TORSION DESIGN (Clause 6.3, Tables 6.17 & 6.18)
  // =========================================================================
  const torsionActive = T_Nmm > 1;
  const hMin = Math.min(bw, h);
  const hMax = Math.max(bw, h);
  const x1Raw = Math.max(20, bw - 2 * cover - linkDia);
  const y1Raw = Math.max(20, h - 2 * cover - linkDia);
  const x1 = Math.min(x1Raw, y1Raw);
  const y1 = Math.max(x1Raw, y1Raw);

  // Eq. 6.53: vt = 2*T / (h_min^2 * (h_max - h_min/3))
  const vt = (2 * T_Nmm) / (hMin * hMin * (hMax - hMin / 3));
  // Table 6.17: vt,min = min(0.067*sqrt(fcu), 0.40) ; vtu = min(0.8*sqrt(fcu), 7.0)
  const vtMin = +Math.min(0.067 * Math.sqrt(fcu), 0.40).toFixed(3);
  const vtu = vMax;
  const vComb = v + vt;
  const smallSectionLim = y1 < 550 ? +(vtu * (y1 / 550)).toFixed(2) : vtu;
  const needsTorsionReinf = torsionActive && vt > vtMin;

  // Eq. 6.55: Closed link area (2 legs) Asv/sv >= T / (0.8 * x1 * y1 * 0.87 * fyv)
  const AsvSvTorsReq = needsTorsionReinf ? T_Nmm / (0.8 * x1 * y1 * fyvd) : 0;
  // Combined shear + torsion links required
  const AsvSvCombReq = AsvSvReq + AsvSvTorsReq;
  const AsvSvOuter2Prov = (2 * barArea(linkDia)) / Math.max(1, linkSpacing);
  // Cl. 6.3.6 max spacing for torsion links: min(x1, y1/2, 200 mm)
  const maxTorsLinkSpacing = Math.min(x1, y1 / 2, 200);

  // Eq. 6.56: Additional longitudinal torsion steel As_tors = (Asv/sv)_tors * (fyv/fy) * (x1 + y1)
  const AsTorsReq = needsTorsionReinf ? AsvSvTorsReq * (fyv / fy) * (x1 + y1) : 0;
  const AsLongTotalReq = AsDesignReq + AsPrimeReq + AsTorsReq;
  const AsLongTotalProv = AsProv + AsPrimeProv;

  let urTorsCrush = 0, urTorsSmall = 0, urTorsLinks = 0, urTorsOuter = 0, urTorsSp = 0, urTorsLong = 0;
  let torsionRegime = 'No torsion applied (T = 0)';
  if (torsionActive) {
    urTorsCrush = vComb / vtu;
    urTorsSmall = y1 < 550 ? vt / Math.max(0.01, smallSectionLim) : 0;
    if (vComb > vtu) {
      torsionRegime = 'FAIL: Combined shear + torsion exceeds vtu (Cl. 6.3.4)';
    } else if (y1 < 550 && vt > smallSectionLim) {
      torsionRegime = `FAIL: Small section (y1=${Math.round(y1)} < 550 mm) vt > vtu·y1/550`;
    } else if (!needsTorsionReinf) {
      torsionRegime = 'Nominal links sufficient (vt ≤ vt,min — Table 6.18)';
    } else {
      torsionRegime = 'Closed torsion links & longitudinal torsion bars required (vt > vt,min)';
      urTorsLinks = AsvSvProv > 0 ? AsvSvCombReq / AsvSvProv : 9.99;
      urTorsOuter = AsvSvOuter2Prov > 0 ? AsvSvTorsReq / AsvSvOuter2Prov : 9.99;
      urTorsSp = linkSpacing / Math.max(1, maxTorsLinkSpacing);
      urTorsLong = AsLongTotalProv > 0 ? AsLongTotalReq / AsLongTotalProv : 9.99;
    }
  }
  const urTorsion = torsionActive
    ? Math.max(urTorsCrush, urTorsSmall, urTorsLinks, urTorsOuter, urTorsSp > 1.0 ? urTorsSp : 0, urTorsLong)
    : 0;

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
  const fbu = 0.50 * Math.sqrt(fcu);
  const lbdBot_mm = Math.round((0.87 * fy * diaBot) / (4 * fbu));

  // Full step-by-step formulas & numeric substitutions for Screen & PDF output
  const formulaSheets = {
    flexure: [
      {
        label: isHogging ? 'Effective Depths — Hogging (Top Tension, Cl. 6.1.2.4)' : 'Effective Depths & Concrete Stress Block (Cl. 6.1.2.4, Fig. 6.1)',
        formula: isHogging
          ? 'd = h − c − Ø_link − Ø_top/2 (Top Tension) ;  d\' = c + Ø_link + Ø_bot/2 ;  f_cd = 0.67·fcu/1.5'
          : 'd = h − c − Ø_link − Ø_bot/2 ;  d\' = c + Ø_link + Ø_top/2 ;  f_cd = 0.67·fcu/1.5',
        sub: `d = ${h} − ${cover} − ${linkDia} − ${effTensDia / 2} = ${d.toFixed(1)} mm; d' = ${dPrime.toFixed(1)} mm; f_cd = ${sb.fcd.toFixed(2)} MPa (λ_s = ${sb.lambdaS}, K' = ${sb.kPrime})${isHogging ? ' [Hogging: Top bars in tension]' : ''}`
      },
      {
        label: beamType === 'flanged' ? 'Flanged Beam Moment Factor K vs K\'' : 'Rectangular Moment Factor K vs K\'',
        formula: beamType === 'flanged' && flangeGovernsWeb
          ? 'M_f = f_cd·b_f·h_f·(d − h_f/2) ;  K_web = (M − M_overhang) / (b_w·d²·fcu)'
          : 'K = M / (b·d²·fcu)  (Singly if K ≤ K\', Doubly if K > K\')',
        sub: `M = ${M_kNm} kNm → K = ${K.toFixed(4)} vs K' = ${sb.kPrime} (${mode})`
      },
      {
        label: 'Lever Arm z, Neutral Axis x & Tension/Compression Steel',
        formula: AsPrimeReq > 0
          ? 'x = (x/d)_max·d ;  As\' = (M − K\'·fcu·b·d²)/(f_sc·(d − d\')) ;  As = K\'·fcu·b·d²/(0.87·fy·z) + As\'·f_sc/(0.87·fy)'
          : 'z = d·[0.5 + √(0.25 − K/0.893)] ≤ 0.95d ;  As = M / (0.87·fy·z) ≥ As,min',
        sub: `z = ${z.toFixed(1)} mm (${(z / d).toFixed(3)}d), x = ${x.toFixed(1)} mm → As,req = ${Math.round(AsReq)} (min ${Math.round(AsMin)}) vs Prov ${effTensN}T${effTensDia} (${Math.round(AsProv)} mm²); As',req = ${Math.round(AsPrimeReq)} vs Prov ${effCompN}T${effCompDia} (${Math.round(AsPrimeProv)} mm²)`
      }
    ],
    shear: [
      {
        label: 'Design Shear Stress v & Diagonal Crushing Limit vmax (Cl. 6.1.2.5)',
        formula: 'v = V / (b_w·d) ≤ v_max = min(0.8·√fcu, 7.0)',
        sub: `v = (${V_kN}×10³) / (${bw}×${d.toFixed(1)}) = ${v.toFixed(2)} N/mm² ≤ v_max = ${vMax} N/mm²`
      },
      {
        label: 'Concrete Shear Stress vc (Table 6.3)',
        formula: 'vc = (0.79/1.25)·(100As/(bw·d))^(1/3)·(400/d)^(1/4)·(min(fcu,40)/25)^(1/3)',
        sub: `0.632 × (${vcCalc.rhoPct})^(1/3) × ${vcCalc.depthFactor} × ${vcCalc.fcuFactor} = ${vc} N/mm²`
      },
      {
        label: 'Shear Links Asv/sv Required vs Provided (Cl. 6.1.2.5, Table 6.2 Note 2)',
        formula: fcu > 40
          ? 'vr = 0.4·(fcu/40)^(2/3) ;  Asv/sv ≥ max[ b_w·(v − vc)/(0.87·fyv) , vr·b_w/(0.87·fyv) ] ;  sv ≤ 0.75·d'
          : 'vr = 0.40 MPa ;  Asv/sv ≥ max[ b_w·(v − vc)/(0.87·fyv) , 0.4·b_w/(0.87·fyv) ] ;  sv ≤ 0.75·d',
        sub: `vr = ${vr.toFixed(3)} MPa → Min = ${AsvSvMin.toFixed(3)}, Req = ${AsvSvReq.toFixed(3)} mm²/mm vs Prov ${linkLegs}L-T${linkDia}@${linkSpacing} (${AsvSvProv.toFixed(3)} mm²/mm); s_v = ${linkSpacing} ≤ ${Math.round(maxLinkSpacing)} mm`
      }
    ],
    torsion: [
      {
        label: 'Torsional Shear Stress vt & Combined Crushing Check (Cl. 6.3.3–6.3.4, Table 6.17)',
        formula: 'v_t = 2·T / [h_min²·(h_max − h_min/3)] ;  v + v_t ≤ v_tu = min(0.8·√fcu, 7.0)',
        sub: torsionActive
          ? `h_min = ${hMin}, h_max = ${hMax} mm → v_t = ${vt.toFixed(3)} MPa (v_t,min = ${vtMin} MPa); v + v_t = ${vComb.toFixed(2)} ≤ v_tu = ${vtu} MPa${y1 < 550 ? `; Small section lim = ${smallSectionLim} MPa` : ''}`
          : `T = 0 kNm → v_t = 0.000 MPa (Threshold v_t,min = ${vtMin} MPa, Ceiling v_tu = ${vtu} MPa)`
      },
      {
        label: 'Closed Torsion Links (Asv/sv)_tors & Combined Links (Cl. 6.3.5, Eq. 6.55)',
        formula: '(Asv/sv)_tors = T / (0.8·x1·y1·0.87·fyv) ;  (Asv/sv)_comb = (Asv/sv)_shear + (Asv/sv)_tors ;  sv ≤ min(x1, y1/2, 200)',
        sub: needsTorsionReinf
          ? `Cage x1×y1 = ${Math.round(x1)}×${Math.round(y1)} mm → Tors links = ${AsvSvTorsReq.toFixed(3)}, Comb req = ${AsvSvCombReq.toFixed(3)} vs Prov ${AsvSvProv.toFixed(3)} mm²/mm (outer 2L = ${AsvSvOuter2Prov.toFixed(3)}); sv = ${linkSpacing} ≤ ${Math.round(maxTorsLinkSpacing)} mm`
          : `v_t ≤ v_t,min (${vtMin} MPa) → No dedicated torsion links required (Table 6.18)`
      },
      {
        label: 'Additional Longitudinal Torsion Steel As,tors (Cl. 6.3.5, Eq. 6.56)',
        formula: 'As,tors = (Asv/sv)_tors · (fyv / fy) · (x1 + y1) ;  As,tot,prov ≥ As,req + As\',req + As,tors',
        sub: needsTorsionReinf
          ? `As,tors = ${Math.round(AsTorsReq)} mm² → Total long. req = ${Math.round(AsLongTotalReq)} mm² vs Prov (Bot+Top) = ${Math.round(AsLongTotalProv)} mm² (distribute evenly around link cage, max 300 mm c/c)`
          : `As,tors = 0 mm² (No additional longitudinal torsion steel required)`
      }
    ],
    deflection: [
      {
        label: 'Service Steel Stress fs & Tension Factor Mft (Table 7.4)',
        formula: 'fs = (2/3)·fy·(As,req/As,prov) ;  Mft = 0.55 + (477 − fs)/[120·(0.9 + M/(b·d²))] ≤ 2.0',
        sub: `fs = ${fs.toFixed(1)} MPa, M/(b·d²) = ${M_bd2.toFixed(2)} → Mft = ${Mft.toFixed(3)}`
      },
      {
        label: 'Compression Factor Mfc (Table 7.5) & Permissible Span/Depth (Table 7.3)',
        formula: 'Mfc = 1 + ρ\'/(3 + ρ\') ≤ 1.5 ;  (L/d)_allow = Basic · Mft · Mfc',
        sub: `ρ' = ${compPct.toFixed(2)}% → Mfc = ${Mfc.toFixed(3)}; Allow = ${basicRatio}×${Mft.toFixed(3)}×${Mfc.toFixed(3)} = ${allowSpanDepth.toFixed(1)} vs Actual ${(span_m * 1000).toFixed(0)}/${d.toFixed(1)} = ${actualSpanDepth.toFixed(1)} (UR = ${urDeflection.toFixed(3)})`
      }
    ],
    detailing: [
      {
        label: 'Single-Layer Clear Bar Spacing & Crack Control (Cl. 7.2 & Cl. 9.2)',
        formula: 's_clear = (b_w − 2c − 2Ø_link − n·Ø_bot) / (n − 1) ;  s_min ≤ s_clear ≤ min(300, 47000/fs)',
        sub: `s_clear = ${clearSpacing.toFixed(1)} mm (min ≥ ${minClearSpacing} mm, max crack ≤ ${maxCrackSpacing} mm)`
      },
      {
        label: 'Tension Anchorage Length lbd (Cl. 8.4, Table 8.3)',
        formula: 'f_bu = 0.50·√fcu ;  l_bd = (0.87·fy·Ø_bot) / (4·f_bu)',
        sub: `f_bu = ${fbu.toFixed(2)} MPa → l_bd (T${diaBot}) = ${lbdBot_mm} mm (${Math.round(lbdBot_mm / diaBot)}Ø)`
      }
    ]
  };

  // =========================================================================
  // OVERALL SUMMARY
  // =========================================================================
  const urDetailing = (spacingCongested || spacingTooWide) ? Math.max(1.01, urCrack) : Math.min(0.95, urCrack);
  const checks = [
    { key: 'Flexure (Cl. 6.1.2.4)', ur: urFlexure },
    { key: 'Shear (Cl. 6.1.2.5)', ur: urShear },
    { key: 'Deflection (Tbl. 7.3–7.5)', ur: urDeflection },
    { key: 'Bar Spacing / Cracking (Cl. 7.2)', ur: urDetailing }
  ];
  if (torsionActive) {
    checks.push({ key: 'Torsion & Shear-Torsion (Cl. 6.3)', ur: urTorsion });
  }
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
      mode: isHogging ? `Hogging (Top Tension) — ${mode}` : mode,
      isHogging,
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
      vr: +vr.toFixed(3),
      regime: shearRegime,
      AsvSvMin: +AsvSvMin.toFixed(3),
      AsvSvReq: +AsvSvReq.toFixed(3),
      AsvSvProv: +AsvSvProv.toFixed(3),
      maxLinkSpacing: Math.round(maxLinkSpacing),
      linkSpacing,
      ur: +urShear.toFixed(3),
      pass: urShear <= 1.0
    },
    torsion: {
      active: torsionActive,
      T_kNm: Math.abs(T_kNm),
      hMin, hMax,
      x1: +x1.toFixed(1),
      y1: +y1.toFixed(1),
      vt: +vt.toFixed(3),
      vtMin,
      vtu,
      vComb: +vComb.toFixed(2),
      smallSectionLim,
      needsReinf: needsTorsionReinf,
      AsvSvTorsReq: +AsvSvTorsReq.toFixed(3),
      AsvSvCombReq: +AsvSvCombReq.toFixed(3),
      AsvSvOuter2Prov: +AsvSvOuter2Prov.toFixed(3),
      maxTorsLinkSpacing: Math.round(maxTorsLinkSpacing),
      AsTorsReq: Math.round(AsTorsReq),
      AsLongTotalReq: Math.round(AsLongTotalReq),
      AsLongTotalProv: Math.round(AsLongTotalProv),
      regime: torsionRegime,
      ur: +urTorsion.toFixed(3),
      pass: urTorsion <= 1.0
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
      lbdBot_mm,
      ur: +urDetailing.toFixed(3),
      pass: !spacingCongested && !spacingTooWide
    },
    formulaSheets,
    summary: {
      pass: governing.ur <= 1.0,
      maxUR: +governing.ur.toFixed(3),
      governingCheck: governing.key
    }
  };
}
