// Murky depths: dark water seen from straight above.
//
// A net of light on the surface in drifting patches, shafts fanning down from above the frame,
// and dust in the shafts. One WebGL fragment shader on one canvas; nothing if WebGL is missing.
// A creature that lives here asks the water for two things:
//   through(canvas)  a layer that shows whatever is drawn on it as seen through the moving water
//   shafts(lean)     where the light comes from, so the creature can throw its shadow away from it
// Original code; no third-party shader.

export const LIGHT_FRAG = `
precision mediump float;
uniform vec2 r; uniform float t; uniform float lean;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float net(vec2 p, float t) {
  float a = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    p += vec2(sin(p.y * 1.7 + t * 0.55 + k * 1.3), cos(p.x * 1.9 - t * 0.45 + k * 2.1)) * 0.42;
    a += 1.0 - abs(sin(p.x * 1.3 + t * 0.21) * cos(p.y * 1.15 - t * 0.17));
  }
  return pow(a / 3.0, 11.0);
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * r) / r.y;
  // the net is fine near the top of the water and coarser with depth, as the lines of light spread
  float dz = mix(1.0, 0.72, clamp(0.5 - uv.y, 0.0, 1.0));
  float v = net(uv * 9.5 * dz, t) * 1.5 + net(uv * 16.0 * dz + 7.0, t * 1.25) * 0.8;
  // scattered: the net of light only reaches the surface in drifting patches
  float patch = smoothstep(0.34, 0.72, noise(uv * 2.4 + vec2(t * 0.06, -t * 0.04)));
  float edge = smoothstep(1.25, 0.15, length(uv * vec2(0.7, 1.0)));
  // shafts of light from above the frame, fanning down through the water; they lean a little toward the pointer
  vec2 src = vec2(0.22 + lean * 0.12, 0.95);
  vec2 dv = uv - src;
  float ang = atan(dv.x, -dv.y);
  float rays = noise(vec2(ang * 11.0, t * 0.16)) * 0.65 + noise(vec2(ang * 29.0 + 4.0, t * 0.27)) * 0.35;
  rays = smoothstep(0.42, 0.9, rays) * smoothstep(1.9, 0.25, length(dv)) * smoothstep(1.25, 0.2, abs(ang));
  // dust in the shafts: slow specks, only as bright as the light they float in
  vec2 gp = uv * 30.0 + vec2(t * 0.05, t * 0.11);
  vec2 id = floor(gp);
  vec2 c = vec2(hash(id), hash(id + 9.3)) * 0.7 + 0.15;
  float mote = smoothstep(0.11, 0.0, length(fract(gp) - c)) * step(0.72, hash(id + 3.1)) * (0.5 + 0.5 * sin(t * 0.9 + hash(id) * 6.3));
  float l = v * edge * (0.25 + 0.75 * patch) * (0.6 + 1.5 * rays) + rays * 0.85 + mote * rays * 5.0;
  gl_FragColor = vec4(vec3(0.30, 0.74, 1.0) * l, 1.0);
}`;

// Whatever is drawn flat is then seen through the same moving water as the light: each pixel is
// looked up a little to the side, by an amount (k) that follows the water's own flow.
export const WATER_FRAG = `
precision mediump float;
uniform sampler2D s; uniform vec2 r; uniform float t; uniform float k;
void main() {
  vec2 uv = gl_FragCoord.xy / r;
  vec2 p = (gl_FragCoord.xy - 0.5 * r) / r.y * 9.5;
  vec2 w = vec2(sin(p.y * 1.7 + t * 0.55) + 0.6 * sin(p.y * 4.3 - t * 0.9 + p.x * 1.3),
                cos(p.x * 1.9 - t * 0.45) + 0.6 * cos(p.x * 3.9 + t * 0.8 - p.y * 1.1));
  vec2 q = uv + w * vec2(r.y / r.x, 1.0) * k;
  float a = texture2D(s, vec2(q.x, 1.0 - q.y)).a;
  gl_FragColor = vec4(vec3(0.004, 0.02, 0.047) * a, a);
}`;

