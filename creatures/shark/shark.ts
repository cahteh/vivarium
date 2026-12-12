// The shark: a great white, a shadow far below the surface, seen from straight above.
//
// It lives in an environment that gives it water to be seen through and a light to be lit by
// (see environments/murky-depths). It draws two layers into the environment's box:
//   body : the body, fins and two faint wake trails, drawn on a 2D canvas, then bent by the water.
//          It sits below the light, so the net of light slides across its back.
//   cast : the shadow the body throws on the water below it. Same outline, softer, a little
//          larger, set off away from the light. It sits above the light, so the net is dimmed
//          inside it. The gap between body and cast shadow is what shows depth.
//
// Map of this file
//   1. Anatomy        how wide the shark is along its length
//   2. shark()        set up the layers, then each frame: sense, decide, swim, draw
//      2a. Layers     body and cast shadow, both seen through the water
//      2b. Size       canvases follow the box; the shark is a fifth of the width, 150-300 px
//      2c. Swimmer    position, heading, speed, tail, and what it is doing now (mode)
//      2d. Body       the spine, laid along the path the head swam, and points on the outline
//      2e. Draw       wakes, body, fins, tail fin, cast shadow
//      2f. Life       each frame: senses, behaviour, motion, depth, draw
//      2g. Start      play only while on screen; one still frame for reduced motion
// Original code. No dependencies.
import type { MurkyDepths } from "../../environments/murky-depths/murky-depths";

// ─── 1. Anatomy ───────────────────────────────────────────────────────────────
// Half-width of the body along its length (0 = snout, 1 = tail tip), as a share of length.
// A great white (Carcharodon carcharias): a cone of a snout, a heavy body that is widest just ahead
// of the pectoral fins and holds that width to the middle of them, then a slight taper to a thick
// tail stalk that carries well back, in one even line with no bump before the tail.
const PROFILE: [number, number][] = [[0, 0], [0.015, 0.009], [0.045, 0.027], [0.09, 0.05], [0.14, 0.07], [0.2, 0.084], [0.25, 0.09], [0.33, 0.09], [0.42, 0.087], [0.52, 0.081], [0.62, 0.072], [0.72, 0.061], [0.81, 0.049], [0.87, 0.04], [0.92, 0.031], [0.96, 0.02], [1, 0.006]];
// A smooth curve through the points (a cubic through each pair, with slopes taken from the neighbours),
// so the outline has no steps or bumps at the points themselves.
const SLOPE = PROFILE.map((_, k) => {
  const a = PROFILE[Math.max(0, k - 1)], b = PROFILE[Math.min(PROFILE.length - 1, k + 1)];
  return (b[1] - a[1]) / (b[0] - a[0]);
});
const halfWidth = (s: number) => {
  for (let k = 1; k < PROFILE.length; k++) {
    const [s1, w1] = PROFILE[k];
    if (s <= s1) {
      const [s0, w0] = PROFILE[k - 1], h = s1 - s0, u = (s - s0) / h, u2 = u * u, u3 = u2 * u;
      return Math.max(0, (2 * u3 - 3 * u2 + 1) * w0 + (u3 - 2 * u2 + u) * h * SLOPE[k - 1] + (-2 * u3 + 3 * u2) * w1 + (u3 - u2) * h * SLOPE[k]);
    }
  }
  return 0;
};

type Pt = { x: number; y: number; t: number };

