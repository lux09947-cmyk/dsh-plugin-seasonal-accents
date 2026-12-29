/**
 * seasonal-accents — Canvas 2D particle engine.
 *
 * Highlights:
 * - Ambient particles per shape: petal / firefly / leaf / snow.
 * - Firefly glow is a radial gradient (no canvas shadow blur anywhere).
 * - Typing bursts are throttled (>= 120 ms) and capped at 60 live burst particles.
 * - The renderer never owns timers: the controller drives start/stop around
 *   visibilitychange, reduced-motion and mode changes.
 */

                                                                                    

export const BURST_THROTTLE_MS = 120;
export const MAX_BURST_PARTICLES = 60;
export const MAX_AMBIENT_PARTICLES = 120;

const TAU = Math.PI * 2;
const MAX_FRAME_DT = 0.05; // seconds; avoids huge jumps after a pause

               
            
            
            
 

                           
            
            
                 
                 
                
                    
                     
              
                   
                                                               
                 
                      
                                             
                
                     
               
                   
                      
 

                         
            
            
             
             
                       
               
              
                   
                 
                      
                
                    
                     
                
                     
                   
                
              
               
 

function clamp(value        , min        , max        )         {
  return Math.min(max, Math.max(min, value));
}

function lerp(a        , b        , t        )         {
  return a + (b - a) * t;
}

function rand(min        , max        )         {
  return min + Math.random() * (max - min);
}

