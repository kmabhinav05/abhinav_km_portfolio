/**
 * React Bits LiquidDrag Vanilla JS WebGL2 Implementation
 * Interactive liquid refraction carousel with pointer drag/swipe, momentum physics,
 * chromatic dispersion, specular edge shine, keyboard navigation, and theme sync.
 */
(function () {
  'use strict';

  const VERTEX = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

  const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 fragColor;
uniform sampler2D titleA, titleB, imageA, imageB;
uniform vec3 bgA, bgB;
uniform vec2 sizes;
uniform bool rotateImages;
uniform vec3 layoutA, layoutB;
uniform vec3 effects;
uniform float aspect, progress, velocity, pointerY, auraAlpha;

float bell(float x) { return exp(-x * x); }

// Premultiplied alpha layer compositing with optional RGB chromatic dispersion
vec4 layer(sampler2D tex, vec2 p, float split, vec4 base) {
  vec2 dx = dFdx(p), dy = dFdy(p);
  vec4 c = textureGrad(tex, p, dx, dy);
  if (split < 0.00005) {
    return vec4(c.rgb + base.rgb * (1.0 - c.a), c.a + base.a * (1.0 - c.a));
  }
  vec4 r = textureGrad(tex, p - vec2(split, 0.0), dx, dy);
  vec4 b = textureGrad(tex, p + vec2(split, 0.0), dx, dy);
  vec3 fgA = vec3(r.a, c.a, b.a);
  float maxA = max(max(r.a, c.a), b.a);
  return vec4(vec3(r.r, c.g, b.b) + base.rgb * (1.0 - fgA), maxA + base.a * (1.0 - maxA));
}

vec4 slide(vec2 p, float offset, vec3 aura, sampler2D title, sampler2D product, vec3 metrics, float split) {
  float scale = min(1.0, aspect / 1.9);
  float unit = min(1.0, aspect * 0.8);

  // Soft feathered radial aura centered behind the mockup (fades cleanly to 0 before edges)
  vec2 glowPos = (p - vec2(0.5 - offset * 0.22, 0.60)) * vec2(aspect * 0.72, 1.35);
  float glowA = auraAlpha * exp(-3.8 * dot(glowPos, glowPos));
  vec4 color = vec4(aura * glowA, glowA);

  // Slide title sits clearly above the mockup with generous breathing room
  vec2 t = (p - vec2(0.5 - offset * 0.2422, 0.165 + 0.04 * (1.0 - scale) + 0.075 * abs(offset))) * vec2(aspect, 1.0);
  t.y += 0.065 * offset * t.x;
  float textWidth = min(0.245 * scale * metrics.x, 0.78 * aspect) * sizes.x;
  vec2 q = t / max(0.001, textWidth) * vec2(1.0, metrics.y) + 0.5;
  color = layer(title, q, split / max(0.001, textWidth), color);

  // Dashboard mockup sits below the title
  vec2 i = (p - vec2(0.5 - offset * 0.26, 0.615 + 0.02 * (1.0 - scale))) * vec2(aspect, 1.0);
  if (rotateImages) {
    float a = offset * 0.52;
    i = mat2(cos(a), -0.74 * sin(a), 1.35 * sin(a), cos(a)) * i;
  }
  float side = max(0.001, 1.06 * unit * sizes.y * metrics.z);
  return layer(product, i / side + 0.5, split / side, color);
}

void main() {
  float amount = smoothstep(0.0, 0.18, min(progress, 1.0 - progress));
  float speed = clamp(velocity, -3.0, 3.0);
  float y = uv.y - pointerY;
  float bow = bell(y * 3.45);
  float curl = cos(uv.y * 6.28 - 0.45) * 0.017;
  float edge = 1.125 - 1.25 * progress + amount * (curl + 0.035 * speed - 0.185 * tanh(speed * 0.62) * bow);
  float d = uv.x - edge;
  float w = 1.0 + 0.08 * sin(uv.y * 5.4 - progress * 4.0) - 0.16 * bow;
  float x = d / w;
  float lens = bell(x * (14.0 + 2.0 * bow));
  float band = bell(x * 6.2);
  vec2 p = uv;
  p.x += (x * 1.22 * lens - 0.004 * sin(x * 48.0) * band + 0.012 * speed * band) * amount * effects.x;
  p.y += (y * 0.023 * lens + 0.013 * sin(uv.y * 7.5 + x * 21.0) * band) * amount * effects.x;
  float split = (0.006 * lens + 0.0018 * band) * effects.y * amount;
  float mixEdge = smoothstep(-0.014, 0.014, d);
  vec4 color = vec4(0.0);
  if (mixEdge < 1.0) color = slide(p, progress, bgA, titleA, imageA, layoutA, split);
  if (mixEdge > 0.0) {
    vec4 other = slide(p, progress - 1.0, bgB, titleB, imageB, layoutB, split);
    color = mixEdge == 1.0 ? other : mix(color, other, mixEdge);
  }
  // Subtle liquid glass highlight riding the moving refraction edge
  float ridge = x + 0.023 * cos(uv.y * 6.28) + 0.008 + 0.008 * sin(uv.y * 14.0);
  float glint = smoothstep(-1.25, 1.25, speed);
  float gleam = 0.18 * bell(ridge * 63.0) + 0.09 * bell(ridge * 34.0);
  gleam += mix(0.22, 0.035, glint) * bell((ridge + 0.083) * 90.0);
  gleam += mix(0.05, 0.21, glint) * bell((ridge - 0.134) * 92.0);
  gleam += 0.07 * bell((ridge - 0.207) * 52.0) + 0.055 * bell((ridge + 0.174) * 44.0);
  float edgeMask = smoothstep(0.0, 0.09, uv.y) * smoothstep(1.0, 0.91, uv.y)
                 * smoothstep(0.0, 0.06, uv.x) * smoothstep(1.0, 0.94, uv.x);
  float shineAlpha = clamp(gleam, 0.0, 1.0) * amount * effects.z * edgeMask * (0.28 + 0.72 * color.a);
  vec3 finalRgb = color.rgb + vec3(shineAlpha) * (1.0 - color.rgb * 0.35);
  float finalA = clamp(color.a + shineAlpha * 0.55, 0.0, 1.0);
  fragColor = vec4(finalRgb, finalA);
}`;

  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  function makeProgram(gl) {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT]
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        gl.deleteProgram(program);
        return null;
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }
    gl.useProgram(program);
    return program;
  }

  function svgToDataUri(svg) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.trim());
  }

  /* Bespoke transparent dashboard mockup SVGs (100% offline, zero CORS issues) */
  const PROJECT_SVGS = {
    excel: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" width="840" height="500" viewBox="0 0 840 500">
        <defs>
          <linearGradient id="exBar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#10b981"/>
            <stop offset="100%" stop-color="#047857"/>
          </linearGradient>
          <linearGradient id="exArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#10b981" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="#10b981" stop-opacity="0.02"/>
          </linearGradient>
        </defs>
        <rect x="40" y="34" width="760" height="432" rx="28" fill="#ffffff" fill-opacity="0.96"/>
        <rect x="40" y="34" width="760" height="58" rx="28" fill="#065f46"/>
        <rect x="40" y="64" width="760" height="28" fill="#065f46"/>
        <circle cx="76" cy="63" r="7" fill="#34d399"/>
        <circle cx="100" cy="63" r="7" fill="#fbbf24"/>
        <circle cx="124" cy="63" r="7" fill="#f87171"/>
        <text x="156" y="70" fill="#ecfdf5" font-family="Arial, sans-serif" font-size="18" font-weight="700">SALES ANALYSIS.xlsx</text>
        <rect x="646" y="49" width="126" height="28" rx="14" fill="#10b981" fill-opacity="0.3"/>
        <text x="709" y="68" text-anchor="middle" fill="#ecfdf5" font-family="monospace" font-size="13" font-weight="700">1,000 ORDERS</text>
        <!-- KPI Cards -->
        <rect x="68" y="114" width="218" height="84" rx="16" fill="#ecfdf5" stroke="#a7f3d0" stroke-width="1.5"/>
        <text x="88" y="142" fill="#047857" font-family="Arial, sans-serif" font-size="13" font-weight="700">TOTAL REVENUE</text>
        <text x="88" y="178" fill="#064e3b" font-family="Arial, sans-serif" font-size="30" font-weight="800">₹ 48.2L</text>
        <rect x="311" y="114" width="218" height="84" rx="16" fill="#f0fdf4" stroke="#bbf7d0" stroke-width="1.5"/>
        <text x="331" y="142" fill="#047857" font-family="Arial, sans-serif" font-size="13" font-weight="700">ORDERS ANALYZED</text>
        <text x="331" y="178" fill="#064e3b" font-family="Arial, sans-serif" font-size="30" font-weight="800">1,000+</text>
        <rect x="554" y="114" width="218" height="84" rx="16" fill="#ecfdf5" stroke="#a7f3d0" stroke-width="1.5"/>
        <text x="574" y="142" fill="#047857" font-family="Arial, sans-serif" font-size="13" font-weight="700">TOP SEGMENTS</text>
        <text x="574" y="178" fill="#064e3b" font-family="Arial, sans-serif" font-size="24" font-weight="800">City &amp; Product</text>
        <!-- Main Bar Chart -->
        <rect x="68" y="220" width="460" height="220" rx="18" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1.5"/>
        <text x="90" y="252" fill="#0f172a" font-family="Arial, sans-serif" font-size="15" font-weight="700">Monthly Revenue Trend</text>
        <rect x="96" y="346" width="38" height="68" rx="8" fill="url(#exBar)" opacity="0.72"/>
        <rect x="148" y="318" width="38" height="96" rx="8" fill="url(#exBar)" opacity="0.82"/>
        <rect x="200" y="330" width="38" height="84" rx="8" fill="url(#exBar)" opacity="0.78"/>
        <rect x="252" y="294" width="38" height="120" rx="8" fill="url(#exBar)" opacity="0.9"/>
        <rect x="304" y="308" width="38" height="106" rx="8" fill="url(#exBar)" opacity="0.85"/>
        <rect x="356" y="274" width="38" height="140" rx="8" fill="url(#exBar)"/>
        <rect x="408" y="286" width="38" height="128" rx="8" fill="url(#exBar)" opacity="0.92"/>
        <rect x="460" y="264" width="38" height="150" rx="8" fill="url(#exBar)"/>
        <path d="M115 342 L167 314 L219 326 L271 290 L323 304 L375 270 L427 282 L479 260" fill="none" stroke="#064e3b" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Category Breakdown Card -->
        <rect x="550" y="220" width="222" height="220" rx="18" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1.5"/>
        <text x="572" y="252" fill="#0f172a" font-family="Arial, sans-serif" font-size="15" font-weight="700">Pivot Slicers</text>
        <rect x="572" y="270" width="178" height="30" rx="8" fill="#065f46"/>
        <text x="588" y="290" fill="#ffffff" font-family="Arial, sans-serif" font-size="13" font-weight="700">Occasion</text>
        <rect x="572" y="310" width="178" height="30" rx="8" fill="#d1fae5"/>
        <text x="588" y="330" fill="#065f46" font-family="Arial, sans-serif" font-size="13" font-weight="700">Category</text>
        <rect x="572" y="350" width="178" height="30" rx="8" fill="#d1fae5"/>
        <text x="588" y="370" fill="#065f46" font-family="Arial, sans-serif" font-size="13" font-weight="700">Product</text>
        <rect x="572" y="390" width="178" height="30" rx="8" fill="#d1fae5"/>
        <text x="588" y="410" fill="#065f46" font-family="Arial, sans-serif" font-size="13" font-weight="700">City</text>
      </svg>
    `),

    postgres: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" width="840" height="500" viewBox="0 0 840 500">
        <rect x="40" y="34" width="760" height="432" rx="28" fill="#0f172a" fill-opacity="0.96"/>
        <rect x="40" y="34" width="760" height="58" rx="28" fill="#1e3a8a"/>
        <rect x="40" y="64" width="760" height="28" fill="#1e3a8a"/>
        <circle cx="76" cy="63" r="7" fill="#60a5fa"/>
        <circle cx="100" cy="63" r="7" fill="#fbbf24"/>
        <circle cx="124" cy="63" r="7" fill="#34d399"/>
        <text x="156" y="70" fill="#eff6ff" font-family="monospace" font-size="18" font-weight="700">bookstore_analytics.sql</text>
        <rect x="650" y="49" width="122" height="28" rx="14" fill="#38bdf8" fill-opacity="0.24"/>
        <text x="711" y="68" text-anchor="middle" fill="#e0f2fe" font-family="monospace" font-size="13" font-weight="700">PostgreSQL</text>
        <!-- Relationship connector lines -->
        <path d="M266 196 C300 196, 300 196, 330 196" fill="none" stroke="#38bdf8" stroke-width="3" stroke-dasharray="6 5"/>
        <path d="M510 196 C540 196, 540 196, 574 196" fill="none" stroke="#38bdf8" stroke-width="3" stroke-dasharray="6 5"/>
        <!-- Table: Books -->
        <rect x="68" y="122" width="198" height="148" rx="14" fill="#1e293b" stroke="#3b82f6" stroke-width="2"/>
        <rect x="68" y="122" width="198" height="36" rx="14" fill="#2563eb"/>
        <rect x="68" y="142" width="198" height="16" fill="#2563eb"/>
        <text x="167" y="146" text-anchor="middle" fill="#ffffff" font-family="monospace" font-size="14" font-weight="700">BOOKS</text>
        <text x="86" y="182" fill="#93c5fd" font-family="monospace" font-size="13">PK book_id</text>
        <text x="86" y="205" fill="#e2e8f0" font-family="monospace" font-size="13">title, author</text>
        <text x="86" y="228" fill="#e2e8f0" font-family="monospace" font-size="13">genre, price</text>
        <text x="86" y="251" fill="#e2e8f0" font-family="monospace" font-size="13">stock_qty</text>
        <!-- Table: Orders -->
        <rect x="330" y="122" width="180" height="148" rx="14" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
        <rect x="330" y="122" width="180" height="36" rx="14" fill="#0284c7"/>
        <rect x="330" y="142" width="180" height="16" fill="#0284c7"/>
        <text x="420" y="146" text-anchor="middle" fill="#ffffff" font-family="monospace" font-size="14" font-weight="700">ORDERS</text>
        <text x="348" y="182" fill="#7dd3fc" font-family="monospace" font-size="13">PK order_id</text>
        <text x="348" y="205" fill="#bae6fd" font-family="monospace" font-size="13">FK book_id</text>
        <text x="348" y="228" fill="#bae6fd" font-family="monospace" font-size="13">FK customer_id</text>
        <text x="348" y="251" fill="#e2e8f0" font-family="monospace" font-size="13">total_amount</text>
        <!-- Table: Customers -->
        <rect x="574" y="122" width="198" height="148" rx="14" fill="#1e293b" stroke="#3b82f6" stroke-width="2"/>
        <rect x="574" y="122" width="198" height="36" rx="14" fill="#2563eb"/>
        <rect x="574" y="142" width="198" height="16" fill="#2563eb"/>
        <text x="673" y="146" text-anchor="middle" fill="#ffffff" font-family="monospace" font-size="14" font-weight="700">CUSTOMERS</text>
        <text x="592" y="182" fill="#93c5fd" font-family="monospace" font-size="13">PK customer_id</text>
        <text x="592" y="205" fill="#e2e8f0" font-family="monospace" font-size="13">name, email</text>
        <text x="592" y="228" fill="#e2e8f0" font-family="monospace" font-size="13">city, country</text>
        <text x="592" y="251" fill="#e2e8f0" font-family="monospace" font-size="13">signup_date</text>
        <!-- SQL Editor Box -->
        <rect x="68" y="294" width="704" height="144" rx="16" fill="#0b1120" stroke="#334155" stroke-width="1.5"/>
        <text x="94" y="330" fill="#60a5fa" font-family="monospace" font-size="16" font-weight="700">SELECT</text>
        <text x="168" y="330" fill="#e2e8f0" font-family="monospace" font-size="16">b.genre, SUM(o.total_amount) AS revenue, COUNT(*) AS orders</text>
        <text x="94" y="358" fill="#60a5fa" font-family="monospace" font-size="16" font-weight="700">FROM</text>
        <text x="148" y="358" fill="#fbbf24" font-family="monospace" font-size="16">orders o</text>
        <text x="236" y="358" fill="#60a5fa" font-family="monospace" font-size="16" font-weight="700">JOIN</text>
        <text x="288" y="358" fill="#fbbf24" font-family="monospace" font-size="16">books b ON o.book_id = b.book_id</text>
        <text x="94" y="386" fill="#60a5fa" font-family="monospace" font-size="16" font-weight="700">GROUP BY</text>
        <text x="184" y="386" fill="#e2e8f0" font-family="monospace" font-size="16">b.genre</text>
        <text x="264" y="386" fill="#60a5fa" font-family="monospace" font-size="16" font-weight="700">HAVING</text>
        <text x="336" y="386" fill="#34d399" font-family="monospace" font-size="16">COUNT(*) &gt; 5</text>
        <text x="466" y="386" fill="#60a5fa" font-family="monospace" font-size="16" font-weight="700">ORDER BY</text>
        <text x="556" y="386" fill="#e2e8f0" font-family="monospace" font-size="16">revenue DESC;</text>
        <text x="94" y="418" fill="#64748b" font-family="monospace" font-size="13">-- JOINs • GROUP BY • HAVING • Aggregates • Subqueries</text>
      </svg>
    `),

    python: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" width="840" height="500" viewBox="0 0 840 500">
        <rect x="40" y="34" width="760" height="432" rx="28" fill="#ffffff" fill-opacity="0.96"/>
        <rect x="40" y="34" width="760" height="58" rx="28" fill="#92400e"/>
        <rect x="40" y="64" width="760" height="28" fill="#92400e"/>
        <circle cx="76" cy="63" r="7" fill="#fbbf24"/>
        <circle cx="100" cy="63" r="7" fill="#60a5fa"/>
        <circle cx="124" cy="63" r="7" fill="#34d399"/>
        <text x="156" y="70" fill="#fffbeb" font-family="monospace" font-size="18" font-weight="700">eda_toolkit.ipynb</text>
        <rect x="646" y="49" width="126" height="28" rx="14" fill="#fbbf24" fill-opacity="0.28"/>
        <text x="709" y="68" text-anchor="middle" fill="#fef3c7" font-family="monospace" font-size="13" font-weight="700">PYTHON EDA</text>
        <!-- Scatter Plot Panel -->
        <rect x="68" y="116" width="380" height="224" rx="18" fill="#fffbeb" stroke="#fde68a" stroke-width="1.5"/>
        <text x="90" y="148" fill="#78350f" font-family="Arial, sans-serif" font-size="15" font-weight="700">Distribution &amp; Correlation</text>
        <line x1="94" y1="306" x2="420" y2="306" stroke="#d97706" stroke-opacity="0.4" stroke-width="2"/>
        <line x1="94" y1="168" x2="94" y2="306" stroke="#d97706" stroke-opacity="0.4" stroke-width="2"/>
        <path d="M98 294 L165 268 L230 242 L298 214 L362 192 L416 174" fill="none" stroke="#b45309" stroke-width="3" stroke-dasharray="7 5"/>
        <circle cx="120" cy="286" r="7" fill="#f59e0b"/>
        <circle cx="148" cy="264" r="8" fill="#d97706"/>
        <circle cx="176" cy="276" r="6" fill="#2563eb"/>
        <circle cx="204" cy="248" r="9" fill="#f59e0b"/>
        <circle cx="234" cy="236" r="7" fill="#2563eb"/>
        <circle cx="268" cy="242" r="8" fill="#d97706"/>
        <circle cx="298" cy="212" r="9" fill="#f59e0b"/>
        <circle cx="332" cy="198" r="7" fill="#2563eb"/>
        <circle cx="366" cy="186" r="10" fill="#d97706"/>
        <circle cx="396" cy="176" r="7" fill="#2563eb"/>
        <!-- Mini Heatmap Panel -->
        <rect x="472" y="116" width="300" height="224" rx="18" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1.5"/>
        <text x="494" y="148" fill="#0f172a" font-family="Arial, sans-serif" font-size="15" font-weight="700">Seaborn Heatmap</text>
        <g transform="translate(502, 168)">
          <rect x="0" y="0" width="52" height="38" rx="6" fill="#78350f"/>
          <rect x="60" y="0" width="52" height="38" rx="6" fill="#d97706"/>
          <rect x="120" y="0" width="52" height="38" rx="6" fill="#fbbf24"/>
          <rect x="180" y="0" width="52" height="38" rx="6" fill="#fde68a"/>
          <rect x="0" y="46" width="52" height="38" rx="6" fill="#d97706"/>
          <rect x="60" y="46" width="52" height="38" rx="6" fill="#78350f"/>
          <rect x="120" y="46" width="52" height="38" rx="6" fill="#f59e0b"/>
          <rect x="180" y="46" width="52" height="38" rx="6" fill="#fcd34d"/>
          <rect x="0" y="92" width="52" height="38" rx="6" fill="#fbbf24"/>
          <rect x="60" y="92" width="52" height="38" rx="6" fill="#f59e0b"/>
          <rect x="120" y="92" width="52" height="38" rx="6" fill="#78350f"/>
          <rect x="180" y="92" width="52" height="38" rx="6" fill="#b45309"/>
        </g>
        <!-- Library Pills Strip -->
        <rect x="68" y="362" width="704" height="76" rx="16" fill="#1c1917"/>
        <text x="94" y="406" fill="#fbbf24" font-family="monospace" font-size="16" font-weight="700">import</text>
        <text x="164" y="406" fill="#f8fafc" font-family="monospace" font-size="16">pandas, numpy, matplotlib, seaborn, plotly</text>
        <text x="640" y="406" fill="#34d399" font-family="monospace" font-size="14" font-weight="700">df.clean()</text>
      </svg>
    `),

    powerbi: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" width="840" height="500" viewBox="0 0 840 500">
        <defs>
          <linearGradient id="pbCol" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#a855f7"/>
            <stop offset="100%" stop-color="#6d28d9"/>
          </linearGradient>
        </defs>
        <rect x="40" y="34" width="760" height="432" rx="28" fill="#ffffff" fill-opacity="0.96"/>
        <rect x="40" y="34" width="760" height="58" rx="28" fill="#4c1d95"/>
        <rect x="40" y="64" width="760" height="28" fill="#4c1d95"/>
        <circle cx="76" cy="63" r="7" fill="#c084fc"/>
        <circle cx="100" cy="63" r="7" fill="#facc15"/>
        <circle cx="124" cy="63" r="7" fill="#34d399"/>
        <text x="156" y="70" fill="#f5f3ff" font-family="Arial, sans-serif" font-size="18" font-weight="700">EMPLOYEE ATTENDANCE.pbix</text>
        <rect x="656" y="49" width="116" height="28" rx="14" fill="#facc15"/>
        <text x="714" y="68" text-anchor="middle" fill="#1e1b4b" font-family="monospace" font-size="13" font-weight="800">POWER BI</text>
        <!-- KPI Row -->
        <rect x="68" y="114" width="166" height="86" rx="16" fill="#f5f3ff" stroke="#ddd6fe" stroke-width="1.5"/>
        <text x="86" y="142" fill="#6d28d9" font-family="Arial, sans-serif" font-size="12" font-weight="700">ATTENDANCE %</text>
        <text x="86" y="179" fill="#2e1065" font-family="Arial, sans-serif" font-size="30" font-weight="800">94.6%</text>
        <rect x="248" y="114" width="166" height="86" rx="16" fill="#f5f3ff" stroke="#ddd6fe" stroke-width="1.5"/>
        <text x="266" y="142" fill="#6d28d9" font-family="Arial, sans-serif" font-size="12" font-weight="700">ABSENCE RATE</text>
        <text x="266" y="179" fill="#2e1065" font-family="Arial, sans-serif" font-size="30" font-weight="800">5.4%</text>
        <rect x="428" y="114" width="166" height="86" rx="16" fill="#fefce8" stroke="#fde047" stroke-width="1.5"/>
        <text x="446" y="142" fill="#854d0e" font-family="Arial, sans-serif" font-size="12" font-weight="700">AVG WORK HRS</text>
        <text x="446" y="179" fill="#422006" font-family="Arial, sans-serif" font-size="30" font-weight="800">8.2h</text>
        <rect x="608" y="114" width="164" height="86" rx="16" fill="#fff1f2" stroke="#fecdd3" stroke-width="1.5"/>
        <text x="626" y="142" fill="#be123c" font-family="Arial, sans-serif" font-size="12" font-weight="700">LATE CHECK-INS</text>
        <text x="626" y="179" fill="#881337" font-family="Arial, sans-serif" font-size="30" font-weight="800">3.1%</text>
        <!-- Donut Attendance Gauge -->
        <rect x="68" y="220" width="246" height="220" rx="18" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1.5"/>
        <text x="90" y="252" fill="#0f172a" font-family="Arial, sans-serif" font-size="15" font-weight="700">Workforce Presence</text>
        <circle cx="191" cy="340" r="64" fill="none" stroke="#e9d5ff" stroke-width="24"/>
        <circle cx="191" cy="340" r="64" fill="none" stroke="#7c3aed" stroke-width="24" stroke-dasharray="362 402" stroke-linecap="round" transform="rotate(-90 191 340)"/>
        <text x="191" y="348" text-anchor="middle" fill="#2e1065" font-family="Arial, sans-serif" font-size="24" font-weight="800">94.6%</text>
        <!-- Weekly Attendance Columns -->
        <rect x="336" y="220" width="436" height="220" rx="18" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1.5"/>
        <text x="358" y="252" fill="#0f172a" font-family="Arial, sans-serif" font-size="15" font-weight="700">Attendance Trends &amp; DAX Measures</text>
        <rect x="368" y="294" width="46" height="118" rx="10" fill="url(#pbCol)"/>
        <rect x="434" y="282" width="46" height="130" rx="10" fill="url(#pbCol)"/>
        <rect x="500" y="304" width="46" height="108" rx="10" fill="url(#pbCol)"/>
        <rect x="566" y="274" width="46" height="138" rx="10" fill="#eab308"/>
        <rect x="632" y="288" width="46" height="124" rx="10" fill="url(#pbCol)"/>
        <rect x="698" y="316" width="46" height="96" rx="10" fill="url(#pbCol)" opacity="0.82"/>
      </svg>
    `)
  };

  function createRenderer(canvas, items, refresh) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true });
    if (!gl) return null;
    const program = makeProgram(gl);
    if (!program) return null;

    const uniforms = {};
    for (const key of [
      'aspect',
      'progress',
      'velocity',
      'pointerY',
      'bgA',
      'bgB',
      'layoutA',
      'layoutB',
      'sizes',
      'rotateImages',
      'effects',
      'auraAlpha'
    ]) {
      uniforms[key] = gl.getUniformLocation(program, key);
    }
    ['titleA', 'imageA', 'titleB', 'imageB'].forEach((name, i) =>
      gl.uniform1i(gl.getUniformLocation(program, name), i)
    );
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

    const buffer = document.createElement('canvas');
    const ctx = buffer.getContext('2d');
    const swatch = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    swatch.canvas.width = swatch.canvas.height = 1;
    const cache = new Map();
    let lastFont = '';

    function upload(texture) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    function paintTitle(index, entry) {
      const { title, color, background } = items[index];
      const mark = title.endsWith('™');
      const text = mark ? title.slice(0, -1) : title;
      buffer.width = Math.round(clamp(canvas.width * 1.5, 960, 1536));
      buffer.height = Math.round(buffer.width / 3);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, buffer.width, buffer.height);

      swatch.fillStyle = background || '#d4d7e5';
      swatch.fillRect(0, 0, 1, 1);
      entry.bg = Array.from(swatch.getImageData(0, 0, 1, 1).data.slice(0, 3), v => v / 255);

      ctx.font = lastFont;
      if ('letterSpacing' in ctx) ctx.letterSpacing = '-6px';
      const width = ctx.measureText(text).width;
      const fullWidth = Math.max(760, width + (mark ? 132 : 80));
      const metrics = ctx.measureText('H');
      const h = metrics.actualBoundingBoxAscent || 140;
      const scale = buffer.width / fullWidth;

      ctx.translate(buffer.width / 2, buffer.height / 2);
      ctx.scale(scale, scale);
      ctx.fillStyle = color || '#171923';
      ctx.fillText(text, -width / 2, h / 2);
      if (mark) {
        ctx.font = 'bold 46px Arial, sans-serif';
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        ctx.fillText('™', width / 2 + 4, -h / 2 + 32);
      }
      entry.metrics = [fullWidth / 200, buffer.width / buffer.height, items[index].imageScale ?? 1];
      upload(entry.title);
    }

    function load(index) {
      const cached = cache.get(index);
      if (cached) return cached;
      const image = new Image();
      const entry = {
        title: gl.createTexture(),
        product: gl.createTexture(),
        image,
        bg: [],
        metrics: [],
        ready: false
      };
      cache.set(index, entry);
      paintTitle(index, entry);
      image.crossOrigin = 'anonymous';
      image.decoding = 'async';
      image.onload = () => {
        const side = Math.round(clamp(canvas.width * 1.25, 768, 1280));
        buffer.width = buffer.height = side;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, side, side);
        const scale = (0.86 * side) / Math.max(image.naturalWidth, image.naturalHeight * 1.45);
        const w = image.naturalWidth * scale;
        const h = image.naturalHeight * scale;
        ctx.shadowColor = 'rgba(0,0,0,0.28)';
        ctx.shadowBlur = side * 0.04;
        ctx.shadowOffsetY = side * 0.022;
        ctx.drawImage(image, (side - w) / 2, (side - h) / 2, w, h);
        ctx.shadowBlur = side * 0.012;
        ctx.shadowOffsetY = side * 0.012;
        ctx.shadowColor = 'rgba(0,0,0,0.16)';
        ctx.drawImage(image, (side - w) / 2, (side - h) / 2, w, h);
        upload(entry.product);
        entry.ready = true;
        refresh();
      };
      image.src = items[index].image;
      return entry;
    }

    function remove(entry, index) {
      entry.image.onload = null;
      gl.deleteTexture(entry.title);
      gl.deleteTexture(entry.product);
      cache.delete(index);
    }

    function bind(entry, start) {
      gl.activeTexture(gl.TEXTURE0 + start);
      gl.bindTexture(gl.TEXTURE_2D, entry.title);
      gl.activeTexture(gl.TEXTURE0 + start + 1);
      gl.bindTexture(gl.TEXTURE_2D, entry.product);
    }

    return {
      resetFont() {
        lastFont = '';
      },
      updateItems(nextItems) {
        items = nextItems;
        cache.forEach((entry, index) => {
          if (items[index]) paintTitle(index, entry);
        });
      },
      draw(position, speed, y, options, at) {
        const { distortion, dispersion, shine, titleSize, imageSize, fontFamily, fontWeight } = options;
        const font = `${fontWeight} 200px ${fontFamily}`;
        if (lastFont !== font) {
          lastFont = font;
          cache.forEach((entry, index) => paintTitle(index, entry));
        }
        const base = Math.floor(position);
        const progress = position - base;
        const current = at(base);
        const next = at(base + 1);
        const prev = at(base - 1);
        const a = load(current);
        const b = progress ? load(next) : a;
        if (!progress && a.ready) {
          load(next);
          load(prev);
          cache.forEach((entry, index) => {
            if (index !== current && index !== next && index !== prev) remove(entry, index);
          });
        }
        if (!a.ready || !b.ready) return false;
        bind(a, 0);
        bind(b, 2);
        gl.uniform3fv(uniforms.bgA, a.bg);
        gl.uniform3fv(uniforms.bgB, b.bg);
        gl.uniform3fv(uniforms.layoutA, a.metrics);
        gl.uniform3fv(uniforms.layoutB, b.metrics);
        gl.uniform2f(uniforms.sizes, titleSize, imageSize);
        gl.uniform1i(uniforms.rotateImages, options.rotateImages ? 1 : 0);
        gl.uniform3f(uniforms.effects, distortion, dispersion, shine);
        gl.uniform1f(uniforms.aspect, canvas.width / canvas.height);
        gl.uniform1f(uniforms.progress, progress);
        gl.uniform1f(uniforms.velocity, speed);
        gl.uniform1f(uniforms.pointerY, y);
        gl.uniform1f(uniforms.auraAlpha, typeof options.auraAlpha === 'number' ? options.auraAlpha : 0.22);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        return true;
      },
      dispose() {
        cache.forEach(remove);
        gl.deleteProgram(program);
      }
    };
  }

  class LiquidDrag {
    constructor(container, userOptions = {}) {
      this.container = container;
      this.opts = Object.assign(
        {
          items: [],
          initialIndex: 0,
          draggable: true,
          rotateImages: false,
          keyboard: true,
          showArrows: true,
          loop: true,
          duration: 0.85,
          dragSensitivity: 1,
          distortion: 1,
          dispersion: 1,
          shine: 1,
          titleSize: 1,
          imageSize: 1,
          fontFamily: "'Playfair Display', Georgia, serif",
          fontWeight: 600,
          maxDpr: 2,
          ariaLabel: 'Featured projects carousel',
          onIndexChange: null,
          onInteract: null
        },
        userOptions
      );

      this.items = this.opts.items;
      if (!this.items.length) return;
      this.count = this.items.length;
      this.index = clamp(Math.round(this.opts.initialIndex), 0, this.count - 1);
      this.fallback = true;
      this.interacted = false;
      this.mount();
    }

    mount() {
      const root = document.createElement('div');
      root.className = 'liquid-drag';
      root.setAttribute('role', 'region');
      root.setAttribute('aria-label', this.opts.ariaLabel);
      root.setAttribute('aria-roledescription', 'carousel');
      if (this.opts.keyboard && this.count > 1) root.tabIndex = 0;
      root.style.touchAction = this.opts.draggable && this.count > 1 ? 'pan-y pinch-zoom' : 'auto';
      root.style.cursor = this.opts.draggable && this.count > 1 ? 'grab' : '';
      root.style.background = 'transparent';

      const canvas = document.createElement('canvas');
      canvas.className = 'liquid-drag__canvas';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.visibility = 'hidden';

      const fallbackEl = document.createElement('div');
      fallbackEl.className = 'liquid-drag__fallback';
      fallbackEl.setAttribute('aria-hidden', 'true');
      const fbTitle = document.createElement('span');
      const fbImg = document.createElement('img');
      fbImg.alt = '';
      fbImg.draggable = false;
      fallbackEl.appendChild(fbTitle);
      fallbackEl.appendChild(fbImg);

      const status = document.createElement('span');
      status.className = 'liquid-drag__status';
      status.setAttribute('aria-live', 'polite');
      status.setAttribute('aria-atomic', 'true');

      const hint = document.createElement('div');
      hint.className = 'liquid-drag__hint';
      hint.setAttribute('aria-hidden', 'true');
      hint.innerHTML = '<span>&#8592;</span> Drag or swipe <span>&#8594;</span>';

      root.appendChild(canvas);
      root.appendChild(fallbackEl);
      root.appendChild(status);
      if (this.count > 1) root.appendChild(hint);

      this.prevBtn = null;
      this.nextBtn = null;
      if (this.opts.showArrows && this.count > 1) {
        [-1, 1].forEach(step => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `liquid-drag__arrow liquid-drag__${step < 0 ? 'prev' : 'next'}`;
          btn.setAttribute('aria-label', step < 0 ? 'Previous project' : 'Next project');
          btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="${step < 0 ? 'transform:rotate(180deg)' : ''}"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>`;
          btn.addEventListener('click', () => {
            this.markInteracted();
            this.go(step);
          });
          root.appendChild(btn);
          if (step < 0) this.prevBtn = btn;
          else this.nextBtn = btn;
        });
      }

      this.container.innerHTML = '';
      this.container.appendChild(root);

      this.root = root;
      this.canvas = canvas;
      this.fallbackEl = fallbackEl;
      this.fbTitle = fbTitle;
      this.fbImg = fbImg;
      this.status = status;

      this.updateFallbackUI();

      // Animation state
      const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
      const count = this.count;
      const at = n => (this.opts.loop ? ((n % count) + count) % count : clamp(n, 0, count - 1));
      let frame = 0;
      let last = 0;
      let selected = this.index;
      let position = this.index;
      let target = this.index;
      let velocity = 0;
      let pointerY = 0.5;
      let drag = null;
      let tween = null;

      const refresh = () => {
        if (!frame) frame = requestAnimationFrame(tick);
      };

      let renderer = createRenderer(canvas, this.items, refresh);
      this.renderer = renderer;
      this.refresh = refresh;

      const tick = now => {
        frame = 0;
        const dt = clamp((now - last) / 1000, 0.001, 0.05);
        last = now;
        const opts = this.opts;
        const before = position;

        if (drag && renderer && !motion.matches) {
          const offset = position - target;
          const decay = Math.exp(-20 * dt);
          const travel = (velocity + 20 * offset) * dt;
          position = target + (offset + travel) * decay;
          velocity = (velocity - 20 * travel) * decay;
          if (Math.abs(target - position) < 0.0001 && Math.abs(velocity) < 0.001) {
            position = target;
            velocity = 0;
          }
        } else if (tween) {
          const t = !renderer || motion.matches || tween.length <= 0 ? 1 : clamp((now - tween.start) / tween.length, 0, 1);
          let ease = t * t * (3 - 2 * t);
          if (tween.momentum !== null) {
            const slope = 1 - tween.momentum;
            ease = (1 - (1 + 7 * t * slope) * Math.exp(-7 * t)) / (1 - (1 + 7 * slope) * Math.exp(-7));
          }
          position = tween.from + (tween.to - tween.from) * ease;
          velocity += ((position - before) / dt - velocity) * (1 - Math.exp(-dt / 0.035));
          if (t === 1) {
            selected = position = target = at(tween.to);
            tween = null;
            velocity = 0;
          }
        }

        const width = root.clientWidth;
        const height = root.clientHeight;
        if (width && height && renderer) {
          const dpr = Math.min(window.devicePixelRatio || 1, Math.max(0.5, opts.maxDpr), Math.sqrt(2400000 / (width * height)));
          const w = Math.round(width * dpr);
          const h = Math.round(height * dpr);
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
          const ready = renderer.draw(position, velocity, pointerY, opts, at);
          if (!tween && !drag) {
            this.setFallback(!ready);
          }
        } else if (!renderer) {
          this.setFallback(true);
        }

        if (tween || (drag && renderer && !motion.matches && (position !== target || Math.abs(velocity) > 0.001))) {
          refresh();
        }
      };

      const animate = (to, release) => {
        const opts = this.opts;
        const lead = target - position;
        target = opts.loop ? to : at(to);
        const next = at(target);
        const distance = Math.min(1, Math.abs(target - position));
        const length = Math.max(0, opts.duration) * (release ? 800 : 1000 * Math.sqrt(distance));
        tween = {
          from: position,
          to: target,
          start: performance.now(),
          length: position === target ? 0 : length,
          momentum: release && distance > 0 ? clamp((1.38 * lead) / (target - position), 0, 1) : null
        };
        if (next !== selected) {
          selected = next;
          this.index = next;
          this.updateFallbackUI();
          if (typeof opts.onIndexChange === 'function') opts.onIndexChange(next);
        }
        refresh();
      };

      this.go = step => {
        if (count < 2 || drag) return;
        pointerY = 0.5;
        const next = (tween ? tween.to : selected) + step;
        if (Math.abs(next - position) > 2 || (!this.opts.loop && at(next) !== next)) return;
        animate(next, false);
      };

      this.goTo = targetIndex => {
        if (count < 2 || drag) return;
        const clamped = clamp(Math.round(targetIndex), 0, count - 1);
        if (clamped === selected) return;
        this.markInteracted();
        pointerY = 0.5;
        let diff = clamped - selected;
        if (this.opts.loop) {
          if (diff > count / 2) diff -= count;
          if (diff < -count / 2) diff += count;
        }
        animate((tween ? tween.to : selected) + diff, false);
      };

      const onDown = e => {
        if (!e.isPrimary || e.button !== 0 || !this.opts.draggable || count < 2 || e.target.closest('button')) return;
        const bounds = root.getBoundingClientRect();
        root.setPointerCapture(e.pointerId);
        root.style.cursor = 'grabbing';
        root.focus({ preventScroll: true });
        drag = { id: e.pointerId, x: e.clientX, origin: position, time: e.timeStamp, speed: 0, bounds };
        tween = null;
        velocity = 0;
        target = position;
        pointerY = clamp((e.clientY - bounds.top) / bounds.height, 0, 1);
      };

      const onMove = e => {
        if (!drag || drag.id !== e.pointerId) return;
        const { bounds, origin, x } = drag;
        const delta = ((x - e.clientX) * this.opts.dragSensitivity) / bounds.width;
        if (Math.abs(delta) > 0.02) this.markInteracted();
        const value = clamp(origin + delta, Math.ceil(origin) - 1, Math.floor(origin) + 1);
        const next = this.opts.loop ? value : at(value);
        const speed = ((next - target) * 1000) / Math.max(8, e.timeStamp - drag.time);
        drag.speed = 0.4 * drag.speed + 0.6 * speed;
        drag.time = e.timeStamp;
        pointerY = clamp((e.clientY - bounds.top) / bounds.height, 0, 1);
        target = next;
        refresh();
      };

      const onUp = e => {
        if (!drag || drag.id !== e.pointerId) return;
        const { origin, speed, time } = drag;
        const delta = target - origin;
        const flick = e.timeStamp - time < 100 && Math.abs(speed) > 0.55 && Math.abs(delta) > 0.025;
        const advance = e.type === 'pointerup' && (Math.abs(delta) > 0.15 || flick);
        const to = advance ? (delta > 0 ? Math.floor(origin) + 1 : Math.ceil(origin) - 1) : Math.round(origin);
        drag = null;
        root.style.cursor = this.opts.draggable ? 'grab' : '';
        animate(to, true);
      };

      const onKey = e => {
        if (!this.opts.keyboard || count < 2 || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          this.markInteracted();
          this.go(e.key === 'ArrowRight' ? 1 : -1);
        }
      };

      const onLost = e => {
        e.preventDefault();
        renderer?.dispose();
        renderer = null;
        this.renderer = null;
        this.setFallback(true);
      };

      const onRestored = () => {
        renderer = createRenderer(canvas, this.items, refresh);
        this.renderer = renderer;
        refresh();
      };

      const onFonts = () => {
        renderer?.resetFont();
        refresh();
      };

      const observer = new ResizeObserver(refresh);
      observer.observe(root);
      document.fonts?.addEventListener('loadingdone', onFonts);
      root.addEventListener('pointerdown', onDown);
      root.addEventListener('pointermove', onMove);
      root.addEventListener('pointerup', onUp);
      root.addEventListener('pointercancel', onUp);
      root.addEventListener('lostpointercapture', onUp);
      root.addEventListener('keydown', onKey);
      canvas.addEventListener('webglcontextlost', onLost);
      canvas.addEventListener('webglcontextrestored', onRestored);

      this._cleanup = () => {
        observer.disconnect();
        document.fonts?.removeEventListener('loadingdone', onFonts);
        root.removeEventListener('pointerdown', onDown);
        root.removeEventListener('pointermove', onMove);
        root.removeEventListener('pointerup', onUp);
        root.removeEventListener('pointercancel', onUp);
        root.removeEventListener('lostpointercapture', onUp);
        root.removeEventListener('keydown', onKey);
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onRestored);
        cancelAnimationFrame(frame);
        renderer?.dispose();
      };

      refresh();
    }

    markInteracted() {
      if (this.interacted) return;
      this.interacted = true;
      if (typeof this.opts.onInteract === 'function') this.opts.onInteract();
    }

    setFallback(flag) {
      if (this.fallback === flag) return;
      this.fallback = flag;
      this.canvas.style.visibility = flag ? 'hidden' : 'visible';
      this.fallbackEl.style.display = flag ? 'block' : 'none';
    }

    updateFallbackUI() {
      const item = this.items[this.index];
      if (!item) return;
      this.root.style.background = 'transparent';
      this.fbTitle.textContent = item.title;
      this.fbTitle.style.fontFamily = this.opts.fontFamily;
      this.fbTitle.style.fontWeight = this.opts.fontWeight;
      this.fbTitle.style.color = item.color || '#0f172a';
      this.fbTitle.style.fontSize = `min(${this.opts.titleSize * 10}cqw, ${this.opts.titleSize * 18}cqh)`;
      this.fbImg.src = item.image;
      this.fbImg.style.transform = `translate(-50%, -50%) scale(${this.opts.imageSize * (item.imageScale ?? 1)})`;
      this.status.textContent = `${this.index + 1} of ${this.count}. ${item.title}`;
      if (this.prevBtn) this.prevBtn.disabled = !this.opts.loop && this.index <= 0;
      if (this.nextBtn) this.nextBtn.disabled = !this.opts.loop && this.index >= this.count - 1;
    }

    setItems(nextItems, extraOpts) {
      this.items = nextItems;
      if (extraOpts) Object.assign(this.opts, extraOpts);
      this.renderer?.updateItems(nextItems);
      this.updateFallbackUI();
      this.refresh?.();
    }

    destroy() {
      this._cleanup?.();
    }
  }

  /* ========================================================================= */
  /* Portfolio "My Works." Initializer                                         */
  /* ========================================================================= */
  const PROJECTS = [
    {
      slideTitle: 'Sales Analysis',
      fullTitle: 'Sales Analysis Dashboard | Excel',
      badge: 'Excel Dashboard',
      badgeClass: 'text-emerald-600 bg-emerald-500/10 border-emerald-500/25',
      description:
        'Analyzed 1,000 orders to identify revenue, sales trends and customer spending patterns. Built an interactive dashboard with Pivot Tables, charts and slicers to show key business metrics and evaluated revenue by occasion, category, product, month and city, identifying top products and cities.',
      tags: ['Advanced Excel', 'Pivot Tables', 'Charts & Slicers', 'KPI Analysis'],
      github: 'https://github.com/kmabhinav05',
      image: PROJECT_SVGS.excel,
      imageScale: 1.02,
      lightBg: '#10b981',
      lightColor: '#0f172a',
      darkBg: '#10b981',
      darkColor: '#f8fafc'
    },
    {
      slideTitle: 'Online Bookstore',
      fullTitle: 'Online Bookstore Data Analysis | PostgreSQL',
      badge: 'PostgreSQL Project',
      badgeClass: 'text-blue-500 bg-blue-500/10 border-blue-500/25',
      description:
        'Queried Books, Customers and Orders tables using JOINs, GROUP BY, HAVING, aggregate functions and subqueries. Evaluated sales revenue, customer purchasing behavior, book popularity, genre performance and inventory levels.',
      tags: ['PostgreSQL', 'JOINs', 'GROUP BY / HAVING', 'Subqueries'],
      github: 'https://github.com/kmabhinav05',
      image: PROJECT_SVGS.postgres,
      imageScale: 1.02,
      lightBg: '#3b82f6',
      lightColor: '#0f172a',
      darkBg: '#3b82f6',
      darkColor: '#f8fafc'
    },
    {
      slideTitle: 'Python EDA',
      fullTitle: 'Python EDA & Visualization Toolkit',
      badge: 'Data Analysis',
      badgeClass: 'text-amber-500 bg-amber-500/10 border-amber-500/25',
      description:
        'Data cleaning, transformation, exploratory data analysis (EDA), trend analysis and KPI visualization using Pandas, NumPy, Matplotlib, Seaborn and Plotly.',
      tags: ['Pandas', 'NumPy', 'Matplotlib', 'Seaborn', 'Plotly'],
      github: 'https://github.com/kmabhinav05',
      image: PROJECT_SVGS.python,
      imageScale: 1.02,
      lightBg: '#f59e0b',
      lightColor: '#0f172a',
      darkBg: '#f59e0b',
      darkColor: '#f8fafc'
    },
    {
      slideTitle: 'Attendance BI',
      fullTitle: 'Employee Attendance Dashboard | Power BI',
      badge: 'Power BI Dashboard',
      badgeClass: 'text-purple-500 bg-purple-500/10 border-purple-500/25',
      description:
        'Built an interactive dashboard to monitor employee attendance and workforce performance. Created DAX measures for attendance, absence, working hours and late check-ins, using Power Query, KPI cards, charts and slicers to analyze attendance trends.',
      tags: ['Power BI', 'DAX', 'Power Query', 'KPI Cards'],
      github: 'https://github.com/kmabhinav05',
      image: PROJECT_SVGS.powerbi,
      imageScale: 1.02,
      lightBg: '#8b5cf6',
      lightColor: '#0f172a',
      darkBg: '#8b5cf6',
      darkColor: '#f8fafc'
    }
  ];

  function buildSlideItems(theme) {
    const isDark = theme === 'dark';
    return PROJECTS.map(p => ({
      title: p.slideTitle,
      image: p.image,
      background: isDark ? p.darkBg : p.lightBg,
      color: isDark ? p.darkColor : p.lightColor,
      imageScale: p.imageScale,
      alt: p.fullTitle
    }));
  }

  function initWorksLiquidDrag() {
    const showcase = document.getElementById('works-liquid-showcase');
    const stageRoot = document.getElementById('works-liquid-drag-root');
    const dotsRoot = document.getElementById('works-liquid-dots');
    const detailCard = document.getElementById('works-liquid-detail');
    if (!stageRoot || !showcase) return;

    const badgeEl = document.getElementById('works-detail-badge');
    const counterEl = document.getElementById('works-detail-counter');
    const titleEl = document.getElementById('works-detail-title');
    const descEl = document.getElementById('works-detail-desc');
    const tagsEl = document.getElementById('works-detail-tags');
    const linkEl = document.getElementById('works-detail-link');

    let switchTimer = null;

    function updateDetails(index, animate = true) {
      const p = PROJECTS[index];
      if (!p) return;

      const apply = () => {
        if (badgeEl) {
          badgeEl.textContent = p.badge;
          badgeEl.className = `px-3 py-1 rounded-full text-xs font-mono border font-semibold ${p.badgeClass}`;
        }
        if (counterEl) {
          counterEl.textContent = `0${index + 1} / 0${PROJECTS.length}`;
        }
        if (titleEl) titleEl.textContent = p.fullTitle;
        if (descEl) descEl.textContent = p.description;
        if (linkEl) linkEl.href = p.github;
        if (tagsEl) {
          tagsEl.innerHTML = p.tags
            .map(t => `<span class="bento-tag px-3 py-1 text-xs rounded-md font-mono">${t}</span>`)
            .join('');
        }
      };

      if (dotsRoot) {
        dotsRoot.querySelectorAll('.liquid-drag__dot').forEach((dot, i) => {
          dot.setAttribute('aria-current', i === index ? 'true' : 'false');
        });
      }

      if (!animate || !detailCard) {
        apply();
        return;
      }
      clearTimeout(switchTimer);
      detailCard.classList.add('is-switching');
      switchTimer = setTimeout(() => {
        apply();
        detailCard.classList.remove('is-switching');
      }, 150);
    }

    const initialTheme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    const instance = new LiquidDrag(stageRoot, {
      items: buildSlideItems(initialTheme),
      initialIndex: 0,
      duration: 0.85,
      dragSensitivity: 1,
      distortion: 1,
      dispersion: 1,
      shine: 1,
      titleSize: 0.88,
      imageSize: 0.96,
      auraAlpha: initialTheme === 'dark' ? 0.24 : 0.16,
      rotateImages: false,
      fontFamily: "'Playfair Display', Georgia, serif",
      fontWeight: 600,
      maxDpr: 2,
      draggable: true,
      keyboard: true,
      showArrows: true,
      loop: true,
      ariaLabel: 'Featured data analytics projects carousel',
      onIndexChange: idx => updateDetails(idx, true),
      onInteract: () => showcase.setAttribute('data-interacted', 'true')
    });

    if (dotsRoot) {
      dotsRoot.innerHTML = '';
      PROJECTS.forEach((p, idx) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'liquid-drag__dot';
        dot.setAttribute('aria-label', `Show project ${idx + 1}: ${p.fullTitle}`);
        dot.setAttribute('aria-current', idx === 0 ? 'true' : 'false');
        dot.addEventListener('click', () => instance.goTo(idx));
        dotsRoot.appendChild(dot);
      });
    }

    updateDetails(0, false);

    window.LiquidDrag = LiquidDrag;
    window.liquidDragInstance = {
      instance,
      setTheme(theme) {
        instance.setItems(buildSlideItems(theme), {
          auraAlpha: theme === 'dark' ? 0.24 : 0.16
        });
      }
    };
  }

  window.LiquidDrag = LiquidDrag;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initWorksLiquidDrag);
  } else {
    initWorksLiquidDrag();
  }
})();
