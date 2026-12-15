/* ==========================================================================
   JOGO DA CAPIVARINHA 2.0 — LÓGICA PRINCIPAL E MOTOR DE CENÁRIOS 2D
   ========================================================================== */

// --------------------------------------------------------------------------
// 1. UTILITÁRIOS, ESTADO GLOBAL E NAVEGAÇÃO
// --------------------------------------------------------------------------
const $ = s => document.querySelector(s);
const screens = [
  "home", "difficulty", "scenarios", "game", "result",
  "online", "story", "storyMap", "shop", "profile", "auth", "admin"
];
const chances = {
  "muito-facil": 20,
  "facil": 12,
  "normal": 7,
  "dificil": 3,
  "muito-dificil": 1
};
const names = {
  "muito-facil": "Muito Fácil",
  "facil": "Fácil",
  "normal": "Normal",
  "dificil": "Difícil",
  "muito-dificil": "Impossível"
};

let level = "normal";
let game = null;
let socket = null;
let roomCode = null;
let player = "Jogador";
let onlineMode = false;
let storyPhase = null;
let selectedScenario = "classic";
let storySaves = [];
let selectedSave = null;
let roomActionPending = false;
let isRoomHost = false;

function screen(id) {
  screens.forEach(s => $("#" + s)?.classList.toggle("active", s === id));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function notify(msg) {
  const t = $("#toast");
  if (!t) return;
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => t.classList.remove("show"), 2600);
}

