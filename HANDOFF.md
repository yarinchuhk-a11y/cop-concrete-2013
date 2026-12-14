# 專案交接說明 / Project Handoff Guide

本文件協助團隊同事喺任何電腦（公司 Windows / Mac）快速上手、使用同繼續開發 **CoP Concrete 2013 香港鋼筋混凝土結構設計系統**。

---

## 1. 重要連結

| 項目 | 網址 |
| :--- | :--- |
| **線上網頁 App（CoP Concrete 2013）** | https://yarinchuhk-a11y.github.io/cop-concrete-2013/ |
| **GitHub 程式碼庫 (Repository)** | https://github.com/yarinchuhk-a11y/cop-concrete-2013 |
| **姊妹系統（CoP Steel 2011 鋼結構）** | https://yarinchuhk-a11y.github.io/cop-steel-2011/ |

---

## 2. 喺公司電腦用 Antigravity 繼續開發

1. **Clone 專案落公司電腦**：
   ```bash
   git clone https://github.com/yarinchuhk-a11y/cop-concrete-2013.git
   cd cop-concrete-2013
   ```
2. **喺 Antigravity 打開 `cop-concrete-2013` 做 Active Project**  
   Antigravity 會自動讀取根目錄嘅 **`AGENTS.md`**，即時掌握 9 個混凝土設計模組嘅公式、香港屋宇署 2013 規範條文同檔案結構。
3. **本機預覽（免安裝 Node）**：
   ```bash
   python3 -m http.server 8766
   ```
   瀏覽器打開 `http://127.0.0.1:8766/`。
4. **改完推上 GitHub（自動更新線上網頁版）**：
   ```bash
   git pull origin main
   git add -A
   git commit -m "Update: 描述修改內容"
   git push origin main
   ```

---

## 3. 現有 9 大設計模組（HKBD CoP Concrete 2013）

1. **梁 (RC Beam)**：矩形梁／T形梁、單雙筋自動判別（C25–C80）、抗剪箍筋（表 6.3）、抗扭（Cl. 6.3）、跨高比撓度（表 7.3–7.5）、裂縫與鋼筋淨距。
2. **樓板 (RC Slab)**：單向板／雙向約束板（表 6.6 全 9 種邊界工況）、X/Y 雙向配筋、無箍筋抗剪、撓度與間距。
3. **矩形柱 (RC Column)**：有／無側向支撐短柱與細長柱（Cl. 6.2.1）、精確應變協調 $N\text{–}M$ 相關曲線、表 6.11 雙向壓彎 $\beta$、軸壓增強抗剪、香港 0.8%–6.0% 配筋率。
4. **圓形柱 (Circular Column)**：有／無側向支撐短柱與細長圓柱（Cl. 6.2.1）、精確圓缺應變協調 $N\text{–}M$ 相關曲線、向量雙向合成彎矩、圓形抗剪（$\pi/4$ 箍筋效率）、圓箍／螺旋箍筋、香港最少 6 支縱筋及圓周淨距檢核。
5. **剪力牆／承重牆 (RC Wall)**：短牆與細長牆（Cl. 6.2.2）、平面內分佈鋼筋 $N\text{–}M$ 曲線、平面外壓彎、水平抗剪、香港 Cl. 9.6 構造要求。
6. **沖切剪力 (Punching Shear)**：中柱／邊柱／角柱（矩形及圓柱）、柱面 $v_{max}$、$1.5d$ 臨界周界 $u_1$、彎矩放大係數 $\beta$、抗沖切箍筋（高達 $2v_c$）及 $0.75d$ 外圈檢核。
7. **獨立基礎 (Pad Footing)**：SLS 地基承載力與抗傾覆（零拉力檢核）、ULS 柱邊 X/Y 抗彎、$1.0d$ 單向抗剪、柱面及 $1.5d$ 雙向沖切（扣除區內土反力）。
8. **樓梯設計 (RC Staircase)**：斜板等效水平恒載、三段式簡支／連續彎矩、腰板配筋與抗剪、香港 Cl. 6.6.2.1 梯段佔跨度 $\ge 60\%$ 允許跨高比 **+15%** 加成。
9. **水缸設計 (RC Water Tank)**：香港守則 2013 配合 BS 8007 儲水結構規範、有蓋／開頂矩形水缸雙向靜水壓力彎矩與直接水平拉力（$\gamma_f = 1.4$）、池壁與底板 ULS 抗彎抗剪、BS 8007 附錄 B 裂縫寬度驗算（0.20 / 0.10 mm）及 0.35% 早期溫縮最小配筋與耐久檢核。
