/**
 * Ecualizador interactivo de Valor UF (núcleo económico JoubiPick v3.1).
 * Accesible desde el perfil Administrador / Auditor y mediante enlace compartido (?ecualizador=1).
 * Estética blanca sólida Material Design 3 (cero degradados).
 */

import { classifyImageQualityTier } from '../services/deviceVault.js';
import { renderInlineIcon, DIMENSION_META, renderDimIcon, CIP_ATTRIBUTION_LONG } from './icons.js';
import { t } from '../i18n/index.js';

const WEIGHTS = Object.freeze({ social: 0.15, tecnica: 0.25, artistica: 0.25, comercial: 0.15, cultural: 0.20 });

const CFG = Object.freeze({
  jpkBase: 25,
  omegaGamma: 1.5,
  excellenceMinOmega: 0.50,
  excellencePower: 1.4,
  clusterSmoothK: 3,
  densityScale: 1000,
  rarityExponent: 0.28,
  growthWeight: 3.1,
  lackDecay: 0.25,
  maxGrowthMultiplier: 25,
  dilutionFloor: 0.25,
  halfUniverse: 450000,
  universeExponent: 0.65,
  userWeight: 0.35,
  userHalf: 50000
});

const PRESETS = Object.freeze({
  whatsapp_reg: { social: 0.85, tecnica: 0.48, artistica: 0.82, comercial: 0.45, cultural: 0.85, opond: 0.0, mp: 0.7, sharp: 52, kc: 4, n: 500000, u: 25000 },
  std_daily: { social: 0.55, tecnica: 0.62, artistica: 0.58, comercial: 0.42, cultural: 0.50, opond: 0.0, mp: 2.1, sharp: 62, kc: 180, n: 500000, u: 25000 },
  editorial_hd: { social: 0.68, tecnica: 0.78, artistica: 0.76, comercial: 0.72, cultural: 0.65, opond: 0.0, mp: 6.5, sharp: 76, kc: 12, n: 500000, u: 25000 },
  unique_hdplus: { social: 0.88, tecnica: 0.92, artistica: 0.90, comercial: 0.86, cultural: 0.84, opond: 0.0, mp: 16.0, sharp: 88, kc: 1, n: 1200000, u: 80000 },
  anticheat: { social: 0.90, tecnica: 0.28, artistica: 0.85, comercial: 0.40, cultural: 0.80, opond: 0.0, mp: 0.4, sharp: 30, kc: 2, n: 800000, u: 40000 }
});

function fmtUsd(v) {
  return '$' + (v >= 1 ? v.toFixed(2) : v.toFixed(4));
}

function fmtInt(n) {
  return Math.round(n).toLocaleString('en-US');
}

export class EconomyEqualizerModal {
  constructor({ onClose, onShareEqualizer, onOpenEconomySlides } = {}) {
    this.onClose = onClose;
    this.onShareEqualizer = onShareEqualizer;
    this.onOpenEconomySlides = onOpenEconomySlides;
    this.root = null;
    this.mode = 'current';
  }

  isOpen() {
    return Boolean(this.root);
  }

  open() {
    this.close({ silent: true });
    this.mode = 'current';

    const overlay = document.createElement('div');
    overlay.id = 'joubipick-equalizer-overlay';
    overlay.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:9998',
      'background:rgba(32,33,36,0.55)', 'display:flex', 'align-items:center', 'justify-content:center',
      'padding:10px', 'overflow-y:auto'
    ].join(';');