function safe(v) {
  return String(v).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

// --------------------------------------------------------------------------
// 2. MOTOR DE CENÁRIOS VIVOS 2D (6 BIOMAS + PARALLAX + PARTÍCULAS)
// --------------------------------------------------------------------------
const CapivarinhaScenes = (function () {
  const SCENES = {
    classic: {
      key: "classic",
      title: "Campo Clássico • Vale Ensolarado",
      accent: "#9be564",
      palette: {
        skyTop: "#8bc9ed",
        skyMid: "#cbe9f6",
        skyBottom: "#93c972",
        tint: "rgba(255, 245, 186, 0.28)",
        vignette: "rgba(24, 52, 26, 0.16)"
      },
      particleType: "leaves",
      renderBackdrop() {
        return `
          <svg class="capi-scene-svg" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <circle cx="940" cy="64" r="38" fill="#fff4b8" opacity="0.82"/>
            <g class="capi-cloud-drift" opacity="0.72" fill="#ffffff">
              <path d="M150 68c12-15 35-17 48-3 12-7 30-2 36 11 12 2 21 12 19 24H135c-5-12 2-28 15-32z"/>
              <path d="M580 52c10-12 28-14 39-3 10-5 24-1 29 9 10 2 17 10 15 19H568c-4-10 2-22 12-25z"/>
            </g>
            <path d="M0 175 Q270 118 560 165 T1200 142 L1200 320 L0 320 Z" fill="#82b872"/>
            <path d="M0 198 Q390 150 760 190 T1200 168 L1200 320 L0 320 Z" fill="#639e58"/>
            <g class="capi-sway-slow">
              <rect x="115" y="122" width="14" height="84" rx="5" fill="#6a4a32"/>
              <circle cx="122" cy="108" r="42" fill="#4b8744"/>
              <circle cx="95" cy="124" r="30" fill="#5da052"/>
              <circle cx="148" cy="122" r="31" fill="#3c7337"/>
            </g>
            <g stroke="#f7f2e2" stroke-width="3" opacity="0.82">
              <line x1="250" y1="184" x2="430" y2="184"/>
              <line x1="250" y1="196" x2="430" y2="196"/>
              <line x1="270" y1="175" x2="270" y2="208"/>
              <line x1="320" y1="175" x2="320" y2="208"/>
              <line x1="370" y1="175" x2="370" y2="208"/>
              <line x1="420" y1="175" x2="420" y2="208"/>
            </g>
            <circle cx="540" cy="196" r="4" fill="#ffe066"/>
            <circle cx="780" cy="192" r="4" fill="#ffffff"/>
            <circle cx="845" cy="200" r="4" fill="#ff9ecd"/>
          </svg>`;
      },
      renderForeground() {
        return `
          <svg class="capi-scene-svg" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <g class="capi-sway-fast" fill="#3b7034">
              <path d="M-8 320 Q18 268 54 264 Q30 292 28 320 Z"/>
              <path d="M1142 320 Q1170 266 1208 268 L1208 320 Z"/>
            </g>
          </svg>`;
      }
    },

    forest: {
      key: "forest",
      title: "Capítulo 1 • A Floresta Tranquila",
      accent: "#8be28b",
      palette: {
        skyTop: "#6fc3df",
        skyMid: "#bce5c8",
        skyBottom: "#5c9446",
        tint: "rgba(255, 241, 178, 0.26)",
        vignette: "rgba(18, 42, 22, 0.24)"
      },
      particleType: "leaves",
      renderBackdrop() {
        return `
          <svg class="capi-scene-svg" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <defs>
              <linearGradient id="fl-sun" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#fff8d6" stop-opacity="0.55"/>
                <stop offset="100%" stop-color="#fff8d6" stop-opacity="0"/>
              </linearGradient>
            </defs>
            <circle cx="960" cy="64" r="38" fill="#fff6c9" opacity="0.72"/>
            <g class="capi-sun-rays">
              <polygon points="920,25 1030,25 760,320 560,320" fill="url(#fl-sun)"/>
              <polygon points="1010,45 1120,45 940,320 810,320" fill="url(#fl-sun)"/>
            </g>
            <path d="M0 175 Q240 120 510 165 T1200 145 L1200 320 L0 320 Z" fill="#5e9668"/>
            <path d="M0 198 Q360 152 710 188 T1200 170 L1200 320 L0 320 Z" fill="#3f7542"/>
            <g class="capi-sway-slow">
              <rect x="132" y="112" width="16" height="98" rx="6" fill="#5c402c"/>
              <circle cx="140" cy="96" r="46" fill="#3a6e38"/>
              <circle cx="108" cy="114" r="34" fill="#498344"/>
              <circle cx="172" cy="112" r="35" fill="#2f5c2e"/>
            </g>
            <g class="capi-sway-slow">
              <rect x="1022" y="102" width="18" height="108" rx="6" fill="#583c28"/>
              <circle cx="1031" cy="86" r="52" fill="#386b36"/>
              <circle cx="994" cy="108" r="38" fill="#4c8846"/>
              <circle cx="1068" cy="104" r="37" fill="#2b552a"/>
            </g>
            <ellipse cx="290" cy="202" rx="24" ry="10" fill="#6f7a73"/>
            <path d="M270 199 Q290 189 310 199" fill="#5c9644"/>
          </svg>`;
      },
      renderForeground() {
        return `
          <svg class="capi-scene-svg" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <g class="capi-sway-fast">
              <path d="M-10 320 Q18 265 58 258 Q34 288 32 320 Z" fill="#284b22"/>
              <path d="M22 320 Q56 276 95 274 Q66 296 64 320 Z" fill="#36632d"/>
              <path d="M1140 320 Q1148 268 1110 256 Q1165 278 1185 320 Z" fill="#284b22"/>
            </g>
          </svg>`;
      }
    },

    road: {
      key: "road",
      title: "Capítulo 2 • A Estrada dos Viajantes",
      accent: "#ffb347",
      palette: {
        skyTop: "#d96b43",
        skyMid: "#f2a65a",
        skyBottom: "#6d7542",
        tint: "rgba(255, 168, 76, 0.28)",
        vignette: "rgba(42, 20, 14, 0.28)"
      },
      particleType: "dust",
      renderBackdrop() {
        return `
          <svg class="capi-scene-svg" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <circle cx="880" cy="96" r="44" fill="#ffe29a" opacity="0.8"/>
            <path d="M0 176 Q310 132 640 168 T1200 148 L1200 320 L0 320 Z" fill="#7c5640"/>
            <g fill="#4b5a34" opacity="0.9">
              <circle cx="95" cy="175" r="38"/>
              <circle cx="145" cy="182" r="31"/>
              <circle cx="1075" cy="170" r="42"/>
              <circle cx="1130" cy="180" r="34"/>
            </g>
            <g transform="translate(225, 134)">
              <rect x="19" y="28" width="5" height="52" fill="#6e737b"/>
              <polygon points="22,0 44,22 22,44 0,22" fill="#f7b731" stroke="#222" stroke-width="2"/>
              <ellipse cx="22" cy="24" rx="9" ry="5" fill="#222"/>
              <circle cx="29" cy="20" r="3.5" fill="#222"/>
            </g>
            <g transform="translate(575, 122)">
              <rect x="22" y="12" width="6" height="68" fill="#6b482e"/>
              <rect x="0" y="16" width="50" height="14" rx="3" fill="#b57d47"/>
              <rect x="6" y="34" width="44" height="14" rx="3" fill="#c78e54"/>
            </g>
            <rect x="0" y="200" width="1200" height="6" fill="#b8c0cc"/>
            <rect x="80" y="198" width="5" height="16" fill="#7a828e"/>
            <rect x="420" y="198" width="5" height="16" fill="#7a828e"/>
            <rect x="760" y="198" width="5" height="16" fill="#7a828e"/>
            <rect x="1080" y="198" width="5" height="16" fill="#7a828e"/>
          </svg>`;
      },
      renderForeground() {
        return `
          <svg class="capi-scene-svg" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <g class="capi-sway-fast" fill="#3a4222">
              <path d="M0 320 Q28 282 66 284 Q42 302 40 320 Z"/>
              <path d="M1135 320 Q1165 280 1200 282 L1200 320 Z"/>
            </g>
          </svg>`;
      }
    },

    river: {
      key: "river",
      title: "Capítulo 3 • O Segredo do Rio Azul",
      accent: "#5ce1e6",
      palette: {
        skyTop: "#235875",
        skyMid: "#438d9c",
        skyBottom: "#2f6b5e",
        tint: "rgba(116, 235, 213, 0.24)",
        vignette: "rgba(10, 28, 36, 0.30)"
      },
      particleType: "fireflies",
      renderBackdrop() {
        return `
          <svg class="capi-scene-svg" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <circle cx="980" cy="64" r="28" fill="#e6fffb" opacity="0.78"/>
            <path d="M0 155 Q290 118 610 150 T1200 132 L1200 320 L0 320 Z" fill="#234f56"/>
            <rect x="0" y="168" width="1200" height="62" fill="#267785"/>
            <g stroke="#9ef2ec" stroke-width="2" fill="none" opacity="0.42">
              <path d="M120 184 Q170 179 220 184"/>
              <path d="M510 192 Q580 186 650 192"/>
              <path d="M880 180 Q950 175 1020 180"/>
            </g>
            <ellipse cx="320" cy="194" rx="24" ry="7" fill="#3c8d5a"/>
            <circle cx="326" cy="191" r="4" fill="#ffd6e0"/>
            <ellipse cx="790" cy="188" rx="21" ry="6" fill="#357d50"/>
            <g class="capi-sway-slow">
              <line x1="175" y1="215" x2="170" y2="165" stroke="#3c7a47" stroke-width="4"/>
              <rect x="166" y="169" width="8" height="16" rx="4" fill="#5e3a22"/>
              <line x1="190" y1="215" x2="196" y2="170" stroke="#488c53" stroke-width="4"/>
            </g>
          </svg>`;
      },
      renderForeground() {
        return `
          <svg class="capi-scene-svg" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <g class="capi-sway-fast" fill="#173b34">
              <path d="M-8 320 Q24 265 68 264 Q40 292 38 320 Z"/>
              <path d="M1132 320 Q1166 264 1208 266 L1208 320 Z"/>
            </g>
          </svg>`;
      }
    },

    mountain: {
      key: "mountain",
      title: "Capítulo 4 • A Subida da Serra",
      accent: "#a5c8ff",
      palette: {
        skyTop: "#3b5984",
        skyMid: "#7ea1c4",
        skyBottom: "#64727d",
        tint: "rgba(214, 234, 255, 0.25)",
        vignette: "rgba(22, 32, 48, 0.26)"
      },
      particleType: "mist",
      renderBackdrop() {
        return `
          <svg class="capi-scene-svg" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <polygon points="0,215 190,72 390,192 580,58 810,188 1010,76 1200,185 1200,320 0,320" fill="#637b96"/>
            <polygon points="190,72 156,102 180,99 194,110 210,98 228,104" fill="#eef5fc" opacity="0.84"/>
            <polygon points="580,58 540,94 566,90 582,102 602,89 624,96" fill="#eef5fc" opacity="0.88"/>
            <polygon points="1010,76 974,106 998,102 1012,112 1030,101 1048,107" fill="#eef5fc" opacity="0.82"/>
            <polygon points="0,230 280,132 520,218 790,124 1080,214 1200,172 1200,320 0,320" fill="#4b6075"/>
            <g class="capi-sway-slow" fill="#2d4c43">
              <polygon points="120,148 88,215 152,215"/>
              <polygon points="120,126 94,182 146,182"/>
              <polygon points="1065,144 1032,215 1098,215"/>
              <polygon points="1065,122 1038,178 1092,178"/>
            </g>
            <ellipse cx="350" cy="204" rx="28" ry="10" fill="#465059"/>
            <ellipse cx="890" cy="202" rx="24" ry="9" fill="#465059"/>
          </svg>`;
      },
      renderForeground() {
        return `
          <svg class="capi-scene-svg" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <polygon points="0,320 0,264 72,320" fill="#323b44"/>
            <polygon points="1200,320 1200,260 1124,320" fill="#323b44"/>
          </svg>`;
      }
    },

    valley: {
      key: "valley",
      title: "Capítulo 5 • O Vale do Novo Lar",
      accent: "#ff9ecd",
      palette: {
        skyTop: "#64b6e6",
        skyMid: "#cbe9d7",
        skyBottom: "#64a64c",
        tint: "rgba(255, 214, 153, 0.30)",
        vignette: "rgba(24, 44, 26, 0.18)"
      },
      particleType: "petals",
      renderBackdrop() {
        return `
          <svg class="capi-scene-svg" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <circle cx="600" cy="76" r="42" fill="#fff5c0" opacity="0.88"/>
            <path d="M0 175 Q300 128 600 165 T1200 144 L1200 320 L0 320 Z" fill="#68a66e"/>
            <g transform="translate(860, 128)">
              <rect x="16" y="32" width="84" height="48" rx="6" fill="#9c663b"/>
              <polygon points="8,36 58,4 108,36" fill="#c97b38"/>
              <rect x="46" y="48" width="22" height="32" rx="9" fill="#59361c"/>
              <circle cx="84" cy="54" r="8" fill="#ffe794"/>
            </g>
            <g class="capi-sway-slow">
              <rect x="155" y="114" width="16" height="98" rx="6" fill="#6b4830"/>
              <circle cx="163" cy="96" r="46" fill="#f28cb8"/>
              <circle cx="130" cy="116" r="34" fill="#ffacd0"/>
              <circle cx="196" cy="114" r="35" fill="#df72a1"/>
            </g>
            <circle cx="270" cy="200" r="4" fill="#ffd95a"/>
            <circle cx="430" cy="204" r="4" fill="#ff9ecd"/>
            <circle cx="740" cy="200" r="4" fill="#ffffff"/>
          </svg>`;
      },
      renderForeground() {
        return `
          <svg class="capi-scene-svg" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <g class="capi-sway-fast">
              <path d="M-8 320 Q22 266 66 260 Q38 290 36 320 Z" fill="#2e5c24"/>
              <path d="M1134 320 Q1166 266 1208 262 L1208 320 Z" fill="#2e5c24"/>
            </g>
          </svg>`;
      }
    }
  };

  class SceneEngine {
    constructor() {
      this.stage = null;
      this.backdropLayer = null;
      this.foregroundLayer = null;
      this.badgeEl = null;
      this.transitionEl = null;
      this.canvas = null;
      this.ctx = null;
      this.particles = [];
      this.rafId = null;
      this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }

    ensureMounted() {
      const host = $("#raceTrack");
      if (!host) return null;
      if (this.stage === host && host.querySelector(".capi-scene-backdrop")) {
        return host;
      }

      this.stage = host;
      const makeLayer = (cls, html = "") => {
        const el = document.createElement("div");
        el.className = cls;
        el.innerHTML = html;
        host.appendChild(el);
        return el;
      };

      this.backdropLayer = makeLayer("capi-scene-backdrop");
      this.canvas = document.createElement("canvas");
      this.canvas.className = "capi-scene-particles";
      host.appendChild(this.canvas);
      this.ctx = this.canvas.getContext("2d");

      makeLayer("capi-scene-atmosphere");
      makeLayer("capi-scene-danger-pulse");
      this.foregroundLayer = makeLayer("capi-scene-foreground");
      this.badgeEl = makeLayer(
        "capi-scene-badge",
        '<span class="capi-scene-badge-dot"></span><span class="capi-scene-badge-text">Campo Clássico</span>'
      );
      this.transitionEl = makeLayer("capi-scene-transition");

      this._bindParallax();
      this._resizeCanvas();
      window.addEventListener("resize", () => this._resizeCanvas(), { passive: true });
      this._startLoop();
      return host;
    }

    setScene(sceneKey, options = {}) {
      if (!this.ensureMounted()) return;
      const scene = SCENES[sceneKey] || SCENES.classic;
      const animate = options.animate !== false && this.transitionEl && !this.reducedMotion;

      const apply = () => {
        this.stage.classList.remove(
          "scene-classic", "scene-forest", "scene-road",
          "scene-river", "scene-mountain", "scene-valley"
        );
        this.stage.classList.add("scene-" + scene.key);

        const s = this.stage.style;
        s.setProperty("--scene-sky-top", scene.palette.skyTop);
        s.setProperty("--scene-sky-mid", scene.palette.skyMid);
        s.setProperty("--scene-sky-bottom", scene.palette.skyBottom);
        s.setProperty("--scene-ambient-tint", scene.palette.tint);
        s.setProperty("--scene-vignette", scene.palette.vignette);
        s.setProperty("--danger-level", "0");
        s.setProperty("--wind-speed", "1");

        this.backdropLayer.innerHTML = scene.renderBackdrop();
        this.foregroundLayer.innerHTML = scene.renderForeground();

        const textEl = this.badgeEl?.querySelector(".capi-scene-badge-text");
        const dotEl = this.badgeEl?.querySelector(".capi-scene-badge-dot");
        if (textEl) textEl.textContent = options.label || scene.title;
        if (dotEl) {
          dotEl.style.background = scene.accent;
          dotEl.style.boxShadow = "0 0 8px " + scene.accent;
        }
        this._seedParticles(scene.particleType);
      };

      if (!animate) {
        apply();
        return;
      }

      this.transitionEl.classList.add("is-active");
      setTimeout(() => {
        apply();
        requestAnimationFrame(() => this.transitionEl.classList.remove("is-active"));
      }, 220);
    }

    setTension(remaining, maxChances) {
      if (!this.stage || !maxChances || maxChances <= 0) return;
      const ratio = Math.max(0, Math.min(1, 1 - remaining / maxChances));
      const danger = ratio > 0.45 ? (ratio - 0.45) / 0.55 : 0;
      this.stage.style.setProperty("--danger-level", danger.toFixed(2));
      this.stage.style.setProperty("--wind-speed", (1 + danger * 0.85).toFixed(2));
    }

    _resizeCanvas() {
      if (!this.canvas || !this.stage) return;
      const rect = this.stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      this.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      if (this.ctx) this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _seedParticles(type) {
      const count = this.reducedMotion ? 0 : (window.innerWidth <= 640 ? 12 : 22);
      const w = this.stage?.clientWidth || 800;
      const h = this.stage?.clientHeight || 295;
      this.particles = Array.from({ length: count }, () => ({
        type,
        x: Math.random() * w,
        y: Math.random() * h,
        size: 2.5 + Math.random() * 4,
        vx: (Math.random() - 0.35) * 0.65,
        vy: type === "fireflies" ? (Math.random() - 0.5) * 0.35 : 0.25 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2
      }));
    }

    _startLoop() {
      if (this.rafId || this.reducedMotion) return;
      const tick = () => {
        this._drawParticles();
        this.rafId = window.requestAnimationFrame(tick);
      };
      this.rafId = window.requestAnimationFrame(tick);
    }

    _drawParticles() {
      if (!this.ctx || !this.stage) return;
      const w = this.stage.clientWidth;
      const h = this.stage.clientHeight;
      this.ctx.clearRect(0, 0, w, h);

      for (const p of this.particles) {
        p.phase += 0.03;
        p.x += p.vx + Math.sin(p.phase) * 0.35;
        p.y += p.vy;
        if (p.x > w + 12) p.x = -12;
        if (p.x < -12) p.x = w + 12;
        if (p.y > h + 12) { p.y = -10; p.x = Math.random() * w; }
        if (p.y < -12) p.y = h + 10;

        this.ctx.save();
        if (p.type === "leaves") {
          this.ctx.fillStyle = "rgba(130, 198, 86, 0.72)";
          this.ctx.translate(p.x, p.y);
          this.ctx.rotate(Math.sin(p.phase));
          this.ctx.beginPath();
          this.ctx.ellipse(0, 0, p.size * 1.4, p.size * 0.7, 0, 0, Math.PI * 2);
          this.ctx.fill();
        } else if (p.type === "petals") {
          this.ctx.fillStyle = "rgba(255, 174, 212, 0.82)";
          this.ctx.translate(p.x, p.y);
          this.ctx.rotate(p.phase);
          this.ctx.beginPath();
          this.ctx.ellipse(0, 0, p.size * 1.3, p.size * 0.75, 0, 0, Math.PI * 2);
          this.ctx.fill();
        } else if (p.type === "fireflies") {
          const glow = 0.4 + Math.sin(p.phase * 1.6) * 0.4;
          this.ctx.fillStyle = `rgba(185, 255, 198, ${Math.max(0.15, glow)})`;
          this.ctx.beginPath();
          this.ctx.arc(p.x, p.y, p.size * 0.75, 0, Math.PI * 2);
          this.ctx.fill();
        } else if (p.type === "dust") {
          this.ctx.fillStyle = "rgba(255, 224, 178, 0.36)";
          this.ctx.beginPath();
          this.ctx.arc(p.x, p.y, p.size * 0.85, 0, Math.PI * 2);
          this.ctx.fill();
        } else {
          this.ctx.fillStyle = "rgba(240, 248, 255, 0.24)";
          this.ctx.beginPath();
          this.ctx.ellipse(p.x, p.y, p.size * 4.5, p.size * 1.3, 0, 0, Math.PI * 2);
          this.ctx.fill();
        }
        this.ctx.restore();
      }
    }

    _bindParallax() {
      if (!this.stage || this.reducedMotion) return;
      this.stage.addEventListener("pointermove", ev => {
        if (ev.pointerType !== "mouse") return;
        const rect = this.stage.getBoundingClientRect();
        const nx = (ev.clientX - rect.left) / rect.width - 0.5;
        if (this.backdropLayer) {
          this.backdropLayer.style.transform = `translate3d(${(-nx * 14).toFixed(1)}px, 0, 0) scale(1.03)`;
        }
        if (this.foregroundLayer) {
          this.foregroundLayer.style.transform = `translate3d(${(-nx * 24).toFixed(1)}px, 0, 0) scale(1.04)`;
        }
      }, { passive: true });

      this.stage.addEventListener("pointerleave", () => {
        if (this.backdropLayer) this.backdropLayer.style.transform = "translate3d(0,0,0)";
        if (this.foregroundLayer) this.foregroundLayer.style.transform = "translate3d(0,0,0)";
      }, { passive: true });
    }
  }

  return new SceneEngine();
})();

// --------------------------------------------------------------------------
// 3. CONFIGURAÇÕES, TEMA ESCURO E MODAIS
// --------------------------------------------------------------------------
function syncSettings() {
  const toggle = $("#darkModeToggle");
  if (toggle) toggle.checked = document.body.classList.contains("dark-mode");
}

try {
  document.body.classList.toggle("dark-mode", localStorage.getItem("capy-dark-mode") === "1");
} catch (err) {}

$("#settingsOpen")?.addEventListener("click", () => {
  $("#settingsBackdrop")?.classList.remove("hidden");
  syncSettings();
});

$("#settingsClose")?.addEventListener("click", () => {
  $("#settingsBackdrop")?.classList.add("hidden");
});

$("#darkModeToggle")?.addEventListener("change", e => {
  document.body.classList.toggle("dark-mode", e.target.checked);
  try {
    localStorage.setItem("capy-dark-mode", e.target.checked ? "1" : "0");
  } catch (err) {}
});

$("#settingsBackdrop")?.addEventListener("click", e => {
  if (e.target.id === "settingsBackdrop") $("#settingsBackdrop").classList.add("hidden");
});

// --------------------------------------------------------------------------
// 4. FLUXO PRINCIPAL DA PARTIDA (SOLO E HISTÓRIA)
// --------------------------------------------------------------------------
document.querySelectorAll("[data-back]").forEach(b => {
  b.onclick = () => {
    if (b.dataset.back === "home" && onlineMode && socket) socket.disconnect();
    screen(b.dataset.back);
  };
});

$("#brandHome").onclick = e => {
  e.preventDefault();
  screen("home");
};

$("#playLocal").onclick = () => {
  onlineMode = false;
  storyPhase = null;
  screen("difficulty");
};

document.querySelectorAll(".level").forEach(b => {
  b.onclick = () => {
    level = b.dataset.level;
    document.querySelectorAll(".level").forEach(x => x.classList.toggle("selected", x === b));
  };
});

$("#startGame").onclick = async () => {
  await loadPlayerState();
  await loadStorySaves();
  renderScenarioPicker();
  screen("scenarios");
};

$("#guessForm").addEventListener("submit", e => {
  e.preventDefault();
  submitGuess();
});

$("#again").onclick = () => {
  onlineMode = false;
  screen("difficulty");
};

$("#toHome").onclick = () => {
  if (socket) socket.disconnect();
  socket = null;
  onlineMode = false;
  screen("home");
};

$("#refresh").onclick = loadRecords;

function startLocal() {
  player = "Jogador";
  game = {
    level,
    remaining: chances[level],
    attempts: 0,
    target: Math.floor(Math.random() * 100) + 1,
    used: [],
    done: false
  };
  resetGameUI(false);

  if (storyPhase) {
    const entry = storyLevels.find(x => x.chapter === storyPhase.chapter && x.phase === storyPhase.phase);
    const ch = chapterData[storyPhase.chapter - 1];
    CapivarinhaScenes.setScene(entry?.scene || "forest", {
      animate: false,
      label: `Capítulo ${storyPhase.chapter} • ${ch ? ch.title : ""}`
    });
  } else {
    const sc = soloScenarios.find(x => x.id === selectedScenario) || soloScenarios[0];
    CapivarinhaScenes.setScene(sc.scene, {
      animate: false,
      label: `Modo Solo • ${sc.title}`
    });
    $("#storyIntro").classList.add("hidden");
  }

  screen("game");
  $("#guessInput").focus();
}

function resetGameUI(online) {
  const track = $("#raceTrack");
  const car = $("#trackCar");
  const capy = $("#trackCapy");
  CapivarinhaScenes.ensureMounted();

  track.classList.remove("danger", "celebrate", "approaching", "near", "online-defeated");
  track.style.setProperty("--danger-level", "0");

  car.classList.remove("car-lunge");
  car.style.transition = "none";
  car.style.left = "5%";
  car.style.opacity = "1";

  capy.onerror = null;
  capy.classList.remove("saved", "online-defeated", "capy-alarm");
  capy.style.transform = "";
  capy.style.opacity = "1";
  capy.style.filter = "";
  capy.src = equippedCapyImage();
  capy.alt = "Capivarinha";

  void car.offsetWidth;
  car.style.transition = "";

  $("#resultCharacter").src = equippedCapyImage();
  $("#resultCharacter").alt = "Capivarinha";
  $("#rematchPanel")?.remove();

  $("#modeLabel").textContent = online ? "MODO ONLINE · SALA " + roomCode : "MODO SOLO";
  $("#difficultyLabel").textContent = names[game.level];
  $("#remaining").textContent = game.remaining;
  $("#attemptLabel").textContent = "0 palpites";
  $("#message").textContent = "A capivarinha precisa de você. Qual é seu palpite?";
  $("#hintBox").className = "hint-box";
  $("#hintBox").textContent = "💡 Digite um número entre 1 e 100 para começar.";
  $("#guessHistory").innerHTML = "";
  $("#guessInput").disabled = false;
  $("#guessButton").disabled = false;
  $("#guessInput").value = "";
  $("#onlineTurn").classList.toggle("hidden", !online);
  $("#encouragement").textContent = "Cada palpite aproxima você do resgate.";
}

function submitGuess() {
  if (!game || game.done) return;
  const input = $("#guessInput");
  const n = Number(input.value);
  if (!Number.isInteger(n) || n < 1 || n > 100) {
    notify("Digite um número inteiro de 1 a 100.");
    input.focus();
    return;
  }
  if (game.used.includes(n)) {
    notify("Você já tentou esse número.");
    input.select();
    return;
  }
  if (onlineMode) {
    if (!socket || !socket.connected) {
      notify("Conexão com a sala perdida.");
      return;
    }
    socket.emit("room_guess", { code: roomCode, value: n });
    input.value = "";
    return;
  }
  applyGuess(n);
}

function addHistory(n) {
  const chip = document.createElement("span");
  chip.className = "guess-chip";
  chip.textContent = n;
  $("#guessHistory").prepend(chip);
}

function moveCar() {
  const maxChances = Math.max(1, chances[game.level]);
  const progress = Math.min(1, game.attempts / maxChances);
  const track = $("#raceTrack");
  const car = $("#trackCar");
  const capy = $("#trackCapy");
  const nextLeft = Math.min(70, 5 + progress * 65);

  car.style.left = nextLeft + "%";
  car.classList.remove("car-lunge");
  void car.offsetWidth;
  car.classList.add("car-lunge");

  track.classList.toggle("approaching", progress >= 0.25);
  track.classList.toggle("near", progress >= 0.55);
  CapivarinhaScenes.setTension(game.remaining, maxChances);

  if (progress >= 0.55) {
    capy.src = equippedDesperateImage();
    capy.alt = "Capivarinha assustada com a aproximação do carro";
    capy.classList.add("capy-alarm");
  }
  if (game.remaining <= 1) {
    track.classList.add("danger", "near");
    capy.src = equippedDesperateImage();
    capy.alt = "Capivarinha desesperada";
    capy.classList.add("capy-alarm");
    $("#encouragement").textContent = "⚠️ Última chance! O carro está muito perto!";
  } else {
    $("#encouragement").textContent = progress >= 0.55
      ? "⚠️ O carro está chegando muito perto! Pense bem!"
      : "O carro está se aproximando. Pense bem no próximo palpite.";
  }
}

function applyGuess(n) {
  if (game.done || game.used.includes(n)) return;
  game.used.push(n);
  game.attempts++;
  game.remaining--;
  addHistory(n);
  $("#remaining").textContent = game.remaining;
  $("#attemptLabel").textContent = game.attempts + " palpite(s)";
  $("#guessInput").value = "";

  if (n === game.target) {
    $("#hintBox").className = "hint-box hint-high";
    $("#hintBox").textContent = "🎉 ACERTOU! Você encontrou o número secreto!";
    $("#message").textContent = "Você conseguiu! A capivarinha está a salvo!";
    finish(true);
    return;
  }

  const hint = n > game.target ? "high" : "low";
  $("#hintBox").className = "hint-box " + (hint === "high" ? "hint-high" : "hint-low");
  $("#hintBox").textContent = hint === "high"
    ? "⬇️ O número secreto é MENOR. Tente um valor mais baixo!"
    : "⬆️ O número secreto é MAIOR. Tente um valor mais alto!";
  $("#message").textContent = hint === "high"
    ? "Ainda não chegou! Tente um valor menor."
    : "Está chegando perto! Tente um valor maior.";

  moveCar();
  if (game.remaining <= 0) {
    finish(false);
    return;
  }
  $("#guessInput").focus();
}

async function finish(won) {
  if (game.done) return;
  // O modo da partida é a fonte confiável para identificar uma revanche online.
  // A variável onlineMode também é usada pela navegação e pode ser alterada ao sair de telas.
  const isOnlineGame = onlineMode || game.mode === "dupla" || game.mode === "versus";
  if (isOnlineGame) onlineMode = true;
  game.done = true;
  $("#guessInput").disabled = true;
  $("#guessButton").disabled = true;

  if (won) {
    $("#resultCharacter").src = equippedCapyImage();
    $("#resultCharacter").alt = "Capivarinha salva";
    $("#trackCapy").src = equippedCapyImage();
    $("#trackCapy").classList.add("saved");
    $("#raceTrack").classList.remove("danger", "near");
    $("#raceTrack").classList.add("celebrate");
    $("#trackCar").style.left = "5%";
    CapivarinhaScenes.setTension(1, 1);
  } else {
    $("#resultCharacter").src = equippedDeathImage();
    $("#resultCharacter").alt = "Lápide da Capivarinha";
    const grave = $("#trackCapy");
    grave.onerror = () => {
      grave.onerror = null;
      grave.src = "/static/icons/morte.png";
    };
    grave.src = equippedDeathImage();
    grave.alt = "Lápide da Capivarinha";
    $("#trackCar").style.left = "84%";
    $("#raceTrack").classList.add("danger");
    if (onlineMode) {
      grave.classList.remove("capy-alarm", "saved");
      $("#raceTrack").classList.add("online-defeated");
    }
  }

  const versusLoss = (onlineMode || game.mode === "versus") && game.mode === "versus" && !won;
  $("#resultEyebrow").textContent = versusLoss ? "FIM DE JOGO" : won ? "MISSÃO CONCLUÍDA" : "FIM DA MISSÃO";
  $("#resultTitle").textContent = versusLoss
    ? "VOCÊ PERDEU"
    : won ? "Você salvou a Capivarinha!" : "O carro chegou primeiro!";
  $("#resultText").textContent = versusLoss
    ? "O adversário encontrou o número secreto antes de você. A partida terminou."
    : won
      ? "Que coragem! Você descobriu o número " + game.target + " e salvou nossa amiga."
      : "Suas chances acabaram. O número secreto era " + game.target + ". A capivarinha precisa de uma nova tentativa!";

  $("#resultAttempts").textContent = game.attempts;
  $("#resultDifficulty").textContent = names[game.level];
  $("#resultNumber").textContent = game.target;
  $("#resultConfetti").textContent = won ? "🎉 ✨ 🎊 🌟 🎉" : "💚 🌿 💚";

  const nextButton = $("#nextStory");
  nextButton.classList.add("hidden");
  nextButton.textContent = "AVANÇAR PARA A PRÓXIMA ETAPA →";
  $("#again").textContent = storyPhase ? "TENTAR ESTA ETAPA NOVAMENTE" : "JOGAR NOVAMENTE";

  if (won && !isOnlineGame) {
    if (storyPhase) {
      const done = { ...storyPhase };
      try {
        const marker = done.chapter + "-" + done.phase;
        if (!selectedSave.completed_phases.includes(marker)) {
          selectedSave.completed_phases.push(marker);
          await persistStorySave();
          await stateAction({
            action: "reward",
            reward_id: "story-slot-" + selectedSave.slot + "-" + marker,
            coins: 100,
            xp: 50
          });
          await loadPlayerState();
          renderShop();
          renderProfile();
        }
        storyPhase = null;
        renderStory();
        const ni = storyLevels.findIndex(x => !selectedSave.completed_phases.includes(x.chapter + "-" + x.phase));
        if (ni >= 0) {
          const nx = storyLevels[ni];
          nextButton.textContent = "AVANÇAR PARA ETAPA " + (ni + 1) + " →";
          nextButton.classList.remove("hidden");
          nextButton.onclick = () => startStoryPhase(nx.chapter, nx.phase);
          $("#rewardNote").textContent = "Etapa concluída! +100 Capicoins e +50 XP. A próxima etapa foi desbloqueada!";
        } else {
          $("#rewardNote").textContent = "Jornada concluída! A Capivarinha encontrou seu novo lar!";
          try {
            await stateAction({ action: "complete_story" });
            renderShop();
            renderProfile();
            $("#rewardNote").textContent += " A Capivarinha Dourada foi desbloqueada!";
            notify("🏆 Capivarinha Dourada desbloqueada!");
          } catch (unlockError) {
            $("#rewardNote").textContent += " Não foi possível liberar a Capivarinha Dourada: " + unlockError.message;
          }
          nextButton.textContent = "VER JORNADA CONCLUÍDA";
          nextButton.classList.remove("hidden");
          nextButton.onclick = () => {
            renderStory();
            screen("story");
          };
        }
      } catch (err) {
        $("#rewardNote").textContent = "Não foi possível salvar esta etapa: " + err.message;
        nextButton.textContent = "VOLTAR AO MAPA";
        nextButton.classList.remove("hidden");
        nextButton.onclick = async () => {
          await loadPlayerState();
          renderStory();
          screen("story");
        };
      }
    } else {
      try {
        await stateAction({
          action: "reward",
          reward_id: "game-" + Date.now(),
          coins: game.attempts === 1 ? 50 : 30,
          xp: 25
        });
        $("#rewardNote").textContent = "Você ganhou " + (game.attempts === 1 ? 50 : 30) + " Capicoins e 25 XP!";
      } catch (err) {
        $("#rewardNote").textContent = "Vitória registrada, mas a recompensa não pôde ser salva: " + err.message;
      }
    }
  } else {
    $("#rewardNote").textContent = "Toda tentativa faz parte da aventura.";
    if (storyPhase) {
      const retry = { ...storyPhase };
      $("#again").onclick = () => startStoryPhase(retry.chapter, retry.phase);
    } else {
      storyPhase = null;
    }
  }

  if (isOnlineGame) {
    $("#again").classList.add("hidden");
    $("#toHome").textContent = "SAIR";
    $("#toHome").classList.remove("hidden");
    showRematchPanel();
  } else {
    $("#again").classList.remove("hidden");
    $("#toHome").textContent = "VOLTAR AO MENU";
    try {
      await fetch("/api/records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          player,
          difficulty: game.level,
          result: won ? "vitória" : "derrota",
          attempts: game.attempts
        })
      });
    } catch (e) {}
    await loadRecords();
  }
  screen("result");
}

