(() => {
  const TAU = Math.PI * 2;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function getPalette() {
    const isLight = document.documentElement.dataset.theme === "light";
    if (isLight) {
      return {
        isLight: true,
        bg: "#f4f7fc",
        bgInner: "#ffffff",
        grid: "rgba(15, 23, 42, 0.08)",
        gridStrong: "rgba(15, 23, 42, 0.18)",
        ink: "#0c1425",
        muted: "#5a6a82",
        cyan: "#0284c7",
        cyanBright: "#0369a1",
        cyanSoft: "rgba(2, 132, 199, 0.14)",
        cyanGlow: "rgba(2, 132, 199, 0.25)",
        amber: "#d97706",
        amberBright: "#b45309",
        amberSoft: "rgba(217, 119, 6, 0.15)",
        amberGlow: "rgba(217, 119, 6, 0.24)",
        flash: "rgba(2, 132, 199, 0.9)",
        horizonFill: "#0f172a",
        wedgeFill: "rgba(2, 132, 199, 0.12)",
      };
    }
    return {
      isLight: false,
      bg: "#050914",
      bgInner: "#0b1326",
      grid: "rgba(148, 179, 219, 0.09)",
      gridStrong: "rgba(148, 179, 219, 0.22)",
      ink: "#eef4ff",
      muted: "#7c8da8",
      cyan: "#38bdf8",
      cyanBright: "#67e8f9",
      cyanSoft: "rgba(56, 189, 248, 0.16)",
      cyanGlow: "rgba(56, 189, 248, 0.42)",
      amber: "#f59e0b",
      amberBright: "#fbbf24",
      amberSoft: "rgba(245, 158, 11, 0.16)",
      amberGlow: "rgba(245, 158, 11, 0.40)",
      flash: "rgba(255, 255, 255, 0.92)",
      horizonFill: "#03060d",
      wedgeFill: "rgba(56, 189, 248, 0.14)",
    };
  }

  /* Draw circular arc trajectory in magnetic field B_z */
  function traceCurvedTrack(ctx, ox, oy, angle, maxLen, curvature, progress, steps = 26) {
    const p = clamp(progress, 0, 1);
    if (p <= 0) return { x: ox, y: oy };
    const n = Math.max(2, Math.round(steps * p));
    const stepLen = (maxLen * p) / n;
    let x = ox;
    let y = oy;
    let theta = angle;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let i = 0; i < n; i++) {
      theta += curvature * stepLen;
      x += Math.cos(theta) * stepLen;
      y += Math.sin(theta) * stepLen;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    return { x, y };
  }

  /* ========================================================================
     01 // MPI & Double Parton Scattering (b_perp interactive)
     ======================================================================== */
  class MpiDpsSim {
    constructor() {
      this.seed = 101;
      this.bPerp = 0.48;
      this.manualB = null;
      this.pointerActive = false;
      this.cycle = 4.0;
      this.time = 1.4;
      this.reset(this.seed);
    }

    reset(seed = this.seed) {
      this.seed = seed;
      const rand = mulberry32(seed);
      const mkTracks = (count, isSecond) => {
        const list = [];
        for (let i = 0; i < count; i++) {
          const base = isSecond ? Math.PI * 0.22 : -Math.PI * 0.78;
          const spread = (rand() - 0.5) * 1.9 + (i % 2 === 0 ? 0 : Math.PI);
          list.push({
            angle: base + spread * 0.65,
            curvature: (rand() > 0.5 ? 1 : -1) * (0.0022 + rand() * 0.0042),
            lenScale: 0.36 + rand() * 0.24,
            speed: 0.72 + rand() * 0.38,
            delay: rand() * 0.14,
            width: 1.4 + rand() * 0.9,
          });
        }
        return list;
      };
      this.v1Tracks = mkTracks(6, false);
      this.v2Tracks = mkTracks(6, true);
      this.ueParticles = [];
      for (let i = 0; i < 14; i++) {
        this.ueParticles.push({
          angle: rand() * TAU,
          distScale: 0.12 + rand() * 0.38,
          offsetX: (rand() - 0.5) * 0.16,
          offsetY: (rand() - 0.5) * 0.22,
          r: 1.1 + rand() * 1.4,
          phase: rand() * TAU,
        });
      }
    }

    setPointer(nx, ny, active) {
      this.pointerActive = active;
      if (active) {
        this.manualB = clamp(0.18 + nx * 0.92, 0.18, 1.10);
      }
    }

    setParam(val) {
      this.manualB = clamp(val, 0.18, 1.10);
    }

    trigger() {
      this.time = 0.05;
      this.reset(this.seed + 17);
    }

    getStateSnapshotTime() {
      return 1.65;
    }

    getOverlapFraction() {
      const ratio = (this.bPerp - 0.18) / (1.10 - 0.18);
      return Math.round(clamp(92 - ratio * 74, 14, 96));
    }

    getHud() {
      return {
        topLeft: `b⊥ = ${this.bPerp.toFixed(2)} fm · OVERLAP ${this.getOverlapFraction()}%`,
        isAmber: this.bPerp < 0.36,
        bottomLeft: "MOVE: b⊥ · CLICK: COLLIDE",
      };
    }

    render(ctx, w, h, dt, _globalTime, pal, frozen = false) {
      if (!frozen) {
        this.time += dt;
        if (this.time >= this.cycle) {
          this.time %= this.cycle;
          this.reset(this.seed + 13);
        }
        if (this.manualB !== null && (this.pointerActive || this.lockParam)) {
          this.bPerp = lerp(this.bPerp, this.manualB, Math.min(1, dt * 10));
        } else if (!this.lockParam) {
          const target = 0.50 + Math.sin(_globalTime * 0.75) * 0.24;
          this.bPerp = lerp(this.bPerp, target, Math.min(1, dt * 3));
        }
      }

      const cx = w * 0.5;
      const cy = h * 0.5;
      const scale = Math.min(w, h);
      const maxLen = Math.max(w, h) * 0.48;
      const t = this.time;

      ctx.clearRect(0, 0, w, h);

      /* Transverse coordinate grid */
      ctx.save();
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      for (const frac of [0.22, 0.38]) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, scale * frac * 0.85, scale * frac * 1.05, 0, 0, TAU);
        ctx.stroke();
      }
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(w * 0.08, cy);
      ctx.lineTo(w * 0.92, cy);
      ctx.moveTo(cx, h * 0.08);
      ctx.lineTo(cx, h * 0.92);
      ctx.stroke();
      ctx.restore();

      /* Proton transverse density profiles & overlap */
      const sepPx = ((this.bPerp - 0.18) / (1.10 - 0.18)) * (scale * 0.28) + scale * 0.06;
      const dx = sepPx * 0.42;
      const dy = sepPx * 0.72;
      const v1x = cx - dx;
      const v1y = cy - dy * 0.58;
      const v2x = cx + dx;
      const v2y = cy + dy * 0.58;
      const protonR = scale * 0.31;

      const drawProton = (px, py, colorSoft, colorStroke) => {
        const g = ctx.createRadialGradient(px, py, 2, px, py, protonR);
        g.addColorStop(0, colorSoft);
        g.addColorStop(1, "transparent");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, protonR, 0, TAU);
        ctx.fill();

        ctx.save();
        ctx.strokeStyle = colorStroke;
        ctx.globalAlpha = 0.32;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(px, py, protonR * 0.78, 0, TAU);
        ctx.stroke();
        ctx.restore();
      };

      drawProton(cx - dx * 0.65, cy - dy * 0.22, pal.cyanSoft, pal.cyan);
      drawProton(cx + dx * 0.65, cy + dy * 0.22, pal.amberSoft, pal.amber);

      /* Phase 1: Incoming parton beams */
      const approach = clamp(t / 0.55, 0, 1);
      const impactTime = t - 0.55;

      const drawIncoming = (vx, vy, color) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.3;
        ctx.globalAlpha = impactTime < 0 ? 0.75 : clamp(1 - impactTime / 1.4, 0.18, 0.65);
        const startL = w * 0.06;
        const startR = w * 0.94;
        const prog = impactTime < 0 ? easeOutCubic(approach) : 1;
        ctx.beginPath();
        ctx.moveTo(startL, vy);
        ctx.lineTo(lerp(startL, vx, prog), vy);
        ctx.moveTo(startR, vy);
        ctx.lineTo(lerp(startR, vx, prog), vy);
        ctx.stroke();
        ctx.restore();
      };

      drawIncoming(v1x, v1y, pal.cyan);
      drawIncoming(v2x, v2y, pal.amber);

      /* Dimension line for b_perp */
      ctx.save();
      ctx.strokeStyle = pal.gridStrong;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(v1x, v1y);
      ctx.lineTo(v2x, v2y);
      ctx.stroke();
      ctx.fillStyle = pal.muted;
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      ctx.fillText("b⊥", (v1x + v2x) * 0.5 + 8, (v1y + v2y) * 0.5 + 3);
      ctx.restore();

      /* Underlying event soft particles */
      if (impactTime > 0) {
        const ueProg = clamp(impactTime / 2.8, 0, 1);
        const ueAlpha = Math.sin(ueProg * Math.PI) * 0.65;
        ctx.save();
        ctx.fillStyle = pal.muted;
        for (const p of this.ueParticles) {
          const r = ueProg * scale * p.distScale;
          const px = cx + p.offsetX * scale + Math.cos(p.angle) * r;
          const py = cy + p.offsetY * scale + Math.sin(p.angle) * r;
          ctx.globalAlpha = ueAlpha;
          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }

      /* Phase 2: Dual vertex impact shockwaves & outgoing curved tracks */
      const renderBurst = (vx, vy, tracks, color, glow) => {
        if (impactTime > 0) {
          const shock = clamp(impactTime / 0.85, 0, 1);
          if (shock < 1) {
            ctx.save();
            ctx.strokeStyle = color;
            ctx.globalAlpha = (1 - shock) * 0.65;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(vx, vy, 5 + shock * 28, 0, TAU);
            ctx.stroke();
            ctx.restore();
          }

          for (const tr of tracks) {
            const localT = clamp((impactTime - tr.delay) * tr.speed / 1.9, 0, 1);
            if (localT <= 0) continue;
            const fade = impactTime > 2.4 ? clamp(1 - (impactTime - 2.4) / 1.0, 0, 1) : 1;
            ctx.save();
            ctx.strokeStyle = color;
            ctx.lineWidth = tr.width;
            ctx.lineCap = "round";
            ctx.globalAlpha = 0.88 * fade;
            ctx.shadowColor = glow;
            ctx.shadowBlur = 8;
            const tip = traceCurvedTrack(
              ctx,
              vx,
              vy,
              tr.angle,
              maxLen * tr.lenScale,
              tr.curvature,
              easeOutCubic(localT)
            );
            ctx.fillStyle = pal.flash;
            ctx.beginPath();
            ctx.arc(tip.x, tip.y, 2.1, 0, TAU);
            ctx.fill();
            ctx.restore();
          }
        }

        /* Vertex core */
        ctx.save();
        ctx.fillStyle = color;
        ctx.shadowColor = glow;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(vx, vy, impactTime >= 0 && impactTime < 0.25 ? 5.2 : 3.8, 0, TAU);
        ctx.fill();
        ctx.restore();
      };

      renderBurst(v1x, v1y, this.v1Tracks, pal.cyan, pal.cyanGlow);
      renderBurst(v2x, v2y, this.v2Tracks, pal.amber, pal.amberGlow);
    }
  }

  /* ========================================================================
     02 // Monte Carlo Simulations & Exotic Hadrons (Tetra/Pentaquark)
     ======================================================================== */
  class ExoticHadronsSim {
    constructor() {
      this.eventNum = 1;
      this.cycle = 4.6;
      this.time = 2.4;
      this.pointer = { x: 0.5, y: 0.5, active: false };
      this.forcedMode = null; // null alternates, or 'tetra' / 'penta'
      this.reset(202);
    }

    reset(seed = 202) {
      this.seed = seed;
      const rand = mulberry32(seed);
      const isPenta = this.forcedMode ? this.forcedMode === "penta" : this.eventNum % 2 === 0;
      this.topology = isPenta ? "P_c (5q)" : "T_cs (4q)";
      const qCount = isPenta ? 5 : 4;
      this.quarks = [];
      for (let i = 0; i < qCount; i++) {
        const a = (i / qCount) * TAU + rand() * 0.45;
        this.quarks.push({
          startAngle: a,
          startDist: 0.28 + rand() * 0.08,
          coreAngle: (i / qCount) * TAU + 0.3,
          isHeavy: i < 2,
          label: i < 2 ? (i === 0 ? "c" : "c̄") : isPenta ? ["u", "u", "d"][i - 2] : i === 2 ? "s" : "q̄",
        });
      }

      const jetAngles = isPenta ? [-0.36, 0.14, 0.58] : [-0.32, 0.34];
      this.jets = jetAngles.map((baseAngle, idx) => {
        const angle = baseAngle + (rand() - 0.5) * 0.16;
        const tracks = [];
        const nTracks = 4 + Math.floor(rand() * 3);
        for (let k = 0; k < nTracks; k++) {
          tracks.push({
            angle: angle + (rand() - 0.5) * 0.28,
            curvature: (rand() - 0.5) * 0.0032,
            lenFrac: 0.62 + rand() * 0.34,
            speed: 0.85 + rand() * 0.35,
            isHeavy: idx === 0 ? k % 2 === 0 : rand() > 0.5,
            hitSize: 6 + Math.floor(rand() * 5),
          });
        }
        return {
          angle,
          pt: Math.round(18 + rand() * 44),
          tracks,
        };
      });
      this.hoveredJet = -1;
    }

    setPointer(nx, ny, active) {
      this.pointer = { x: nx, y: ny, active };
    }

    trigger() {
      this.eventNum += 1;
      this.time = 0.05;
      this.reset(this.seed + 31);
    }

    toggleTopology() {
      this.forcedMode = this.topology.startsWith("P_c") ? "tetra" : "penta";
      this.trigger();
    }

    getStateSnapshotTime() {
      return 2.85;
    }

    getHud() {
      const evtStr = String(this.eventNum).padStart(4, "0");
      const jetStr =
        this.hoveredJet >= 0 && this.jets[this.hoveredJet]
          ? ` · JET pT ${this.jets[this.hoveredJet].pt} GeV`
          : "";
      return {
        topLeft: `MC EVT #${evtStr} · ${this.topology}${jetStr}`,
        isAmber: this.topology.startsWith("P_c"),
        bottomLeft: "CLICK: NEW MC EVT · HOVER: JET pT",
      };
    }

    render(ctx, w, h, dt, globalTime, pal, frozen = false) {
      if (!frozen) {
        this.time += dt;
        if (this.time >= this.cycle) {
          this.time %= this.cycle;
          this.eventNum += 1;
          this.reset(this.seed + 29);
        }
      }

      const cx = w * 0.36;
      const cy = h * 0.5;
      const scale = Math.min(w, h);
      const t = this.time;

      ctx.clearRect(0, 0, w, h);

      /* Phase-space rings */
      ctx.save();
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      for (const r of [scale * 0.22, scale * 0.36]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();

      /* Determine hovered jet */
      this.hoveredJet = -1;
      if (this.pointer.active) {
        const px = this.pointer.x * w;
        const py = this.pointer.y * h;
        const pAngle = Math.atan2(py - cy, px - cx);
        let bestDist = 0.42;
        this.jets.forEach((jet, idx) => {
          const d = Math.abs(Math.atan2(Math.sin(pAngle - jet.angle), Math.cos(pAngle - jet.angle)));
          if (d < bestDist) {
            bestDist = d;
            this.hoveredJet = idx;
          }
        });
      }

      /* Phase 1 & 2: Quark coalescence + gluon flux web */
      const coalProg = clamp(t / 1.35, 0, 1);
      const decayTime = t - 1.95;
      const clusterFade = decayTime > 0 ? clamp(1 - decayTime / 1.6, 0.22, 1) : 1;

      const qPositions = this.quarks.map((q) => {
        const radius =
          decayTime < 0
            ? lerp(scale * q.startDist, scale * 0.085, easeOutCubic(coalProg))
            : scale * 0.085;
        const spin = globalTime * (decayTime < 0 ? 1.5 : 2.6);
        const angle = lerp(q.startAngle, q.coreAngle, coalProg) + spin * 0.35;
        return {
          x: cx + Math.cos(angle) * radius,
          y: cy + Math.sin(angle) * radius,
          q,
        };
      });

      /* Gluon spring-like flux lines */
      ctx.save();
      ctx.globalAlpha = clusterFade * 0.72;
      for (let i = 0; i < qPositions.length; i++) {
        const a = qPositions[i];
        const b = qPositions[(i + 1) % qPositions.length];
        ctx.strokeStyle = i % 2 === 0 ? pal.cyan : pal.amber;
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        const segs = 12;
        for (let s = 0; s <= segs; s++) {
          const u = s / segs;
          const mx = lerp(a.x, b.x, u);
          const my = lerp(a.y, b.y, u);
          const nx = -(b.y - a.y);
          const ny = b.x - a.x;
          const norm = Math.hypot(nx, ny) || 1;
          const wave = Math.sin(u * Math.PI * 3 + globalTime * 10) * 2.5 * Math.sin(u * Math.PI);
          const px = mx + (nx / norm) * wave;
          const py = my + (ny / norm) * wave;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();

      /* Resonance aura in phase 2 */
      if (t > 1.1 && t < 2.4) {
        const resAlpha = Math.sin(clamp((t - 1.1) / 1.3, 0, 1) * Math.PI);
        ctx.save();
        ctx.strokeStyle = pal.amber;
        ctx.globalAlpha = resAlpha * 0.7;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(cx, cy, scale * 0.145, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      /* Quark nodes */
      ctx.save();
      ctx.globalAlpha = clusterFade;
      for (const qp of qPositions) {
        const color = qp.q.isHeavy ? pal.cyan : pal.amber;
        const glow = qp.q.isHeavy ? pal.cyanGlow : pal.amberGlow;
        ctx.fillStyle = color;
        ctx.shadowColor = glow;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(qp.x, qp.y, 4.4, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      /* Phase 3: Decay & Hadronization Jet Cones */
      if (decayTime > 0) {
        const jetLenMax = w * 0.56;
        const showerProg = clamp(decayTime / 1.45, 0, 1);
        const fade = decayTime > 1.9 ? clamp(1 - (decayTime - 1.9) / 0.75, 0, 1) : 1;

        this.jets.forEach((jet, jIdx) => {
          const isHovered = this.hoveredJet === jIdx;
          /* Faint jet cone envelope */
          ctx.save();
          ctx.fillStyle = isHovered ? pal.amberSoft : pal.cyanSoft;
          ctx.globalAlpha = (isHovered ? 0.85 : 0.35) * fade;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, jetLenMax * 0.92 * easeOutCubic(showerProg), jet.angle - 0.19, jet.angle + 0.19);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          for (const tr of jet.tracks) {
            const p = easeOutCubic(clamp(showerProg * tr.speed, 0, 1));
            const color = tr.isHeavy ? pal.cyan : pal.amber;
            const glow = tr.isHeavy ? pal.cyanGlow : pal.amberGlow;
            ctx.save();
            ctx.strokeStyle = color;
            ctx.lineWidth = isHovered ? 1.8 : 1.35;
            ctx.lineCap = "round";
            ctx.globalAlpha = 0.9 * fade;
            ctx.shadowColor = glow;
            ctx.shadowBlur = 7;
            const tip = traceCurvedTrack(
              ctx,
              cx,
              cy,
              tr.angle,
              jetLenMax * tr.lenFrac,
              tr.curvature,
              p
            );
            /* Calorimeter hit square when track reaches end */
            if (p > 0.72) {
              ctx.fillStyle = tr.isHeavy ? pal.cyanSoft : pal.amberSoft;
              ctx.strokeStyle = color;
              ctx.lineWidth = 1;
              const s = tr.hitSize;
              ctx.fillRect(tip.x - s * 0.5, tip.y - s * 0.5, s, s);
              ctx.strokeRect(tip.x - s * 0.5, tip.y - s * 0.5, s, s);
            }
            ctx.restore();
          }
        });
      }
    }
  }

  /* ========================================================================
     03 // CEPC Reference Detector (r-phi e+e- -> ZH Event Display)
     ======================================================================== */
  class CepcDetectorSim {
    constructor() {
      this.cycle = 5.0;
      this.time = 2.6;
      this.pointer = { x: 0.5, y: 0.5, active: false };
      this.eventIndex = 1;
      this.reset(303);
    }

    reset(seed = 303) {
      this.seed = seed;
      const rand = mulberry32(seed);
      const zPhi = rand() * TAU;
      const zOpen = 2.3 + (rand() - 0.5) * 0.7;
      this.leptons = [
        { angle: zPhi, curvature: 0.00055 * (rand() > 0.5 ? 1 : -1) },
        { angle: zPhi + zOpen, curvature: -0.00055 * (rand() > 0.5 ? 1 : -1) },
      ];

      const hAxis = zPhi + Math.PI + (rand() - 0.5) * 0.45;
      const bAxes = [hAxis - 0.52, hAxis + 0.52];
      this.jetTracks = [];
      bAxes.forEach((axis) => {
        const count = 5;
        for (let i = 0; i < count; i++) {
          this.jetTracks.push({
            angle: axis + (rand() - 0.5) * 0.34,
            curvature: (rand() - 0.5) * 0.0052,
            reach: 0.68 + rand() * 0.24, // ECAL or HCAL
            isNeutral: i === 2,
            isAmber: i % 2 === 1,
          });
        }
      });

      this.recoilMass = (125.0 + (rand() - 0.5) * 0.4).toFixed(1);
    }

    setPointer(nx, ny, active) {
      this.pointer = { x: nx, y: ny, active };
    }

    trigger() {
      this.eventIndex += 1;
      this.time = 0.04;
      this.reset(this.seed + 43);
    }

    getStateSnapshotTime() {
      return 2.65;
    }

    getHud() {
      return {
        topLeft: `e⁺e⁻→ZH · 240 GeV · M_rec ${this.recoilMass}`,
        isAmber: false,
        bottomLeft: "CLICK: NEW ZH EVT · HOVER: φ SECTOR",
      };
    }

    render(ctx, w, h, dt, _globalTime, pal, frozen = false) {
      if (!frozen) {
        this.time += dt;
        if (this.time >= this.cycle) {
          this.time %= this.cycle;
          this.eventIndex += 1;
          this.reset(this.seed + 37);
        }
      }

      const cx = w * 0.5;
      const cy = h * 0.5;
      const R = Math.min(w, h) * 0.42;
      const t = this.time;

      ctx.clearRect(0, 0, w, h);

      /* Barrel Geometry Rings */
      ctx.save();
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * R * 0.08, cy + Math.sin(a) * R * 0.08);
        ctx.lineTo(cx + Math.cos(a) * R * 0.96, cy + Math.sin(a) * R * 0.96);
        ctx.stroke();
      }
      /* VTX layers */
      for (const rf of [0.14, 0.21, 0.28]) {
        ctx.beginPath();
        ctx.arc(cx, cy, R * rf, 0, TAU);
        ctx.stroke();
      }
      /* TPC outer boundary */
      ctx.strokeStyle = pal.cyan;
      ctx.globalAlpha = 0.35;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.64, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      /* ECAL & HCAL segmented rings */
      const drawSegments = (innerR, outerR, count) => {
        ctx.strokeStyle = pal.gridStrong;
        ctx.lineWidth = 0.8;
        for (let i = 0; i < count; i++) {
          const a0 = (i / count) * TAU;
          const a1 = ((i + 0.82) / count) * TAU;
          ctx.beginPath();
          ctx.arc(cx, cy, outerR, a0, a1);
          ctx.arc(cx, cy, innerR, a1, a0, true);
          ctx.closePath();
          ctx.stroke();
        }
      };
      drawSegments(R * 0.67, R * 0.78, 36);
      drawSegments(R * 0.81, R * 0.94, 24);
      ctx.restore();

      /* Pointer phi reticle */
      if (this.pointer.active) {
        const px = this.pointer.x * w;
        const py = this.pointer.y * h;
        const phi = Math.atan2(py - cy, px - cx);
        const deg = Math.round(((phi + TAU) % TAU) * (180 / Math.PI));
        ctx.save();
        ctx.strokeStyle = pal.cyan;
        ctx.globalAlpha = 0.5;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(phi) * R * 1.02, cy + Math.sin(phi) * R * 1.02);
        ctx.stroke();
        ctx.fillStyle = pal.cyanBright;
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.fillText(`φ=${deg}°`, cx + Math.cos(phi) * (R * 1.04) - 14, cy + Math.sin(phi) * (R * 1.04));
        ctx.restore();
      }

      const fade = t > 4.1 ? clamp(1 - (t - 4.1) / 0.8, 0, 1) : 1;
      const trackProg = easeOutCubic(clamp(t / 1.8, 0, 1));
      const calProg = easeOutCubic(clamp((t - 1.1) / 0.9, 0, 1));

      /* VTX pixel hits */
      if (t > 0.12) {
        const vtxAlpha = clamp((t - 0.12) / 0.25, 0, 1) * fade;
        ctx.save();
        ctx.fillStyle = pal.cyanBright;
        ctx.globalAlpha = vtxAlpha;
        const allRays = [...this.leptons, ...this.jetTracks.filter((j) => !j.isNeutral)];
        for (const ray of allRays) {
          for (const rf of [0.14, 0.21, 0.28]) {
            const hx = cx + Math.cos(ray.angle) * R * rf;
            const hy = cy + Math.sin(ray.angle) * R * rf;
            ctx.beginPath();
            ctx.arc(hx, hy, 1.7, 0, TAU);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      /* Jet tracks + calorimeter deposits */
      for (const jt of this.jetTracks) {
        const color = jt.isAmber ? pal.amber : pal.cyan;
        const glow = jt.isAmber ? pal.amberGlow : pal.cyanGlow;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.4;
        ctx.globalAlpha = 0.86 * fade;
        if (jt.isNeutral) {
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(
            cx + Math.cos(jt.angle) * R * jt.reach * trackProg,
            cy + Math.sin(jt.angle) * R * jt.reach * trackProg
          );
          ctx.stroke();
        } else {
          ctx.shadowColor = glow;
          ctx.shadowBlur = 7;
          traceCurvedTrack(ctx, cx, cy, jt.angle, R * jt.reach, jt.curvature, trackProg);
        }
        ctx.restore();

        /* Calorimeter tower energy deposit */
        if (calProg > 0) {
          ctx.save();
          ctx.fillStyle = jt.isAmber ? pal.amber : pal.cyan;
          ctx.globalAlpha = 0.72 * calProg * fade;
          const a0 = jt.angle - 0.05;
          const a1 = jt.angle + 0.05;
          const rIn = R * 0.67;
          const rOut = R * lerp(0.67, jt.reach + 0.08, calProg);
          ctx.beginPath();
          ctx.arc(cx, cy, rOut, a0, a1);
          ctx.arc(cx, cy, rIn, a1, a0, true);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      /* Prompt Z -> l+ l- stiff tracks */
      for (const lep of this.leptons) {
        ctx.save();
        ctx.strokeStyle = pal.cyanBright;
        ctx.lineWidth = 2.1;
        ctx.globalAlpha = 0.95 * fade;
        ctx.shadowColor = pal.cyanGlow;
        ctx.shadowBlur = 10;
        const tip = traceCurvedTrack(ctx, cx, cy, lep.angle, R * 0.94, lep.curvature, trackProg);
        ctx.fillStyle = pal.flash;
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 2.3, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      /* Interaction Point */
      ctx.save();
      ctx.fillStyle = pal.flash;
      ctx.shadowColor = pal.cyanGlow;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, t < 0.3 ? 5 : 3, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  /* ========================================================================
     04 // Holographic Entanglement (AdS3 BTZ Black Hole & RT Phase Transition)
     ======================================================================== */
  class HolographicQftSim {
    constructor() {
      this.deltaTheta = 0.82 * Math.PI;
      this.manualTheta = null;
      this.pointerActive = false;
      this.autoSweep = true;
      this.criticalTheta = 1.14 * Math.PI;
    }

    reset() {
      this.manualTheta = null;
      this.autoSweep = true;
    }

    setPointer(nx, _ny, active) {
      this.pointerActive = active;
      if (active) {
        this.manualTheta = clamp(0.24 + nx * 1.32, 0.24, 1.56) * Math.PI;
      }
    }

    setParam(thetaOverPi) {
      this.autoSweep = false;
      this.manualTheta = clamp(thetaOverPi, 0.24, 1.56) * Math.PI;
    }

    trigger() {
      this.autoSweep = !this.autoSweep;
      if (!this.autoSweep) {
        this.manualTheta = this.deltaTheta < this.criticalTheta ? 1.34 * Math.PI : 0.78 * Math.PI;
      }
    }

    getStateSnapshotTime() {
      return 0;
    }

    computeEntropy(theta) {
      const k = 0.9;
      const sConn = Math.log(4 * Math.sinh(k * clamp(theta, 0.2, TAU - 0.2)));
      const compTheta = TAU - theta;
      // S_BH calibrated so S_conn(theta_c) == S_BH + S_conn(2*pi - theta_c) at theta_c = 1.14*pi
      const sBh = Math.log(
        Math.sinh(k * this.criticalTheta) / Math.sinh(k * (TAU - this.criticalTheta))
      );
      const sDisc = sBh + Math.log(4 * Math.sinh(k * clamp(compTheta, 0.2, TAU - 0.2)));
      const horizonWrapped = sDisc < sConn;
      return {
        sA: Math.min(sConn, sDisc),
        horizonWrapped,
      };
    }

    getHud() {
      const ratio = (this.deltaTheta / Math.PI).toFixed(2);
      const { sA, horizonWrapped } = this.computeEntropy(this.deltaTheta);
      const phase = horizonWrapped ? "HORIZON-WRAPPED" : "CONNECTED";
      return {
        topLeft: `Δθ = ${ratio}π · S_A = ${sA.toFixed(2)} · ${phase}`,
        isAmber: horizonWrapped,
        bottomLeft: "MOVE: Δθ PHASE · CLICK: TOGGLE",
      };
    }

    /* Compute orthogonal circle center & radius for boundary span on Poincaré disk */
    geodesicCircle(cx, cy, R, centerAngle, span) {
      const alpha = span * 0.5;
      const cosA = Math.cos(alpha);
      const sinA = Math.sin(alpha);
      const d = R / cosA;
      const rho = Math.abs(R * Math.tan(alpha));
      const gx = cx + Math.cos(centerAngle) * d;
      const gy = cy + Math.sin(centerAngle) * d;
      const aStart = centerAngle - alpha;
      const aEnd = centerAngle + alpha;
      const p1x = cx + Math.cos(aStart) * R;
      const p1y = cy + Math.sin(aStart) * R;
      const p2x = cx + Math.cos(aEnd) * R;
      const p2y = cy + Math.sin(aEnd) * R;
      const phi1 = Math.atan2(p1y - gy, p1x - gx);
      const phi2 = Math.atan2(p2y - gy, p2x - gx);
      return { gx, gy, rho, phi1, phi2, aStart, aEnd, p1x, p1y, p2x, p2y, sinA };
    }

    drawGeodesicArc(ctx, cx, cy, R, centerAngle, span, stroke, lineWidth, dashed = false, glow = null) {
      const alpha = span * 0.5;
      if (Math.abs(alpha - Math.PI * 0.5) < 0.02) {
        const p1x = cx + Math.cos(centerAngle - alpha) * R;
        const p1y = cy + Math.sin(centerAngle - alpha) * R;
        const p2x = cx + Math.cos(centerAngle + alpha) * R;
        const p2y = cy + Math.sin(centerAngle + alpha) * R;
        ctx.save();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        if (dashed) ctx.setLineDash([4, 4]);
        if (glow) {
          ctx.shadowColor = glow;
          ctx.shadowBlur = 10;
        }
        ctx.beginPath();
        ctx.moveTo(p1x, p1y);
        ctx.lineTo(p2x, p2y);
        ctx.stroke();
        ctx.restore();
        return;
      }

      const g = this.geodesicCircle(cx, cy, R, centerAngle, span);
      const midBoundary = {
        x: cx + Math.cos(centerAngle) * R,
        y: cy + Math.sin(centerAngle) * R,
      };
      /* Pick the arc inside the Poincaré disk */
      let diff = (g.phi2 - g.phi1 + TAU) % TAU;
      const anticlockwise = diff > Math.PI;
      /* Verify midpoint lies inside disk; flip if needed */
      const midPhi = anticlockwise
        ? g.phi1 - ((TAU - diff) % TAU) * 0.5
        : g.phi1 + diff * 0.5;
      const mx = g.gx + Math.cos(midPhi) * g.rho;
      const my = g.gy + Math.sin(midPhi) * g.rho;
      const inside = Math.hypot(mx - cx, my - cy) < R + 1;
      const useAnti = inside ? anticlockwise : !anticlockwise;

      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      if (dashed) ctx.setLineDash([4, 4]);
      if (glow) {
        ctx.shadowColor = glow;
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.arc(g.gx, g.gy, g.rho, g.phi1, g.phi2, useAnti);
      ctx.stroke();
      ctx.restore();
      void midBoundary;
    }

    render(ctx, w, h, dt, globalTime, pal, frozen = false) {
      if (!frozen) {
        if (this.pointerActive && this.manualTheta !== null) {
          this.deltaTheta = lerp(this.deltaTheta, this.manualTheta, Math.min(1, dt * 10));
        } else if (!this.autoSweep && this.manualTheta !== null) {
          this.deltaTheta = lerp(this.deltaTheta, this.manualTheta, Math.min(1, dt * 10));
        } else {
          const target = (0.90 + Math.sin(globalTime * 0.65) * 0.56) * Math.PI;
          this.deltaTheta = lerp(this.deltaTheta, target, Math.min(1, dt * 4));
        }
      }

      const cx = w * 0.5;
      const cy = h * 0.5;
      const R = Math.min(w, h) * 0.42;
      const rBh = R * 0.24;
      const topAngle = -Math.PI * 0.5;
      const { horizonWrapped } = this.computeEntropy(this.deltaTheta);

      ctx.clearRect(0, 0, w, h);

      /* Clip inside Poincaré disk for hyperbolic web & entanglement wedge */
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.clip();

      /* Subtle hyperbolic background geodesics */
      for (let i = 0; i < 6; i++) {
        this.drawGeodesicArc(ctx, cx, cy, R, (i / 6) * TAU, Math.PI * 0.48, pal.grid, 0.9);
      }

      /* Entanglement wedge shading */
      const aStart = topAngle - this.deltaTheta * 0.5;
      const aEnd = topAngle + this.deltaTheta * 0.5;

      if (!horizonWrapped) {
        /* Shade wedge between boundary A and connected geodesic */
        const alpha = this.deltaTheta * 0.5;
        ctx.fillStyle = pal.wedgeFill;
        ctx.beginPath();
        ctx.arc(cx, cy, R, aStart, aEnd, false);
        if (Math.abs(alpha - Math.PI * 0.5) >= 0.02) {
          const g = this.geodesicCircle(cx, cy, R, topAngle, this.deltaTheta);
          let diff = (g.phi2 - g.phi1 + TAU) % TAU;
          let anti = diff > Math.PI;
          const midPhi = anti ? g.phi1 - ((TAU - diff) % TAU) * 0.5 : g.phi1 + diff * 0.5;
          const inside = Math.hypot(g.gx + Math.cos(midPhi) * g.rho - cx, g.gy + Math.sin(midPhi) * g.rho - cy) < R + 1;
          if (!inside) anti = !anti;
          ctx.arc(g.gx, g.gy, g.rho, g.phi2, g.phi1, !anti);
        } else {
          ctx.closePath();
        }
        ctx.fill();
      } else {
        /* Horizon-wrapped wedge: bulk outside complementary geodesic minus BH interior */
        const compSpan = TAU - this.deltaTheta;
        const compCenter = topAngle + Math.PI;
        ctx.fillStyle = pal.wedgeFill;
        ctx.beginPath();
        ctx.arc(cx, cy, R, aStart, aEnd, false);
        const gComp = this.geodesicCircle(cx, cy, R, compCenter, compSpan);
        let diff = (gComp.phi2 - gComp.phi1 + TAU) % TAU;
        let anti = diff > Math.PI;
        const midPhi = anti ? gComp.phi1 - ((TAU - diff) % TAU) * 0.5 : gComp.phi1 + diff * 0.5;
        const inside = Math.hypot(gComp.gx + Math.cos(midPhi) * gComp.rho - cx, gComp.gy + Math.sin(midPhi) * gComp.rho - cy) < R + 1;
        if (!inside) anti = !anti;
        ctx.arc(gComp.gx, gComp.gy, gComp.rho, gComp.phi1, gComp.phi2, anti);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      /* Boundary AdS circle */
      ctx.save();
      ctx.strokeStyle = pal.gridStrong;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.stroke();

      /* Competing ghost geodesic + active minimal RT geodesic */
      if (!horizonWrapped) {
        this.drawGeodesicArc(ctx, cx, cy, R, topAngle + Math.PI, TAU - this.deltaTheta, pal.muted, 1, true);
        this.drawGeodesicArc(ctx, cx, cy, R, topAngle, this.deltaTheta, pal.amber, 2.3, false, pal.amberGlow);
      } else {
        this.drawGeodesicArc(ctx, cx, cy, R, topAngle, this.deltaTheta, pal.muted, 1, true);
        this.drawGeodesicArc(ctx, cx, cy, R, topAngle + Math.PI, TAU - this.deltaTheta, pal.amber, 2.3, false, pal.amberGlow);
      }

      /* Central BTZ Black Hole Horizon */
      ctx.fillStyle = pal.horizonFill;
      ctx.beginPath();
      ctx.arc(cx, cy, rBh, 0, TAU);
      ctx.fill();

      const pulse = 1 + Math.sin(globalTime * 2.6) * 0.04;
      ctx.strokeStyle = horizonWrapped ? pal.amberBright : pal.cyan;
      ctx.lineWidth = horizonWrapped ? 2.4 : 1.2;
      ctx.shadowColor = horizonWrapped ? pal.amberGlow : pal.cyanGlow;
      ctx.shadowBlur = horizonWrapped ? 14 : 6;
      ctx.beginPath();
      ctx.arc(cx, cy, rBh * pulse, 0, TAU);
      ctx.stroke();
      ctx.restore();

      /* Boundary Subregion A arc */
      ctx.save();
      ctx.strokeStyle = pal.cyanBright;
      ctx.lineWidth = 3.4;
      ctx.lineCap = "round";
      ctx.shadowColor = pal.cyanGlow;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, R, aStart, aEnd, false);
      ctx.stroke();

      for (const ang of [aStart, aEnd]) {
        ctx.fillStyle = pal.cyanBright;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R, 3.6, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /* ========================================================================
     Engine Mount & Modal Controller
     ======================================================================== */
  const SIM_FACTORY = {
    "mpi-dps": () => new MpiDpsSim(),
    "exotic-hadrons": () => new ExoticHadronsSim(),
    "cepc-detector": () => new CepcDetectorSim(),
    "holographic-qft": () => new HolographicQftSim(),
  };

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const instances = [];
  let modalOpen = false;
  let rafId = null;
  let lastFrameTime = performance.now();

  function resizeCanvas(canvas, state) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(rect.width * dpr);
    const ph = Math.round(rect.height * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    state.w = rect.width;
    state.h = rect.height;
    state.dpr = dpr;
    return true;
  }

  function updateHud(container, sim) {
    const readoutEl = container.querySelector("[data-sim-readout]");
    const hintEl = container.querySelector("[data-sim-hint]");
    const hud = sim.getHud();
    if (readoutEl) {
      readoutEl.textContent = hud.topLeft;
      readoutEl.classList.toggle("is-amber", Boolean(hud.isAmber));
    }
    if (hintEl && hud.bottomLeft) {
      hintEl.textContent = hud.bottomLeft;
    }
  }

  function renderSingleFrame(inst, dt, nowSec, frozen) {
    if (!inst.w || !inst.h) {
      if (!resizeCanvas(inst.canvas, inst)) return;
    }
    const ctx = inst.ctx;
    ctx.setTransform(inst.dpr, 0, 0, inst.dpr, 0, 0);
    const pal = getPalette();
    inst.sim.render(ctx, inst.w, inst.h, dt, nowSec, pal, frozen);
    updateHud(inst.container, inst.sim);
  }

  function bindCanvasInteraction(canvas, container, sim, onManualUpdate) {
    const toNorm = (clientX, clientY) => {
      const rect = canvas.getBoundingClientRect();
      return {
        nx: clamp((clientX - rect.left) / (rect.width || 1), 0, 1),
        ny: clamp((clientY - rect.top) / (rect.height || 1), 0, 1),
      };
    };

    canvas.addEventListener("pointermove", (e) => {
      const { nx, ny } = toNorm(e.clientX, e.clientY);
      sim.setPointer(nx, ny, true);
      if (reducedMotion) onManualUpdate();
    });

    canvas.addEventListener("pointerleave", () => {
      sim.setPointer(0.5, 0.5, false);
    });

    canvas.addEventListener("click", () => {
      sim.trigger();
      onManualUpdate();
    });
  }

  /* Mount inline Research cards */
  document.querySelectorAll(".research-visual[data-sim]").forEach((container) => {
    const kind = container.dataset.sim;
    const factory = SIM_FACTORY[kind];
    const canvas = container.querySelector(".sim-canvas");
    if (!factory || !canvas) return;

    const sim = factory();
    if (reducedMotion) {
      sim.time = sim.getStateSnapshotTime();
    }
    const ctx = canvas.getContext("2d");
    const inst = {
      kind,
      container,
      canvas,
      ctx,
      sim,
      w: 0,
      h: 0,
      dpr: 1,
      visible: true,
    };

    container.classList.add("sim-mounted");
    instances.push(inst);

    const ro = new ResizeObserver(() => {
      if (resizeCanvas(canvas, inst)) {
        renderSingleFrame(inst, 0, performance.now() / 1000, reducedMotion);
      }
    });
    ro.observe(canvas);

    bindCanvasInteraction(canvas, container, sim, () => {
      renderSingleFrame(inst, 0.016, performance.now() / 1000, reducedMotion);
    });
  });

  if ("IntersectionObserver" in window && instances.length > 0) {
    const visObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const inst = instances.find((i) => i.container === entry.target);
          if (inst) inst.visible = entry.isIntersecting;
        });
      },
      { threshold: 0.05 }
    );
    instances.forEach((inst) => visObs.observe(inst.container));
  }

  /* ========================================================================
     Expandable Lab View Modal
     ======================================================================== */
  const modal = document.getElementById("sim-lab-modal");
  let modalInst = null;
  let lastTriggerBtn = null;

  function buildModalControls(kind, sim) {
    const host = modal?.querySelector("[data-sim-controls]");
    if (!host) return;
    host.innerHTML = "";

    if (kind === "mpi-dps") {
      sim.lockParam = true;
      const wrap = document.createElement("label");
      wrap.className = "modal-slider-wrap";
      wrap.innerHTML = `<span>Transverse Separation b⊥</span><input type="range" min="0.18" max="1.10" step="0.02" value="${sim.bPerp.toFixed(2)}">`;
      const input = wrap.querySelector("input");
      input.addEventListener("input", () => {
        sim.setParam(parseFloat(input.value));
        if (modalInst) renderSingleFrame(modalInst, 0.016, performance.now() / 1000, reducedMotion);
      });
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "action-pill action-pill-primary";
      btn.textContent = "Trigger Collision";
      btn.addEventListener("click", () => {
        sim.trigger();
        if (modalInst) renderSingleFrame(modalInst, 0.016, performance.now() / 1000, reducedMotion);
      });
      host.append(wrap, btn);
    } else if (kind === "exotic-hadrons") {
      const btnNew = document.createElement("button");
      btnNew.type = "button";
      btnNew.className = "action-pill action-pill-primary";
      btnNew.textContent = "New MC Event";
      btnNew.addEventListener("click", () => {
        sim.trigger();
        if (modalInst) renderSingleFrame(modalInst, 0.016, performance.now() / 1000, reducedMotion);
      });
      const btnSwap = document.createElement("button");
      btnSwap.type = "button";
      btnSwap.className = "action-pill";
      btnSwap.textContent = "Switch T_cs / P_c";
      btnSwap.addEventListener("click", () => {
        sim.toggleTopology();
        if (modalInst) renderSingleFrame(modalInst, 0.016, performance.now() / 1000, reducedMotion);
      });
      host.append(btnNew, btnSwap);
    } else if (kind === "cepc-detector") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "action-pill action-pill-primary";
      btn.textContent = "New ZH Event";
      btn.addEventListener("click", () => {
        sim.trigger();
        if (modalInst) renderSingleFrame(modalInst, 0.016, performance.now() / 1000, reducedMotion);
      });
      host.append(btn);
    } else if (kind === "holographic-qft") {
      const wrap = document.createElement("label");
      wrap.className = "modal-slider-wrap";
      const initVal = clamp(sim.deltaTheta / Math.PI, 0.24, 1.56).toFixed(2);
      wrap.innerHTML = `<span>Subregion Δθ / π (critical ≈ 1.14π)</span><input type="range" min="0.24" max="1.56" step="0.02" value="${initVal}">`;
      const input = wrap.querySelector("input");
      input.addEventListener("input", () => {
        sim.setParam(parseFloat(input.value));
        if (modalInst) renderSingleFrame(modalInst, 0.016, performance.now() / 1000, reducedMotion);
      });
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "action-pill";
      btn.textContent = "Toggle Auto Sweep";
      btn.addEventListener("click", () => {
        sim.autoSweep = !sim.autoSweep;
        if (sim.autoSweep) sim.manualTheta = null;
        if (modalInst) renderSingleFrame(modalInst, 0.016, performance.now() / 1000, reducedMotion);
      });
      host.append(wrap, btn);
    }
  }

  function openLabModal(container, triggerBtn) {
    if (!modal) return;
    const kind = container.dataset.sim;
    const factory = SIM_FACTORY[kind];
    if (!factory) return;

    lastTriggerBtn = triggerBtn;
    modal.querySelector("#sim-modal-code").textContent = container.dataset.simCode || "";
    modal.querySelector("#sim-modal-title").textContent = container.dataset.simTitle || "";

    const stage = modal.querySelector(".sim-modal-stage");
    const canvas = stage.querySelector(".sim-canvas");
    const sim = factory();
    if (reducedMotion) sim.time = sim.getStateSnapshotTime();
    const ctx = canvas.getContext("2d");

    modalInst = {
      kind,
      container: stage,
      canvas,
      ctx,
      sim,
      w: 0,
      h: 0,
      dpr: 1,
      visible: true,
    };

    buildModalControls(kind, sim);

    if (!stage.dataset.bound) {
      stage.dataset.bound = "1";
      canvas.addEventListener("pointermove", (e) => {
        if (!modalInst) return;
        const rect = canvas.getBoundingClientRect();
        const nx = clamp((e.clientX - rect.left) / (rect.width || 1), 0, 1);
        const ny = clamp((e.clientY - rect.top) / (rect.height || 1), 0, 1);
        modalInst.sim.setPointer(nx, ny, true);
        if (reducedMotion) renderSingleFrame(modalInst, 0.016, performance.now() / 1000, reducedMotion);
      });
      canvas.addEventListener("pointerleave", () => {
        modalInst?.sim.setPointer(0.5, 0.5, false);
      });
      canvas.addEventListener("click", () => {
        if (!modalInst) return;
        modalInst.sim.trigger();
        renderSingleFrame(modalInst, 0.016, performance.now() / 1000, reducedMotion);
      });
    }

    modalOpen = true;
    modal.hidden = false;
    document.body.style.overflow = "hidden";

    requestAnimationFrame(() => {
      if (modalInst && resizeCanvas(canvas, modalInst)) {
        renderSingleFrame(modalInst, 0.016, performance.now() / 1000, reducedMotion);
      }
      modal.querySelector(".sim-modal-close")?.focus();
    });
  }

  function closeLabModal() {
    if (!modal || modal.hidden) return;
    modalOpen = false;
    modal.hidden = true;
    document.body.style.overflow = "";
    modalInst = null;
    lastTriggerBtn?.focus();
    lastTriggerBtn = null;
  }

  document.querySelectorAll(".sim-expand-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const container = btn.closest(".research-visual");
      if (container) openLabModal(container, btn);
    });
  });

  modal?.addEventListener("click", (e) => {
    if (e.target === modal || e.target.closest(".sim-modal-close")) {
      closeLabModal();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modalOpen) {
      closeLabModal();
    }
  });

  /* Resize modal canvas on window resize */
  window.addEventListener("resize", () => {
    if (modalOpen && modalInst && resizeCanvas(modalInst.canvas, modalInst)) {
      renderSingleFrame(modalInst, 0, performance.now() / 1000, reducedMotion);
    }
  });

  /* Redraw paused / reduced-motion frames immediately when theme changes */
  new MutationObserver(() => {
    const nowSec = performance.now() / 1000;
    if (modalOpen && modalInst) {
      renderSingleFrame(modalInst, 0, nowSec, true);
    }
    instances.forEach((inst) => {
      if (inst.visible || reducedMotion) {
        renderSingleFrame(inst, 0, nowSec, true);
      }
    });
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  /* Animation Loop */
  function tick(now) {
    const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
    lastFrameTime = now;
    const nowSec = now / 1000;

    if (modalOpen && modalInst) {
      renderSingleFrame(modalInst, dt, nowSec, false);
    } else {
      for (const inst of instances) {
        if (inst.visible) {
          renderSingleFrame(inst, dt, nowSec, false);
        }
      }
    }
    rafId = requestAnimationFrame(tick);
  }

  if (!reducedMotion && instances.length > 0) {
    rafId = requestAnimationFrame(tick);
  } else {
    const nowSec = performance.now() / 1000;
    instances.forEach((inst) => renderSingleFrame(inst, 0, nowSec, true));
  }

  void rafId;
})();