function nowMs()         {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function parseRgbString(input        )             {
  const value = input.trim().toLowerCase();

  const hex = /^#([0-9a-f]{3,8})$/i.exec(value);
  if (hex) {
    const h = hex[1] ?? '';
    if (h.length === 3 || h.length === 4) {
      return {
        r: parseInt(h.charAt(0) + h.charAt(0), 16),
        g: parseInt(h.charAt(1) + h.charAt(1), 16),
        b: parseInt(h.charAt(2) + h.charAt(2), 16),
      };
    }
    if (h.length === 6 || h.length === 8) {
      return {
        r: parseInt(h.slice(0, 2), 16),
        g: parseInt(h.slice(2, 4), 16),
        b: parseInt(h.slice(4, 6), 16),
      };
    }
    return null;
  }

  const fn = /^rgba?\(\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)/i.exec(value);
  if (fn) {
    const parseComponent = (token                    )                => {
      if (!token) return null;
      const numeric = parseFloat(token);
      if (!Number.isFinite(numeric)) return null;
      const scaled = token.endsWith('%') ? numeric * 2.55 : numeric;
      return Math.round(clamp(scaled, 0, 255));
    };
    const r = parseComponent(fn[1]);
    const g = parseComponent(fn[2]);
    const b = parseComponent(fn[3]);
    if (r !== null && g !== null && b !== null) return { r, g, b };
  }

  return null;
}

export class ParticleRenderer {
                   canvas                   ;
                   ctx                                 ;

  /** Canvas CSS size in px. */
          width = 0;
          height = 0;

          preset                      = null;
          palette                       = null;
          density = 1;

          ambient                    = [];
          bursts                  = [];

          rafId                = null;
          running = false;
          lastTime                = null;
          lastBurstAt = Number.NEGATIVE_INFINITY;

                   rgbCache = new Map             ();
          snowBins           = [];
          snowCaps           = [];
          snowWidth = 0;
          cornerLeft = 0;
          cornerRight = 0;
          draining = false;
          ambientFade = 1;
          normalizeCtx                                  = null;
          normalizeTried = false;

  constructor(canvas                   ) {
    this.canvas = canvas;
    let ctx                                  = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    this.ctx = ctx;
  }

  /* ---------------------------------------------------------------------- */
  /* Introspection (also used by tests)                                     */
  /* ---------------------------------------------------------------------- */

  getAmbientCount()         {
    return this.ambient.length;
  }

  getBurstCount()         {
    return this.bursts.length;
  }

  isRunning()          {
    return this.running;
  }

  /**
   * Fade airborne particles out smoothly without freezing them in mid-air.
   * Once faded out (and bursts complete), the loop stops itself while keeping
   * the accumulated snowbank resting statically on the composer edge.
   */
  setDraining(active         )       {
    this.draining = active;
    if (!active && this.ambientFade < 1 && !this.running) {
      this.start();
    } else if (active && this.ambientFade <= 0 && this.bursts.length === 0) {
      this.stop();
      this.draw();
    }
  }

  getSize()                                    {
    return { width: this.width, height: this.height };
  }

  /** Set the host composer's top-left / top-right corner radii so snow stays strictly on the flat edge. */
  setCornerRadii(left        , right        )       {
    const safeLeft = Number.isFinite(left) && left > 0 ? Math.min(left, 64) : 0;
    const safeRight = Number.isFinite(right) && right > 0 ? Math.min(right, 64) : 0;
    if (safeLeft !== this.cornerLeft || safeRight !== this.cornerRight) {
      this.cornerLeft = safeLeft;
      this.cornerRight = safeRight;
      this.snowBins = []; // re-seed drift cleanly to the exact flat top edge
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Configuration                                                          */
  /* ---------------------------------------------------------------------- */

  /**
   * Apply the active preset and theme palette.
   * Passing (null, null) clears everything and stops the loop.
   * Re-applying the same preset object (e.g. density/theme change) keeps the
   * ambient particles alive instead of reseeding them.
   */
  setPreset(preset                     , palette                      , density        )       {
    this.density = clamp(Number.isFinite(density) ? density : 1, 0.01, 4);

    if (!preset || !palette) {
      this.stop();
      this.preset = null;
      this.palette = null;
      this.ambient = [];
      this.bursts = [];
      this.clearCanvas();
      return;
    }

    const previous = this.preset;
    this.preset = preset;
    this.palette = palette;

    if (previous !== preset) {
      this.ambient = [];
      this.bursts = [];
      this.seedAmbient(this.targetAmbientCount());
    } else {
      this.reconcileAmbientCount();
    }

    this.draw();
  }

          targetAmbientCount()         {
    const preset = this.preset;
    if (!preset) return 0;
    return clamp(Math.round(preset.defaultCount * this.density), 0, MAX_AMBIENT_PARTICLES);
  }

          seedAmbient(count        )       {
    for (let i = 0; i < count; i += 1) {
      this.ambient.push(this.spawnAmbient());
    }
  }

          reconcileAmbientCount()       {
    const target = this.targetAmbientCount();
    while (this.ambient.length > target) this.ambient.pop();
    while (this.ambient.length < target) this.ambient.push(this.spawnAmbient());
  }

          spawnAmbient()                  {
    const preset = this.preset;
    if (!preset) {
      return {
        x: 0,
        y: 0,
        vxBase: 0,
        vyBase: 0,
        phase: 0,
        wobbleAmp: 0,
        wobbleFreq: 0,
        rot: 0,
        rotSpeed: 0,
        tumble: 0,
        tumbleSpeed: 0,
        pulse: 0,
        pulseSpeed: 1,
        size: 2,
        colorIdx: 0,
        alphaFactor: 0.5,
      };
    }

    const w = this.width > 0 ? this.width : 320;
    const h = this.height > 0 ? this.height : 160;
    const shape = preset.shape;
    const depth = rand(0.65, 1.15);
    const driftSpan = Math.abs(preset.driftX[1] - preset.driftX[0]);

    const size = lerp(preset.size[0], preset.size[1], Math.random()) * depth;
    const vxBase = lerp(preset.driftX[0], preset.driftX[1], Math.random()) * depth;
    let vyBase = lerp(preset.speedY[0], preset.speedY[1], Math.random()) * depth;

    let wobbleAmp = rand(8, 16);
    let wobbleFreq = rand(0.6, 1.2);
    let rotSpeed = 0;
    let tumble = rand(0, TAU);
    let tumbleSpeed = 0;
    const pulse = rand(0, TAU);
    let pulseSpeed = rand(1.1, 2.2);

    switch (shape) {
      case 'petal':
        if (vyBase < 0) vyBase = -vyBase;
        if (vyBase === 0) vyBase = 12;
        wobbleAmp = rand(12, 22) + driftSpan * 0.25;
        wobbleFreq = rand(0.7, 1.35);
        rotSpeed = rand(-0.7, 0.7);
        tumbleSpeed = rand(0.5, 1.0);
        break;
      case 'leaf':
        if (vyBase < 0) vyBase = -vyBase;
        if (vyBase === 0) vyBase = 16;
        wobbleAmp = rand(28, 46) + driftSpan * 0.3;
        wobbleFreq = rand(1.0, 1.75);
        rotSpeed = rand(-0.85, 0.85);
        tumbleSpeed = rand(0.9, 1.9);
        break;
      case 'snow':
        if (vyBase < 0) vyBase = -vyBase;
        if (vyBase === 0) vyBase = 12;
        wobbleAmp = rand(9, 19) + driftSpan * 0.25;
        wobbleFreq = rand(0.5, 1.05);
        rotSpeed = rand(-0.45, 0.45);
        tumbleSpeed = rand(0.2, 0.5);
        break;
      case 'firefly':
        wobbleAmp = rand(8, 18);
        wobbleFreq = rand(0.45, 1.1);
        rotSpeed = 0;
        tumble = 0;
        tumbleSpeed = 0;
        pulseSpeed = rand(1.1, 2.2);
        break;
      default:
        break;
    }

    return {
      x: Math.random() * w,
      y: Math.random() * h,
      vxBase,
      vyBase,
      phase: rand(0, TAU),
      wobbleAmp,
      wobbleFreq,
      rot: rand(0, TAU),
      rotSpeed,
      tumble,
      tumbleSpeed,
      pulse,
      pulseSpeed,
      size,
      colorIdx: Math.floor(Math.random() * 1024),
      alphaFactor: Math.random(),
    };
  }

  /* ---------------------------------------------------------------------- */
  /* Sizing                                                                 */
  /* ---------------------------------------------------------------------- */

  /**
   * Resize the backing store. `dpr` is supplied by the controller as
   * Math.min(window.devicePixelRatio || 1, 2).
   */
  resize(cssWidth        , cssHeight        , dpr        )       {
    const width = Number.isFinite(cssWidth) ? Math.max(0, cssWidth) : 0;
    const height = Number.isFinite(cssHeight) ? Math.max(0, cssHeight) : 0;
    const safeDpr = Number.isFinite(dpr) && dpr > 0 ? Math.min(dpr, 2) : 1;

    const oldWidth = this.width;
    const oldHeight = this.height;
    this.width = width;
    this.height = height;

    const backingWidth = Math.max(1, Math.round(width * safeDpr));
    const backingHeight = Math.max(1, Math.round(height * safeDpr));
    if (this.canvas.width !== backingWidth) this.canvas.width = backingWidth;
    if (this.canvas.height !== backingHeight) this.canvas.height = backingHeight;

    const ctx = this.ctx;
    if (ctx) {
      ctx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
    }

    if (width > 0 && height > 0) {
      if (oldWidth > 0 && oldHeight > 0) {
        const sx = width / oldWidth;
        const sy = height / oldHeight;
        for (const p of this.ambient) {
          p.x *= sx;
          p.y *= sy;
        }
        for (const b of this.bursts) {
          b.x *= sx;
          b.y *= sy;
        }
      } else {
        for (const p of this.ambient) {
          p.x = Math.random() * width;
          p.y = Math.random() * height;
        }
        for (const b of this.bursts) {
          b.x = clamp(b.x, 0, width);
          b.y = clamp(b.y, 0, height);
        }
      }
    }

    this.draw();
  }

  /* ---------------------------------------------------------------------- */
  /* Animation loop                                                         */
  /* ---------------------------------------------------------------------- */

  start()       {
    if (this.running) return;
    if (!this.preset || !this.palette) return;
    if (this.width <= 0 || this.height <= 0) return;
    if (typeof requestAnimationFrame !== 'function') return;

    this.running = true;
    this.lastTime = null;
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop()       {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.running = false;
    this.lastTime = null;
  }

  /** Stop, drop all particles and wipe the canvas (used for reduced motion / off). */
  clear()       {
    this.stop();
    this.ambient = [];
    this.bursts = [];
    this.snowBins = [];
    this.snowCaps = [];
    this.snowWidth = 0;
    this.draining = false;
    this.ambientFade = 1;
    this.lastBurstAt = Number.NEGATIVE_INFINITY;
    this.clearCanvas();
  }

  destroy()       {
    this.clear();
    this.preset = null;
    this.palette = null;
    this.rgbCache.clear();
    this.normalizeCtx = null;
    this.normalizeTried = false;
  }

          clearCanvas()       {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      ctx.clearRect(0, 0, Math.max(1, this.width), Math.max(1, this.height));
    } catch {
      /* ignore context loss */
    }
  }

          frame = (time        )       => {
    if (!this.running) return;
    this.rafId = null;

    const previous = this.lastTime;
    const dt =
      previous === null ? 0 : clamp((time - previous) / 1000, 0, MAX_FRAME_DT);
    this.lastTime = time;

    this.update(dt);
    this.draw();

    if (this.running) {
      this.rafId = requestAnimationFrame(this.frame);
    }
  };

          update(dt        )       {
    const preset = this.preset;
    const palette = this.palette;
    if (!preset || !palette) return;
    const w = this.width;
    const h = this.height;
    if (w <= 0 || h <= 0) return;
    const shape = preset.shape;

    if (dt > 0) {
      if (this.draining) {
        this.ambientFade = Math.max(0, this.ambientFade - dt * 1.45);
      } else if (this.ambientFade < 1) {
        this.ambientFade = Math.min(1, this.ambientFade + dt * 2.2);
      }

      for (const p of this.ambient) {
        p.phase += p.wobbleFreq * dt;
        p.pulse += p.pulseSpeed * dt;

        if (shape === 'firefly') {
          p.x += (p.vxBase + Math.sin(p.phase) * p.wobbleAmp) * dt;
          p.y +=
            (p.vyBase + Math.cos(p.phase * 0.63 + 1.1) * p.wobbleAmp * 0.55) * dt;
        } else if (shape === 'snow') {
          // Dual-frequency air turbulence so flakes drift organically instead of like a pendulum.
          const gust = Math.sin(p.phase) * p.wobbleAmp + Math.sin(p.phase * 0.43 + 1.7) * (p.wobbleAmp * 0.55);
          p.x += (p.vxBase + gust) * dt;
          p.y += p.vyBase * dt;
          p.rot += p.rotSpeed * dt;
          p.tumble += p.tumbleSpeed * dt;
        } else {
          p.x += (p.vxBase + Math.sin(p.phase) * p.wobbleAmp) * dt;
          p.y += p.vyBase * dt;
          p.rot += p.rotSpeed * dt;
          p.tumble += p.tumbleSpeed * dt;
        }

        const margin = Math.max(24, p.size * 4);
        if (p.x < -margin) p.x = w + margin;
        else if (p.x > w + margin) p.x = -margin;

        if (shape === 'firefly') {
          if (p.y < -margin) p.y = h + margin;
          else if (p.y > h + margin) p.y = -margin;
        } else if (shape === 'snow' && p.y >= h - this.snowHeightAt(p.x) - 0.5) {
          if (!this.draining) {
            // Snow flake lands on the live snowbank, deposits volume, and puffs a tiny speck.
            const landY = h - this.snowHeightAt(p.x);
            this.depositSnow(p.x, Math.min(0.7, 0.22 + p.size * 0.14));
            this.spawnLandingDust(p.x, landY, p.colorIdx);
            p.y = -margin * 0.5;
            p.x = Math.random() * w;
          }
        } else if (p.y - margin > h) {
          if (!this.draining) {
            p.y = -margin;
            p.x = Math.random() * (w + margin * 2) - margin;
          }
        }
      }

      const gravity = preset.burstGravity;
      for (let i = this.bursts.length - 1; i >= 0; i -= 1) {
        const b = this.bursts[i];
        if (!b) continue;
        b.age += dt;
        if (b.age >= b.life) {
          this.bursts.splice(i, 1);
          continue;
        }
        b.vy = Math.min(480, b.vy + gravity * b.gravityScale * dt);
        b.phase += b.wobbleFreq * dt;
        b.pulse += b.pulseSpeed * dt;
        b.x += (b.vx + Math.sin(b.phase) * b.wobbleAmp) * dt;
        b.y += b.vy * dt;
        b.rot += b.rotSpeed * dt;
        b.tumble += b.tumbleSpeed * dt;

        if (b.y > h + 64 || b.x < -80 || b.x > w + 80) {
          this.bursts.splice(i, 1);
        }
      }

      if (this.draining && this.ambientFade <= 0 && this.bursts.length === 0) {
        this.running = false;
        this.lastTime = null;
      }
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Typing bursts                                                          */
  /* ---------------------------------------------------------------------- */

  /**
   * Spawn a burst of temporary particles with gravity. Throttled to one call per
   * BURST_THROTTLE_MS (120 ms) and hard-capped at MAX_BURST_PARTICLES (60) live
   * burst particles. Returns whether particles were spawned.
   */
  triggerBurst(rect                            , count         )          {
    const preset = this.preset;
    const palette = this.palette;
    if (!preset || !palette) return false;
    if (this.width <= 0 || this.height <= 0) return false;

    const now = nowMs();
    if (now - this.lastBurstAt < BURST_THROTTLE_MS) return false;

    const available = MAX_BURST_PARTICLES - this.bursts.length;
    if (available <= 0) return false;

    let requested        ;
    if (typeof count === 'number' && Number.isFinite(count)) {
      requested = Math.floor(count);
    } else {
      requested = Math.max(3, Math.min(18, Math.round(9 * this.density)));
    }
    if (requested <= 0) return false;

    const amount = Math.min(requested, available, MAX_BURST_PARTICLES);
    this.lastBurstAt = now;

    let canvasLeft = 0;
    let canvasTop = 0;
    try {
      const box = this.canvas.getBoundingClientRect();
      canvasLeft = box.left;
      canvasTop = box.top;
    } catch {
      canvasLeft = 0;
      canvasTop = 0;
    }

    let originX = this.width * 0.18;
    let originY = Math.min(8, this.height * 0.12);
    let originW = this.width * 0.64;
    let originH = Math.min(22, this.height * 0.25);

    if (rect) {
      originX = rect.left - canvasLeft;
      originY = rect.top - canvasTop;
      originW = Math.max(0, rect.width);
      originH = Math.min(36, Math.max(0, rect.height));
    }

    const shape = preset.shape;

    // Typing shakes loose a tiny bit of accumulated snow right where the burst spawns.
    if (shape === 'snow') {
      this.erodeSnow(originX + originW * 0.5, Math.max(24, originW * 0.35), 0.14);
    }

    for (let i = 0; i < amount; i += 1) {
      const x = clamp(
        originX + Math.random() * (originW > 0 ? originW : this.width * 0.5),
        0,
        this.width,
      );
      const y = clamp(
        originY + Math.random() * (originH > 0 ? originH : Math.min(22, this.height * 0.25)),
        0,
        this.height,
      );
      const angle = rand(-Math.PI * 0.85, -Math.PI * 0.15); // upward fan
      const launch = shape === 'firefly' ? rand(12, 34) : rand(26, 82);
      const vx = Math.cos(angle) * launch + rand(-12, 12);
      const vy = Math.sin(angle) * launch * (shape === 'firefly' ? 0.6 : 0.8) + rand(-4, 4);

      this.bursts.push({
        x,
        y,
        vx,
        vy,
        gravityScale: rand(0.75, 1.2),
        size: lerp(preset.size[0], preset.size[1], Math.random()) * rand(0.85, 1.15),
        rot: rand(0, TAU),
        rotSpeed: rand(-2.4, 2.4),
        tumble: rand(0, TAU),
        tumbleSpeed: rand(1.2, 2.8),
        phase: rand(0, TAU),
        wobbleAmp: shape === 'firefly' ? rand(6, 14) : rand(6, 16),
        wobbleFreq: rand(1.2, 2.6),
        pulse: rand(0, TAU),
        pulseSpeed: rand(2.2, 4.2),
        colorIdx: Math.floor(Math.random() * 1024),
        alpha: rand(0.68, 0.96),
        age: 0,
        life: shape === 'firefly' ? rand(1.0, 1.7) : rand(1.35, 2.2),
      });
    }

    return true;
  }

  /* ---------------------------------------------------------------------- */
  /* Rendering                                                              */
  /* ---------------------------------------------------------------------- */

          draw()       {
    const ctx = this.ctx;
    const preset = this.preset;
    const palette = this.palette;
    if (!ctx || !preset || !palette) return;
    const w = this.width;
    const h = this.height;
    if (w <= 0 || h <= 0) return;

    ctx.clearRect(0, 0, w, h);

    const colors = palette.particles;
    if (colors.length === 0) return;

    const shape = preset.shape;
    if (shape === 'snow') {
      this.ensureSnowBins(w);
    }
    const [alphaMin, alphaMax] = palette.alphaRange;

    if (this.ambientFade > 0.001) {
      for (const p of this.ambient) {
        const baseAlpha = alphaMin + (alphaMax - alphaMin) * p.alphaFactor;
        let alpha = baseAlpha * this.ambientFade;
        if (shape === 'firefly') {
          // Sine brightness breathing: 0.18 .. 1.0 of the base alpha.
          const breathe = 0.18 + 0.82 * (0.5 + 0.5 * Math.sin(p.pulse));
          alpha = clamp(alpha * breathe, 0, 1);
        }
        const color = colors[p.colorIdx % colors.length] ?? colors[0] ?? '#888888';
        this.drawShape(ctx, shape, p.x, p.y, p.size, p.rot, color, alpha, Math.cos(p.tumble));
      }
    }

    for (const b of this.bursts) {
      if (b.age >= b.life) continue;
      const fadeIn = Math.min(1, b.age / 0.06);
      const fadeOut = Math.min(1, (b.life - b.age) / 0.5);
      let alpha = b.alpha * Math.max(0, Math.min(fadeIn, fadeOut));
      if (shape === 'firefly') {
        const breathe = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(b.pulse));
        alpha *= breathe;
      }
      const color = colors[b.colorIdx % colors.length] ?? colors[0] ?? '#888888';
      this.drawShape(
        ctx,
        shape,
        b.x,
        b.y,
        b.size,
        b.rot,
        color,
        clamp(alpha, 0, 1),
        Math.cos(b.tumble),
      );
    }

    if (shape === 'snow') {
      this.drawSnowBank(ctx, w, h, palette);
    }

    ctx.globalAlpha = 1;
  }

          drawShape(
    ctx                          ,
    shape               ,
    x        ,
    y        ,
    size        ,
    rotation        ,
    color        ,
    alpha        ,
    flip        ,
  )       {
    if (alpha <= 0.001) return;

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);

    if (shape === 'firefly') {
      const radius = Math.max(7, size * 7.5);
      const rgb = this.rgbOf(color);
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 1)`);
      gradient.addColorStop(0.22, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.72)`);
      gradient.addColorStop(0.55, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.22)`);
      gradient.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TAU);
      ctx.fill();

      // Crisp luminous core.
      const cr = Math.min(255, rgb.r + 26);
      const cg = Math.min(255, rgb.g + 26);
      const cb = Math.min(255, rgb.b + 26);
      ctx.fillStyle = `rgb(${cr}, ${cg}, ${cb})`;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.75, size * 0.46), 0, TAU);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (shape === 'petal') {
      ctx.translate(x, y);
      ctx.rotate(rotation);
      ctx.scale(0.82 + 0.18 * flip, 1);
      ctx.fillStyle = color;
      const s = size;
      // Sakura petal: rounded base, notched tip.
      ctx.beginPath();
      ctx.moveTo(0, s * 0.95);
      ctx.bezierCurveTo(-s * 0.95, s * 0.42, -s * 0.88, -s * 0.62, -s * 0.3, -s * 0.95);
      ctx.quadraticCurveTo(0, -s * 0.6, s * 0.3, -s * 0.95);
      ctx.bezierCurveTo(s * 0.88, -s * 0.62, s * 0.95, s * 0.42, 0, s * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }

    if (shape === 'leaf') {
      ctx.translate(x, y);
      ctx.rotate(rotation);
      const absFlip = Math.min(1, Math.max(0.08, Math.abs(flip)));
      ctx.scale(flip < 0 ? -absFlip : absFlip, 1); // tumbling illusion
      const s = size * 1.18;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.bezierCurveTo(s * 0.72, -s * 0.42, s * 0.68, s * 0.45, 0, s);
      ctx.bezierCurveTo(-s * 0.68, s * 0.45, -s * 0.72, -s * 0.42, 0, -s);
      ctx.closePath();
      ctx.fill();

      // Soft veins give the leaf some structure.
      ctx.globalAlpha = clamp(alpha * 0.62, 0, 1);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.lineWidth = Math.max(0.55, s * 0.075);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.8);
      ctx.quadraticCurveTo(s * 0.06, 0, 0, s * 0.82);
      ctx.moveTo(0, -s * 0.1);
      ctx.lineTo(s * 0.34, -s * 0.38);
      ctx.moveTo(0, s * 0.16);
      ctx.lineTo(s * 0.32, -s * 0.12);
      ctx.moveTo(s * 0.02, -s * 0.36);
      ctx.lineTo(s * 0.3, -s * 0.62);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Snow: pure real-time crisp vector dots with subtle optical halo (no sprites, no SVG stickers).
    const r = clamp(size * 0.5, 0.55, 1.85);
    if (r >= 1.05) {
      const baseAlpha = ctx.globalAlpha;
      ctx.globalAlpha = baseAlpha * 0.22;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r * 2.1, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = baseAlpha;
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  /* ---------------------------------------------------------------------- */
  /* Snow accumulation heightfield & soft sprite cache                      */
  /* ---------------------------------------------------------------------- */

          snowEdgePads(width        )                                  {
    const maxPad = Math.max(0, width * 0.25);
    if (this.cornerLeft > 0 || this.cornerRight > 0) {
      return {
        left: Math.min(this.cornerLeft, maxPad),
        right: Math.min(this.cornerRight, maxPad),
      };
    }
    const fallback = Math.min(28, Math.max(12, width * 0.04));
    return { left: fallback, right: fallback };
  }

          snowTaper(x        , width        )         {
    const { left, right } = this.snowEdgePads(width);
    if (x <= left || x >= width - right) return 0;
    const usable = Math.max(1, width - left - right);
    const inset = Math.min(34, Math.max(14, usable * 0.08));
    const dist = Math.min(x - left, width - right - x);
    if (dist >= inset) return 1;
    const t = dist / inset;
    return t * t * (3 - 2 * t);
  }

          ensureSnowBins(width        )       {
    if (width <= 0) return;
    if (this.snowBins.length > 0 && Math.abs(width - this.snowWidth) < 2) return;
    const count = Math.max(48, Math.min(140, Math.round(width / 6)));
    const next = new Array        (count);
    const caps = new Array        (count);
    const pads = this.snowEdgePads(width);
    const innerSpan = Math.max(40, width - pads.left - pads.right);

    // Build 4-6 random overlapping Gaussian drifts so every session looks organic & unique.
    const moundCount = 4 + Math.floor(Math.random() * 3);
    const mounds                                                                      = [];
    for (let m = 0; m < moundCount; m += 1) {
      mounds.push({
        cx: pads.left + (0.08 + Math.random() * 0.84) * innerSpan,
        sigma: rand(26, Math.min(92, innerSpan * 0.22)),
        amp: rand(1.6, 5.2),
        capBoost: rand(1.5, 5.8),
      });
    }
    const baseFloor = rand(0.9, 2.1);

    for (let i = 0; i < count; i += 1) {
      const x = (i / (count - 1)) * width;
      const t = this.snowTaper(x, width);
      let h = baseFloor;
      let cap = 8.2;
      for (const m of mounds) {
        const d = (x - m.cx) / m.sigma;
        const bell = Math.exp(-0.5 * d * d);
        h += m.amp * bell;
        cap += m.capBoost * bell;
      }
      // Tiny natural irregularity so ridges never look mathematically flat.
      h += (Math.random() - 0.5) * 0.45;
      next[i] = Math.max(0, Math.min(cap, h) * t);
      caps[i] = Math.max(0, cap * t);
    }
    this.snowBins = next;
    this.snowCaps = caps;
    this.snowWidth = width;
  }

          snowHeightAt(x        )         {
    const bins = this.snowBins;
    const w = this.snowWidth;
    if (bins.length === 0 || w <= 0) return 0;
    const idx = clamp(Math.round((x / w) * (bins.length - 1)), 0, bins.length - 1);
    return bins[idx] ?? 0;
  }

          depositSnow(x        , amount        )       {
    const bins = this.snowBins;
    const caps = this.snowCaps;
    const w = this.snowWidth;
    if (bins.length === 0 || w <= 0) return;
    const center = clamp(Math.round((x / w) * (bins.length - 1)), 0, bins.length - 1);
    const spread = 1;
    for (let offset = -spread; offset <= spread; offset += 1) {
      const idx = center + offset;
      if (idx < 0 || idx >= bins.length) continue;
      const weight = offset === 0 ? 1 : 0.48;
      const cap = caps[idx] ?? 10;
      bins[idx] = Math.min(cap, (bins[idx] ?? 0) + amount * weight);
    }
    // Natural angle-of-repose relaxation: only spill when a pile grows noticeably steeper
    // than its neighbor, preserving organic bumpy mounds instead of flattening everything.
    const maxSlope = 2.1;
    for (let k = Math.max(1, center - 3); k <= Math.min(bins.length - 2, center + 3); k += 1) {
      const cur = bins[k] ?? 0;
      for (const nIdx of [k - 1, k + 1]) {
        const nb = bins[nIdx] ?? 0;
        if (cur - nb > maxSlope) {
          const spill = (cur - nb - maxSlope) * 0.35;
          bins[k] = cur - spill;
          bins[nIdx] = Math.min(caps[nIdx] ?? 10, nb + spill);
        }
      }
    }
  }

          erodeSnow(centerX        , radiusPx        , fraction        )       {
    const bins = this.snowBins;
    const w = this.snowWidth;
    if (bins.length === 0 || w <= 0) return;
    const span = Math.max(1, Math.round((radiusPx / w) * bins.length));
    const center = clamp(Math.round((centerX / w) * (bins.length - 1)), 0, bins.length - 1);
    for (let idx = Math.max(0, center - span); idx <= Math.min(bins.length - 1, center + span); idx += 1) {
      const bx = (idx / (bins.length - 1)) * w;
      const baseFloor = 1.4 * this.snowTaper(bx, w);
      const dist = Math.abs(idx - center) / span;
      const falloff = 1 - dist;
      const current = bins[idx] ?? 0;
      bins[idx] = Math.max(baseFloor, current - current * fraction * falloff);
    }
  }

          spawnLandingDust(x        , y        , colorIdx        )       {
    if (this.bursts.length >= MAX_BURST_PARTICLES - 2) return;
    if (Math.random() > 0.45) return; // subtle, not every single flake puffs
    const count = 1 + (Math.random() > 0.5 ? 1 : 0);
    for (let i = 0; i < count; i += 1) {
      this.bursts.push({
        x: x + rand(-2, 2),
        y: y - 0.5,
        vx: rand(-14, 14),
        vy: rand(-16, -6),
        gravityScale: 0.35,
        size: rand(0.7, 1.15),
        rot: 0,
        rotSpeed: 0,
        tumble: 0,
        tumbleSpeed: 0,
        phase: rand(0, TAU),
        wobbleAmp: 2,
        wobbleFreq: 2,
        pulse: 0,
        pulseSpeed: 0,
        colorIdx,
        alpha: rand(0.45, 0.72),
        age: 0,
        life: rand(0.3, 0.55),
      });
    }
  }

          drawSnowBank(
    ctx                          ,
    w        ,
    h        ,
    palette               ,
  )       {
    const bins = this.snowBins;
    if (bins.length < 2) return;

    const rgb = this.rgbOf(palette.edgeFill);
    const pads = this.snowEdgePads(w);
    const innerStart = pads.left;
    const innerEnd = Math.max(innerStart + 1, w - pads.right);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(innerStart, h);
    for (let i = 0; i < bins.length; i += 1) {
      const x = (i / (bins.length - 1)) * w;
      if (x < innerStart || x > innerEnd) continue;
      const y = h - (bins[i] ?? 0);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(innerEnd, h);
    ctx.closePath();

    if (typeof ctx.createLinearGradient === 'function') {
      // Bright airy top, densely packed opaque white resting edge right on the border.
      const grad = ctx.createLinearGradient(0, h - 10, 0, h);
      grad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.86)`);
      grad.addColorStop(0.55, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.96)`);
      grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 1)`);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = palette.edgeFill;
    }
    ctx.globalAlpha = 0.96;
    ctx.fill();

    // Subtle soft highlight rim along the curved top crest inside the rounded corners.
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < bins.length; i += 1) {
      const x = (i / (bins.length - 1)) * w;
      if (x < innerStart || x > innerEnd) continue;
      const y = h - (bins[i] ?? 0);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.strokeStyle = `rgba(${Math.min(255, rgb.r + 24)}, ${Math.min(255, rgb.g + 24)}, ${Math.min(255, rgb.b + 24)}, 0.95)`;
    ctx.lineWidth = 0.95;
    ctx.globalAlpha = 0.95;
    ctx.stroke();
    ctx.restore();
  }

          rgbOf(color        )      {
    const cached = this.rgbCache.get(color);
    if (cached) return cached;

    let parsed = parseRgbString(color);
    if (!parsed) {
      const normalized = this.normalizeColorWithCanvas(color);
      if (normalized) parsed = parseRgbString(normalized);
    }
    const rgb = parsed ?? { r: 190, g: 190, b: 190 };
    this.rgbCache.set(color, rgb);
    return rgb;
  }

  /** Resolve named / hsl colors through a detached 1x1 canvas when parsing fails. */
          normalizeColorWithCanvas(color        )                {
    if (this.normalizeTried && !this.normalizeCtx) return null;
    try {
      if (!this.normalizeCtx) {
        this.normalizeTried = true;
        if (typeof document === 'undefined') return null;
        const helper = document.createElement('canvas');
        helper.width = 1;
        helper.height = 1;
        this.normalizeCtx = helper.getContext('2d');
      }
      const ctx = this.normalizeCtx;
      if (!ctx) return null;
      ctx.fillStyle = '#000000';
      ctx.fillStyle = color;
      return typeof ctx.fillStyle === 'string' ? ctx.fillStyle : null;
    } catch {
      return null;
    }
  }
}


//# sourceURL=C:\Users\LENOVO\.gemini\antigravity\scratch\seasonal-accents\src\renderer.ts