async function loadRecords() {
  try {
    const r = await fetch("/api/records");
    if (!r.ok) throw Error();
    const rows = await r.json();
    $("#recordsList").innerHTML = rows.length
      ? rows.map(x => "<div class='record-row'><b>" + safe(x.player) + "</b><span>" + (names[x.difficulty] || safe(x.difficulty)) + "</span><span>" + x.attempts + " palpite(s)</span><strong>" + (x.result === "vitória" ? "🏆 Vitória" : "❌ Derrota") + "</strong></div>").join("")
      : "<p class='empty-records'>Sua primeira missão está esperando!</p>";
  } catch (e) {
    $("#recordsList").textContent = "Entre na sua conta para ver seu desempenho.";
  }
}

// --------------------------------------------------------------------------
// 5. MODO ONLINE / MULTIPLAYER (SOCKET.IO)
// --------------------------------------------------------------------------
function showRematchPanel() {
  let panel = $("#rematchPanel");
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "rematchPanel";
    panel.className = "online-card";
    $("#result").querySelector(".result").appendChild(panel);
  }
  panel.innerHTML =
    "<h2>Continuar juntos?</h2><p>Escolham se querem jogar outra rodada na mesma sala.</p>" +
    (isRoomHost ? '<label for="rematchMode">Próximo modo (criador)</label><select id="rematchMode"><option value="dupla">🤝 Dupla</option><option value="versus">⚔️ Versus</option></select>' : "") +
    '<p id="rematchStatus">Aguardando confirmação dos jogadores.</p><button class="primary full" id="confirmRematch">CONTINUAR JUNTOS</button>';

  // O botão SAIR permanece no HTML da tela de resultado.
  // Não o mova para dentro do painel: resetGameUI remove o painel na revanche,
  // e isso também removeria o botão, impedindo a próxima tela de resultado.
  const exitButton = $("#toHome");
  if (exitButton) {
    exitButton.textContent = "SAIR";
    exitButton.classList.remove("hidden");
  }

  const select = $("#rematchMode");
  if (select) {
    select.value = game.mode || "dupla";
    select.disabled = false;
  }
  $("#confirmRematch").onclick = () => {
    const mode = $("#rematchMode") ? $("#rematchMode").value : game.mode;
    socket.emit("rematch_confirm", { code: roomCode, mode });
    $("#confirmRematch").disabled = true;
    $("#rematchStatus").textContent = "Você confirmou. Aguardando o parceiro…";
  };
}

