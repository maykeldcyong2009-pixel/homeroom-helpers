"use client";
/**
 * The interactive night-sky background (black and white).
 *
 * - Layers of small twinkling stars that drift and shift with the pointer
 *   (parallax). Stars near the pointer glow, lean away and join into a
 *   little constellation.
 * - Big four-point stars that twinkle and turn. Hover one and it grows and
 *   spins; click it and it bursts into a ring of sparkles and comes back
 *   somewhere else.
 * - Watching eyes: a white almond eye with a warm red-brown iris and faint
 *   ripples around it. They follow the pointer, look around on their own,
 *   blink now and then, open wider when the pointer comes close, and blink
 *   when you tap them.
 * - Press and hold on empty space to pull the stars toward you; let go and
 *   they spring back. A quick click sends out a burst of sparkles.
 * - Now and then a shooting star crosses the sky.
 *
 * It sits behind everything (pointer-events: none), listens on the window,
 * pauses when the tab is hidden, and draws one still frame for people who
 * prefer reduced motion.
 */
import { useEffect, useRef } from "react";

interface Star {
  x: number;
  y: number;
  r: number;
  depth: number; // 0.2 (far) to 1 (near): parallax + drift speed
  phase: number;
  speed: number;
  ox: number; // push/pull offset
  oy: number;
}

interface BigStar extends Star {
  rot: number;
  spin: number;
  hover: number; // 0..1, eased
  pop: number; // 1 -> 0 while fading back in after a burst
}

interface Eye {
  x: number;
  y: number;
  size: number; // half width in px
  depth: number;
  lx: number; // where the iris is looking (offset, px)
  ly: number;
  tx: number; // wandering target
  ty: number;
  nextLook: number;
  blinkAt: number; // time a blink started (or -1)
  nextBlink: number;
  near: number; // 0..1, eased: pointer closeness
  phase: number;
  covered: boolean; // page text or a panel is on top of it
  vis: number; // 0..1, eased: fades the eye under text so the text stays readable
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}
interface Ring {
  x: number;
  y: number;
  r: number;
  life: number;
}
interface Comet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

const REACH = 140; // pointer influence on small stars
const PULL = 240; // reach of press-and-hold
const LINK = 110; // constellation line length
const BLINK_MS = 190;

const white = (a: number) => `rgba(255,255,255,${a})`;