    overlay.innerHTML = `
      <style>
        #jp-eq-card {
          width:100%;max-width:720px;max-height:94vh;overflow-y:auto;
          background:#FFFFFF;border:1px solid #DADCE0;border-radius:22px;
          padding:14px 16px;color:#1F1F1F;font-family:'Plus Jakarta Sans',system-ui,sans-serif;
          box-shadow:0 12px 32px rgba(0,0,0,0.22);
        }
        #jp-eq-card .eq-pill {
          display:inline-flex;align-items:center;padding:3px 10px;border-radius:999px;
          font-size:0.70rem;font-weight:700;color:#FFFFFF;background:#0B57D0;
        }
        #jp-eq-card .eq-btn {
          border:1px solid #DADCE0;background:#F8F9FA;color:#1F1F1F;border-radius:999px;
          padding:6px 11px;font-size:0.72rem;font-weight:600;cursor:pointer;
        }
        #jp-eq-card .eq-btn.primary { border:none;background:#0B57D0;color:#FFFFFF;font-weight:700; }
        #jp-eq-card .eq-btn.green { border:none;background:#137333;color:#FFFFFF;font-weight:700; }
        #jp-eq-card .eq-box {
          background:#F8F9FA;border:1px solid #DADCE0;border-radius:14px;padding:10px;
        }
        #jp-eq-card .eq-faders {
          display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px;
        }
        @media (min-width:560px) {
          #jp-eq-card .eq-faders { grid-template-columns:repeat(6,1fr); }
        }
        #jp-eq-card .eq-ch {
          background:#FFFFFF;border:1px solid #DADCE0;border-radius:12px;padding:7px 4px;
          display:flex;flex-direction:column;align-items:center;text-align:center;
        }
        #jp-eq-card .eq-fader-wrap {
          position:relative;height:126px;width:40px;display:flex;align-items:center;justify-content:center;
        }
        #jp-eq-card .eq-track {
          position:absolute;width:9px;height:112px;border-radius:999px;background:#E8EAED;overflow:hidden;pointer-events:none;
        }
        #jp-eq-card .eq-fill {
          position:absolute;bottom:0;left:0;right:0;border-radius:999px;transition:height 60ms ease-out;
        }
        #jp-eq-card input[type="range"].eq-v {
          -webkit-appearance:none;appearance:none;width:112px;height:34px;background:transparent;
          transform:rotate(-90deg);cursor:pointer;position:relative;z-index:2;touch-action:none;
        }
        #jp-eq-card input[type="range"].eq-v::-webkit-slider-thumb {
          -webkit-appearance:none;appearance:none;width:20px;height:13px;border-radius:4px;
          background:#1F1F1F;border:2px solid #FFFFFF;box-shadow:0 1px 4px rgba(0,0,0,0.35);
        }
        #jp-eq-card .eq-kpis {
          display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-top:8px;
        }
        @media (min-width:560px) {
          #jp-eq-card .eq-kpis { grid-template-columns:repeat(4,1fr); }
        }
      </style>
      <div id="jp-eq-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-bottom:10px;border-bottom:1px solid #E8EAED;">
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span class="eq-pill">Ecualizador de Valor UF</span>
              <span style="font-size:0.70rem;color:#5F6368;font-weight:600;">Núcleo económico v3.1</span>
            </div>
            <div style="font-family:'Outfit',sans-serif;font-weight:800;font-size:1.08rem;margin-top:3px;">Simulador interactivo 6D + Calidad + Singularidad</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            ${this.onOpenEconomySlides ? `<button type="button" id="jpeq-slides-btn" class="eq-btn" style="display:inline-flex;align-items:center;gap:5px;">${renderInlineIcon('chart', { size: 13 })}<span>Diapositivas</span></button>` : ''}
            ${this.onShareEqualizer ? `<button type="button" id="jpeq-share-btn" class="eq-btn primary" style="display:inline-flex;align-items:center;gap:5px;">${renderInlineIcon('share', { size: 13 })}<span>Compartir</span></button>` : ''}
            <button type="button" id="jpeq-close-btn" class="eq-btn" style="display:inline-flex;align-items:center;gap:4px;"><span>Cerrar</span>${renderInlineIcon('close', { size: 12 })}</button>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:10px;">
          <div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;">
            <button type="button" data-p="whatsapp_reg" class="eq-btn jpeq-preset">WhatsApp REG</button>
            <button type="button" data-p="std_daily" class="eq-btn jpeq-preset">Cotidiana STD</button>
            <button type="button" data-p="editorial_hd" class="eq-btn jpeq-preset">Editorial HD</button>
            <button type="button" data-p="unique_hdplus" class="eq-btn jpeq-preset">Obra Única HD+</button>
            <button type="button" data-p="anticheat" class="eq-btn jpeq-preset">Tope Anti-Engaño</button>
          </div>
          <div style="display:inline-flex;gap:4px;background:#F1F3F4;padding:3px;border-radius:999px;">
            <button type="button" id="jpeq-mode-cur" class="eq-btn primary" style="padding:4px 10px;">Actual v3.1</button>
            <button type="button" id="jpeq-mode-ali" class="eq-btn" style="padding:4px 10px;border:none;background:transparent;">Simular Nivel B</button>
          </div>
        </div>

        <!-- Salida Maestra -->
        <div class="eq-box" style="margin-top:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div>
              <div style="font-size:0.68rem;font-weight:700;color:#5F6368;text-transform:uppercase;">Valor Final UF</div>
              <div style="display:flex;align-items:baseline;gap:8px;">
                <span id="jpeq-vf" style="font-family:'Outfit','Plus Jakarta Sans',sans-serif;font-variant-numeric:tabular-nums;font-size:1.75rem;font-weight:800;">$0.00</span>
                <span id="jpeq-jpk" style="font-variant-numeric:tabular-nums;font-size:0.78rem;color:#5F6368;font-weight:700;">0.00 JPK</span>
              </div>
            </div>
            <div style="text-align:right;">
              <span id="jpeq-tier" class="eq-pill" style="background:#137333;">HD</span>
              <div id="jpeq-usage" style="font-size:0.69rem;color:#5F6368;margin-top:3px;"></div>
            </div>
          </div>

          <div class="eq-kpis">
            <div style="background:#FFFFFF;border:1px solid #DADCE0;border-radius:10px;padding:6px;text-align:center;">
              <div style="font-size:0.66rem;color:#5F6368;">Ω (UVF)</div>
              <div id="jpeq-omega" style="font-variant-numeric:tabular-nums;font-weight:800;font-size:0.9rem;">0.000</div>
              <div id="jpeq-gate" style="font-size:0.65rem;font-weight:700;"></div>
            </div>
            <div style="background:#FFFFFF;border:1px solid #DADCE0;border-radius:10px;padding:6px;text-align:center;">
              <div style="font-size:0.66rem;color:#5F6368;">JPK Base</div>
              <div id="jpeq-base" style="font-variant-numeric:tabular-nums;font-weight:800;font-size:0.9rem;">0.00</div>
              <div style="font-size:0.65rem;color:#5F6368;">25·Ω^1.5</div>
            </div>
            <div style="background:#FFFFFF;border:1px solid #DADCE0;border-radius:10px;padding:6px;text-align:center;">
              <div style="font-size:0.66rem;color:#5F6368;">Singularidad</div>
              <div id="jpeq-growth" style="font-variant-numeric:tabular-nums;font-weight:800;font-size:0.9rem;color:#137333;">×1.00</div>
              <div id="jpeq-e" style="font-size:0.65rem;color:#5F6368;">E=0.0</div>
            </div>
            <div style="background:#FFFFFF;border:1px solid #DADCE0;border-radius:10px;padding:6px;text-align:center;">
              <div style="font-size:0.66rem;color:#5F6368;">Dilución / Neto</div>
              <div id="jpeq-dil" style="font-variant-numeric:tabular-nums;font-weight:800;font-size:0.9rem;color:#E37400;">×1.00</div>
              <div id="jpeq-net" style="font-size:0.65rem;color:#5F6368;">Neto ×1.00</div>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px;font-size:0.70rem;text-align:center;">
            <div style="background:#FFFFFF;border:1px solid #DADCE0;border-radius:9px;padding:5px;">
              <div style="color:#5F6368;">Recreativa 0.5%</div>
              <strong id="jpeq-lrec" style="font-variant-numeric:tabular-nums;">$0.00</strong>
            </div>
            <div style="background:#FFFFFF;border:1px solid #DADCE0;border-radius:9px;padding:5px;">
              <div style="color:#5F6368;">Compartida 9%</div>
              <strong id="jpeq-lpar" style="font-variant-numeric:tabular-nums;">$0.00</strong>
            </div>
            <div style="background:#FFFFFF;border:1px solid #DADCE0;border-radius:9px;padding:5px;">
              <div style="color:#5F6368;">Exclusiva 100%</div>
              <strong id="jpeq-ltot" style="font-variant-numeric:tabular-nums;">$0.00</strong>
            </div>
          </div>

          <div style="position:relative;height:11px;border-radius:999px;background:#FFFFFF;border:1px solid #DADCE0;overflow:hidden;margin-top:8px;">
            <div id="jpeq-vu" style="height:100%;width:50%;background:#0B57D0;border-radius:999px;transition:width 80ms;"></div>
            <div style="position:absolute;top:0;bottom:0;left:50%;width:2px;background:#1F1F1F;opacity:0.7;" title="Puerta Ω = 0.50"></div>
          </div>
          <div id="jpeq-diag" style="font-size:0.71rem;color:#1F1F1F;margin-top:7px;line-height:1.4;"></div>
        </div>

        <!-- Banco 1: 6 faders verticales -->
        <div class="eq-box" style="margin-top:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.75rem;font-weight:700;">
            <span>Banco 1 · Mezcla 6D (5 POND + OPOND)</span>
            <span id="jpeq-pond" style="font-variant-numeric:tabular-nums;color:#5F6368;">POND 0.000</span>
          </div>
          <div class="eq-faders">
            ${[
              ['social', DIMENSION_META.social.shortLabel, DIMENSION_META.social.weight, DIMENSION_META.social.color, '0', '1', '0.68'],
              ['tecnica', DIMENSION_META.tecnica.shortLabel, DIMENSION_META.tecnica.weight, DIMENSION_META.tecnica.color, '0', '1', '0.78'],
              ['artistica', DIMENSION_META.artistica.shortLabel, DIMENSION_META.artistica.weight, DIMENSION_META.artistica.color, '0', '1', '0.76'],
              ['comercial', DIMENSION_META.comercial.shortLabel, DIMENSION_META.comercial.weight, DIMENSION_META.comercial.color, '0', '1', '0.72'],
              ['cultural', DIMENSION_META.cultural.shortLabel, DIMENSION_META.cultural.weight, DIMENSION_META.cultural.color, '0', '1', '0.65'],
              ['opond', DIMENSION_META.opond.shortLabel, DIMENSION_META.opond.weight, DIMENSION_META.opond.color, '0', '0.6', '0']
            ].map(([k, lbl, w, col, mn, mx, val]) => `
              <div class="eq-ch">
                <span id="jpeq-v-${k}" style="font-variant-numeric:tabular-nums;font-size:0.70rem;font-weight:800;color:${k === 'opond' ? '#D93025' : '#1F1F1F'};">${Number(val).toFixed(2)}</span>
                <div class="eq-fader-wrap">
                  <div class="eq-track"><div id="jpeq-f-${k}" class="eq-fill" style="height:${(Number(val) / Number(mx)) * 100}%;background:${col};"></div></div>
                  <input id="jpeq-s-${k}" type="range" min="${mn}" max="${mx}" step="0.01" value="${val}" class="eq-v" />
                </div>
                <span style="display:inline-flex;align-items:center;gap:3px;font-size:0.68rem;font-weight:700;color:${k === 'opond' ? '#D93025' : '#1F1F1F'};">${renderDimIcon(k, { size: 11 })}<span>${lbl}</span></span>
                <span style="font-size:0.65rem;color:#5F6368;">${w}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Banco 2 y 3 -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;margin-top:10px;">
          <div class="eq-box" style="font-size:0.72rem;">
            <div style="font-weight:700;margin-bottom:6px;">Banco 2 · Doble Candado de Calidad</div>
            <div style="display:flex;justify-content:space-between;"><span>${t('eq.realMp')}</span><strong id="jpeq-v-mp" style="font-variant-numeric:tabular-nums;">6.5 MP</strong></div>
            <input id="jpeq-s-mp" type="range" min="0.2" max="24" step="0.1" value="6.5" style="width:100%;accent-color:#0B57D0;" />
            <div style="display:flex;justify-content:space-between;margin-top:6px;"><span>${t('eq.opticalSharpness')}</span><strong id="jpeq-v-sharp" style="font-variant-numeric:tabular-nums;">76%</strong></div>
            <input id="jpeq-s-sharp" type="range" min="15" max="100" step="1" value="76" style="width:100%;accent-color:#137333;" />
          </div>