function setOnlineTurn(currentTurn, isMyTurn = null) {
  if (!onlineMode || !game || game.mode !== "dupla") return;
  const mine = isMyTurn === null ? currentTurn === player : Boolean(isMyTurn);
  $("#guessInput").disabled = !mine;
  $("#guessButton").disabled = !mine;
  $("#onlineTurn").classList.remove("hidden");
  $("#onlineTurn").textContent = mine ? "Sua vez! Faça um palpite." : "Vez de " + (currentTurn || "outro jogador") + ". Aguarde.";
}

function renderRoomLobby(r) {
  const box = $("#roomStatus");
  box.classList.remove("hidden");
  const players = r.players.map((p, i) => "<li><b>" + safe(p.name) + "</b> <small>" + (p.is_me ? "Você" : (i === 0 ? "Criador" : "Convidado")) + "</small></li>").join("");
  box.innerHTML =
    "<h2>Sala " + safe(r.code) + "</h2>" +
    "<p>" + (r.mode === "versus" ? "⚔️ Versus" : "🤝 Dupla") + " · " + safe(names[r.difficulty] || r.difficulty) + "</p>" +
    "<p>🗺️ Pista: " + safe((soloScenarios.find(s => s.id === r.scenario) || soloScenarios[1]).title) + "</p>" +
    "<p>Código para compartilhar: <strong>" + safe(r.code) + "</strong></p>" +
    "<h3>Jogadores (" + r.players.length + "/2)</h3><ul>" + players + (r.players.length < 2 ? "<li>Aguardando outro jogador entrar...</li>" : "") + "</ul>" +
    (r.is_host ? '<button type="button" class="primary full" id="startRoom" ' + (r.players.length < 2 ? "disabled" : "") + '>INICIAR PARTIDA</button>' : "<p>Aguardando o criador iniciar a partida…</p>");
  const start = $("#startRoom");
  if (start) start.onclick = () => socket.emit("start_room", { code: roomCode });
}

function runWhenConnected(action) {
  if (typeof io === "undefined") {
    notify("Biblioteca online indisponível. Verifique a conexão.");
    return;
  }
  if (socket && socket.connected) {
    action();
    return;
  }
  if (roomActionPending) return;
  roomActionPending = true;
  connect();
  if (!socket) {
    roomActionPending = false;
    return;
  }
  const run = () => {
    if (!roomActionPending) return;
    roomActionPending = false;
    action();
  };
  socket.once("connect", run);
  socket.once("connect_error", () => {
    roomActionPending = false;
    notify("Não foi possível conectar ao servidor.");
  });
}

$("#createRoom").onclick = () => {
  player = $("#hostName").value.trim() || "Jogador";
  runWhenConnected(() => socket.emit("create_room", {
    name: player,
    difficulty: $("#onlineLevel").value,
    mode: $("#onlineMode").value,
    scenario: $("#onlineScenario").value
  }));
};

$("#joinRoom").onclick = () => {
  player = $("#guestName").value.trim() || "Jogador 2";
  const code = $("#roomCode").value.trim().toUpperCase();
  if (code.length !== 5) {
    notify("Digite o código de 5 caracteres.");
    return;
  }
  runWhenConnected(() => socket.emit("join_room", { name: player, code }));
};

$("#roomCode").addEventListener("input", e => {
  e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
});