export function StarField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let stars: Star[] = [];
    let bigs: BigStar[] = [];
    let eyes: Eye[] = [];
    const sparks: Spark[] = [];
    const rings: Ring[] = [];
    const comets: Comet[] = [];
    const pointer = { x: -9999, y: -9999, sx: 0, sy: 0, active: false, down: false, downAt: 0 };
    let raf = 0;
    let last = performance.now();
    let nextComet = last + 3000 + Math.random() * 5000;

    const makeStar = (x = Math.random() * w, y = Math.random() * h): Star => {
      const depth = 0.2 + Math.random() ** 2 * 0.8;
      return { x, y, depth, r: 0.45 + depth * 1.5 + (Math.random() < 0.05 ? 0.9 : 0), phase: Math.random() * 6.3, speed: 0.6 + Math.random() * 1.8, ox: 0, oy: 0 };
    };
    const makeBig = (x = Math.random() * w, y = Math.random() * h): BigStar => ({
      ...makeStar(x, y),
      depth: 0.55 + Math.random() * 0.45,
      r: 2.6 + Math.random() * 3.6,
      rot: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      hover: 0,
      pop: 0,
    });
    /** Eyes are spread out so they never bunch up. */
    const placeEyes = (count: number) => {
      const out = eyes.filter((e) => e.x < w - 30 && e.y < h - 30).slice(0, count);
      let tries = 0;
      while (out.length < count && tries++ < 400) {
        const size = 15 + Math.random() * 13;
        const x = 40 + Math.random() * (w - 80);
        const y = 90 + Math.random() * (h - 140);
        if (out.some((e) => Math.hypot(e.x - x, e.y - y) < 170)) continue;
        const now = performance.now();
        out.push({ x, y, size, depth: 0.5, lx: 0, ly: 0, tx: 0, ty: 0, nextLook: now + Math.random() * 2000, blinkAt: -1, nextBlink: now + 1500 + Math.random() * 5000, near: 0, phase: Math.random() * 6.3, covered: false, vis: 1 });
      }
      eyes = out;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const want = Math.min(420, Math.round((w * h) / 3500));
      stars = stars.filter((s) => s.x < w && s.y < h);
      while (stars.length < want) stars.push(makeStar());
      stars.length = want;
      const wantBig = Math.max(8, Math.min(30, Math.round((w * h) / 45000)));
      bigs = bigs.filter((s) => s.x < w && s.y < h);
      while (bigs.length < wantBig) bigs.push(makeBig());
      bigs.length = wantBig;
      placeEyes(Math.max(3, Math.min(8, Math.round((w * h) / 200000))));
      checkCovers();
      if (still) draw(performance.now(), 0);
    };

    const burst = (x: number, y: number, n = 26, speed = 160) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 40 + Math.random() * speed;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 });
      }
      if (sparks.length > 400) sparks.splice(0, sparks.length - 400);
    };

    /** Is there text, a control or a panel on top of this point? Then an eye there fades out. */
    const TEXTY = new Set(["H1", "H2", "H3", "H4", "H5", "P", "A", "BUTTON", "LABEL", "LI", "INPUT", "TEXTAREA", "SELECT", "IMG", "IFRAME", "PRE", "BLOCKQUOTE", "TABLE", "SPAN", "NAV", "HEADER", "FOOTER", "FORM", "SVG"]);
    const coveredAt = (x: number, y: number) => {
      let el = document.elementFromPoint(x, y);
      while (el && el !== document.body && el !== document.documentElement) {
        if (TEXTY.has(el.tagName.toUpperCase())) return true;
        const bg = getComputedStyle(el).backgroundColor;
        if (bg && bg !== "transparent" && !/rgba\([^)]*,\s*0\)$/.test(bg)) return true;
        el = el.parentElement;
      }
      return false;
    };
    const checkCovers = () => {
      for (const e of eyes) {
        // Check the middle, the corners, and above and below the eye.
        e.covered = [[0, 0], [-e.size, 0], [e.size, 0], [0, -e.size * 0.6], [0, e.size * 0.6]].some(([dx, dy]) => coveredAt(e.x - pointer.sx * e.depth * 0.03 + dx, e.y - pointer.sy * e.depth * 0.03 + dy));
      }
    };

    /** Where a star actually is on screen right now (parallax + push). */
    const screenPos = (s: Star) => ({ x: s.x - pointer.sx * s.depth * 0.03 + s.ox, y: s.y - pointer.sy * s.depth * 0.03 + s.oy });

    /** Pointer push (hover) or pull (press and hold) on a star. */
    const nudge = (s: Star, x: number, y: number, dt: number, reach: number) => {
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      const d = Math.hypot(dx, dy) || 1;
      let glow = 0;
      if (pointer.down && d < PULL) {
        const f = 1 - d / PULL;
        s.ox -= (dx / d) * f * 240 * dt;
        s.oy -= (dy / d) * f * 240 * dt;
        glow = f;
      } else if (pointer.active && d < reach) {
        const f = 1 - d / reach;
        glow = f;
        s.ox += (dx / d) * f * 104 * dt;
        s.oy += (dy / d) * f * 104 * dt;
      }
      if (!pointer.down) {
        s.ox *= 1 - Math.min(1, dt * 1.8);
        s.oy *= 1 - Math.min(1, dt * 1.8);
      }
      return glow;
    };

    function sparkle(x: number, y: number, r: number, rot: number, alpha: number) {
      const c = ctx!;
      // Halo
      const g = c.createRadialGradient(x, y, 0, x, y, r * 4.5);
      g.addColorStop(0, white(alpha * 0.4));
      g.addColorStop(1, white(0));
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r * 4.5, 0, Math.PI * 2);
      c.fill();
      // Four-point star
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      c.fillStyle = white(alpha);
      c.beginPath();
      const long = r * 2.6;
      const thin = r * 0.42;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        c.lineTo(Math.cos(a) * long, Math.sin(a) * long);
        c.lineTo(Math.cos(a + Math.PI / 4) * thin, Math.sin(a + Math.PI / 4) * thin);
      }
      c.closePath();
      c.fill();
      c.beginPath();
      c.arc(0, 0, r * 0.55, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    /** One eye: ripples, white almond, red-brown iris, black pupil, shine, dark outline. */
    function drawEye(e: Eye, t: number, open: number) {
      const c = ctx!;
      const x = e.x - pointer.sx * e.depth * 0.03;
      const y = e.y - pointer.sy * e.depth * 0.03;
      const s = e.size * (1 + e.near * 0.12);
      const lid = Math.max(0.04, open) * (0.95 + e.near * 0.2);

      const almond = (scale: number, lidScale: number, wob = 0) => {
        const hw = s * scale;
        const hh = s * 0.95 * lidScale * scale;
        c.beginPath();
        c.moveTo(x - hw, y);
        c.quadraticCurveTo(x, y - hh - wob, x + hw, y);
        c.quadraticCurveTo(x, y + hh + wob, x - hw, y);
        c.closePath();
      };

      // Faint ripples around the eye that breathe and swell when you're near.
      c.lineWidth = 1;
      for (let i = 1; i <= 4; i++) {
        const k = 1 + i * 0.55 + Math.sin(t * 0.0012 + e.phase + i) * 0.05;
        c.strokeStyle = white((0.1 + e.near * 0.12) / i);
        almond(k, Math.max(0.6, lid), Math.sin(t * 0.002 + i) * 2);
        c.stroke();
      }
      // Soft glow so the eye reads against the black sky.
      const glow = c.createRadialGradient(x, y, s * 0.4, x, y, s * 2);
      glow.addColorStop(0, white(0.08 + e.near * 0.08));
      glow.addColorStop(1, white(0));
      c.fillStyle = glow;
      c.beginPath();
      c.arc(x, y, s * 2, 0, Math.PI * 2);
      c.fill();

      // White of the eye, shaded at the edges so it looks round.
      c.save();
      almond(1, lid);
      const sclera = c.createRadialGradient(x, y - s * 0.1, s * 0.1, x, y, s * 1.05);
      sclera.addColorStop(0, "#ffffff");
      sclera.addColorStop(0.7, "#ecebe8");
      sclera.addColorStop(1, "#9d9a95");
      c.fillStyle = sclera;
      c.fill();
      c.clip();

      // Iris and pupil, looking toward e.lx/e.ly.
      const ix = x + e.lx;
      const iy = y + e.ly;
      const ir = s * 0.5;
      const iris = c.createRadialGradient(ix, iy, ir * 0.15, ix, iy, ir);
      iris.addColorStop(0, "#e07a45");
      iris.addColorStop(0.45, "#a8361f");
      iris.addColorStop(0.85, "#5a140c");
      iris.addColorStop(1, "#1a0503");
      c.fillStyle = iris;
      c.beginPath();
      c.arc(ix, iy, ir, 0, Math.PI * 2);
      c.fill();
      // Fine iris streaks
      c.strokeStyle = "rgba(255,190,140,0.18)";
      c.lineWidth = 0.6;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + e.phase;
        c.beginPath();
        c.moveTo(ix + Math.cos(a) * ir * 0.38, iy + Math.sin(a) * ir * 0.38);
        c.lineTo(ix + Math.cos(a) * ir * 0.9, iy + Math.sin(a) * ir * 0.9);
        c.stroke();
      }
      c.fillStyle = "#050505";
      c.beginPath();
      c.arc(ix, iy, ir * (0.36 + e.near * 0.14), 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "rgba(255,255,255,0.9)";
      c.beginPath();
      c.arc(ix - ir * 0.3, iy - ir * 0.32, ir * 0.16, 0, Math.PI * 2);
      c.fill();
      // Shadow from the upper lid
      const lidShade = c.createLinearGradient(x, y - s, x, y);
      lidShade.addColorStop(0, "rgba(0,0,0,0.45)");
      lidShade.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = lidShade;
      c.fillRect(x - s, y - s, s * 2, s);
      c.restore();

      // Thick dark outline
      almond(1, lid);
      c.lineWidth = Math.max(2, s * 0.13);
      c.strokeStyle = "#060606";
      c.stroke();
      c.lineWidth = 1;
      c.strokeStyle = white(0.35);
      almond(1.09, lid * 1.02);
      c.stroke();
    }

    function draw(t: number, dt: number) {
      const c = ctx!;
      c.clearRect(0, 0, w, h);
      const tx = pointer.active ? pointer.x - w / 2 : 0;
      const ty = pointer.active ? pointer.y - h / 2 : 0;
      pointer.sx += (tx - pointer.sx) * Math.min(1, dt * 2.5);
      pointer.sy += (ty - pointer.sy) * Math.min(1, dt * 2.5);

      // Small stars
      const near: Array<{ x: number; y: number; d: number }> = [];
      for (const s of stars) {
        s.x -= s.depth * 4 * dt;
        if (s.x < -4) s.x += w + 8;
        let { x, y } = screenPos(s);
        const glow = nudge(s, x, y, dt, REACH);
        ({ x, y } = screenPos(s));
        const tw = still ? 0.8 : 0.55 + 0.45 * Math.sin(t * 0.001 * s.speed + s.phase);
        const alpha = Math.min(1, (0.25 + s.depth * 0.6) * tw + glow * 0.8);
        const r = s.r * (1 + glow * 0.9);
        if (r > 1.3 || glow > 0.2) {
          const g = c.createRadialGradient(x, y, 0, x, y, r * 5);
          g.addColorStop(0, white(alpha * 0.35));
          g.addColorStop(1, white(0));
          c.fillStyle = g;
          c.beginPath();
          c.arc(x, y, r * 5, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = white(alpha);
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
        if (glow > 0.15) near.push({ x, y, d: Math.hypot(x - pointer.x, y - pointer.y) });
      }

      // Constellation lines near the pointer
      if (near.length > 1) {
        near.sort((a, b) => a.d - b.d);
        const pts = near.slice(0, 14);
        c.lineWidth = 0.8;
        for (let i = 0; i < pts.length; i++) {
          for (let j = i + 1; j < pts.length; j++) {
            const dist = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
            if (dist > LINK) continue;
            c.strokeStyle = white(0.4 * (1 - dist / LINK));
            c.beginPath();
            c.moveTo(pts[i].x, pts[i].y);
            c.lineTo(pts[j].x, pts[j].y);
            c.stroke();
          }
        }
      }

      // Big four-point stars
      for (const s of bigs) {
        s.x -= s.depth * 3 * dt;
        if (s.x < -20) s.x += w + 40;
        const p = screenPos(s);
        nudge(s, p.x, p.y, dt, REACH * 0.6);
        const { x, y } = screenPos(s);
        const over = pointer.active && Math.hypot(x - pointer.x, y - pointer.y) < s.r * 5 + 14 ? 1 : 0;
        s.hover += (over - s.hover) * Math.min(1, dt * 8);
        s.rot += (s.spin + s.hover * 4) * dt;
        s.pop = Math.max(0, s.pop - dt * 0.8);
        const tw = still ? 0.85 : 0.6 + 0.4 * Math.sin(t * 0.0013 * s.speed + s.phase);
        sparkle(x, y, s.r * (1 + s.hover * 0.7) * (1 - s.pop * 0.9), s.rot, Math.min(1, tw + s.hover * 0.4) * (1 - s.pop));
      }

      // Eyes
      for (const e of eyes) {
        const ex = e.x - pointer.sx * e.depth * 0.03;
        const ey = e.y - pointer.sy * e.depth * 0.03;
        const max = e.size * 0.42;
        let gx = e.tx;
        let gy = e.ty;
        const d = Math.hypot(pointer.x - ex, pointer.y - ey);
        if (pointer.active) {
          // Look at the pointer.
          const k = Math.min(1, d / 220) * max;
          gx = ((pointer.x - ex) / (d || 1)) * k;
          gy = ((pointer.y - ey) / (d || 1)) * k * 0.7;
        } else if (t > e.nextLook) {
          // Glance around on their own.
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * max;
          e.tx = Math.cos(a) * r;
          e.ty = Math.sin(a) * r * 0.6;
          e.nextLook = t + 900 + Math.random() * 2600;
        }
        e.lx += (gx - e.lx) * Math.min(1, dt * 9);
        e.ly += (gy - e.ly) * Math.min(1, dt * 9);
        const close = pointer.active && d < 160 ? 1 - d / 160 : 0;
        e.near += (close - e.near) * Math.min(1, dt * 5);
        if (!still && t > e.nextBlink && e.blinkAt < 0) {
          e.blinkAt = t;
          e.nextBlink = t + 2500 + Math.random() * 6000;
        }
        let open = 1;
        if (e.blinkAt >= 0) {
          const k = (t - e.blinkAt) / BLINK_MS;
          if (k >= 1) e.blinkAt = -1;
          else open = 1 - Math.sin(k * Math.PI);
        }
        e.vis += ((e.covered ? 0.1 : 1) - e.vis) * Math.min(1, dt * 6);
        c.globalAlpha = still ? (e.covered ? 0.1 : 1) : e.vis;
        drawEye(e, t, open);
        c.globalAlpha = 1;
      }

      // Bursts: rings
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.r += 160 * dt;
        r.life -= dt * 1.4;
        if (r.life <= 0) {
          rings.splice(i, 1);
          continue;
        }
        c.strokeStyle = white(r.life * 0.8);
        c.lineWidth = 1.5;
        c.beginPath();
        c.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        c.stroke();
      }

      // Shooting stars
      for (let i = comets.length - 1; i >= 0; i--) {
        const k = comets[i];
        k.x += k.vx * dt;
        k.y += k.vy * dt;
        k.life -= dt * 0.9;
        if (k.life <= 0 || k.x < -200 || k.y > h + 200) {
          comets.splice(i, 1);
          continue;
        }
        const tail = c.createLinearGradient(k.x, k.y, k.x - k.vx * 0.2, k.y - k.vy * 0.2);
        tail.addColorStop(0, white(0.95 * k.life));
        tail.addColorStop(1, white(0));
        c.strokeStyle = tail;
        c.lineWidth = 1.8;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(k.x, k.y);
        c.lineTo(k.x - k.vx * 0.2, k.y - k.vy * 0.2);
        c.stroke();
      }

      // Sparkles
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - dt * 2.2;
        p.vy = p.vy * (1 - dt * 2.2) + 30 * dt;
        p.life -= dt * 1.1;
        if (p.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        c.fillStyle = white(p.life);
        c.beginPath();
        c.arc(p.x, p.y, 1.7 * p.life + 0.4, 0, Math.PI * 2);
        c.fill();
      }
    }

    const frame = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (t > nextComet) {
        const fromTop = Math.random() < 0.6;
        comets.push({
          x: fromTop ? w * (0.3 + Math.random() * 0.7) : w + 20,
          y: fromTop ? -20 : Math.random() * h * 0.5,
          vx: -(500 + Math.random() * 300),
          vy: 220 + Math.random() * 200,
          life: 1,
        });
        nextComet = t + 4000 + Math.random() * 9000;
      }
      draw(t, dt);
      raf = requestAnimationFrame(frame);
    };

    const onMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };
    const onLeave = () => {
      pointer.active = false;
      pointer.down = false;
      pointer.x = pointer.y = -9999;
    };
    const onDown = (e: PointerEvent) => {
      // Only on empty space, not when pressing buttons, links or text boxes.
      const el = e.target as Element | null;
      if (el?.closest("a,button,input,textarea,select,label,summary,[role=dialog],.answer,section,iframe")) return;
      // Pressing on words still selects them (so text can be copied), but
      // playing with the background never highlights letters by accident.
      if (el && hasOwnText(el)) return;
      document.documentElement.classList.add("hh-noselect");
      window.getSelection()?.removeAllRanges();
      const x = e.clientX;
      const y = e.clientY;
      pointer.x = x;
      pointer.y = y;
      pointer.active = true;
      // Tap an eye: it blinks.
      for (const eye of eyes) {
        const ex = eye.x - pointer.sx * eye.depth * 0.03;
        const ey = eye.y - pointer.sy * eye.depth * 0.03;
        if (Math.hypot(x - ex, y - ey) < eye.size * 1.2) {
          eye.blinkAt = performance.now();
          return;
        }
      }
      // Click a big star: it bursts and comes back somewhere else.
      for (const s of bigs) {
        const p = screenPos(s);
        if (s.pop < 0.2 && Math.hypot(x - p.x, y - p.y) < s.r * 3 + 10) {
          rings.push({ x: p.x, y: p.y, r: s.r * 2, life: 1 });
          burst(p.x, p.y, 40, 240);
          Object.assign(s, makeBig(), { pop: 1 });
          return;
        }
      }
      pointer.down = true;
      pointer.downAt = performance.now();
      burst(x, y);
    };
    const onUp = (e: PointerEvent) => {
      pointer.down = false;
      document.documentElement.classList.remove("hh-noselect");
      // A finger lifting off the screen shouldn't leave a "pointer" behind.
      if (e.pointerType !== "mouse") onLeave();
    };
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !still) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    resize();
    window.addEventListener("resize", resize);
    // Pages change and scroll under the eyes, so look again now and then.
    const coverTimer = window.setInterval(() => !document.hidden && checkCovers(), 700);
    const onScroll = () => checkCovers();
    window.addEventListener("scroll", onScroll, { passive: true });
    if (!still) {
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("pointerdown", onDown, { passive: true });
      window.addEventListener("pointerup", onUp, { passive: true });
      window.addEventListener("pointercancel", onUp, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
      document.addEventListener("visibilitychange", onVisibility);
      raf = requestAnimationFrame(frame);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(coverTimer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      document.documentElement.classList.remove("hh-noselect");
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 -z-10 h-full w-full" />;
}

/** True when the element itself holds words (not just other elements). */
function hasOwnText(el: Element) {
  for (const n of el.childNodes) if (n.nodeType === Node.TEXT_NODE && n.textContent?.trim()) return true;
  return false;
}