const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }";
const program = (g: WebGLRenderingContext, frag: string) => {
  const sh = (type: number, src: string) => { const k = g.createShader(type)!; g.shaderSource(k, src); g.compileShader(k); return k; };
  const pr = g.createProgram()!;
  g.attachShader(pr, sh(g.VERTEX_SHADER, VERT)); g.attachShader(pr, sh(g.FRAGMENT_SHADER, frag));
  g.linkProgram(pr); g.useProgram(pr);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  return pr;
};

// A layer seen through the water. Draw on `ctx` (a 2D context, at scale S), then call show().
// Without WebGL the layer is drawn straight to the canvas and show() does nothing.
export type WaterLayer = { ctx: CanvasRenderingContext2D; S: number; size(w: number, h: number): void; show(t: number, k: number): void };
const through = (canvas: HTMLCanvasElement): WaterLayer => {
  const g = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
  const off = document.createElement("canvas");
  const ctx = (g ? off : canvas).getContext("2d")!;
  let uR: WebGLUniformLocation | null = null, uT: WebGLUniformLocation | null = null, uK: WebGLUniformLocation | null = null;
  if (g) {
    const pr = program(g, WATER_FRAG);
    g.bindTexture(g.TEXTURE_2D, g.createTexture());
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    uR = g.getUniformLocation(pr, "r"); uT = g.getUniformLocation(pr, "t"); uK = g.getUniformLocation(pr, "k");
  }
  return {
    ctx, S: g ? 0.5 : 1, // the hidden drawing is half size; it is blurred anyway
    size(w, h) { canvas.width = off.width = w; canvas.height = off.height = h; g?.viewport(0, 0, w, h); },
    show(t, k) {
      if (!g) return;
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, off);
      g.uniform2f(uR, canvas.width, canvas.height); g.uniform1f(uT, t); g.uniform1f(uK, k);
      g.drawArrays(g.TRIANGLES, 0, 3);
    },
  };
};

export type MurkyDepths = {
  box: HTMLElement;
  light: HTMLCanvasElement;
  through: typeof through;
  /** Follow the box's size. A creature calls this from its own resize. */
  size(): void;
  /** Draw the light at water time t. lean is -1..1: which side the shafts lean to. */
  draw(t: number, lean?: number): void;
  /** Where the shafts come from, in box pixels (above the frame, right of centre). */
  shafts(lean?: number): { x: number; y: number };
  /** Run the water by itself, with no creature. Returns a function that stops it. */
  play(): () => void;
  remove(): void;
};

// Fills `box` with the water. The box needs the class "murky-depths" (see murky-depths.css).
export function murkyDepths(box: HTMLElement): MurkyDepths {
  box.classList.add("murky-depths");
  const light = document.createElement("canvas");
  light.className = "light"; light.setAttribute("aria-hidden", "true");
  box.prepend(light);
  const gl = light.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
  let uR: WebGLUniformLocation | null = null, uT: WebGLUniformLocation | null = null, uN: WebGLUniformLocation | null = null;
  if (gl) { const pr = program(gl, LIGHT_FRAG); uR = gl.getUniformLocation(pr, "r"); uT = gl.getUniformLocation(pr, "t"); uN = gl.getUniformLocation(pr, "lean"); }
  else light.style.display = "none";
  const env: MurkyDepths = {
    box, light, through,
    size() {
      light.width = Math.round(box.clientWidth * 0.8); light.height = Math.round(box.clientHeight * 0.8);
      gl?.viewport(0, 0, light.width, light.height);
    },
    draw(t, lean = 0) {
      if (!gl) return;
      gl.uniform2f(uR, light.width, light.height); gl.uniform1f(uT, t); gl.uniform1f(uN, lean);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    shafts(lean = 0) { const W = box.clientWidth, H = box.clientHeight; return { x: W / 2 + H * (0.22 + lean * 0.12), y: -H * 0.45 }; },
    play() {
      let raf = 0, last = 0, t = 0;
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        if (now - last < 30) return;
        t += Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
        env.draw(t * 0.3);
      };
      const onSize = () => env.size();
      addEventListener("resize", onSize);
      raf = requestAnimationFrame(frame);
      return () => { cancelAnimationFrame(raf); removeEventListener("resize", onSize); };
    },
    remove() { light.remove(); },
  };
  env.size();
  return env;
}