function connect() {
  if (socket) return;
  if (typeof io === "undefined") {
    notify("Biblioteca online indisponível. Verifique a conexão.");
    return;
  }
  socket = io();
  socket.on("connect", () => notify("Conectado ao servidor!"));
  socket.on("connect_error", () => notify("Não foi possível conectar ao servidor."));
  socket.on("room_error", d => notify(d.message));
  socket.on("room_created", r => { roomCode = r.code; isRoomHost = !!r.is_host; renderRoomLobby(r); });
  socket.on("room_joined", r => { roomCode = r.code; isRoomHost = !!r.is_host; renderRoomLobby(r); screen("online"); });

  socket.on("game_start", r => {
    roomCode = r.code;
    isRoomHost = !!r.is_host;
    onlineMode = true;
    storyPhase = null;
    game = { level: r.difficulty, remaining: r.remaining, attempts: 0, used: [], done: false, mode: r.mode };
    resetGameUI(true);
    $("#storyIntro").classList.add("hidden");
    const onlineTrack = soloScenarios.find(s => s.id === r.scenario) || soloScenarios[1];
    CapivarinhaScenes.setScene(onlineTrack.scene, {
      animate: false,
      label: `Modo Online (${r.mode === "versus" ? "Versus" : "Dupla"}) • ${onlineTrack.title} • Sala ${r.code}`
    });
    screen("game");
    $("#message").textContent = r.mode === "versus"
      ? "Versus iniciado! Cada jogador joga no próprio ritmo."
      : "Parceiro conectado! Salvem a Capivarinha juntos.";
    if (r.mode === "dupla") setOnlineTurn(r.current_turn);
    notify(r.mode === "versus" ? "Valendo! Quem acertar primeiro vence." : "Parceiro conectado! Boa missão!");
  });

  socket.on("room_update", r => {
    if (r.status === "waiting") renderRoomLobby(r);
    if (r.status === "playing") {
      $("#roomStatus").classList.add("hidden");
      if (game && !game.done && r.mode === "dupla") {
        $("#remaining").textContent = r.remaining;
        $("#attemptLabel").textContent = r.attempts + " palpite(s) compartilhados";
        setOnlineTurn(r.current_turn);
      }
    }
  });

  socket.on("rematch_update", d => {
    const status = $("#rematchStatus");
    if (status) {
      status.textContent = "Confirmações: " + d.confirmed.length + "/" + d.total + ". Modo escolhido: " + (d.mode === "dupla" ? "Dupla" : "Versus") + ".";
    }
  });

  socket.on("rematch_started", r => {
    roomCode = r.code;
    onlineMode = true;
    game = { level: r.difficulty, remaining: r.remaining, attempts: 0, used: [], done: false, mode: r.mode };
    $("#rematchPanel")?.remove();
    resetGameUI(true);
    const onlineTrack = soloScenarios.find(s => s.id === r.scenario) || soloScenarios[1];
    CapivarinhaScenes.setScene(onlineTrack.scene, {
      animate: true,
      label: `Revanche (${r.mode === "versus" ? "Versus" : "Dupla"}) • ${onlineTrack.title} • Sala ${r.code}`
    });
    screen("game");
    $("#message").textContent = "Nova rodada iniciada!";
    if (r.mode === "dupla") setOnlineTurn(r.current_turn, r.is_my_turn);
    notify("Os dois confirmaram! Boa partida!");
  });

  socket.on("room_partner_left", d => {
    notify(d.message);
    $("#message").textContent = d.message;
    $("#guessInput").disabled = true;
    $("#guessButton").disabled = true;
  });

  socket.on("room_guess_result", d => {
    if (!game || game.done) return;
    onlineMode = true;
    game.mode = d.mode;
    if (d.mode === "versus") {
      if (d.is_my_guess) {
        game.remaining = d.player_remaining;
        game.attempts = d.attempts;
        game.used.push(d.value);
        $("#remaining").textContent = d.player_remaining;
        $("#attemptLabel").textContent = d.attempts + " palpite(s) seus";
        if (d.player_out) {
          $("#guessInput").disabled = true;
          $("#guessButton").disabled = true;
          $("#message").textContent = "Você ficou sem chances. Aguardando o adversário terminar…";
          $("#resultEyebrow").textContent = "FIM DE JOGO";
          $("#resultTitle").textContent = "Suas chances acabaram!";
          $("#resultText").textContent = "Você não conseguiu encontrar o número secreto. Aguarde o resultado do adversário.";
          $("#rewardNote").textContent = "⏳ Aguardando adversário…";
          $("#resultAttempts").textContent = game.attempts;
          $("#resultDifficulty").textContent = names[game.level];
          $("#resultNumber").textContent = d.target ?? "—";
          $("#resultConfetti").textContent = "💚 🌿 💚";
          $("#resultCharacter").src = equippedDeathImage();
          $("#resultCharacter").alt = "Lápide da Capivarinha";
          const grave = $("#trackCapy");
          grave.onerror = () => { grave.onerror = null; grave.src = "/static/icons/morte.png"; };
          grave.src = equippedDeathImage();
          grave.alt = "Lápide da Capivarinha";
          grave.classList.remove("capy-alarm", "saved");
          $("#raceTrack").classList.add("online-defeated", "danger", "near");
          $("#trackCar").classList.remove("car-lunge");
          $("#trackCar").style.left = "84%";
          $("#encouragement").textContent = "O carro passou. Aguarde o resultado do adversário.";
          $("#again").classList.add("hidden");
          $("#toHome").textContent = "SAIR";
          $("#toHome").classList.remove("hidden");
          screen("result");
        } else {
          $("#guessInput").disabled = false;
          $("#guessButton").disabled = false;
          $("#message").textContent = "Sua vez! Continue tentando.";
        }
      }
    } else {
      game.remaining = d.remaining;
      game.attempts = d.attempts;
      game.used.push(d.value);
      $("#remaining").textContent = d.remaining;
      $("#attemptLabel").textContent = d.attempts + " palpite(s) compartilhados";
      $("#message").textContent = d.player + " tentou " + d.value + ".";
      if (d.result === "continue") setOnlineTurn(d.current_turn, d.is_my_turn);
    }

    if (d.mode !== "versus" || d.is_my_guess) addHistory(d.value);

    if (d.result === "vitória" || d.result === "derrota") {
      game.target = d.target;
      game.done = false;
      const won = d.result === "vitória" && (d.mode !== "versus" || d.winner === player);
      if (d.mode === "versus") {
        if (d.winner) {
          $("#hintBox").textContent = d.winner === player ? "🏆 Você venceu o Versus!" : "🏆 " + d.winner + " venceu o Versus.";
          $("#message").textContent = d.winner === player ? "Você venceu!" : d.winner + " venceu! Você perdeu.";
        } else {
          $("#hintBox").textContent = "As chances dos dois acabaram.";
          $("#message").textContent = "Vocês perderam.";
        }
      } else {
        $("#hintBox").textContent = d.result === "vitória" ? "🎉 Número encontrado!" : "As chances acabaram.";
        $("#message").textContent = d.result === "vitória" ? "Vocês salvaram a Capivarinha!" : "A missão terminou.";
      }
      finish(won);
      return;
    }

    const showOwnFeedback = d.mode !== "versus" || d.is_my_guess;
    if (showOwnFeedback) {
      $("#hintBox").className = "hint-box " + (d.hint === "menor" ? "hint-high" : "hint-low");
      $("#hintBox").textContent = d.hint === "menor" ? "⬇️ O número secreto é MENOR." : "⬆️ O número secreto é MAIOR.";
      if (d.mode === "versus" && d.is_my_guess && d.player_out) {
        $("#hintBox").textContent = "⏳ Suas chances acabaram. Aguarde o adversário.";
      }
      if (!(d.mode === "versus" && d.is_my_guess && d.player_out)) moveCar();
    }
  });
}

// --------------------------------------------------------------------------
// 6. DADOS DO MODO HISTÓRIA, CATÁLOGO DE SKINS E CENÁRIOS SOLO
// --------------------------------------------------------------------------
let loggedUser = null;
let playerState = {
  coins: 0,
  xp: 0,
  level: 1,
  chapter: 1,
  completed_phases: [],
  inventory: ["capy_classic"],
  equipped: "capy_classic",
  achievements: []
};
let catalog = {};

const chapterData = [
  {
    id: 1,
    title: "O Chamado da Floresta",
    desc: "A Capivarinha precisa encontrar uma nova toca. Siga as pistas, atravesse a mata e descubra a saída da floresta.",
    emoji: "🌳",
    scene: "forest",
    levels: [
      ["A toca perdida", "A antiga toca ficou para trás. Encontre a primeira pista entre as árvores e comece a jornada.", "🌱"],
      ["Pegadas na trilha", "Pegadas misteriosas indicam o caminho. Observe as dicas e descubra para onde seguir.", "🐾"],
      ["A ponte de madeira", "Uma ponte liga a floresta à estrada. Resolva o último desafio desta região para atravessar.", "🪵"]
    ]
  },
  {
    id: 2,
    title: "A Estrada dos Viajantes",
    desc: "A Capivarinha chegou a uma estrada movimentada. Ela precisa encontrar um viajante, recuperar o mapa e atravessar com segurança.",
    emoji: "🛣️",
    scene: "road",
    levels: [
      ["A placa misteriosa", "Uma placa antiga indica três caminhos diferentes. Descubra o número que revela a direção certa.", "🪧"],
      ["O mapa do viajante", "Um viajante perdeu parte do mapa no posto da estrada. Ajude a Capivarinha a recuperar a rota.", "🗺️"],
      ["A travessia da estrada", "O caminho está movimentado e esta é a última etapa da região. Pense com atenção para chegar ao outro lado.", "🚦"]
    ]
  },
  {
    id: 3,
    title: "O Segredo do Rio Azul",
    desc: "Depois da estrada, um rio bloqueia a passagem. A Capivarinha precisa encontrar a balsa e descobrir como atravessar.",
    emoji: "🌊",
    scene: "river",
    levels: [
      ["A margem escondida", "Marcas na margem indicam onde começa a passagem secreta. Encontre a primeira pista.", "🐚"],
      ["A balsa antiga", "A balsa está parada e só seguirá viagem quando o código correto for descoberto.", "⛵"],
      ["O caminho da correnteza", "A correnteza está forte. Supere o desafio e alcance a outra margem.", "💧"]
    ]
  },
  {
    id: 4,
    title: "A Subida da Serra",
    desc: "Do outro lado do rio começa uma longa subida. A trilha fica mais estreita e exige cada vez mais atenção.",
    emoji: "⛰️",
    scene: "mountain",
    levels: [
      ["A trilha dos pinheiros", "Encontre a direção certa entre as árvores e comece a subida.", "🌲"],
      ["A passagem estreita", "As pedras escondem a pista para atravessar a passagem. Escolha seus palpites com cuidado.", "🪨"]
    ]
  },
  {
    id: 5,
    title: "O Vale do Novo Lar",
    desc: "A Capivarinha finalmente encontrou o vale. Um último desafio a separa da nova casa e do reencontro com sua família.",
    emoji: "🏡",
    scene: "valley",
    levels: [
      ["Um lar para a Capivarinha", "A etapa final! Supere o último desafio e conclua a jornada da Capivarinha.", "🏆"]
    ]
  }
];

const storyLevels = chapterData.flatMap(ch => ch.levels.map((v, i) => ({
  chapter: ch.id,
  phase: i + 1,
  title: v[0],
  text: v[1],
  emoji: v[2],
  scene: ch.scene
})));

const storyDifficulties = [
  "muito-facil", "muito-facil", "facil",
  "facil", "facil", "normal",
  "normal", "normal", "normal",
  "dificil", "dificil",
  "muito-dificil"
];

const fallbackItems = {
  capy_classic: { name: "Clássica", category: "Capivarinhas", price: 0, emoji: "🐾", image: "/static/icons/capivarinha.png", desperate_image: "/static/icons/desperada.png", death_image: "/static/icons/morte.png", type: "skin" },
  capy_explorer: { name: "Exploradora", category: "Capivarinhas", price: 180, emoji: "🧭", image: "/static/icons/exploradora/exploradora.png", desperate_image: "/static/icons/exploradora/exploradora_desesperada.png", death_image: "/static/icons/exploradora/morte_exploradora.png", type: "skin" },
  capy_magic: { name: "Mágica", category: "Capivarinhas", price: 300, emoji: "🎩", image: "/static/icons/magica/magica.png", desperate_image: "/static/icons/magica/magica_desperada.png", death_image: "/static/icons/magica/morte_magica.png", type: "skin" },
  capy_clown: { name: "Palhaço", category: "Capivarinhas", price: 280, emoji: "🤡", image: "/static/icons/palhaça/palhaça.png", desperate_image: "/static/icons/palhaça/palhaça_desesperada.png", death_image: "/static/icons/palhaça/morte_palhaça.png", type: "skin" },
  capy_green: { name: "Sapo", category: "Capivarinhas", price: 350, emoji: "🐸", image: "/static/icons/sapo/sapo.png", desperate_image: "/static/icons/sapo/sapo_desperado.png", death_image: "/static/icons/sapo/morte_sapo.png", type: "skin" },
  capy_forest: { name: "Floresta", category: "Capivarinhas", price: 260, emoji: "🌿", image: "/static/icons/floresta/floresta.png", desperate_image: "/static/icons/floresta/floresta_desesperada.png", death_image: "/static/icons/floresta/morte_floresta.png", type: "skin" },
  capy_gamer: { name: "Gamer", category: "Capivarinhas", price: 400, emoji: "🎮", image: "/static/icons/Gamer/gamer.png", desperate_image: "/static/icons/Gamer/gamer_desperada.png", death_image: "/static/icons/Gamer/morte_gamer.png", type: "skin" },
  capy_aquatic: { name: "Aquática", category: "Capivarinhas", price: 450, emoji: "🌊", image: "/static/icons/aquatica/aquatica.png", desperate_image: "/static/icons/aquatica/aquatica_desesperada.png", death_image: "/static/icons/aquatica/morte_aquatica.png", type: "skin" },
  capy_climber: { name: "Escaladora de Montanhas", category: "Capivarinhas", price: 500, emoji: "⛰️", image: "/static/icons/exploradora_de_montanhas/montanha.png", desperate_image: "/static/icons/exploradora_de_montanhas/montanha_desesperada.png", death_image: "/static/icons/exploradora_de_montanhas/morte_montanha.png", type: "skin" },
  capy_br: { name: "Brazuka", category: "Capivarinhas", price: 700, emoji: "🇧🇷", image: "/static/icons/brazuka/brazuka.png", desperate_image: "/static/icons/brazuka/brazuka_desesperada.png", death_image: "/static/icons/brazuka/morte_brazuka.png", type: "skin" },
  capy_golden: { name: "Dourada", category: "Capivarinhas", price: 0, emoji: "✨", image: "/static/icons/dourada/dourada.png", desperate_image: "/static/icons/dourada/desperada_dourada.png", death_image: "/static/icons/dourada/morte_dourada.png", type: "skin", unlock: "story_complete" }
};

