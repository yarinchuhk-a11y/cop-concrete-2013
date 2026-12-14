# AGENTS.md — HK CoP Concrete 2013 Structural Designer

This file provides project architecture, Hong Kong engineering invariants, and workflow instructions for Antigravity (and other coding agents) working on this repository from any computer.

## 1. Project Overview
- **Goal**: Zero-build, offline-capable static web application for reinforced concrete member design following the **Hong Kong Buildings Department Code of Practice for Structural Use of Concrete 2013 (HKBD CoP Concrete 2013)**.
- **Live Site (GitHub Pages)**: https://yarinchuhk-a11y.github.io/cop-concrete-2013/
- **Repository**: https://github.com/yarinchuhk-a11y/cop-concrete-2013
- **Companion App**: CoP Steel 2011 Designer — https://yarinchuhk-a11y.github.io/cop-steel-2011/
- **Tech Stack**: Pure HTML5, CSS3, ES Modules JS (no npm/bundler dependencies). Preview locally via `python3 -m http.server 8766`.
- **Languages**: Bilingual English (`en`) and Traditional Chinese (`zh`). Maintain 100% key parity in `js/i18n.js`.

## 2. File Map
- `index.html` — Main shell, 9 module tabs (`beam`, `slab`, `column`, `circol`, `wall`, `punching`, `footing`, `stair`, `tank`), sidebar placeholder, print calc sheet header.
- `styles.css` — Engineering workbench stylesheet + `@media print` calculation sheet formatting.
- `js/rebar.js` — Shared HK CoP 2013 stress block parameters (`getStressBlockParams`), Table 6.3 concrete shear stress (`calcConcreteShearVc`), `getMaxShearStress`, metric rebar areas, and economical bar suggesters.
- `js/beamEngine.js` — Rectangular & Flanged (T/L) Beam flexure, shear, torsion (Cl. 6.3, Tables 6.17–6.18), deflection, crack control.
- `js/slabEngine.js` — One-Way & Two-Way Solid Slab with Table 6.6 bending moment coefficients (9 cases).
- `js/columnEngine.js` — Short/Slender Column, exact strain-compatibility `computeNMEnvelope` / `getMomentCapacityAtN`, Table 6.11 Biaxial $\beta$, axial-enhanced shear, HK Cl. 9.5 detailing.
- `js/circularColumnEngine.js` — Circular RC Column (Cl. 6.2.1 & Cl. 9.5): exact analytical circular-segment strain-compatibility $N\text{–}M$ envelope, vectorial biaxial moment, circular shear ($b_{v,\text{eff}}=\pi D/4$, $d_{\text{eff}}=R+2r_s/\pi$, $\pi/4$ link factor), circular links / helical spiral, min 6 bars & circumferential clear spacing.
- `js/wallEngine.js` — Braced/Unbraced Stocky/Slender Wall, exact distributed-bar in-plane & out-of-plane $N\text{–}M$, horizontal shear ($d_{eff}=0.8 L_w$), HK Cl. 9.6 detailing.
- `js/punchingEngine.js` — Flat slab punching shear (Cl. 6.1.5): $u_0$, $u_1$ at $1.5d$, $\beta$, shear links up to $2v_c$, outer perimeters at $0.75d$.
- `js/footingEngine.js` — Pad footing (Cl. 6.7): SLS bearing/uplift, ULS X/Y flexure, $1.0d$ one-way shear, face & $1.5d$ punching shear with soil deduction.
- `js/stairEngine.js` — Longitudinal waist-slab staircase (Cl. 6.6): sloped dead load on plan, exact 3-segment beam moments, Cl. 6.6.2.1 `+15%` $L/d$ enhancement for flight $\ge 60\%$.
- `js/waterTankEngine.js` — Rectangular RC water tank (HKBD CoP 2013 & BS 8007:1987): open-top & roof-propped PCA/Reynolds two-way hydrostatic wall moments, direct horizontal ring tension, ULS flexure & base shear ($\gamma_f = 1.4$), BS 8007 Appendix B flexural crack width (0.20 / 0.10 mm), and 0.35% early thermal minimum steel & durability detailing.
- `js/rcSvg.js` — Parametric CAD SVG drawings for all 9 modules + live $N\text{–}M$ interaction envelope chart.
- `js/exportExcel.js` — Zero-dependency native Excel (`.xlsx` OOXML) full-formula step-by-step calculation sheet exporter for all 9 modules (only blue input cells hold constants; live strain-compatibility N–M sheets for Rectangular Column, Circular Column & Wall).
- `js/i18n.js` — Bilingual EN / 繁體中文 dictionary.
- `js/app.js` — Interactive 9-module UI controller, 28 HK design presets, Excel export & Print Calc Sheet triggers.
- `verify_concrete.mjs` — Automated verification suite (442 assertions).

## 3. Critical HK CoP Concrete 2013 Invariants
1. **Material Safety Factors**: $\gamma_m = 1.5$ (concrete flexure, $f_{cd} = 0.67 f_{cu} / 1.5$), $\gamma_m = 1.25$ (concrete shear), $\gamma_m = 1.15$ (steel, $f_{yd} = 0.87 f_y$).
2. **High-Strength Concrete Stress Block (Cl. 6.1.2.4 / Fig. 6.1)**:
   - $f_{cu} \le 45$: $\lambda_s = 0.90$, $x_{max}/d = 0.50$, $K' = 0.156$.
   - $45 < f_{cu} \le 70$: $\lambda_s = 0.80$, $x_{max}/d = 0.40$, $K' = 0.120$.
   - $70 < f_{cu} \le 100$: $\lambda_s = 0.72$, $x_{max}/d = 0.33$, $K' = 0.094$.
3. **Concrete Shear Stress $v_c$ (Table 6.3)**: $f_{cu}$ is capped at **40 MPa**; max shear stress $v_{max} = \min(0.8\sqrt{f_{cu}}, 7.0\text{ N/mm}^2)$.
4. **HK Detailing Minimums**:
   - Beam/Slab/Footing/Stair tension min: `0.13% bh` ($f_y=500$).
   - Column longitudinal min: **`0.8% Ac`** (HK BD CoP 2013 Cl. 9.5.1.1 — stricter than BS 8110's 0.4%!), max `4.0%`.
   - Wall min: vertical `0.40%`, horizontal `0.25%` ($f_y=500$); transverse links required if $\rho_v > 2.0\%$ (Cl. 9.6.4).
5. **Punching Shear Links (Cl. 6.1.5.7)**:
   - $v_c < v_1 \le 1.6 v_c$: $\sum A_{sv} \ge (v_1 - v_c) u_1 d / (0.87 f_{yv})$.
   - $1.6 v_c < v_1 \le 2.0 v_c$: $\sum A_{sv} \ge 5(0.7 v_1 - v_c) u_1 d / (0.87 f_{yv})$.
   - Links not permitted if slab thickness $h < 200\text{ mm}$ or $v_1 > 2.0 v_c$.
6. **Staircase Deflection Bonus (Cl. 6.6.2.1)**: Increase allowable $L/d$ by **15%** when the inclined flight occupies $\ge 60\%$ of the total span.

## 4. Verification & Deployment
Always run verification before committing and pushing:
```bash
/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m verify_concrete.mjs
```
Then commit and push to `main`:
```bash
git add -A
git commit -m "Describe change"
git push origin main
```
GitHub Pages redeploys automatically in ~30–60 seconds.