// ─── 2. shark() ───────────────────────────────────────────────────────────────
// Puts a shark in the environment and returns a function that removes it.
export function shark(env: MurkyDepths, still = matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const box = env.box;
  // 2a. Layers
  const layer = (name: string, after: boolean) => {
    const c = document.createElement("canvas");
    c.className = name; c.setAttribute("aria-hidden", "true");
    if (after) env.light.after(c); else env.light.before(c);
    return c;
  };
  const bodyC = layer("body", false), castC = layer("cast", true);
  const bodyL = env.through(bodyC), castL = env.through(castC);
  let ctx = bodyL.ctx;
  const S = bodyL.S;
  let bend = 0.0015; // how far the water bends the shadow: a faint ripple, a touch more when it moves fast
  let rip = 1; // how much the ripples pull at the outline being drawn (more for the cast shadow)
  const show = (wt: number) => { bodyL.show(wt, bend); castL.show(wt, bend * 1.2); };

  let W = 0, H = 0, L = 0; // box width and height, shark length
  let leanNow = 0; // which side the pointer is on, -1..1; the shafts of light lean that way

  // 2b. Size
  const size = () => {
    W = box.clientWidth; H = box.clientHeight;
    L = Math.max(150, Math.min(W * 0.2, 300)); // small: it is far below
    bodyL.size(Math.round(W * S), Math.round(H * S)); castL.size(Math.round(W * castL.S), Math.round(H * castL.S));
    env.size();
  };
  size();

  // 2c. Swimmer
  // Modes: wander (rests and roams the edges), notice (turns to the pointer), through (swims
  // through it), cross (on to the far side), look (one look back), hang (floats where it is),
  // run (a fast lap along one side).
  let x = W * 0.14, y = H * 0.55, th = 0.12, turn = 0, phase = 0;
  const wakes: [Pt[], Pt[]] = [[], []];
  let wt = 0; // water time, for the ripples
  let tx = 0, ty = 0, until = 1.5 + Math.random() * 2, resting = true; // wander target, time left in this state
  let vel = 0, effort = 0, beat = 0.1, stroke = 0, beating = false; // speed, tail effort 0..1, tail swing, time left in this beat or glide
  let px = -1, py = -1, sensed = 0; // pointer, and when it last moved
  let mode: "wander" | "notice" | "through" | "cross" | "hang" | "run" | "look" = "wander";
  let route: [number, number][] = []; // a fast run: the points still to pass
  let bx = 0, by = 0; // where the pointer was when it swam through it
  let qx = 0, qy = 0, cool = 0, left = 0; // where it was sent, time before the pointer can draw it again, time left in this mode
  let passed = 0; // when it last swam through the pointer

  const onMove = (e: PointerEvent) => { const r = box.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; sensed = performance.now(); };
  const onLeave = () => { px = -1; };

  // 2d. Body
  // pose() lays the spine behind the snout and bends it with the tail beat and the turn.
  // on(s, side) gives a point on the body: s along the length (0 snout, 1 tail), side across it.
  let spine: { x: number; y: number; nx: number; ny: number }[] = [];
  const N = 30;
  // The head leads and the body follows: the spine is laid along the path the snout has just
  // travelled (trail), not as a stiff rod behind it. In a turn the tail comes round after the head
  // instead of swinging out sideways. The tail beat is then added across that path.
  const trail: { x: number; y: number }[] = [];
  const pose = () => {
    const base: { x: number; y: number }[] = [];
    let px0 = x, py0 = y, k0 = 0, used = 0; // walking back along the trail from the snout
    let dirx = -Math.cos(th), diry = -Math.sin(th);
    for (let k = 0; k <= N; k++) {
      let need = (k / N) * L - used;
      while (need > 0) {
        if (k0 < trail.length) {
          const q = trail[k0], dx = q.x - px0, dy = q.y - py0, d = Math.hypot(dx, dy);
          if (d < 1e-3) { k0++; continue; }
          dirx = dx / d; diry = dy / d;
          if (d > need) { px0 += dirx * need; py0 += diry * need; used += need; need = 0; }
          else { px0 = q.x; py0 = q.y; used += d; need -= d; k0++; }
        } else { px0 += dirx * need; py0 += diry * need; used += need; need = 0; } // no path yet: straight on
      }
      base.push({ x: px0, y: py0 });
    }
    const pts = base.map((p, k) => {
      const s = k / N, a = base[Math.max(0, k - 1)], b = base[Math.min(N, k + 1)];
      const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 1;
      // a stiff swimmer: the front two thirds hardly bend, and the tail stalk does the work
      const sway = beat * (0.085 * Math.sin(phase - s * 2.2) * s * s * s + 0.008 * Math.sin(phase - 0.6) * (1 - s)) * L;
      return { x: p.x + (-dy / d) * sway, y: p.y + (dx / d) * sway };
    });
    spine = pts.map((p, k) => {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(N, k + 1)];
      const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 1;
      return { x: p.x, y: p.y, nx: -dy / d, ny: dx / d };
    });
  };
  const on = (s: number, side: number) => {
    const f = Math.min(N - 0.001, Math.max(0, s * N)), k = f | 0, u = f - k, a = spine[k], b = spine[k + 1];
    const nx = a.nx + (b.nx - a.nx) * u, ny = a.ny + (b.ny - a.ny) * u;
    const qx = a.x + (b.x - a.x) * u + nx * side * L, qy = a.y + (b.y - a.y) * u + ny * side * L;
    // seen through moving water: slow ripples bend the outline, more at the edges than on the spine
    const k1 = Math.sin(qx * 0.026 + qy * 0.014 + wt * 0.9), k2 = Math.cos(qy * 0.034 - qx * 0.01 - wt * 0.65), k3 = Math.sin((qx + qy) * 0.042 + wt * 1.3);
    const amp = L * (0.002 + Math.abs(side) * 0.007) * rip;
    return [qx + (k1 + k3 * 0.25) * amp, qy + (k2 - k3 * 0.25) * amp] as const;
  };

  // past(s, side): as on(), but s may run past the tail tip (s > 1), straight on along the tail's line
  const past = (s: number, side: number) => {
    const [qx, qy] = on(Math.min(1, s), side);
    if (s <= 1) return [qx, qy] as const;
    const a = spine[N - 1], b = spine[N], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, e = (s - 1) * L;
    return [qx + ((b.x - a.x) / d) * e, qy + ((b.y - a.y) / d) * e] as const;
  };

  const fin = (s0: number, s1: number, tipS: number, tipOut0: number, sign: number) => {
    // in a turn the body banks: seen from above, the inside fin shortens and the outside one lengthens
    const tipOut = tipOut0 * (1 - 0.15 * sign * Math.max(-1, Math.min(1, turn / 0.55)));
    const [ax, ay] = on(s0, sign * halfWidth(s0) * 0.8), [bx, by] = on(s1, sign * halfWidth(s1) * 0.8);
    const [tx, ty] = on(tipS, sign * tipOut), [c1x, c1y] = on((s0 + tipS) / 2 - 0.02, sign * tipOut * 0.72), [c2x, c2y] = on((s1 + tipS) / 2 + 0.03, sign * tipOut * 0.42);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(c1x, c1y, tx, ty); ctx.quadraticCurveTo(c2x, c2y, bx, by); ctx.closePath(); ctx.fill();
  };

  // 2e. Draw
  const draw = (now: number) => {
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // two wake trails, one off each side: faint, widening, gone in a few seconds
    ctx.lineCap = "round";
    for (const w of wakes) {
      for (let k = 1; k < w.length; k++) {
        const age = (now - w[k].t) / 9000;
        if (age > 1) continue;
        ctx.strokeStyle = `rgba(150, 205, 240, ${0.1 * (1 - age) * (1 - age)})`;
        ctx.lineWidth = 1 + age * 8;
        ctx.beginPath(); ctx.moveTo(w[k - 1].x, w[k - 1].y); ctx.lineTo(w[k].x, w[k].y); ctx.stroke();
      }
    }

    // the body: a soft edge, softer and fainter the deeper it is
    // Drawn solid, then faded as one piece, so no seam shows where a fin overlaps the body.
    const fade = (a: number) => { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.shadowBlur = 0; ctx.globalCompositeOperation = "destination-in"; ctx.fillStyle = `rgba(0, 0, 0, ${a})`; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore(); };
    const bodyA = 0.86 - 0.22 * depth; // a large animal a long way down
    ctx.shadowColor = "rgba(1, 5, 12, 0.55)"; ctx.shadowBlur = L * 0.065 * (1 + 0.5 * depth) * S;
    shape();
    fade(bodyA);
    details(bodyA);

    // The cast shadow: the same outline thrown on the water below, away from the light. Larger and
    // softer than the body, further from it when the shark is shallow, close under it when deep.
    {
      const b = ctx; ctx = castL.ctx; rip = 1.2; inCast = true;
      ctx.setTransform(castL.S, 0, 0, castL.S, 0, 0); ctx.clearRect(0, 0, W, H);
      const mx = x - Math.cos(th) * L * 0.42, my = y - Math.sin(th) * L * 0.42; // middle of the body
      ctx.save();
      ctx.translate(mx + castX, my + castY); ctx.scale(1.06, 1.06); ctx.translate(-mx, -my);
      ctx.shadowColor = "rgba(1, 5, 12, 0.7)"; ctx.shadowBlur = L * 0.14 * (1 + 0.5 * depth) * castL.S;
      shape();
      ctx.restore();
      fade(castA);
      // not under the body itself: there the light on its back is left alone
      rip = 1; inCast = false; ctx.globalCompositeOperation = "destination-out"; ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      shape();
      ctx.globalCompositeOperation = "source-over";
      ctx = b;
    }
  };

  // Depth and the cast shadow, set each frame in 2f.
  let depth = 0.4, castX = 0, castY = 0, castA = 0.45;
  let inCast = false; // drawing the cast shadow, not the body
  const shape = () => {
    ctx.fillStyle = "rgb(1, 5, 12)";
    ctx.beginPath();
    for (let k = 0; k <= N; k++) { const s = k / N, [qx, qy] = on(s, halfWidth(s)); if (k) ctx.lineTo(qx, qy); else ctx.moveTo(qx, qy); }
    for (let k = N; k >= 0; k--) { const s = k / N, [qx, qy] = on(s, -halfWidth(s)); ctx.lineTo(qx, qy); }
    ctx.closePath(); ctx.fill();
    const roll = Math.max(-1, Math.min(1, turn / 0.55));
    for (const sign of [1, -1]) {
      fin(0.285, 0.38, 0.45, 0.215, sign); // pectoral: long and broad, held straight out like a wing, the tip swept back
      // pelvic: a small pair set low on the belly, mostly hidden under the body from above. As the
      // body rolls in a turn or with the tail beat, one tip comes clear on that side, rarely both.
      const peek = sign * (roll * 0.9 + 0.7 * beat * Math.sin(phase - 1.6));
      fin(0.61, 0.655, 0.685, halfWidth(0.67) + 0.004 + 0.02 * Math.max(-1, Math.min(1, peek)), sign);
    }
    // Tail fin: a tall crescent at the very end of the stalk, the upper lobe a little longer than the
    // lower, their two tips on one line across the body. It stands upright, so
    // from straight above it is a thin blade. As the tail sweeps across, the fin turns its face to
    // the water and a sliver of the upper lobe shows on that side. The full crescent is seen in its cast shadow.
    const [r0x, r0y] = on(0.925, 0.018), [r1x, r1y] = on(0.925, -0.018), [tpx, tpy] = on(1, 0);
    ctx.beginPath(); ctx.moveTo(r0x, r0y); ctx.lineTo(tpx, tpy); ctx.lineTo(r1x, r1y); ctx.closePath(); ctx.fill();
    if (!inCast) {
      // The crescent itself, always part of the outline: seen a little from one side, so the upper
      // lobe lies to one side of the tail and the lower lobe to the other. It opens and closes with the beat.
      const sw = Math.max(-1, Math.min(1, beat * Math.cos(phase - 2.6) - turn * 1.2));
      const u = 0.088 + 0.04 * sw, l = -(0.07 - 0.032 * sw);
      const [ax, ay] = on(0.915, 0), [ux2, uy2] = past(1.045, u), [c1x, c1y] = on(0.955, u * 0.68), [nx, ny] = on(1, 0), [lx2, ly2] = past(1.035, l), [c2x, c2y] = on(0.955, l * 0.68), [e1x, e1y] = past(1.005, u * 0.4), [e2x, e2y] = past(1.005, l * 0.4);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(c1x, c1y, ux2, uy2); ctx.quadraticCurveTo(e1x, e1y, nx, ny); ctx.quadraticCurveTo(e2x, e2y, lx2, ly2); ctx.quadraticCurveTo(c2x, c2y, ax, ay); ctx.closePath(); ctx.fill();
    }
    if (inCast) {
      // In the cast shadow the light comes in at a slant, so the upright fins are thrown out sideways:
      // the dorsal as a swept triangle off the back, the tail as its full crescent.
      const cl = Math.hypot(castX, castY) || 1, ux = castX / cl, uy = castY / cl;
      const up = (s: number, h: number) => { const [qx, qy] = past(s, 0); return [qx + ux * h * L, qy + uy * h * L] as const; };
      const [d0x, d0y] = on(0.37, 0), [d1x, d1y] = on(0.515, 0), [dtx, dty] = up(0.51, 0.105), [dc1x, dc1y] = up(0.42, 0.09), [dc2x, dc2y] = up(0.49, 0.03);
      ctx.beginPath(); ctx.moveTo(d0x, d0y); ctx.quadraticCurveTo(dc1x, dc1y, dtx, dty); ctx.quadraticCurveTo(dc2x, dc2y, d1x, d1y); ctx.closePath(); ctx.fill();
      // the two small fins near the tail: the second dorsal above, the anal fin below and a little behind it
      for (const [s0, sT, s1, h] of [[0.765, 0.812, 0.815, 0.026], [0.795, 0.84, 0.842, -0.024]] as const) {
        const [ax, ay] = on(s0, 0), [bx2, by2] = on(s1, 0), [tx2, ty2] = up(sT, h), [cx2, cy2] = up((s0 + sT) / 2, h * 0.8);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(cx2, cy2, tx2, ty2); ctx.lineTo(bx2, by2); ctx.closePath(); ctx.fill();
      }
      // The lobes are large enough that their trailing edge, tip to tip, runs through the end of the
      // tail: the fork of the crescent sits where the tail ends, with no point left between the lobes.
      const [t0x, t0y] = on(0.915, 0), [tux, tuy] = up(1.045, 0.15), [tc1x, tc1y] = up(0.95, 0.1), [tnx, tny] = on(1, 0), [tlx, tly] = up(1.035, -0.12), [tc2x, tc2y] = up(0.95, -0.08), [tc3x, tc3y] = up(1.005, 0.06), [tc4x, tc4y] = up(1.005, -0.05);
      ctx.beginPath(); ctx.moveTo(t0x, t0y); ctx.quadraticCurveTo(tc1x, tc1y, tux, tuy); ctx.quadraticCurveTo(tc3x, tc3y, tnx, tny); ctx.quadraticCurveTo(tc4x, tc4y, tlx, tly); ctx.quadraticCurveTo(tc2x, tc2y, t0x, t0y); ctx.closePath(); ctx.fill();
    }
    ctx.shadowBlur = 0;
  };

  // What shows on top of the silhouette: the dorsal fins.
  const details = (a: number) => {
    ctx.fillStyle = "rgb(1, 5, 12)"; ctx.shadowBlur = 0;
    // The upright fins. From straight above they are blades on the midline, a shade darker than the
    // back. In a turn the body rolls and the first dorsal leans into it, showing a sliver of its face.
    const roll = Math.max(-1, Math.min(1, turn / 0.55));
    const blade = (s0: number, sTip: number, s1: number, lean: number, thick: number) => {
      const [ax, ay] = on(s0, 0), [bx2, by2] = on(s1, 0), [tx2, ty2] = on(sTip, lean);
      const [c1x, c1y] = on((s0 + sTip) / 2, lean * 0.7 + thick), [c2x, c2y] = on((s0 + sTip) / 2, lean * 0.3 - thick);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(c1x, c1y, tx2, ty2); ctx.lineTo(bx2, by2); ctx.quadraticCurveTo(c2x, c2y, ax, ay); ctx.closePath(); ctx.fill();
      // a thread of light along its leading edge, where the fin stands up into the brighter water
      ctx.save(); ctx.globalAlpha = 0.16 * a; ctx.strokeStyle = "rgb(150, 205, 240)"; ctx.lineWidth = Math.max(1, thick * L * 0.18);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(c1x, c1y, tx2, ty2); ctx.stroke(); ctx.restore();
    };
    ctx.globalAlpha = 1; // clearly darker than the back
    blade(0.365, 0.535, 0.515, -roll * 0.07 - 0.018 * beat * Math.sin(phase - 1), 0.013); // first dorsal: tall, swept back, over the rear of the pectorals
    blade(0.77, 0.808, 0.812, -roll * 0.008, 0.003); // second dorsal: tiny, just ahead of the tail stalk
    ctx.globalAlpha = 1;
  };

  // 2f. Life
  let last = 0, t = 0, raf = 0, visible = false;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (now - last < 30) return; // ~30 fps is plenty for slow water
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; t += dt;

    // How a shark moves. It is only pushed forward by its tail, so:
    //   resting  : no tail beat, no travel. It hangs in place; the body sways very slightly.
    //   swimming : a few tail beats build speed, then it glides straight on that speed, then beats again.
    // It cannot slide sideways or turn on the spot: it always travels along its own heading,
    // and it turns only as fast as it is moving.
    cool -= dt; left -= dt;
    const fresh = px >= 0 && now - sensed < 2500; // the pointer is on the water and moving
    const pd = px >= 0 ? Math.hypot(px - x, py - y) : 1e9;
    const R = Math.hypot(W, H); // it senses a moving pointer anywhere in its water
    leanNow += ((px >= 0 ? (px / W - 0.5) * 2 : 0) - leanNow) * Math.min(1, dt * 0.8);
    const home = () => { mode = "wander"; resting = true; until = 2 + Math.random() * 3; };

    // senses: the pointer. Near enough and moving: it swims through it; a little further: it turns to look.
    // Busy with something else (a run, hanging, crossing, looking back), a new movement can still draw it once it has cooled.
    if (mode !== "through") {
      // A movement is owed an answer until it has swum through it, even if the pointer has since come to rest.
      // The pause after a pass only holds for a pointer still near that spot; one moved elsewhere draws it at once.
      const owed = px >= 0 && sensed > passed;
      const elsewhere = Math.hypot(px - bx, py - by) > L * 1.2;
      if (owed && (cool <= 0 || elsewhere) && pd < R * 0.8) { mode = "through"; qx = px; qy = py; left = 30; }
      else if (fresh && mode === "wander") { mode = "notice"; left = 3; }
    }
    if (left <= 0 && mode !== "wander") home();
    box.dataset.shark = mode; // what it is doing now, for anyone watching from outside

    // behaviour: what it is doing: "go" swims to a point, "face" comes about to look at one, "idle" hangs still
    let gx = tx, gy = ty, act: "wander" | "go" | "face" | "idle" = "wander", pace = 1;
    if (mode === "wander") {
      until -= dt;
      const near = Math.hypot(tx - x, ty - y) < L * 0.9;
      if (resting ? until <= 0 : until <= 0 || near) {
        resting = !resting;
        if (resting) until = 4 + Math.random() * 5;
        else {
          // mostly the edges of the water; now and then it crosses the middle
          const edge = Math.random() < 0.85, side = Math.random() < 0.5 ? 0 : 1, pick = Math.random();
          tx = W * (edge ? (side ? 0.86 + Math.random() * 0.1 : 0.04 + Math.random() * 0.1) : 0.25 + Math.random() * 0.5);
          ty = H * (0.14 + Math.random() * 0.6); until = 22 + Math.random() * 12; stroke = 0; beating = true;
          if (pick < 0.16) { ty = -L * 2.1; tx = W * (0.15 + Math.random() * 0.7); until = 40; } // off the top: it rests just out of sight, under the section above
          else if (pick < 0.42) ty = H * (0.76 + Math.random() * 0.17); // down by the footer, where it likes to be
          else if (pick < 0.62) {
            // a fast run along one side: down and up it, and either across to the other side and back, or back the same way
            const near = x < W / 2 ? 0.07 : 0.93, far = 1 - near, top = H * 0.1, low = H * 0.9, a = y < H / 2 ? top : low, b = a === top ? low : top;
            route = Math.random() < 0.5 ? [[W * near, a], [W * near, b], [W * far, b], [W * far, a], [W * near, a]] : [[W * near, a], [W * near, b], [W * (near < 0.5 ? near + 0.12 : near - 0.12), b], [W * near, a]];
            mode = "run"; left = 90; resting = true; until = 12 + Math.random() * 10;
          }
        }
      }
      gx = tx; gy = ty;
    } else if (mode === "notice") { act = "face"; gx = px >= 0 ? px : x + Math.cos(th); gy = px >= 0 ? py : y + Math.sin(th); }
    else if (mode === "through") { // straight through the pointer, then either on to the far side or it stops and floats there
      if (fresh) { qx = px; qy = py; }
      act = "go"; pace = 1.9; gx = qx; gy = qy;
      if (Math.hypot(qx - x, qy - y) < L * 0.45) {
        cool = 4; bx = qx; by = qy; passed = performance.now();
        if (Math.random() < 0.5) { mode = "hang"; left = 6 + Math.random() * 6; }
        else { mode = "cross"; left = 40; qx = Math.cos(th) > 0 ? W * 0.93 : W * 0.07; qy = Math.max(H * 0.15, Math.min(H * 0.85, y + Math.tan(Math.max(-0.6, Math.min(0.6, Math.sin(th)))) * Math.abs(qx - x))); }
      }
    } else if (mode === "cross") { act = "go"; pace = 0.9; gx = qx; gy = qy; if (Math.hypot(qx - x, qy - y) < L * 0.9) { mode = "look"; left = 6; } } // across: one slow look back at where the pointer was
    else if (mode === "look") { act = "face"; gx = bx; gy = by; }
    else if (mode === "hang") act = "idle"; // it floats where the pointer was, then wanders off
    else if (mode === "run") {
      act = "go"; pace = 2.8; gx = route[0][0]; gy = route[0][1];
      if (Math.hypot(gx - x, gy - y) < L * 0.8) { route.shift(); if (!route.length) home(); }
    }

    // motion: burst and glide
    stroke -= dt;
    if (act === "wander" && !resting && stroke <= 0) { beating = !beating; stroke = beating ? 2.4 + Math.random() * 1.6 : 1.2 + Math.random() * 1.4; }
    let d = Math.atan2(gy - y, gx - x) - th;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const facing = Math.abs(d) < 0.5;
    const still = act === "idle" || (act === "wander" && resting) || (act === "face" && Math.abs(d) < 0.16);
    // sent somewhere: first a few small beats to come about, then an even, unhurried swim
    const fast = mode === "run" || mode === "through";
    // Its turning arc: tight when slow, wider at speed, and about half as wide when it is going for something. A goal too close to come round to cannot be
    // reached by turning harder, so it first swims clear in a straight line, then turns back to it.
    const sp = Math.min(1, vel / (L * 0.38)), Rt = L * (fast ? 0.25 + 0.2 * sp : 0.3 + 0.6 * sp);
    // "Too close" means inside the circle it would swim if it turned as hard as it can toward the goal.
    const sd = d > 0 ? 1 : -1, ccx = x - Math.sin(th) * Rt * sd, ccy = y + Math.cos(th) * Rt * sd;
    const clear = !still && !facing && (act === "go" || act === "face") && Math.hypot(gx - ccx, gy - ccy) < Rt * 1.1;
    const push = still ? 0 : act === "go" ? (facing || fast ? pace : clear ? 0.8 : 0.5) : act === "face" ? (clear ? 0.8 : 0.45) : beating ? 1 : 0;
    const snap = fast ? 2.4 : 1; // going for something, it gets under way more than twice as quickly
    effort += (push - effort) * Math.min(1, dt * 1.6 * snap);
    vel += (effort * L * 0.16 - vel * 0.42) * dt * snap; // thrust from the tail, drag from the water
    // At rest it does not turn. It may drift a little, slowly, straight along its own line.
    const drift = act === "idle" || (act === "wander" && resting) ? L * 0.01 : 0;
    if (still && vel < Math.max(drift, L * 0.004)) vel = drift;

    const grip = Math.min(1, vel / (L * 0.12)); // steering needs way on: no turning on the spot
    const lim = fast ? 1.1 : 0.55;
    const want = still || clear ? 0 : Math.max(-lim, Math.min(lim, d * (fast ? 1.2 : 0.6)));
    bend += ((0.0015 + 0.002 * Math.min(1, vel / (L * 0.2)) + 0.0015 * Math.abs(turn)) - bend) * Math.min(1, dt * 2);
    turn += (want - turn) * Math.min(1, dt * (fast ? 2.4 : 1.4));
    // it turns only as tightly as its speed allows: the head swims an arc about a body length wide or more
    const arcMax = still ? 0 : vel / Rt;
    th += Math.max(-arcMax, Math.min(arcMax, turn * grip)) * dt;
    x += Math.cos(th) * vel * dt; y += Math.sin(th) * vel * dt;
    if (!trail.length || Math.hypot(x - trail[0].x, y - trail[0].y) > 1.5) { trail.unshift({ x, y }); if (trail.length > 500) trail.length = 500; }
    beat += ((still ? 0.1 : 0.5 + 0.5 * Math.min(1.25, effort)) - beat) * Math.min(1, dt * 1.2); // how far the tail swings
    phase += dt * (0.3 + 1.9 * effort); // a slow, heavy beat wt = t;

    // depth and light: shallow at the top of the box, deep at the bottom. The cast shadow falls
    // away from where the environment's shafts of light come from.
    depth += (Math.max(0, Math.min(1, y / H)) - depth) * Math.min(1, dt * 1.5);
    {
      const s = env.shafts(leanNow);
      let dx = x - s.x, dy = y - s.y; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      const far = L * (0.3 - 0.22 * depth);
      const k = Math.min(1, dt * 2.5);
      castX += (dx * far - castX) * k; castY += (dy * far - castY) * k;
      castA += (0.45 * (1 - 0.75 * depth) - castA) * k;
    }

    // draw
    pose();
    wakes.forEach((w, k) => {
      const [wx, wy] = on(0.5, (k ? 1 : -1) * 0.03); // from mid body, where the tail beat barely moves it, so the wake runs smooth
      if (effort > 0.5) w.push({ x: wx, y: wy, t: now });
      while (w.length && now - w[0].t > 9000) w.shift();
    });
    draw(now); show(t * 0.3); env.draw(t * 0.3, leanNow);
  };

  // 2g. Start
  const still1 = () => { // one finished frame, for reduced motion
    x = W * 0.58; y = H * 0.4; th = -0.25; phase = 1.2; turn = 0.1; depth = 0.4; castX = L * 0.04; castY = L * 0.2; castA = 0.32; trail.length = 0; pose();
    const now = performance.now();
    for (let k = 0; k < 60; k++) wakes.forEach((w, j) => w.unshift({ x: on(0.93, (j ? 1 : -1) * 0.03)[0] - Math.cos(th) * k * 6, y: on(0.93, (j ? 1 : -1) * 0.03)[1] - Math.sin(th) * k * 6, t: now - k * 150 }));
    draw(now); show(3.0); env.draw(3.0);
  };

  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    cancelAnimationFrame(raf);
    if (visible && !still) { last = performance.now(); raf = requestAnimationFrame(frame); }
  });
  const onSize = () => { size(); if (still) { wakes[0].length = wakes[1].length = 0; still1(); } };
  addEventListener("resize", onSize);
  // pointer on the water
  const listeners: [EventTarget, string, EventListener][] = [[box, "pointermove", onMove as EventListener], [box, "pointerleave", onLeave]];
  if (still) still1();
  else { io.observe(box); for (const [el, ev, fn] of listeners) el.addEventListener(ev, fn); }

  return () => {
    cancelAnimationFrame(raf); io.disconnect(); removeEventListener("resize", onSize);
    for (const [el, ev, fn] of listeners) el.removeEventListener(ev, fn);
    bodyC.remove(); castC.remove();
  };
}