const soloScenarios = [
  { id: "classic", title: "Campo Clássico", emoji: "🌿", desc: "O cenário original para começar sua aventura.", unlock: 0, scene: "classic" },
  { id: "forest", title: "Floresta Encantada", emoji: "🌳", desc: "Desbloqueado ao concluir o Capítulo 1.", unlock: 1, scene: "forest" },
  { id: "road", title: "Estrada dos Viajantes", emoji: "🛣️", desc: "Desbloqueado ao concluir o Capítulo 2.", unlock: 2, scene: "road" },
  { id: "river", title: "Rio Azul", emoji: "🌊", desc: "Desbloqueado ao concluir o Capítulo 3.", unlock: 3, scene: "river" },
  { id: "mountain", title: "Serra Ventosa", emoji: "⛰️", desc: "Desbloqueado ao concluir o Capítulo 4.", unlock: 4, scene: "mountain" },
  { id: "valley", title: "Vale do Novo Lar", emoji: "🏡", desc: "Desbloqueado ao concluir o Capítulo 5.", unlock: 5, scene: "valley" }
];

function scenarioUnlocked(s) {
  if (s.unlock === 0) return true;
  // Os capítulos são concluídos nos saves do Modo História.
  // Basta um save da conta ter todas as etapas do capítulo concluídas.
  return storySaves.some(save =>
    chapterData[s.unlock - 1].levels.every((_, i) =>
      (save.completed_phases || []).includes(s.unlock + "-" + (i + 1))
    )
  );
}

function renderScenarioPicker() {
  $("#scenarioProgress").textContent = "Cenários conquistados: " + soloScenarios.filter(scenarioUnlocked).length + " de " + soloScenarios.length;
  $("#scenarioGrid").innerHTML = soloScenarios.map(s => {
    const unlocked = scenarioUnlocked(s);
    const selected = selectedScenario === s.id;
    return "<button class='scenario-card " + (unlocked ? "unlocked" : "locked") + (selected ? " selected" : "") + "' data-scenario='" + s.id + "' " + (!unlocked ? "disabled" : "") + "><span class='scenario-art'>" + s.emoji + "</span><b>" + s.title + "</b><small>" + (unlocked ? (s.unlock === 0 ? "Disponível desde o início" : "Cenário desbloqueado") : "🔒 " + s.desc) + "</small></button>";
  }).join("");
  document.querySelectorAll("[data-scenario]").forEach(b => {
    b.onclick = () => {
      selectedScenario = b.dataset.scenario;
      startLocal();
    };
  });
}

// --------------------------------------------------------------------------
// 7. PROGRESSO DO JOGADOR, LOJA E PERFIL
// --------------------------------------------------------------------------
async function loadPlayerState() {
  if (!loggedUser) {
    catalog = fallbackItems;
    return;
  }
  try {
    const r = await fetch("/api/state");
    const d = await r.json();
    if (!r.ok) throw Error(d.error || "Não foi possível carregar o perfil.");
    playerState = d;
    catalog = d.items || fallbackItems;
    if (!playerState.inventory.includes("capy_classic")) playerState.inventory.push("capy_classic");
    if (!playerState.equipped || playerState.equipped === "default") playerState.equipped = "capy_classic";
    applyEquippedCapy();
  } catch (e) {
    notify(e.message);
  }
}

function equippedSkin() {
  return catalog[playerState.equipped] || catalog.capy_classic || fallbackItems.capy_classic;
}
function equippedCapyImage() { return equippedSkin().image || "/static/icons/capivarinha.png"; }
function equippedDesperateImage() { return equippedSkin().desperate_image || "/static/icons/desperada.png"; }
function equippedDeathImage() { return equippedSkin().death_image || "/static/icons/morte.png"; }

function applyEquippedCapy() {
  const src = equippedCapyImage();
  ["#trackCapy", "#resultCharacter"].forEach(sel => {
    const el = $(sel);
    if (el) el.src = src;
  });
}

async function stateAction(payload) {
  if (!loggedUser) throw Error("Entre na sua conta para salvar o progresso.");
  const r = await fetch("/api/state", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const d = await r.json();
  if (!r.ok) throw Error(d.error || "Não foi possível salvar.");
  playerState = d;
  catalog = d.items || catalog;
  return d;
}

function capyPreview(item) {
  return item.image
    ? "<img src='" + safe(item.image) + "' alt='" + safe(item.name) + "'>"
    : "<span class='skin-placeholder' aria-hidden='true'>" + safe(item.emoji || "🐾") + "</span>";
}

function renderShop() {
  const skins = Object.entries(catalog).filter(([id, item]) => item.type === "skin" && (!item.unlock || playerState.inventory.includes(id)));
  const current = catalog[playerState.equipped] || catalog.capy_classic;
  $("#shopBalance").innerHTML = "<b>🪙 " + playerState.coins + " Capicoins</b><span>⭐ Nível " + playerState.level + " · " + playerState.xp + " XP</span>";

  const card = ([id, item]) => {
    const owned = playerState.inventory.includes(id);
    const equipped = playerState.equipped === id;
    return "<article class='shop-card skin-card " + (owned ? "owned" : "") + (equipped ? " equipped" : "") + "'><div class='item-art'>" + capyPreview(item) + "</div><span class='eyebrow'>" + safe(item.category) + "</span><h3>" + safe(item.name) + "</h3><p class='skin-note'>" + (equipped ? "✓ Visual equipado" : owned ? "Na sua coleção" : item.price + " Capicoins") + "</p><button class='" + (owned ? "secondary" : "primary") + "' data-item='" + id + "' " + (!owned && playerState.coins < item.price ? "disabled" : "") + ">" + (equipped ? "Em uso" : owned ? "Equipar" : "Comprar · " + item.price + " 🪙") + "</button></article>";
  };

  $("#shopItems").innerHTML =
    "<section class='wardrobe-current shop-featured'><div class='wardrobe-preview'>" + capyPreview(current) + "</div><div class='wardrobe-current-info'><span class='eyebrow'>SEU VISUAL ATUAL</span><h2>" + safe(current.name) + "</h2><p>Esta é a capivarinha que acompanha você nas partidas.</p><span class='wardrobe-equipped-tag'>✓ Equipada</span></div></section>" +
    "<div class='shop-section'><div class='shop-section-heading'><div><span class='eyebrow'>LOJA E COLEÇÃO</span><h2>Suas capivarinhas</h2><p>Compre novos visuais com Capicoins ou equipe uma skin que já desbloqueou.</p></div><span class='shop-count'>" + skins.length + " opções</span></div><div class='shop-grid'>" + skins.map(card).join("") + "</div></div>";

  document.querySelectorAll("[data-item]").forEach(b => {
    b.onclick = async () => {
      const id = b.dataset.item;
      try {
        if (!playerState.inventory.includes(id)) {
          await stateAction({ action: "buy", item: id });
          notify("Nova capivarinha desbloqueada!");
        } else {
          await stateAction({ action: "equip", item: id });
          notify("Capivarinha equipada!");
        }
        applyEquippedCapy();
        renderShop();
      } catch (e) {
        notify(e.message);
      }
    };
  });
}

function renderProfile() {
  const phases = playerState.completed_phases || [];
  const completedLevels = storyLevels.filter(x => phases.includes(x.chapter + "-" + x.phase)).length;
  const totalLevels = storyLevels.length;
  const progress = Math.round(completedLevels / totalLevels * 100);
  const completedChapters = chapterData.filter(ch =>
    ch.levels.every((_, i) => phases.includes(ch.id + "-" + (i + 1)))
  ).length;
  const campaignDone = completedLevels === totalLevels;
  const chapterLabel = campaignDone
    ? "🏆 Campanha concluída · 5/5 capítulos"
    : "📖 Capítulo " + Math.min(5, completedChapters + 1) + "/5";
  const ownedSkins = Object.keys(catalog).filter(id =>
    catalog[id].type === "skin" && (playerState.inventory || []).includes(id)
  ).length;

  $("#profileContent").innerHTML =
    "<div class='profile-stat'><b>🪙 " + playerState.coins + "</b><small>Capicoins</small></div>" +
    "<div class='profile-stat'><b>⭐ Nível " + playerState.level + "</b><small>" + playerState.xp + " XP</small></div>" +
    "<div class='profile-stat'><b>" + chapterLabel + "</b><small>" + completedChapters + " capítulos completos</small></div>" +
    "<div class='profile-stat'><b>🎒 " + ownedSkins + "</b><small>Capivarinhas na coleção</small></div>" +
    "<div class='profile-campaign'><div><b>Progresso da campanha</b><strong>" + completedLevels + "/" + totalLevels + " etapas · " + progress + "%</strong></div><div class='profile-progress-track'><span style='width:" + progress + "%'></span></div></div>";

  const hasAchievement = id => (playerState.achievements || []).includes(id);
  const chapterDone = id => chapterData[id - 1].levels.every((_, i) => phases.includes(id + "-" + (i + 1)));
  const badges = [
    ["🏆 Primeira Vitória", "Conclua sua primeira etapa ou vença uma partida.", hasAchievement("first_win") || completedLevels > 0],
    ["🌳 Explorador da Floresta", "Conclua o Capítulo 1.", chapterDone(1)],
    ["🛣️ Viajante Experiente", "Conclua o Capítulo 2.", chapterDone(2)],
    ["🌊 Segredos Revelados", "Conclua o Capítulo 3.", chapterDone(3)],
    ["⛰️ No Topo da Serra", "Conclua o Capítulo 4.", chapterDone(4)],
    ["🏡 Novo Lar", "Conclua o Capítulo 5.", chapterDone(5)],
    ["🌟 A Grande Jornada", "Conclua todas as 12 etapas da história.", campaignDone || hasAchievement("story_complete")],
    ["✨ Lenda Dourada", "Desbloqueie a Capivarinha Dourada.", (playerState.inventory || []).includes("capy_golden")],
    ["🎒 Colecionador", "Tenha 3 capivarinhas diferentes.", ownedSkins >= 3],
    ["💎 Mestre da Coleção", "Tenha 6 capivarinhas diferentes.", ownedSkins >= 6],
    ["🚀 Veterano", "Alcance o nível 5.", playerState.level >= 5],
    ["🪙 Cofre Cheio", "Acumule 1.000 Capicoins.", playerState.coins >= 1000]
  ];
  const unlockedCount = badges.filter(b => b[2]).length;
  $("#achievementList").innerHTML =
    "<div class='achievement-summary'>🏅 " + unlockedCount + " de " + badges.length + " conquistas desbloqueadas</div>" +
    badges.map(([label, desc, unlocked]) =>
      "<article class='achievement-card " + (unlocked ? "unlocked" : "") + "'><b>" + label + "</b><small>" + desc + "</small><span>" + (unlocked ? "✓ Desbloqueada" : "🔒 Bloqueada") + "</span></article>"
    ).join("");
}

async function refreshHub() {
  try { await loadStorySaves(); } catch (e) { console.warn(e); }
  await loadPlayerState();
  renderStory();
  renderShop();
  renderProfile();
}

// --------------------------------------------------------------------------
// 8. SAVES, CUTSCENE E MAPA DO MODO HISTÓRIA
// --------------------------------------------------------------------------
async function loadStorySaves() {
  const r = await fetch("/api/story-saves");
  if (!r.ok) throw Error("Falha ao carregar saves.");
  storySaves = await r.json();
  if (selectedSave) selectedSave = storySaves.find(s => s.slot === selectedSave.slot) || null;
  renderStory();
}

async function persistStorySave() {
  if (!selectedSave) throw Error("Selecione um save.");
  const r = await fetch("/api/story-saves", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(selectedSave)
  });
  const d = await r.json();
  if (!r.ok) throw Error(d.error || "Falha ao salvar.");
  selectedSave = d;
  storySaves = storySaves.filter(s => s.slot !== d.slot).concat(d).sort((x, y) => x.slot - y.slot);
  renderStory();
}

