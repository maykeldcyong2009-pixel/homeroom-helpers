"use client";
/**
 * The interactive night-sky background.
 *
 * - Three layers of twinkling stars that drift slowly and shift with the
 *   pointer (parallax).
 * - Stars near the pointer glow brighter, lean away from it a little and get
 *   joined into a small constellation.
 * - Clicking or tapping empty space sends out a burst of sparkles.
 * - Now and then a shooting star crosses the sky.
 *
 * It sits behind everything (pointer-events: none), listens on the window,
 * pauses when the tab is hidden, and draws one still frame for people who
 * prefer reduced motion.
 */
import { useEffect, useRef } from "react";

interface Star {
  x: number; // base position (CSS px)
  y: number;
  r: number; // radius
  depth: number; // 0.2 (far) to 1 (near): parallax + drift speed
  phase: number; // twinkle offset
  speed: number; // twinkle speed
  hue: number; // slight colour tint
  ox: number; // current push offset from the pointer
  oy: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number; // 1 → 0
  hue: number;
}

interface Comet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

/** Star tints: mostly white, some icy blue and soft violet. */
const HUES = [0, 0, 0, 215, 260];
const REACH = 140; // how far (px) the pointer's influence extends
const LINK = 110; // max distance (px) for constellation lines

export function StarField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let stars: Star[] = [];
    const sparks: Spark[] = [];
    const comets: Comet[] = [];
    // Pointer position (and a smoothed copy used for parallax).
    const pointer = { x: -9999, y: -9999, sx: 0, sy: 0, active: false };
    let raf = 0;
    let last = performance.now();
    let nextComet = last + 3000 + Math.random() * 5000;

    const makeStar = (x = Math.random() * w, y = Math.random() * h): Star => {
      const depth = 0.2 + Math.random() ** 2 * 0.8;
      return {
        x, y, depth,
        r: 0.4 + depth * 1.4 + (Math.random() < 0.04 ? 0.8 : 0),
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 1.8,
        hue: HUES[Math.floor(Math.random() * HUES.length)],
        ox: 0, oy: 0,
      };
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // About one star per 3,500 px², capped so big screens stay smooth.
      const want = Math.min(420, Math.round((w * h) / 3500));
      stars = stars.filter((s) => s.x < w && s.y < h);
      while (stars.length < want) stars.push(makeStar());
      stars.length = want;
      if (still) draw(0, 0);
    };

    const burst = (x: number, y: number) => {
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 40 + Math.random() * 160;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, hue: HUES[i % HUES.length] || 45 });
      }
      // Leave a couple of new stars behind where you clicked.
      for (let i = 0; i < 3; i++) {
        const s = makeStar(x + (Math.random() - 0.5) * 60, y + (Math.random() - 0.5) * 60);
        s.depth = 1;
        stars.push(s);
      }
      if (stars.length > 520) stars.splice(0, stars.length - 520);
    };

    const color = (hue: number, alpha: number) =>
      hue === 0 ? `rgba(255,255,255,${alpha})` : `hsla(${hue},90%,82%,${alpha})`;

    function draw(t: number, dt: number) {
      ctx!.clearRect(0, 0, w, h);
      // Ease the parallax offset toward the pointer.
      const tx = pointer.active ? pointer.x - w / 2 : 0;
      const ty = pointer.active ? pointer.y - h / 2 : 0;
      pointer.sx += (tx - pointer.sx) * Math.min(1, dt * 2.5);
      pointer.sy += (ty - pointer.sy) * Math.min(1, dt * 2.5);

      const near: Array<{ x: number; y: number; d: number }> = [];
      for (const s of stars) {
        // Slow drift to the left; near stars move faster. Wrap around.
        s.x -= s.depth * 4 * dt;
        if (s.x < -4) s.x += w + 8;

        let x = s.x - pointer.sx * s.depth * 0.03;
        let y = s.y - pointer.sy * s.depth * 0.03;

        // Lean away from the pointer, then spring back.
        const dx = x - pointer.x;
        const dy = y - pointer.y;
        const d = Math.hypot(dx, dy);
        let glow = 0;
        if (pointer.active && d < REACH) {
          const f = 1 - d / REACH;
          glow = f;
          s.ox += (dx / (d || 1)) * f * 26 * dt * 4;
          s.oy += (dy / (d || 1)) * f * 26 * dt * 4;
        }
        s.ox *= 1 - Math.min(1, dt * 1.8);
        s.oy *= 1 - Math.min(1, dt * 1.8);
        x += s.ox;
        y += s.oy;

        const tw = still ? 0.8 : 0.55 + 0.45 * Math.sin(t * 0.001 * s.speed + s.phase);
        const alpha = Math.min(1, (0.25 + s.depth * 0.6) * tw + glow * 0.8);
        const r = s.r * (1 + glow * 0.9);

        if (r > 1.3 || glow > 0.2) {
          // Soft halo on the bigger / excited stars.
          const g = ctx!.createRadialGradient(x, y, 0, x, y, r * 5);
          g.addColorStop(0, color(s.hue || 250, alpha * 0.35));
          g.addColorStop(1, color(s.hue || 250, 0));
          ctx!.fillStyle = g;
          ctx!.beginPath();
          ctx!.arc(x, y, r * 5, 0, Math.PI * 2);
          ctx!.fill();
        }
        ctx!.fillStyle = color(s.hue, alpha);
        ctx!.beginPath();
        ctx!.arc(x, y, r, 0, Math.PI * 2);
        ctx!.fill();

        if (glow > 0.15) near.push({ x, y, d });
      }

      // Constellation lines between stars close to the pointer.
      if (near.length > 1) {
        near.sort((a, b) => a.d - b.d);
        const pts = near.slice(0, 14);
        ctx!.lineWidth = 0.8;
        for (let i = 0; i < pts.length; i++) {
          for (let j = i + 1; j < pts.length; j++) {
            const dist = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
            if (dist > LINK) continue;
            ctx!.strokeStyle = `rgba(200,160,255,${0.45 * (1 - dist / LINK)})`;
            ctx!.beginPath();
            ctx!.moveTo(pts[i].x, pts[i].y);
            ctx!.lineTo(pts[j].x, pts[j].y);
            ctx!.stroke();
          }
        }
      }

      // Shooting stars.
      for (let i = comets.length - 1; i >= 0; i--) {
        const c = comets[i];
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.life -= dt * 0.9;
        if (c.life <= 0 || c.x < -200 || c.y > h + 200) {
          comets.splice(i, 1);
          continue;
        }
        const tail = ctx!.createLinearGradient(c.x, c.y, c.x - c.vx * 0.18, c.y - c.vy * 0.18);
        tail.addColorStop(0, `rgba(255,255,255,${0.9 * c.life})`);
        tail.addColorStop(1, "rgba(200,150,255,0)");
        ctx!.strokeStyle = tail;
        ctx!.lineWidth = 1.6;
        ctx!.lineCap = "round";
        ctx!.beginPath();
        ctx!.moveTo(c.x, c.y);
        ctx!.lineTo(c.x - c.vx * 0.18, c.y - c.vy * 0.18);
        ctx!.stroke();
      }

      // Click sparkles.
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
        ctx!.fillStyle = color(p.hue, p.life);
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, 1.6 * p.life + 0.4, 0, Math.PI * 2);
        ctx!.fill();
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
      pointer.x = pointer.y = -9999;
    };
    const onDown = (e: PointerEvent) => {
      // Only burst on empty space, not when pressing buttons, links or text boxes.
      const el = e.target as Element | null;
      if (el?.closest("a,button,input,textarea,select,label,summary,[role=dialog],.answer")) return;
      burst(e.clientX, e.clientY);
    };
    const onUp = (e: PointerEvent) => {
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
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 -z-10 h-full w-full" />;
}