          <div class="eq-box" style="font-size:0.72rem;">
            <div style="font-weight:700;margin-bottom:6px;">Banco 3 · Singularidad y Universo UFI</div>
            <div style="display:flex;justify-content:space-between;"><span>Similares (Kc)</span><strong id="jpeq-v-kc" style="font-variant-numeric:tabular-nums;">12</strong></div>
            <input id="jpeq-s-kc" type="range" min="1" max="500" step="1" value="12" style="width:100%;accent-color:#7C3AED;" />
            <div style="display:flex;justify-content:space-between;margin-top:4px;"><span>Universo (N)</span><strong id="jpeq-v-n" style="font-variant-numeric:tabular-nums;">500,000 UF</strong></div>
            <input id="jpeq-s-n" type="range" min="1000" max="2000000" step="5000" value="500000" style="width:100%;accent-color:#007B83;" />
            <div style="display:flex;justify-content:space-between;margin-top:4px;"><span>Usuarios activos (U)</span><strong id="jpeq-v-u" style="font-variant-numeric:tabular-nums;">25,000</strong></div>
            <input id="jpeq-s-u" type="range" min="0" max="250000" step="1000" value="25000" style="width:100%;accent-color:#E37400;" />
          </div>
        </div>
        <div style="font-size:0.66rem;color:#70757A;text-align:center;margin-top:10px;padding-top:8px;border-top:1px solid #E8EAED;">
          ${CIP_ATTRIBUTION_LONG}
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    this.root = overlay;
    this.bindEvents();
    this.recompute();
  }

  close({ silent = false } = {}) {
    if (this.root) {
      this.root.remove();
      this.root = null;
    }
    if (!silent) this.onClose?.();
  }

  bindEvents() {
    if (!this.root) return;
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.close();
    });
    this.root.querySelector('#jpeq-close-btn')?.addEventListener('click', () => this.close());
    this.root.querySelector('#jpeq-share-btn')?.addEventListener('click', () => this.onShareEqualizer?.());
    this.root.querySelector('#jpeq-slides-btn')?.addEventListener('click', () => {
      this.close({ silent: true });
      this.onOpenEconomySlides?.();
    });

    const curBtn = this.root.querySelector('#jpeq-mode-cur');
    const aliBtn = this.root.querySelector('#jpeq-mode-ali');
    const syncModeBtns = () => {
      if (this.mode === 'current') {
        curBtn.className = 'eq-btn primary';
        curBtn.style.cssText = 'padding:4px 10px;';
        aliBtn.className = 'eq-btn';
        aliBtn.style.cssText = 'padding:4px 10px;border:none;background:transparent;';
      } else {
        aliBtn.className = 'eq-btn green';
        aliBtn.style.cssText = 'padding:4px 10px;';
        curBtn.className = 'eq-btn';
        curBtn.style.cssText = 'padding:4px 10px;border:none;background:transparent;';
      }
    };
    curBtn?.addEventListener('click', () => { this.mode = 'current'; syncModeBtns(); this.recompute(); });
    aliBtn?.addEventListener('click', () => { this.mode = 'aligned'; syncModeBtns(); this.recompute(); });

    this.root.querySelectorAll('.jpeq-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = PRESETS[btn.dataset.p];
        if (!p) return;
        for (const [k, v] of Object.entries(p)) {
          const inp = this.root.querySelector(`#jpeq-s-${k}`);
          if (inp) inp.value = v;
        }
        this.recompute();
      });
    });

    this.root.querySelectorAll('input[type="range"]').forEach((inp) => {
      inp.addEventListener('input', () => this.recompute());
    });
  }

  recompute() {
    if (!this.root) return;
    const g = (k) => Number(this.root.querySelector(`#jpeq-s-${k}`)?.value || 0);
    const social = g('social');
    const tecnica = g('tecnica');
    const artistica = g('artistica');
    const rawComercial = g('comercial');
    const cultural = g('cultural');
    const opond = g('opond');
    const mp = g('mp');
    const sharp = g('sharp');
    const kc = Math.max(1, g('kc'));
    const n = g('n');
    const u = g('u');

    const minTechCap = this.mode === 'aligned' ? 0.50 : 0.35;
    const tierObj = classifyImageQualityTier({
      dimensions: { tecnica },
      technicalBreakdown: { megapixels: mp, nitidez: sharp, antiCheatCapped: tecnica < 0.35 }
    });
    const comercial = (this.mode === 'aligned' && tierObj.tier === 'REG') ? Math.min(rawComercial, 0.35) : rawComercial;

    const pond =
      WEIGHTS.social * social +
      WEIGHTS.tecnica * tecnica +
      WEIGHTS.artistica * artistica +
      WEIGHTS.comercial * comercial +
      WEIGHTS.cultural * cultural;
    const rawOmega = Math.max(0, pond - 2.0 * opond);
    const technicalCapApplied = tecnica < minTechCap && rawOmega > 0.50;
    const omega = tecnica < minTechCap ? Math.min(rawOmega, 0.50) : rawOmega;

    const baseJpk = CFG.jpkBase * Math.pow(omega, CFG.omegaGamma);
    const gateNorm = Math.max(0, (omega - CFG.excellenceMinOmega) / (1 - CFG.excellenceMinOmega));
    let qualityGate = Math.pow(gateNorm, CFG.excellencePower);
    if (this.mode === 'aligned' && tierObj.tier === 'REG') qualityGate *= 0.25;

    const userScale = 1 + CFG.userWeight * (u > 0 ? u / (u + CFG.userHalf) : 0);
    const scarcityRatio = n / ((kc + CFG.clusterSmoothK) * CFG.densityScale);
    const rawGrowth = scarcityRatio > 1 ? Math.pow(scarcityRatio, CFG.rarityExponent) - 1 : 0;
    const growthFactor = Math.min(CFG.maxGrowthMultiplier, CFG.growthWeight * qualityGate * rawGrowth * userScale);

    const lackOfScarcity = scarcityRatio >= 1 ? Math.exp(-(scarcityRatio - 1) * CFG.lackDecay) : 1;
    const ordWeight = Math.min(1, Math.max(lackOfScarcity, 1 - qualityGate));
    const univDilution = n > 0
      ? CFG.dilutionFloor + (1 - CFG.dilutionFloor) / (1 + Math.pow(n / CFG.halfUniverse, CFG.universeExponent))
      : 1;
    const dilutionFactor = 1 - ordWeight * (1 - univDilution);
    const netMultiplier = (1 + growthFactor) * dilutionFactor;
    const jpk = baseJpk * netMultiplier;
    const vf = jpk;

    const setTxt = (id, txt) => { const el = this.root.querySelector(id); if (el) el.textContent = txt; };
    const setFill = (k, val, max = 1) => {
      setTxt(`#jpeq-v-${k}`, val.toFixed(2));
      const f = this.root.querySelector(`#jpeq-f-${k}`);
      if (f) f.style.height = `${Math.min(100, (val / max) * 100)}%`;
    };
    setFill('social', social);
    setFill('tecnica', tecnica);
    setFill('artistica', artistica);
    setFill('comercial', comercial);
    setFill('cultural', cultural);
    setFill('opond', opond, 0.6);

    setTxt('#jpeq-v-mp', `${mp.toFixed(1)} MP`);
    setTxt('#jpeq-v-sharp', `${sharp}%`);
    setTxt('#jpeq-v-kc', kc === 1 ? t('eq.uniqueOne') : t('eq.similarCount', { count: kc }));
    setTxt('#jpeq-v-n', `${fmtInt(n)} UF`);
    setTxt('#jpeq-v-u', fmtInt(u));
    setTxt('#jpeq-pond', `POND ${pond.toFixed(3)}`);

    setTxt('#jpeq-vf', fmtUsd(vf));
    setTxt('#jpeq-jpk', `${jpk.toFixed(2)} JPK`);
    setTxt('#jpeq-omega', omega.toFixed(3));
    setTxt('#jpeq-base', baseJpk.toFixed(2));
    setTxt('#jpeq-growth', `×${(1 + growthFactor).toFixed(2)}`);
    setTxt('#jpeq-e', `E=${scarcityRatio.toFixed(1)}`);
    setTxt('#jpeq-dil', `×${dilutionFactor.toFixed(2)}`);
    setTxt('#jpeq-net', `Neto ×${netMultiplier.toFixed(2)}`);
    setTxt('#jpeq-lrec', fmtUsd(vf * 0.005));
    setTxt('#jpeq-lpar', fmtUsd(vf * 0.09));
    setTxt('#jpeq-ltot', fmtUsd(vf));

    const tierEl = this.root.querySelector('#jpeq-tier');
    if (tierEl) { tierEl.textContent = tierObj.tier; tierEl.style.background = tierObj.color; }
    setTxt('#jpeq-usage', tierObj.usage);

    const gateEl = this.root.querySelector('#jpeq-gate');
    if (gateEl) {
      if (technicalCapApplied) { gateEl.textContent = 'Topado ≤0.50'; gateEl.style.color = '#D93025'; }
      else if (omega > 0.50) { gateEl.textContent = 'Puerta abierta'; gateEl.style.color = '#137333'; }
      else { gateEl.textContent = 'Bajo puerta'; gateEl.style.color = '#5F6368'; }
    }

    const vu = this.root.querySelector('#jpeq-vu');
    if (vu) {
      vu.style.width = `${Math.min(100, omega * 100)}%`;
      vu.style.background = technicalCapApplied ? '#D93025' : (omega > 0.50 ? '#137333' : '#0B57D0');
    }

    const diag = this.root.querySelector('#jpeq-diag');
    if (diag) {
      if (opond >= 0.5) {
        diag.innerHTML = `<strong style="color:#D93025;">Bloqueo por OPOND (≥ 0.50):</strong> la penalización anula el valor comercial.`;
      } else if (technicalCapApplied) {
        diag.innerHTML = `<strong style="color:#D93025;">Tope anti-engaño (Técnica &lt; ${minTechCap.toFixed(2)}):</strong> Ω se frena en <strong>0.500</strong> y el crecimiento por singularidad es ×1.00.`;
      } else if (this.mode === 'current' && tierObj.tier === 'REG' && omega > 0.50 && growthFactor > 0.2) {
        diag.innerHTML = `<strong style="color:#E37400;">Zona gris REG:</strong> es REG (${mp.toFixed(1)} MP) pero al superar Técnica 0.35 activa singularidad <strong>×${(1 + growthFactor).toFixed(2)}</strong>.`;
      } else if (scarcityRatio <= 1) {
        diag.innerHTML = `<strong style="color:#E37400;">Ordinaria (E=${scarcityRatio.toFixed(2)} ≤ 1):</strong> sin singularidad; la dilución baja la base en <strong>×${dilutionFactor.toFixed(2)}</strong>.`;
      } else if (omega <= 0.50) {
        diag.innerHTML = `<strong>Puerta cerrada (Ω ≤ 0.50):</strong> aunque es escasa (E=${scarcityRatio.toFixed(1)}), necesita superar 0.50 para multiplicar.`;
      } else {
        diag.innerHTML = `<strong style="color:#137333;">Sinergia activa (${tierObj.tier}):</strong> Ω=${omega.toFixed(3)} + escasez E=${scarcityRatio.toFixed(1)} multiplican el valor base por <strong>×${netMultiplier.toFixed(2)}</strong>.`;
      }
    }
  }
}