async function createStorySave(slot) {
  selectedSave = { slot, name: "Aventura " + slot, completed_phases: [] };
  await persistStorySave();
  playCutscene();
}

async function deleteStorySave(slot) {
  if (!confirm("Excluir o save " + slot + " permanentemente?")) return;
  const r = await fetch("/api/story-saves/" + slot, { method: "DELETE" });
  if (!r.ok) throw Error("Falha ao excluir.");
  storySaves = storySaves.filter(s => s.slot !== slot);
  if (selectedSave?.slot === slot) selectedSave = null;
  renderStory();
}

function renderStory() {
  const host = $("#storySaves");
  if (!host) return;
  host.innerHTML =
    "<div class='save-heading'><b>💾 Seus saves · " + storySaves.length + "/3</b><small>Até três aventuras por conta</small></div>" +
    "<div class='save-grid'>" + [1, 2, 3].map(n => {
      const s = storySaves.find(x => x.slot === n);
      return "<article class='save-card " + (selectedSave?.slot === n ? "selected" : "") + "'><b>ESPAÇO " + n + "</b>" +
        (s
          ? "<strong>" + safe(s.name) + "</strong><small>" + storyLevels.filter(x => s.completed_phases.includes(x.chapter + "-" + x.phase)).length + "/" + storyLevels.length + " etapas" + (storyLevels.every(x => s.completed_phases.includes(x.chapter + "-" + x.phase)) ? " · Jornada concluída 🏆" : "") + "</small><button data-load='" + n + "' class='primary'>" + (storyLevels.every(x => s.completed_phases.includes(x.chapter + "-" + x.phase)) ? "VER JORNADA CONCLUÍDA" : "CONTINUAR") + "</button><button data-delete='" + n + "' class='secondary'>EXCLUIR</button>"
          : "<strong>Espaço vazio</strong><small>Comece uma aventura</small><button data-new='" + n + "' class='primary'>NOVO JOGO</button>") +
        "</article>";
    }).join("") + "</div>";

  host.querySelectorAll("[data-new]").forEach(x => x.onclick = () => createStorySave(+x.dataset.new).catch(e => notify(e.message)));
  host.querySelectorAll("[data-load]").forEach(x => x.onclick = () => {
    selectedSave = storySaves.find(s => s.slot === +x.dataset.load);
    renderStory();
    screen("storyMap");
  });
  host.querySelectorAll("[data-delete]").forEach(x => x.onclick = () => deleteStorySave(+x.dataset.delete).catch(e => notify(e.message)));

  const phases = selectedSave?.completed_phases || [];
  const total = storyLevels.length;
  const done = storyLevels.filter(x => phases.includes(x.chapter + "-" + x.phase)).length;
  const next = storyLevels.findIndex(x => !phases.includes(x.chapter + "-" + x.phase));
  const pct = Math.round((done / total) * 100);

  $("#storyProgress").innerHTML = selectedSave
    ? "<b>" + safe(selectedSave.name) + " · " + done + " de " + total + " etapas · " + pct + "%</b>"
    : "<p>Selecione um save para jogar.</p>";

  $("#chapterMap").innerHTML = selectedSave
    ? "<div class='story-chapter-grid'>" + chapterData.map(ch => {
      const count = ch.levels.filter((_, i) => phases.includes(ch.id + "-" + (i + 1))).length;
      const items = ch.levels.map((v, i) => {
        const n = storyLevels.findIndex(x => x.chapter === ch.id && x.phase === i + 1);
        const ok = phases.includes(ch.id + "-" + (i + 1));
        const unlocked = ok || n === next;
        return "<button class='story-phase-item " + (ok ? "is-complete" : unlocked ? "is-current" : "is-locked") + "' " + (!unlocked ? "disabled" : "") + " data-chapter='" + ch.id + "' data-phase='" + (i + 1) + "'><span class='story-phase-number'>" + (ok ? "✓" : i + 1) + "</span><span class='story-phase-copy'><b>" + safe(v[0]) + "</b><small>" + safe(names[storyDifficulties[n]]) + "</small></span><span class='story-phase-action'>" + (ok ? "Concluída" : unlocked ? "Jogar etapa" : "Bloqueada") + "</span></button>";
      }).join("");
      return "<article class='story-chapter-card story-scene-" + ch.scene + "'><header class='story-chapter-header'><span class='story-chapter-art'>" + ch.emoji + "</span><div><h2>" + safe(ch.title) + "</h2><small>" + count + "/" + ch.levels.length + " etapas</small></div></header><p>" + safe(ch.desc) + "</p><div class='story-phase-list'>" + items + "</div></article>";
    }).join("") + "</div>"
    : "";

  document.querySelectorAll(".story-phase-item.is-current,.story-phase-item.is-complete").forEach(x => {
    x.onclick = () => startStoryPhase(+x.dataset.chapter, +x.dataset.phase);
  });
}

const cutsceneScenes = [
  ["https://images.unsplash.com/vector-1776132950307-ad87fed25240?auto=format&fit=crop&fm=jpg&q=80&w=1400", "A floresta está em perigo", "Uma antiga estrada ameaça a tranquilidade do vale onde a Capivarinha vive."],
  ["/static/images/cutscene-missao.svg", "Uma missão inesperada", "Ao encontrar pegadas misteriosas perto de sua toca, ela decide descobrir o que está acontecendo."],
  ["https://cdn.displate.com/artwork/857x1200/2025-06-27/fc11c4be-673b-4ead-bbb1-fb5613c887e2.jpg", "A jornada começa agora", "Novos caminhos, desafios e amizades aguardam. Ajude a Capivarinha a encontrar um novo lar!"]
];
let cutsceneIndex = 0;

function drawCutscene() {
  const s = cutsceneScenes[cutsceneIndex];
  $("#cutsceneArt").src = s[0];
  $("#cutsceneArt").alt = s[1];
  $("#cutsceneTitle").textContent = s[1];
  $("#cutsceneText").textContent = s[2];
  $("#cutsceneCount").textContent = "CENA " + (cutsceneIndex + 1) + " DE 3";
  $("#cutsceneNext").textContent = cutsceneIndex === 2 ? "COMEÇAR →" : "CONTINUAR →";
}

function playCutscene() {
  cutsceneIndex = 0;
  drawCutscene();
  $("#storyCutscene").classList.remove("hidden");
}

function closeCutscene() {
  $("#storyCutscene").classList.add("hidden");
}

$("#cutsceneSkip")?.addEventListener("click", closeCutscene);
$("#cutsceneNext")?.addEventListener("click", () => {
  if (cutsceneIndex < 2) {
    cutsceneIndex++;
    drawCutscene();
  } else {
    closeCutscene();
    screen("storyMap");
  }
});
$("#backToSaves")?.addEventListener("click", () => screen("story"));

function startStoryPhase(chapter, phase) {
  const entry = storyLevels.find(x => x.chapter === chapter && x.phase === phase);
  if (!entry || !selectedSave) return;
  const done = selectedSave.completed_phases || [];
  const idx = storyLevels.findIndex(x => x.chapter === chapter && x.phase === phase);
  const first = storyLevels.findIndex(x => !done.includes(x.chapter + "-" + x.phase));
  if (!done.includes(chapter + "-" + phase) && idx !== first) {
    notify("Conclua as etapas anteriores primeiro.");
    return;
  }

  storyPhase = { chapter, phase };
  level = storyDifficulties[storyLevels.indexOf(entry)];
  onlineMode = false;
  startLocal();

  $("#modeLabel").textContent = "MODO HISTÓRIA · " + entry.title.toUpperCase();
  $("#storyIntro").classList.remove("hidden");
  $("#storyIntro").className = "story-intro scene-" + entry.scene;
  $("#storyIntroChapter").textContent = "CAPÍTULO " + chapter + " · NÍVEL " + phase + " DE " + chapterData[chapter - 1].levels.length;
  $("#storyIntroTitle").textContent = entry.title;
  $("#storyIntroText").textContent = entry.text;
  $("#message").textContent = "Ajude a Capivarinha a avançar nesta jornada!";
}

// --------------------------------------------------------------------------
// 9. CONTAS DE JOGADOR (LOGIN E CADASTRO)
// --------------------------------------------------------------------------
async function authRequest(url, data) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
  const d = await r.json();
  if (!r.ok) throw Error(d.error || "Não foi possível concluir.");
  return d;
}

function setAuthTab(which) {
  const login = which === "login";
  $("#loginForm").classList.toggle("hidden", !login);
  $("#registerForm").classList.toggle("hidden", login);
  $("#showLogin").classList.toggle("active", login);
  $("#showRegister").classList.toggle("active", !login);
}

function updateAccountUI() {
  const b = $("#accountButton");
  const w = $("#accountWelcome");
  const headerUser = $("#headerUser");
  if (loggedUser) {
    headerUser.textContent = "Olá, " + loggedUser.name;
    b.textContent = "Sair";
    headerUser.classList.remove("hidden");
    w.classList.remove("hidden");
    w.innerHTML = "<b>Olá, " + safe(loggedUser.name) + "!</b><span>Conta de " + (loggedUser.role === "admin" ? "administrador" : "jogador") + "</span>" +
      (loggedUser.role === "admin" ? "<button class='secondary' id='openAdmin'>Painel administrativo</button>" : "");
    const a = $("#openAdmin");
    if (a) a.onclick = loadAdminPanel;
  } else {
    headerUser.textContent = "";
    headerUser.classList.add("hidden");
    b.textContent = "Entrar / Criar conta";
    w.classList.add("hidden");
    w.textContent = "";
  }
}

async function initAccount() {
  $("#showLogin").onclick = () => setAuthTab("login");
  $("#showRegister").onclick = () => setAuthTab("register");
  document.querySelectorAll("[data-toggle]").forEach(b => {
    b.onclick = () => {
      const el = $("#" + b.dataset.toggle);
      el.type = el.type === "password" ? "text" : "password";
    };
  });

  $("#accountButton").onclick = async () => {
    if (loggedUser) {
      try {
        await authRequest("/api/auth/logout", {});
        loggedUser = null;
        playerState = { coins: 0, xp: 0, level: 1, chapter: 1, completed_phases: [], inventory: ["capy_classic"], equipped: "capy_classic", achievements: [] };
        updateAccountUI();
        notify("Você saiu da conta.");
      } catch (e) {
        notify(e.message);
      }
    } else {
      setAuthTab("login");
      screen("auth");
    }
  };

  $("#loginForm").onsubmit = async e => {
    e.preventDefault();
    const f = $("#loginFeedback");
    f.textContent = "Entrando...";
    try {
      const d = await authRequest("/api/auth/login", {
        email: $("#loginEmail").value,
        password: $("#loginPassword").value
      });
      loggedUser = d.user;
      await loadPlayerState();
      updateAccountUI();
      f.textContent = "";
      screen("home");
      notify("Login realizado!");
    } catch (err) {
      f.textContent = err.message;
    }
  };

  $("#registerForm").onsubmit = async e => {
    e.preventDefault();
    const f = $("#registerFeedback");
    if ($("#registerPassword").value !== $("#registerConfirm").value) {
      f.textContent = "As senhas não coincidem.";
      return;
    }
    f.textContent = "Criando conta...";
    try {
      const d = await authRequest("/api/auth/register", {
        name: $("#registerName").value,
        email: $("#registerEmail").value,
        password: $("#registerPassword").value
      });
      loggedUser = d.user;
      await loadPlayerState();
      updateAccountUI();
      f.textContent = "";
      screen("home");
      notify("Conta criada com sucesso!");
    } catch (err) {
      f.textContent = err.message;
    }
  };

  try {
    const r = await fetch("/api/auth/me");
    const d = await r.json();
    loggedUser = d.user;
    if (loggedUser) await loadPlayerState();
  } catch (e) {}
  updateAccountUI();
}

async function requireAccount() {
  if (loggedUser) return true;
  setAuthTab("login");
  screen("auth");
  notify("Entre ou crie uma conta para acessar esse modo.");
  return false;
}

// --------------------------------------------------------------------------
// 10. PAINEL ADMINISTRATIVO E INICIALIZAÇÃO
// --------------------------------------------------------------------------
async function adminRequest(url, method = "GET", body = null) {
  const options = { method, headers: { "Content-Type": "application/json" } };
  if (body !== null) options.body = JSON.stringify(body);
  const r = await fetch(url, options);
  const d = await r.json();
  if (!r.ok) throw Error(d.error || "Não foi possível concluir a operação.");
  return d;
}

function adminDialog({ title, description = "", fields = [], confirmText = "Salvar", danger = false, info = null }) {
  return new Promise(resolve => {
    const overlay = document.createElement("div");
    overlay.className = "admin-dialog-backdrop";
    const fieldHtml = fields.map(f => {
      const value = safe(f.value ?? "");
      if (f.type === "select") {
        return "<label>" + safe(f.label) + "<select name='" + safe(f.name) + "'>" + f.options.map(o => "<option value='" + safe(o.value) + "' " + (String(o.value) === String(f.value) ? "selected" : "") + ">" + safe(o.label) + "</option>").join("") + "</select></label>";
      }
      return "<label>" + safe(f.label) + "<input name='" + safe(f.name) + "' type='" + (f.type || "text") + "' value='" + value + "' " + (f.min !== undefined ? "min='" + f.min + "'" : "") + " " + (f.max !== undefined ? "max='" + f.max + "'" : "") + " required></label>";
    }).join("");

    overlay.innerHTML = "<section class='admin-dialog' role='dialog' aria-modal='true'><button class='admin-dialog-x' type='button' aria-label='Fechar'>×</button><span class='eyebrow'>PAINEL ADMINISTRATIVO</span><h2>" + safe(title) + "</h2><p>" + safe(description) + "</p>" + (info ? "<div class='admin-dialog-info'>" + safe(info) + "</div>" : "") + "<form class='admin-dialog-form'>" + fieldHtml + "<div class='admin-dialog-actions'><button type='button' class='secondary admin-cancel'>Cancelar</button><button type='submit' class='" + (danger ? "admin-danger" : "primary") + "'>" + safe(confirmText) + "</button></div></form></section>";
    document.body.appendChild(overlay);
    const close = value => { overlay.remove(); resolve(value); };
    overlay.addEventListener("click", e => {
      if (e.target === overlay || e.target.closest(".admin-dialog-x") || e.target.closest(".admin-cancel")) close(null);
    });
    overlay.querySelector("form").addEventListener("submit", e => {
      e.preventDefault();
      close(Object.fromEntries(new FormData(e.currentTarget).entries()));
    });
    const first = overlay.querySelector("input,select");
    if (first) first.focus();
  });
}

async function loadAdminPanel() {
  if (!loggedUser || loggedUser.role !== "admin") return;
  try {
    const [summary, players, games] = await Promise.all([
      adminRequest("/api/admin/summary"),
      adminRequest("/api/admin/players"),
      adminRequest("/api/admin/games")
    ]);
    $("#adminSummary").innerHTML =
      "<article><b>" + summary.total_users + "</b><span>Contas</span></article>" +
      "<article><b>" + summary.players + "</b><span>Jogadores</span></article>" +
      "<article><b>" + summary.admins + "</b><span>Administradores</span></article>" +
      "<article><b>" + summary.games + "</b><span>Partidas</span></article>";

    $("#adminPlayers").innerHTML = players.players.map(u =>
      "<article class='admin-player'><div class='admin-player-info'><b>" + safe(u.name) + "</b><span>" + safe(u.email) + "</span><small>" + (u.role === "admin" ? "Administrador" : "Jogador") + " · " + (u.is_active ? "Ativa" : "Bloqueada") + " · " + safe(u.created_at) + "</small></div><div class='admin-actions'><button class='admin-btn' data-admin-edit='" + u.id + "'>Editar dados</button><button class='admin-btn' data-admin-state='" + u.id + "'>Progresso / histórico</button><button class='admin-btn " + (u.is_active ? "admin-btn-warn" : "admin-btn-good") + "' data-admin-toggle='" + u.id + "'>" + (u.is_active ? "Bloquear" : "Desbloquear") + "</button><button class='admin-btn admin-btn-danger' data-admin-delete='" + u.id + "'>Excluir conta</button></div></article>"
    ).join("") || "<p class='admin-empty'>Nenhuma conta cadastrada.</p>";

    $("#adminGames").innerHTML = games.games.map(g =>
      "<article class='admin-game'><div><b>#" + g.id + " · " + safe(g.player) + "</b><span>" + safe(g.difficulty) + " · " + safe(g.result) + " · " + g.attempts + " palpites</span><small>" + safe(g.created_at) + "</small></div><button class='admin-btn admin-btn-danger' data-game-delete='" + g.id + "'>Excluir partida</button></article>"
    ).join("") || "<p class='admin-empty'>Nenhuma partida registrada.</p>";
    screen("admin");
  } catch (e) {
    notify(e.message);
  }
}

$("#adminRefresh").onclick = loadAdminPanel;

$("#adminPlayers").addEventListener("click", async e => {
  const b = e.target.closest("button");
  if (!b) return;
  const id = b.dataset.adminEdit || b.dataset.adminState || b.dataset.adminToggle || b.dataset.adminDelete;
  if (!id) return;
  try {
    if (b.dataset.adminEdit) {
      const d = await adminRequest("/api/admin/players/" + id + "/state");
      const u = d.player;
      const values = await adminDialog({
        title: "Editar jogador",
        description: "Atualize os dados e as permissões desta conta.",
        fields: [
          { name: "name", label: "Nome", value: u.name },
          { name: "email", label: "E-mail", type: "email", value: u.email },
          { name: "role", label: "Tipo de conta", type: "select", value: u.role, options: [{ value: "player", label: "Jogador" }, { value: "admin", label: "Administrador" }] },
          { name: "is_active", label: "Status da conta", type: "select", value: String(u.is_active), options: [{ value: "1", label: "Ativa" }, { value: "0", label: "Bloqueada" }] }
        ]
      });
      if (!values) return;
      await adminRequest("/api/admin/players/" + id, "PATCH", {
        name: values.name,
        email: values.email,
        role: values.role,
        is_active: values.is_active === "1"
      });
      notify("Dados da conta atualizados.");
    } else if (b.dataset.adminToggle) {
      const d = await adminRequest("/api/admin/players/" + id + "/state");
      const u = d.player;
      const active = !u.is_active;
      const ok = await adminDialog({
        title: active ? "Desbloquear conta?" : "Bloquear conta?",
        description: active ? "O jogador poderá entrar novamente no jogo." : "O jogador perderá o acesso até ser desbloqueado.",
        confirmText: active ? "Desbloquear" : "Bloquear",
        danger: !active,
        fields: []
      });
      if (ok === null) return;
      await adminRequest("/api/admin/players/" + id, "PATCH", {
        name: u.name,
        email: u.email,
        role: u.role,
        is_active: active
      });
      notify(active ? "Conta desbloqueada." : "Conta bloqueada.");
    } else if (b.dataset.adminDelete) {
      const ok = await adminDialog({
        title: "Excluir conta permanentemente?",
        description: "Essa ação remove a conta e o progresso associado. Não poderá ser desfeita.",
        confirmText: "Excluir conta",
        danger: true,
        fields: []
      });
      if (ok === null) return;
      await adminRequest("/api/admin/players/" + id, "DELETE");
      notify("Conta excluída.");
    } else if (b.dataset.adminState) {
      const d = await adminRequest("/api/admin/players/" + id + "/state");
      const st = d.state;
      const values = await adminDialog({
        title: "Progresso do jogador",
        description: "Edite os dados de jogo. As fases devem usar o formato capítulo-etapa.",
        fields: [
          { name: "coins", label: "Capicoins", type: "number", min: 0, max: 10000000, value: st.coins },
          { name: "xp", label: "Experiência (XP)", type: "number", min: 0, max: 10000000, value: st.xp },
          { name: "chapter", label: "Capítulo atual (1 a 5)", type: "number", min: 1, max: 5, value: st.chapter },
          { name: "phases", label: "Fases concluídas", value: st.completed_phases.join(",") }
        ]
      });
      if (!values) return;
      const phases = values.phases.trim() ? values.phases.split(",").map(x => x.trim()).filter(Boolean) : [];
      await adminRequest("/api/admin/players/" + id + "/state", "PUT", {
        coins: Number(values.coins),
        xp: Number(values.xp),
        chapter: Number(values.chapter),
        completed_phases: phases
      });
      const history = d.history.map(g => "#" + g.id + " · " + g.difficulty + " · " + g.result + " · " + g.attempts + " palpites · " + g.created_at).join("\n");
      await adminDialog({
        title: "Histórico de " + d.player.name,
        description: "Partidas registradas nesta conta.",
        confirmText: "Fechar",
        fields: [],
        info: history || "Nenhuma partida vinculada."
      });
      notify("Progresso atualizado.");
    }
    await loadAdminPanel();
  } catch (err) {
    notify(err.message);
  }
});

$("#adminGames").addEventListener("click", async e => {
  const b = e.target.closest("[data-game-delete]");
  if (!b) return;
  const ok = await adminDialog({
    title: "Excluir partida?",
    description: "O registro desta partida será removido permanentemente.",
    confirmText: "Excluir partida",
    danger: true,
    fields: []
  });
  if (ok === null) return;
  try {
    await adminRequest("/api/admin/games/" + b.dataset.gameDelete, "DELETE");
    notify("Partida excluída.");
    await loadAdminPanel();
  } catch (err) {
    notify(err.message);
  }
});

$("#openStory").onclick = async () => {
  if (!await requireAccount()) return;
  await refreshHub();
  screen("story");
};

$("#openShop").onclick = async () => {
  if (!await requireAccount()) return;
  await refreshHub();
  screen("shop");
};

$("#openProfile").onclick = async () => {
  if (!await requireAccount()) return;
  await refreshHub();
  screen("profile");
};

$("#openOnline").onclick = async () => {
  if (!await requireAccount()) return;
  onlineMode = true;
  screen("online");
  connect();
};

// Inicialização única
initAccount();
syncSettings();
loadRecords();