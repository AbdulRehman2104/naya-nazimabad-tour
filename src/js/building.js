/*
 * 3D building for the home screen (WebGL 2, no libraries, works offline).
 *
 * The Naya Nazimabad IT Park, modelled after the 360° photos of the building: one long straight wall with the red sign
 * and the fins; in front of it, turned by 18.5°, the wall with the logo and the big flat canopy on one pillar with louvres and small
 * lamps; the deep ribbed wall with the tall main door, a glass box on each side, the long wing on the right, the terrace with
 * steps, pots and the blue #SAYLANI IT letters, and the mosque next door.
 * It is cut into storeys, so a floor can slide out when it is chosen. Length, height and angles are measured in the photos; what
 * they do not show (back, left side) is made up. The pictures on the back wall of a floor are the real 360° places
 * of that floor (from tour-data.js).
 *
 * Day and night: setDay(true) paints a blue sky and lights the building with the sun, which throws real shadows; setDay(false) is the evening with all lamps on.
 *
 * How the picture is made: the sky is painted once into a texture and used for the backdrop, the
 * reflections and the light on the walls; the scene is drawn upside down into a small picture for the damp
 * plaza; then come soft contact shadows, glow, colours and smooth edges.
 *
 *   var b = Building3D.create(canvas, { floors: [{ lit: true, photos: [url, ...] }, ...], sign: url });   // outside, ground floor, 1st floor
 *   b.setDay(true | false) · b.start() · b.stop() · b.highlight(i) · b.open(i, done) · b.reset() · b.anchor(i) · b.on('pick', fn)
 */
(function () {
  'use strict';

  var HG = 2.16, HU = 1.89;                                // heights of the ground floor and the 1st floor (whole courses of stone, .27 each)

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function hex(c) {                                      // "#2076ee" -> linear rgb
    c = c.trim().replace('#', '');
    if (c.length === 3) c = c.replace(/./g, '$&$&');
    return [0, 2, 4].map(function (i) { return Math.pow(parseInt(c.substr(i, 2), 16) / 255, 2.2); });
  }

  /* ---------- small matrix helpers (column-major) ---------- */
  function mul(a, b) {
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }
  function perspective(f, aspect, sx, sy, n, fr) {       // sx, sy: shift the picture without distorting it
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, -sx, -sy, (fr + n) / (n - fr), -1, 0, 0, 2 * fr * n / (n - fr), 0]);
  }
  function lookAt(e, c) {
    var z = norm([e[0] - c[0], e[1] - c[1], e[2] - c[2]]), x = norm([z[2], 0, -z[0]]);
    var y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]), -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]), -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]), 1]);
  }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

  /* ---------- geometry builder: position 3, normal 3, colour 3, glow 1, inside 1, kind 1 (this.K) ---------- */
  function Mesh() { this.v = new Float32Array(6144); this.n = 0; this.K = 0; }            // n: numbers in use
  Mesh.prototype.add = function (x, y, z, nx, ny, nz, r, g, b, glow, inside, kind) {
    var v = this.v, i = this.n;
    if (i + 12 > v.length) { this.v = new Float32Array(v.length * 2); this.v.set(v); v = this.v; }
    v[i] = x; v[i + 1] = y; v[i + 2] = z; v[i + 3] = nx; v[i + 4] = ny; v[i + 5] = nz;
    v[i + 6] = r; v[i + 7] = g; v[i + 8] = b; v[i + 9] = glow; v[i + 10] = inside; v[i + 11] = kind;
    this.n = i + 12;
  };
  Mesh.prototype.data = function () { return this.v.subarray(0, this.n); };
  Mesh.prototype.quad = function (a, b, c, d, n, col, glow, inside) {
    glow = glow || 0; inside = inside || 0;
    for (var k = 0; k < 6; k++) {
      var p = k === 1 ? b : k === 2 || k === 4 ? c : k === 5 ? d : a;
      this.add(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], glow, inside, this.K);
    }
  };
  // inside: number, or { px, nx, py, ny, pz, nz } to light single faces from the room
  Mesh.prototype.box = function (x0, y0, z0, x1, y1, z1, col, glow, inside) {
    var f = function (k) { return typeof inside === 'object' ? (inside[k] || 0) : (inside || 0); };
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col, glow, f('px'));
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, glow, f('nx'));
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], col, glow, f('py'));
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, glow, f('ny'));
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, glow, f('pz'));
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col, glow, f('nz'));
    return this;
  };
  Mesh.prototype.wedge = function (x0, y0, z0, x1, y1, z1, tx, front, back, col) {      // box with a smaller top
    var a = [x0, y0, z1], b = [x1, y0, z1], c = [x1, y0, z0], d = [x0, y0, z0], A = [-tx, y1, z1 - front], B = [tx, y1, z1 - front], C = [tx, y1, z0 + back], D = [-tx, y1, z0 + back], h = y1 - y0;
    this.quad(a, b, B, A, norm([0, front, h]), col); this.quad(c, d, D, C, norm([0, back, -h]), col);
    this.quad(b, c, C, B, norm([h, x1 - tx, 0]), col); this.quad(d, a, A, D, norm([-h, x1 - tx, 0]), col); this.quad(A, B, C, D, [0, 1, 0], col);
    return this;
  };
  // Upright block over a floor plan: corners [x, z] from the front left to the right and round the back. ins: number, or { top, bottom, side }
  Mesh.prototype.prism = function (P, y0, y1, col, glow, ins) {
    var M = this, n = P.length, f = function (k) { return typeof ins === 'object' ? (ins[k] || 0) : (ins || 0); }, k;
    for (k = 0; k < n; k++) { var a = P[k], b = P[(k + 1) % n], u = norm([a[1] - b[1], 0, b[0] - a[0]]); M.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], u, col, glow, f('side')); }
    for (k = 1; k + 1 < n; k++) {
      M.quad([P[0][0], y1, P[0][1]], [P[k][0], y1, P[k][1]], [P[k + 1][0], y1, P[k + 1][1]], [P[0][0], y1, P[0][1]], [0, 1, 0], col, glow, f('top'));
      M.quad([P[0][0], y0, P[0][1]], [P[k + 1][0], y0, P[k + 1][1]], [P[k][0], y0, P[k][1]], [P[0][0], y0, P[0][1]], [0, -1, 0], col, glow, f('bottom'));
    }
    return M;
  };
  Mesh.prototype.cyl = function (x, z, y0, y1, r0, r1, seg, col, glow, inside) {
    for (var i = 0; i < seg; i++) {
      var a = i / seg * 2 * Math.PI, b = (i + 1) / seg * 2 * Math.PI, m = (a + b) / 2;
      var p = function (t, r, y) { return [x + Math.sin(t) * r, y, z + Math.cos(t) * r]; };
      this.quad(p(a, r0, y0), p(b, r0, y0), p(b, r1, y1), p(a, r1, y1), norm([Math.sin(m), (r0 - r1) / (y1 - y0), Math.cos(m)]), col, glow, inside);
      if (r1 > .001) this.quad([x, y1, z], p(a, r1, y1), p(b, r1, y1), [x, y1, z], [0, 1, 0], col, glow, inside);
    }
    return this;
  };
  Mesh.prototype.ring = function (x, y, z, r, w, seg, col, glow, inside) {      // flat ring lamp
    for (var i = 0; i < seg; i++) {
      var a = i / seg * 2 * Math.PI, b = (i + 1) / seg * 2 * Math.PI;
      var p = function (t, q, h) { return [x + Math.sin(t) * q, h, z + Math.cos(t) * q]; };
      this.quad(p(a, r - w, y), p(a, r, y), p(b, r, y), p(b, r - w, y), [0, 1, 0], col, glow, inside);
      this.quad(p(a, r - w, y - .05), p(b, r - w, y - .05), p(b, r, y - .05), p(a, r, y - .05), [0, -1, 0], col, glow, inside);
      this.quad(p(a, r, y - .05), p(b, r, y - .05), p(b, r, y), p(a, r, y), [Math.sin(a), 0, Math.cos(a)], col, glow, inside);
    }
    return this;
  };
  // Smooth skin over rings of points: skin(i, j) gives [colour, kind, glow] of a patch, or null for a hole
  Mesh.prototype.skin = function (G, closed, skin, inside) {
    var M = this, n = G.length, k = G[0].length, N = [], i, j;
    var mid = G.map(function (g) { return [0, 1, 2].map(function (a) { return g.reduce(function (s, p) { return s + p[a]; }, 0) / k; }); });
    var sub = function (a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; };
    for (i = 0; i < n; i++) { N.push([]); for (j = 0; j < k; j++) {
      var a = sub(G[Math.min(n - 1, i + 1)][j], G[Math.max(0, i - 1)][j]), b = closed ? sub(G[i][(j + 1) % k], G[i][(j + k - 1) % k]) : sub(G[i][Math.min(k - 1, j + 1)], G[i][Math.max(0, j - 1)]);
      var c = norm([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]), o = sub(G[i][j], mid[i]);
      N[i].push(c[0] * o[0] + c[1] * o[1] + c[2] * o[2] < 0 ? [-c[0], -c[1], -c[2]] : c);
    } }
    for (i = 0; i < n - 1; i++) for (j = 0; j < (closed ? k : k - 1); j++) {
      var q = (j + 1) % k, s = skin(i, j); if (!s) continue;
      var P = [[i, j], [i + 1, j], [i + 1, q], [i, q]], A = G[i][j], e = sub(G[i + 1][q], A), f = sub(G[i][q], G[i + 1][j]), m = N[i][j];
      var out = (e[1] * f[2] - e[2] * f[1]) * m[0] + (e[2] * f[0] - e[0] * f[2]) * m[1] + (e[0] * f[1] - e[1] * f[0]) * m[2] > 0;
      (out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).forEach(function (h) { var g = P[h], p = G[g[0]][g[1]], w = N[g[0]][g[1]]; M.add(p[0], p[1], p[2], w[0], w[1], w[2], s[0][0], s[0][1], s[0][2], s[2] || 0, inside || 0, s[1] || 0); });
    }
    return this;
  };
  // Rounded limb: list of [x, y, z, radius across, radius in depth]
  Mesh.prototype.limb = function (L, seg, col, inside) {
    var s = [col, 0, 0];
    return this.skin(L.map(function (l) { var g = []; for (var i = 0; i < seg; i++) { var a = i / seg * 6.2832; g.push([l[0] + Math.sin(a) * l[3], l[1], l[2] + Math.cos(a) * l[4]]); } return g; }), true, function () { return s; }, inside);
  };

  /* ---------- colours of the building (linear) ---------- */
  var LIME = [.66, .595, .52], RIB = [.68, .62, .54], CREAM = [.70, .645, .57], STEEL = [.016, .018, .022], TILE = [.52, .46, .40], WALL = [.56, .48, .39],
      MARBLE = [.150, .138, .132], STEP = [.175, .145, .122], WOOD = [.40, .23, .12], DARKWOOD = [.13, .065, .038], TERRA = [.34, .095, .055], DESK = [.58, .46, .33], CHAIR = [.30, .31, .28], OLIVE = [.30, .31, .07],
      SOFA = [.52, .46, .38], MINT = [.33, .46, .38], BLUE = [.012, .115, .62], GREEN = [.16, .42, .05],
      LEAF = [.050, .105, .034], LAMP = [1, .70, .36], DARK = [.045, .045, .052], WHITE = [.60, .58, .55], SOIL = [.13, .075, .055], LAWN = [.045, .080, .022], PAVE = [.17, .125, .105];

  // Main lines of the building, measured in the 360° photos (five views worked out together). One long straight wall carries the red
  // sign and the fins; the wing stands in front of it on the right. The wall with the logo and the canopy turn out of that wall by 18.5°.
  // Only the plain end of the wing, behind the mosque, is shorter than in reality.
  var ZB = -6, ZW = -1, ZG = 3.4;                                                          // back, long wall, front of the wing
  var XL = -18.7, XS = -16.3, XB = -8.4, XF = -12.3, XI = -2.62, XD = 4, XU = 10.4, XW = 16.1, XR = 19.2;     // left end | logo wall begins | ends | fins begin | corner of the left glass box | right glass box | fins end | glass of the wing ends | right end
  // The turned part has its own lines: t runs along the logo wall and the canopy from the left corner, o goes out to the front.
  var TILT = .3233, CT = Math.cos(TILT), ST = Math.sin(TILT), ZS = ZW + .35;
  var TB = 8.35, TG = 13.92, TP = 21.70, TQ = 22.39, TR = 23.6, OG = -1.51, OT = .3;       // logo wall ends | left glass box ends | pillar | terrace ends; the left glass stands back by OG; edge of the terrace
  function F(t, o) { return [XS + t * CT - o * ST, ZS + t * ST + o * CT]; }
  function frontZ(x, o) { return ZS + (x - XS + o * ST) / CT * ST + o * CT; }              // where the turned line o stands at x
  var ZI = F(TG, OG)[1], XK = F(TB, -(.35 + TB * ST) / CT)[0];      // front corner of the left glass box; where the end of the logo wall would meet the long wall
  var POD = .36, DOOR = [0, 1.11, 3.66];                                                   // height of the terrace; main door: left, right, top
  var TOP = HG + HU + 1.62;                                                                 // upper edge of the canopy

  function rnd(seed) { var s = seed; return function () { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }; }
  function desk(m, x, z, y, w, plain, face) {              // face -1: the chair stands on the other side
    var s = face || 1;
    m.box(x - w / 2, y + .34, z - .2, x + w / 2, y + .39, z + .2, DESK, 0, 1);
    m.box(x - w / 2, y, z - .18, x - w / 2 + .05, y + .34, z + .18, WHITE, 0, 1);
    m.box(x + w / 2 - .05, y, z - .18, x + w / 2, y + .34, z + .18, WHITE, 0, 1);
    if (!plain) for (var k = 0; k < Math.max(1, Math.round(w / .55)); k++) { var q = x - w / 2 + (k + .5) * w / Math.max(1, Math.round(w / .55)); m.box(q - .14, y + .41, z - .05 * s - .015, q + .14, y + .60, z - .05 * s + .015, DARK, 0, 1); }     // screens
    for (var j = 0; j < Math.max(1, Math.round(w / .55)); j++) {
      var c = x - w / 2 + (j + .5) * w / Math.max(1, Math.round(w / .55)), a = z + .40 * s;
      m.box(c - .02, y, a - .02, c + .02, y + .17, a + .02, DARK, 0, 1); m.box(c - .12, y + .17, a - .11, c + .12, y + .21, a + .11, OLIVE, 0, 1); m.box(c - .12, y + .21, a + s * .10 - .015, c + .12, y + .42, a + s * .10 + .015, WHITE, 0, 1);
    }
  }
  function person(m, x, z, y, s) {                       // a figure in dark clothes, walking
    var R = rnd(Math.round((x * 31 + z * 17 + 400) * 97)), tone = [[.018, .020, .028], [.030, .026, .024], [.014, .022, .036]][Math.floor(R() * 3)], low = [.012, .012, .016], skinTone = [.16, .085, .055];
    var step = (R() - .5) * .16, turn = R() * 6.28, c = Math.cos(turn), n = Math.sin(turn); s *= .84;
    var at = function (L) { return L.map(function (l) { return [x + (l[0] * c + l[2] * n) * s, y + l[1] * s, z + (l[2] * c - l[0] * n) * s, l[3] * s, (l[4] || l[3]) * s]; }); };
    m.K = 0;
    [-1, 1].forEach(function (q) {
      m.limb(at([[q * .052, 0, q * step + .02, .001], [q * .052, .005, q * step + .02, .042, .062], [q * .052, .05, q * step, .036, .04], [q * .05, .25, q * step * .6, .045], [q * .046, .47, 0, .062]]), 8, low, .06);
      m.limb(at([[q * .105, .775, 0, .012], [q * .122, .745, 0, .038], [q * .134, .60, -q * step * .4, .031], [q * .126, .44, -q * step * .8, .023], [q * .122, .39, -q * step * .9, .018], [q * .120, .36, -q * step * .9, .001]]), 7, tone, .06);
    });
    m.limb(at([[0, .42, 0, .092, .070], [0, .52, 0, .092, .070], [0, .62, 0, .102, .074], [0, .73, 0, .122, .072], [0, .775, 0, .108, .060], [0, .80, 0, .046, .040], [0, .83, 0, .032]]), 12, tone, .06);
    m.limb(at([[0, .815, 0, .030], [0, .845, .004, .036], [0, .875, .006, .050], [0, .905, .004, .054], [0, .935, 0, .048], [0, .957, 0, .028], [0, .963, 0, .001]]), 10, skinTone, .06);
    m.limb(at([[0, .895, -.012, .054], [0, .925, -.008, .056], [0, .952, -.004, .044], [0, .972, 0, .001]]), 10, [.010, .009, .010], .06);
  }
  function tree(m, x, z, h, r, seed) {                   // dark crown made of many small leaf clusters
    var R = rnd(seed * 977 + 5), k, a, q, yy;
    m.K = 0; m.cyl(x, z, 0, h * .55, .11, .06, 7, [.035, .022, .016], 0, .1);
    for (k = 0; k < 7; k++) {
      a = k * 2.4 + seed; q = r * (.35 + .3 * R()); yy = h * (.4 + .06 * k);
      var ex = x + Math.sin(a) * q, ez = z + Math.cos(a) * q, w = .028;
      m.quad([x - w, yy - .3, z], [x + w, yy - .3, z], [ex + w, yy + .35, ez], [ex - w, yy + .35, ez], [0, 0, 1], [.035, .022, .016]);
      m.quad([x + w, yy - .3, z], [x - w, yy - .3, z], [ex - w, yy + .35, ez], [ex + w, yy + .35, ez], [0, 0, -1], [.035, .022, .016]);
    }
    var c = [LEAF[0] * .5, LEAF[1] * .45, LEAF[2] * .5];
    for (k = 0; k < 15; k++) {                           // 15 boughs of 30 leaves
      a = k * 2.4 + seed; var el = 1 - 2 * (k + .5) / 15, sp = Math.sqrt(1 - el * el), rr = r * (.55 + .25 * R());
      foliage(m, x + Math.sin(a) * rr * sp, h * .71 + el * h * .19, z + Math.cos(a) * rr * sp, r * (.40 + .16 * R()), r < .6 ? 44 : 150, r < .6 ? .042 : .074, c, R);
    }
  }
  var LEAVES = 1;                                        // phones: part of the leaves, each a little larger
  function foliage(m, x, y, z, r, n, size, col, R, ins) { // loose leaves around a point, seen from both sides
    if (LEAVES < 1) { size *= Math.pow(LEAVES, -.42); n = Math.ceil(n * LEAVES); }
    for (var k = 0; k < n; k++) {
      var d = norm([R() - .5, (R() - .5) * .8, R() - .5]), q = r * (.55 + .5 * R()), p = [x + d[0] * q, y + d[1] * q * .85, z + d[2] * q];
      var u = norm([R() - .5, R() - .5, R() - .5]), w = norm([u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]]), s = size * (.6 + .8 * R()), t = (.6 + .9 * R()) * lerp(.35, 1.15, clamp((q / r - .55) * 2 * (.6 + .4 * d[1]) + .25, 0, 1));
      var A = [p[0] - u[0] * s, p[1] - u[1] * s, p[2] - u[2] * s], B = [p[0] + w[0] * s * .6, p[1] + w[1] * s * .6, p[2] + w[2] * s * .6], C = [p[0] + u[0] * s, p[1] + u[1] * s, p[2] + u[2] * s], D = [p[0] - w[0] * s * .6, p[1] - w[1] * s * .6, p[2] - w[2] * s * .6];
      var f = [col[0] * t, col[1] * t, col[2] * t];
      m.quad(A, B, C, D, d, f, 0, ins || .04); m.quad(D, C, B, A, d, f, 0, ins || .04);
    }
  }
  function hedge(m, x0, z0, x1, z1, y, n, seed) {
    var R = rnd(seed * 331 + 3);
    for (var k = 0; k < n; k++) { var s = .16 + .16 * R(); foliage(m, lerp(x0, x1, R()), y + s * .35, lerp(z0, z1, R()), s, 12, .075, [LEAF[0] * (.7 + R()), LEAF[1] * (.7 + .6 * R()), LEAF[2]], R); }
  }
  var CAR = .74;                                         // size of the cars beside the building
  var UNDER = null;                                      // dark patches under the cars, for the evening only: by day the sun makes the real shadows
  function car(m, x, z, yaw, col, roofCol) {             // saloon car, nose along +z before turning
    var c = Math.cos(yaw), s = Math.sin(yaw), t = new Mesh(), k, i, GLASS = [.010, .013, .018], TYRE = [.010, .010, .011], RIM = [.30, .31, .33];
    // body: place along the car, half width, lower edge, height of the bonnet, belt line or boot
    var B = [[1.615, .36, .25, .39], [1.60, .43, .22, .43], [1.54, .485, .19, .475], [1.40, .512, .175, .505], [1.16, .526, .17, .530], [.80, .53, .17, .555], [.40, .532, .17, .568], [0, .532, .17, .572], [-.40, .532, .17, .572], [-.80, .53, .17, .570], [-1.12, .524, .17, .566], [-1.36, .512, .18, .556], [-1.52, .488, .20, .53], [-1.59, .45, .24, .48], [-1.605, .40, .27, .43]];
    var half = function (w, lo, hi) { return [[w * .80, lo], [w * .94, lo + .02], [w * .985, lo + .09], [w, lo + (hi - lo) * .52], [w * .982, lo + (hi - lo) * .70], [w * .955, hi - .035], [w * .90, hi - .010], [w * .80, hi], [w * .42, hi + .010]]; };
    var ringOf = function (h, z, top) { var g = h.map(function (p) { return [p[0], p[1], z]; }); g.push([0, top, z]); h.slice().reverse().forEach(function (p) { g.push([-p[0], p[1], z]); }); return g; };
    var paint = [col, 8, 0], sill = [[.012, .012, .014], 0, 0], roof = [roofCol || col, 8, 0], glass = [GLASS, 9, 0];
    var body = B.map(function (b) { return ringOf(half(b[1], b[2], b[3]), b[0], b[3] + .014); });
    t.skin(body, false, function (i, j) { return j < 1 || j > 16 ? sill : paint; });
    [0, B.length - 1].forEach(function (e) { var q = B[e], zz = q[0], n = e ? -1 : 1, g = body[e]; for (i = 0; i < g.length - 1; i++) { var o = [0, (q[2] + q[3]) / 2, zz]; if (n > 0) t.quad(o, g[i], g[i + 1], o, [0, 0, 1], col); else t.quad(o, g[i + 1], g[i], o, [0, 0, -1], col); } });
    // cabin: windows all round, roof and pillars in the colour of the car
    var top = [[.74, 0], [.62, .26], [.46, .57], [.30, .84], [.17, .965], [0, 1], [-.30, 1], [-.54, .975], [-.70, .87], [-.88, .60], [-1.04, .30], [-1.18, 0]];
    t.skin(top.map(function (q) { var h = q[1], w = lerp(.475, .385, h), y = function (f) { return .556 + .318 * h * f; }; return ringOf([[.482, .552], [lerp(.48, w, .5), y(.45)], [w + .012, y(.86)], [w - .012, y(.94)], [w - .07, y(.985)]], q[0], y(1.012)); }), false, function (i, j) {
      var side = Math.min(j, 9 - j), flat = i >= 4 && i <= 6;
      return side < 2 ? (i === 5 && side < 2 ? glass : (i < 1 || i > 9 ? paint : glass)) : side < 4 ? (side === 3 && !flat ? glass : roof) : (flat ? roof : glass);
    });
    t.K = 0; [-1, 1].forEach(function (q) {
      t.box(q * .462 - .012, .575, -.245, q * .462 + .012, .80, -.195, [.010, .010, .012]);                  // pillar between the doors
      t.K = 8; t.box(q * .575 - .045, .585, .50, q * .575 + .045, .645, .56, col); t.K = 0;                    // mirrors
      t.K = .8; t.box(q * .522 - .004, .553, -1.0, q * .522 + .004, .563, .62, [.30, .31, .33]); t.K = 0;       // trim under the windows
    });
    // wheels: dark arch, tyre, five-spoke rim
    [[-1, 1.02], [1, 1.02], [-1, -1.0], [1, -1.0]].forEach(function (w) {
      var sd = w[0], SEG = 26, disc = function (X, r0, r1, colour, kind, pick) {
        t.K = kind || 0;
        for (i = 0; i < SEG; i++) {
          if (pick && !pick(i)) continue;
          var a = i / SEG * 6.2832, b = (i + 1) / SEG * 6.2832, P = function (u, r) { return [X, .235 + Math.sin(u) * r, w[1] + Math.cos(u) * r]; };
          if (sd > 0) t.quad(P(a, r0), P(b, r0), P(b, r1), P(a, r1), [1, 0, 0], colour); else t.quad(P(a, r1), P(b, r1), P(b, r0), P(a, r0), [-1, 0, 0], colour);
        }
      };
      disc(sd * .5345, 0, .285, [.003, .003, .004]);
      disc(sd * .540, .150, .232, TYRE); disc(sd * .543, .138, .152, RIM, .8); disc(sd * .5385, 0, .14, [.018, .018, .020]);
      disc(sd * .543, .03, .14, RIM, .8, function (q) { return q % 5 < 2; }); disc(sd * .544, 0, .036, RIM, .8);
      t.K = 0; for (i = 0; i < SEG; i++) { var a = i / SEG * 6.2832, b = (i + 1) / SEG * 6.2832, r = .235, x0 = sd > 0 ? .40 : -.54, x1 = x0 + .14; t.quad([x0, .235 + Math.sin(b) * r, w[1] + Math.cos(b) * r], [x1, .235 + Math.sin(b) * r, w[1] + Math.cos(b) * r], [x1, .235 + Math.sin(a) * r, w[1] + Math.cos(a) * r], [x0, .235 + Math.sin(a) * r, w[1] + Math.cos(a) * r], [0, Math.sin(a), Math.cos(a)], TYRE); }
    });
    // lamps, grille, bumpers, plates
    [-1, 1].forEach(function (q) { t.box(q * .33 - .115, .435, -1.612, q * .33 + .115, .475, -1.59, [.62, .025, .015], .20); t.box(q * .345 - .10, .385, 1.585, q * .345 + .10, .435, 1.622, [.75, .78, .80], .10); });
    t.box(-.20, .355, 1.60, .20, .43, 1.622, [.012, .012, .014]); t.box(-.13, .30, -1.615, .13, .36, -1.60, [.55, .55, .50]);
    t.K = .8; t.box(-.42, .255, -1.622, .42, .275, -1.60, RIM); t.box(-.42, .255, 1.61, .42, .275, 1.632, RIM);
    t.K = 0; var under = t.n; t.quad([-.60, .012, 1.66], [.60, .012, 1.66], [.60, .012, -1.66], [-.60, .012, -1.66], [0, 1, 0], [.002, .002, .003]);
    for (k = 0; k < t.n; k += 12) {
      var v = t.v, px = v[k], pz = v[k + 2], nx = v[k + 3], nz = v[k + 5];
      (k < under ? m : UNDER).add((px * c + pz * s) * CAR + x, v[k + 1] * CAR, (-px * s + pz * c) * CAR + z, nx * c + nz * s, v[k + 4], -nx * s + nz * c, v[k + 6], v[k + 7], v[k + 8], v[k + 9], v[k + 10], v[k + 11]);
    }
  }
  // A palm: ringed trunk, a crown of bent leaves
  function palm(m, x, z, h, r, seed) {
    var R = rnd(seed * 613 + 9), k, j, n = LEAVES < 1 ? 9 : 17, y0 = h;
    m.K = 0;
    for (k = 0; k < 6; k++) m.cyl(x, z, h * k / 6, h * (k + 1) / 6 + .01, .105 - .006 * k, .088 - .006 * k, 8, k % 2 ? [.085, .055, .036] : [.065, .042, .028], 0, .04);
    for (k = 0; k < n; k++) {
      var a = k * 2.39996 + seed, up = .9 - 1.25 * (k / n), len = r * (.85 + .3 * R()), P = [[x, y0, z]], ax = Math.sin(a), az = Math.cos(a), px = az, pz = -ax, c = .55 + .8 * R();
      var col = [LEAF[0] * c * 1.1, LEAF[1] * c, LEAF[2] * c];
      for (j = 1; j <= 7; j++) { var t = j / 7, d = len * t; P.push([x + ax * d * (1 - .12 * t), y0 + d * up * (1 - .35 * t) - t * t * len * .62, z + az * d * (1 - .12 * t)]); }
      for (j = 1; j < 8; j++) {
        var A = P[j - 1], B = P[j], w = .055 * len * (1.25 - j / 8), l = len * .30 * Math.sin(Math.PI * (j + 1.2) / 10);
        [-1, 1].forEach(function (s) {
          for (var q = 0; q < 2; q++) {
            var f = (q + .5) / 2, o = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f];
            var tip = [o[0] + px * s * l + ax * l * .75, o[1] - l * .32, o[2] + pz * s * l + az * l * .75], e = [o[0] + ax * w, o[1] + .012, o[2] + az * w], i = [o[0] - ax * w, o[1], o[2] - az * w], nn = norm([px * s * .3, 1, pz * s * .3]);
            m.quad(i, tip, tip, e, nn, col, 0, .04); m.quad(e, tip, tip, i, nn, col, 0, .04);
            m.quad(i, e, tip, tip, nn, col, 0, .04); m.quad(tip, tip, e, i, nn, col, 0, .04);
          }
        });
      }
    }
  }
  function pot(m, x, z, y, s, seed) {                      // big round pot with a small tree, as beside the main door
    var R = rnd(seed * 71 + 3), k;
    m.K = 0; m.cyl(x, z, y, y + .07, .17 * s, .235 * s, 16, WHITE, 0, .05); m.cyl(x, z, y + .07, y + .30 * s, .235 * s, .225 * s, 16, WHITE, 0, .05); m.cyl(x, z, y + .28 * s, y + .305 * s, .20 * s, .20 * s, 12, SOIL, 0, 0);
    for (k = 0; k < 5; k++) {
      var a = k * 1.2566 + seed, q = .20 * s, w = .016, ex = x + Math.sin(a) * q, ez = z + Math.cos(a) * q, y1 = y + (.62 + .10 * R()) * s;
      m.quad([x - w, y + .3 * s, z], [x + w, y + .3 * s, z], [ex + w, y1, ez], [ex - w, y1, ez], [0, 0, 1], [.09, .06, .045]); m.quad([x + w, y + .3 * s, z], [x - w, y + .3 * s, z], [ex - w, y1, ez], [ex + w, y1, ez], [0, 0, -1], [.09, .06, .045]);
      foliage(m, ex, y1 + .06, ez, .17 * s, 26, .062, [LEAF[0] * 1.3, LEAF[1] * 1.25, LEAF[2]], R, .10);
    }
    foliage(m, x, y + .86 * s, z, .20 * s, 34, .062, [LEAF[0] * 1.3, LEAF[1] * 1.25, LEAF[2]], R, .10);
  }
  function fence(m, ax, az, bx, bz) {                      // boundary: low wall, white posts, black rails
    var len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 2.1)), ux = (bx - ax) / len, uz = (bz - az) / len, k;
    var bar = function (a, b, w, y0, y1, col) { m.prism([[a, w], [b, w], [b, -w], [a, -w]].map(function (q) { return [ax + ux * q[0] - uz * q[1], az + uz * q[0] + ux * q[1]]; }), y0, y1, col, 0, 0); };
    m.K = 11; bar(0, len, .07, 0, .30, WHITE);
    for (k = 0; k <= n; k++) bar(len * k / n - .12, len * k / n + .12, .12, 0, 1.02, WHITE);
    m.K = 0; for (k = 0; k < 6; k++) bar(0, len, .012, .40 + k * .10, .418 + k * .10, STEEL);
  }

  // A glass wall from a to b (the outside is on the left hand when walking from b to a), n bays, dark frames, cross bars at the heights given
  function glazing(m, g, ax, az, bx, bz, y0, y1, n, seed, bars, R) {
    var dx = (bx - ax) / n, dz = (bz - az) / n, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, k;
    var bar = function (s, e, t, lo, hi, col) { m.prism([[s, t], [e, t], [e, -t], [s, -t]].map(function (q) { return [ax + ux * q[0] - uz * q[1], az + uz * q[0] + ux * q[1]]; }), lo, hi, col || STEEL, 0, 0); };
    m.K = 0;
    for (k = 0; k <= n; k++) bar(l * k - .017, l * k + .017, .04, y0, y1);
    bars.forEach(function (y) { bar(0, l * n, .032, y - .015, y + .015); });
    for (k = 0; k < n; k++) g.quad([ax + dx * k, y0, az + dz * k], [ax + dx * (k + 1), y0, az + dz * (k + 1)], [ax + dx * (k + 1), y1, az + dz * (k + 1)], [ax + dx * k, y1, az + dz * k], [-uz, 0, ux], [R, seed + k, 1]);
    return bar;
  }
  // Roller blinds behind some of the panes, lit by the rooms
  function blinds(m, ax, az, bx, bz, y0, y1, n, seed, share) {
    var dx = (bx - ax) / n, dz = (bz - az) / n, l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l, R = rnd(seed), k;
    m.K = 12;
    for (k = 0; k < n; k++) {
      var on = R() < share, low = y1 - (y1 - y0) * (on ? .35 + .62 * R() : .16), e = .02, i = .14, glow = .22 + .24 * R();
      m.quad([ax + dx * (k + e) - nx * i, low, az + dz * (k + e) - nz * i], [ax + dx * (k + 1 - e) - nx * i, low, az + dz * (k + 1 - e) - nz * i], [ax + dx * (k + 1 - e) - nx * i, y1, az + dz * (k + 1 - e) - nz * i], [ax + dx * (k + e) - nx * i, y1, az + dz * (k + e) - nz * i], [nx, 0, nz], [1, .74, .47], glow, 0);
    }
    m.K = 0;
  }
  // The upright ribs of the deep wall. gap: [left, right] stays open for the door
  function ribs(m, x0, x1, z, y0, y1, gap) {
    var n = Math.round((x1 - x0) / .19), w = (x1 - x0) / n, k;
    for (k = 0; k < n; k++) {
      var a = x0 + w * k + .022, b = a + w - .044; if (gap && b > gap[0] - .02 && a < gap[1] + .02) continue;
      m.K = 11; m.quad([a, y0, z + .10], [b, y0, z + .10], [b, y1, z + .10], [a, y1, z + .10], [0, 0, 1], RIB, 1.62);
      m.quad([b, y0, z + .10], [b, y0, z], [b, y1, z], [b, y1, z + .10], [1, 0, 0], RIB, 1.34); m.quad([a, y0, z], [a, y0, z + .10], [a, y1, z + .10], [a, y1, z], [-1, 0, 0], RIB, 1.34);
    }
  }
  // Floor plan of a storey in pieces: long part, behind the logo wall, left glass box, wing
  function plan(front, glass) {                            // front: how far the left glass box reaches; glass: how far the floor stays behind the panes
    var e = .05, b = ZB + e, i = glass || 0;
    return [[[XL + e, ZW - e], [XR - e, ZW - e], [XR - e, b], [XL + e, b]], [[XS + e, ZW - e], [XS + e, F(e, -e)[1]], F(TB - e, -e), [XK - e, ZW - e]],
      front ? [[XK - ST / CT * front, ZW + front], [XI - i, ZW + front], [XI - i, ZW - e], [XK - e, ZW - e]] : [F(TB - e, OG - i), F(TG - i, OG - i), [XI - i, ZW - e], [XK - e, ZW - e]],
      [[XD + i, ZG - i], [XR - e, ZG - i], [XR - e, ZW - e], [XD + i, ZW - e]]];
  }
  // An upright face from a to b [x, z]; it is seen when a is on the left
  Mesh.prototype.face = function (a, b, y0, y1, col, glow, ins) {
    this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], norm([a[1] - b[1], 0, b[0] - a[0]]), col, glow, ins);
  };
  Mesh.prototype.slant = function (t0, o0, t1, o1, y0, y1, col, glow, ins) { return this.prism([F(t0, o1), F(t1, o1), F(t1, o0), F(t0, o0)], y0, y1, col, glow, ins); };     // a box along the turned lines

  // The walls both storeys share. lid: the parts in front of the rooms (logo wall and pillar); they go up with the roof when this storey is opened
  function shell(m, lid, h, i) {
    var y0 = 0, k;
    m.K = 10; m.box(XL, y0, ZB, XL + .18, h, ZW - .18, LIME, .55, { px: 0 }); m.K = 0; m.box(XL + .18, y0, ZB + .1, XL + .21, h, ZW - .2, WALL, 0, { px: 1 });
    m.K = 10; m.box(XL, y0, ZB, XR, h, ZB + .1, LIME, .0, 0); m.K = 0; m.box(XL + .2, y0, ZB + .1, XR - .2, h, ZB + .14, WALL, 0, { pz: 1 });
    m.K = 10; m.box(XR - .18, y0, ZB, XR, h, ZG + .04, LIME, .35, 0); m.K = 0; m.box(XR - .21, y0, ZB + .1, XR - .18, h, ZG - .16, WALL, 0, { nx: 1 });
    m.K = 10; m.box(XW, y0, ZG - .16, XR - .18, h, ZG + .04, LIME, .62, 0); m.K = 0; m.box(XW + .02, y0, ZG - .19, XR - .2, h, ZG - .16, WALL, 0, { nz: 1 });      // plain end of the wing
    m.K = 10; m.face(F(TB, -.18), F(TB, OG), y0, h, LIME, .28); m.K = 0; m.face(F(TB - .02, OG), F(TB - .02, -.18), y0, h, WALL, 0, .8);                             // inner side of the logo wall
    lid.K = 10; lid.box(XL, y0, ZW - .18, XS + .02, h, ZW, LIME, .86, 0); lid.prism([F(0, 0), F(TB, 0), F(TB, -.18), F(.2, -.18), [XS + .2, ZW - .02], [XS, ZW - .02]], y0, h, LIME, .86, 0);
    lid.K = 0; lid.face(F(TB - .02, -.184), F(.2, -.184), y0, h, WALL, 0, .8); lid.face([XS + .02, ZW - .184], [XL + .2, ZW - .184], y0, h, WALL, 0, .8);
    lid.K = 10; lid.slant(TP, -.85, TQ, 0, y0, h, LIME, .30, 0);                            // pillar
    // deep wall with the door
    var d1 = clamp(DOOR[2] - (i ? HG : 0), 0, h);
    m.K = 11; m.box(XI, y0, ZW - .12, DOOR[0], h, ZW, RIB, 1.2, { nz: .8 }); m.box(DOOR[1], y0, ZW - .12, XD, h, ZW, RIB, 1.2, { nz: .8 }); if (d1 < h) m.box(DOOR[0], d1, ZW - .12, DOOR[1], h, ZW, RIB, 1.2, { nz: .8 });
    ribs(m, XI + .02, XD - .02, ZW, i ? 0 : POD, d1, DOOR); if (d1 < h) ribs(m, XI + .02, XD - .02, ZW, d1, h);
    // windows at the back
    var n = 34, a = XL + 1, w = (XR - XL - 2) / n;
    m.K = 2; m.quad([a + n * w, .75, ZB - .009], [a, .75, ZB - .009], [a, h - .3, ZB - .009], [a + n * w, h - .3, ZB - .009], [0, 0, -1], [.30, .22, .16], .5);
    m.K = 0; for (k = 0; k <= n; k++) m.box(a + k * w - .02, .75, ZB - .05, a + k * w + .02, h - .3, ZB, STEEL);
  }
  function rooms(m, y, list) { list.forEach(function (w) { m.K = 0; m.box(w[0], y, w[1], w[2], y + w[4], w[3], w[5] || WALL, 0, .95); }); }     // inner walls, low enough to look over
  function table(m, x, z, y, r, seats) {
    m.cyl(x, z, y + .30, y + .35, r, r, 20, DARKWOOD, 0, 1); m.cyl(x, z, y, y + .3, .05, .05, 7, DARK, 0, 1);
    for (var q = 0; q < seats; q++) { var an = q * 6.2832 / seats + .5; m.cyl(x + Math.sin(an) * (r + .2), z + Math.cos(an) * (r + .2), y, y + .22, .13, .13, 10, [.42, .17, .06], 0, 1); }
  }

  // The glass both storeys share: left box with its side, side and front of the wing
  function panes(m, g, y0, y1, bars, barsR, seed) {
    var c = F(TB, OG), l = glazing(m, g, c[0], c[1], XI, ZI, y0, y1, 9, seed, bars, .13);
    glazing(m, g, XI, ZI, XI, ZW, y0, y1, 6, seed + 10, bars, .13);
    glazing(m, g, XD, ZW, XD, ZG, y0, y1, 8, seed + 20, barsR, .15); glazing(m, g, XD, ZG, XW, ZG, y0, y1, 20, seed + 30, barsR, .15);
    return l;
  }
  var LABS = [5.6, 8.62, 11.62, 14.6], LABWALLS = [7.1, 10.1, 13.1, XW];

  function groundFloor() {
    var m = new Mesh(), g = new Mesh(), lid = new Mesh(), h = HG, y = POD, k, r;
    m.K = 11; plan().forEach(function (p) { m.prism(p, 0, y, LIME, .2, 0); });
    m.K = 0; plan(0, .05).forEach(function (p) { m.prism(p, y, y + .006, TILE, 0, { top: 1 }); });
    shell(m, lid, h, 0);
    var bar = panes(m, g, y, h, [y + .015, 1.42], [y + .015, 1.42], 0);
    blinds(m, XD, ZW, XD, ZG, y, h - .1, 8, 77, .5); blinds(m, XD, ZG, XW, ZG, y, h - .1, 20, 31, .6);
    [[2.05, 2.11], [3.12, 3.18]].forEach(function (q) { bar(q[0], q[1], .06, y, 1.46); }); bar(2.05, 3.18, .06, 1.40, 1.47);                          // gate 2 in the left glass box
    [[2.54, 2.57], [2.66, 2.69]].forEach(function (q) { m.slant(TB + q[0], OG + .05, TB + q[1], OG + .09, y + .3, 1.05, LAMP, .2, 0); });
    // main door: a tall black frame
    var dm = (DOOR[0] + DOOR[1]) / 2;
    m.box(DOOR[0], y, ZW - .05, DOOR[0] + .05, h, ZW + .06, STEEL); m.box(DOOR[1] - .05, y, ZW - .05, DOOR[1], h, ZW + .06, STEEL); m.box(DOOR[0], 1.36, ZW - .04, DOOR[1], 1.41, ZW + .05, STEEL); m.box(dm - .015, y, ZW - .03, dm + .015, 1.36, ZW + .04, STEEL);
    g.quad([DOOR[0], y, ZW], [DOOR[1], y, ZW], [DOOR[1], h, ZW], [DOOR[0], h, ZW], [0, 0, 1], [.10, 50, .4]);
    rooms(m, y, [[-8.3, ZB + .14, -8.2, -3.0, 1.25], [-8.3, -2.1, -8.2, .35, 1.25], [XI - .06, ZB + .14, XI + .02, -4.1, 1.25, TERRA], [XI - .06, -3.0, XI + .02, ZW - .12, 1.25, TERRA],
      [XD - .02, ZB + .14, XD + .06, -3.5, 1.25], [4.7, -2.2, XR - .2, -2.12, .95]].concat(LABWALLS.map(function (x) { return [x, -2.12, x + .08, ZG - .2, .95]; }), [6.4, 8.9, 11.4, 13.9, 16.5].map(function (x) { return [x, ZB + .14, x + .08, -3.1, .95]; })));
    // auditorium: screen on the left, seats going up to the right
    m.K = 0; m.box(XL + .21, y + .30, -5.1, XL + .24, y + 1.45, -1.7, WHITE, .25, 1); m.box(XL + .21, y, -5.7, XL + 1.5, y + .14, -1.25, [.12, .11, .11], 0, 1);
    [[-5.45, 1], [-1.35, -1]].forEach(function (q) { for (k = 0; k < 2; k++) { var z0 = q[0] + (k ? -.26 : .26), z1 = q[0]; m.quad([XL + .245, y + 1.6, z0 + .10], [XL + .245, y + 1.6, z0 - .10], [XL + .245, y + .1, z1 - .10], [XL + .245, y + .1, z1 + .10], [1, 0, 0], [.62, .16, .05], .12, 1); m.quad([XL + .245, y + .1, z1 + .10], [XL + .245, y + .1, z1 - .10], [XL + .245, y + 1.6, z0 - .10], [XL + .245, y + 1.6, z0 + .10], [1, 0, 0], [.62, .16, .05], .12, 1); } });
    for (r = 0; r < 11; r++) {
      var sx = -16.2 + r * .66, sy = y + r * .075, zf = frontZ(sx, -.75), sz; m.box(sx - .10, y, -5.7, sx + .56, sy + .02, zf + .3, [.085, .082, .080], 0, 1);
      for (sz = -5.4; sz < zf; sz += .5) if (Math.abs(sz + 3.2) > .3) { m.box(sx + .02, sy + .02, sz - .19, sx + .26, sy + .20, sz + .19, [.22, .215, .21], 0, 1); m.box(sx + .24, sy + .1, sz - .19, sx + .30, sy + .44, sz + .19, [.42, .41, .40], 0, 1); }
    }
    // waiting area: round sofa around a planter, terracotta seats
    m.cyl(-5.2, .55, y, y + .20, .92, .94, 28, SOFA, 0, 1); m.cyl(-5.2, .55, y + .20, y + .42, .56, .54, 24, SOFA, 0, 1);
    var Q = rnd(91); for (k = 0; k < 6; k++) foliage(m, -5.2 + .30 * Math.sin(k), y + .56 + .05 * k, .55 + .30 * Math.cos(k), .21, 34, .07, [LEAF[0] * 1.5, LEAF[1] * 1.6, LEAF[2]], Q, .8);
    m.box(-8.1, y, -5.2, -7.8, y + 1.0, -3.6, TERRA, 0, 1); m.box(-7.6, y, -5.75, -5.6, y + .24, -5.3, SOFA, 0, 1); m.box(-5.1, y, -5.75, -3.1, y + .24, -5.3, TERRA, 0, 1); m.box(-7.9, y, -1.7, -7.4, y + .22, -.3, SOFA, 0, 1); m.box(-6.2, y, -3.6, -4.4, y + .20, -2.9, SOFA, 0, 1);
    [[-6.7, -.6], [-3.7, -.7], [-3.6, 1.7], [-6.4, 1.6], [-4.9, -1.6], [-3.4, -3.2]].forEach(function (q, n) { m.box(q[0] - .14, y, q[1] - .14, q[0] + .14, y + .22, q[1] + .14, n % 2 ? OLIVE : TERRA, 0, 1); });
    // reception, indoor garden, stairs
    m.box(-1.7, y, -4.3, -1.2, y + .52, -2.6, TERRA, 0, 1); m.box(-1.77, y + .52, -4.35, -1.15, y + .56, -2.55, DESK, 0, 1); m.box(-.9, y, -1.9, .2, y + .20, -1.45, SOFA, 0, 1); m.box(1.4, y, -1.9, 2.5, y + .20, -1.45, SOFA, 0, 1);
    m.box(1.9, y, -5.7, 3.8, y + .12, -3.5, [.5, .47, .42], 0, 1); for (k = 0; k < 7; k++) foliage(m, 2.15 + k * .24, y + .5 + .28 * (k % 2), -4.6 + .6 * Math.sin(k * 2), .27, 40, .07, [LEAF[0] * 1.4, LEAF[1] * 1.5, LEAF[2]], Q, .8);
    for (k = 0; k < 9; k++) m.box(.1, y, -5.8 + k * .19, 1.0, y + 1.3 - k * .144, -5.8 + (k + 1) * .19, MARBLE, 0, .9);
    // four labs in front, offices behind the corridor
    LABS.forEach(function (q) { for (k = 0; k < 3; k++) desk(m, q, 2.45 - k * 1.35, y, 2.2); });
    [5.2, 7.7, 10.2, 12.7, 15.2].forEach(function (x) { desk(m, x, -4.9, y, 1.3); }); m.box(6.9, y, -3.3, 8.3, y + .24, -2.95, MINT, 0, 1); m.box(12.0, y, -3.3, 13.2, y + .24, -2.95, SOFA, 0, 1); m.box(17.0, y, -5.6, 18.8, y + .24, -5.1, SOFA, 0, 1); table(m, 17.8, -.4, y, .5, 5); table(m, 17.7, 1.8, y, .5, 5);
    // lamps under the ceiling; from above only their light is seen
    [[-5.2, .55, .85], [-5.2, .55, .48], [-5.6, -3.2, .7], [-.4, -3.4, .62], [.9, -2.9, .40]].forEach(function (q) { m.ring(q[0], h - .22, q[1], q[2], .06, 28, LAMP, 2.2, -1); });
    LABS.forEach(function (q) { [-.75, .75].forEach(function (d) { m.box(q + d - .38, h - .12, -.9, q + d + .38, h - .08, 2.6, [1, .80, .60], .85, -1); }); });
    return { m: m, g: g, lid: lid, h: h };
  }

  function firstFloor() {
    var m = new Mesh(), g = new Mesh(), lid = new Mesh(), h = HU, y = .12, k, s, x, z;
    m.K = 0; plan(.9, .06).forEach(function (p) { m.prism(p, 0, y, [.42, .36, .30], 0, { bottom: .9, side: .5 }); m.prism(p, y, y + .006, TILE, 0, { top: 1 }); });
    shell(m, lid, h, 1);
    panes(m, g, 0, h, [.62], [.02, .34], 60);
    blinds(m, XD, ZW, XD, ZG, .34, h - .04, 8, 13, .5); blinds(m, XD, ZG, XW, ZG, .34, h - .04, 20, 57, .55);
    m.K = 12; m.quad([XD, .03, ZG - .1], [XW, .03, ZG - .1], [XW, .33, ZG - .1], [XD, .33, ZG - .1], [0, 0, 1], [.62, .74, .60], .20); m.quad([XD + .1, .03, ZW], [XD + .1, .03, ZG], [XD + .1, .33, ZG], [XD + .1, .33, ZW], [-1, 0, 0], [.62, .74, .60], .20); m.K = 0;     // band between the storeys
    [6.7, 7.95, 11.0, 14.0].forEach(function (q) { var a = 1.0, b = .28; m.box(q - b, a, ZG - .02, q + b, a + .03, ZG + .05, STEEL); m.box(q - b, a + .42, ZG - .02, q + b, a + .45, ZG + .05, STEEL); });
    var dh = DOOR[2] - HG; m.box(DOOR[0], 0, ZW - .05, DOOR[0] + .05, dh, ZW + .06, STEEL); m.box(DOOR[1] - .05, 0, ZW - .05, DOOR[1], dh, ZW + .06, STEEL); m.box(DOOR[0], dh - .05, ZW - .05, DOOR[1], dh, ZW + .06, STEEL);
    g.quad([DOOR[0], 0, ZW], [DOOR[1], 0, ZW], [DOOR[1], dh, ZW], [DOOR[0], dh, ZW], [0, 0, 1], [.10, 51, .4]);
    rooms(m, y, [[-8.3, ZB + .14, -8.2, -1.6, 1.0], [-8.3, -.8, -8.2, .35, 1.0], [XL + .2, -3.3, -12.6, -3.22, 1.0], [-11.7, -3.3, -8.3, -3.22, 1.0], [XI - .06, ZB + .14, XI + .02, -3.4, 1.0], [XD - .02, ZB + .14, XD + .06, -3.4, 1.0], [4.7, -2.2, XR - .2, -2.12, .95]]
      .concat(LABWALLS.map(function (x) { return [x, -2.12, x + .08, ZG - .2, .95]; }), [7.2, 10.4, 13.4, 16.5].map(function (x) { return [x, ZB + .14, x + .08, -3.0, .95]; })));
    // library: lit shelves on the walls, round tables
    m.K = 0; for (k = 0; k < 3; k++) { z = -3.05 + k * .62; m.box(XL + .21, y, z, XL + .45, y + 1.45, z + .57, WOOD, 0, 1); for (s = 0; s < 4; s++) m.box(XL + .45, y + .12 + s * .34, z + .04, XL + .46, y + .36 + s * .34, z + .53, [1, .62, .30], .62, 1); }
    for (k = 0; k < 16; k++) { x = XL + .7 + k * .56; if (x > -13.2 && x < -11.8) continue; m.box(x, y, -3.21, x + .52, y + 1.0, -3.0, WOOD, 0, 1); for (s = 0; s < 3; s++) m.box(x + .04, y + .08 + s * .31, -3.0, x + .48, y + .30 + s * .31, -2.99, [1, .62, .30], .58, 1); }
    for (k = 0; k < 9; k++) { x = -15.7 + k * .72; z = frontZ(x, -.45); m.box(x, y, z - .02, x + .64, y + .62, z + .16, WOOD, 0, 1); }
    table(m, -16.2, -1.9, y, .46, 4); table(m, -13.6, -1.5, y, .56, 5); table(m, -11.0, -1.0, y, .56, 5); table(m, -9.2, .3, y, .42, 3); m.box(-10.2, y, -2.6, -9.0, y + .22, -2.2, [.42, .17, .06], 0, 1);
    // conference room: long table
    m.box(-17.4, y + .32, -5.0, -10.4, y + .39, -4.2, DARKWOOD, 0, 1); m.box(-17.0, y, -4.75, -10.8, y + .32, -4.45, DARKWOOD, 0, 1);
    for (k = 0; k < 13; k++) [-5.35, -3.85].forEach(function (q, n) { var cx = -17.1 + k * .53; m.box(cx - .15, y + .1, q - .13, cx + .15, y + .24, q + .13, SOFA, 0, 1); m.box(cx - .15, y + .24, q + (n ? .10 : -.14), cx + .15, y + .58, q + (n ? .14 : -.10), SOFA, 0, 1); });
    // meeting room, gallery with its railing and stairs, study corner
    desk(m, -5.4, -4.6, y, 2.6, true); desk(m, -5.4, -3.9, y, 2.6, true, 1); table(m, -6.6, -1.6, y, .38, 4); table(m, -4.2, -1.4, y, .38, 4);
    m.box(XK, y + .42, ZW + .82, XI - .1, y + .46, ZW + .87, STEEL, 0, .4); for (k = 0; k < 18; k++) m.box(XK + k * .27, y, ZW + .83, XK + .02 + k * .27, y + .44, ZW + .86, STEEL, 0, .4);
    m.box(-2.4, y, -1.75, 3.8, y + .02, -1.72, STEEL, 0, .4); m.box(-2.4, y + .42, -1.76, 3.8, y + .46, -1.71, STEEL, 0, .4); for (k = 0; k < 23; k++) m.box(-2.4 + k * .28, y, -1.75, -2.38 + k * .28, y + .44, -1.72, STEEL, 0, .4);
    m.box(.1, y + .004, -5.8, 1.0, y + .012, -4.2, [.05, .045, .04], 0, .3); for (k = 0; k < 6; k++) m.box(.1, y + .01, -5.75 + k * .26, 1.0, y + .03, -5.62 + k * .26, MARBLE, 0, .8);
    m.box(1.6, y, -5.7, 3.6, y + .24, -5.3, MINT, 0, 1); m.box(-2.2, y, -5.7, -.4, y + .24, -5.3, MINT, 0, 1); table(m, 2.7, -3.6, y, .42, 4); table(m, -1.2, -3.4, y, .42, 4);
    [5.6, 8.8, 11.9, 14.9].forEach(function (x) { desk(m, x, -4.9, y, 1.7); }); m.box(17.0, y, -5.6, 18.8, y + .24, -5.1, SOFA, 0, 1); table(m, 17.7, .4, y, .55, 6);
    LABS.forEach(function (q) { for (k = 0; k < 3; k++) desk(m, q, 2.45 - k * 1.35, y, 2.2, k > 0); [-.75, .75].forEach(function (d) { m.box(q + d - .38, h - .12, -.9, q + d + .38, h - .08, 2.6, [1, .80, .60], .85, -1); }); });
    m.box(-7.0, h - .12, -.6, -3.0, h - .08, -.53, LAMP, 2.0, -1); m.box(-7.2, h - .12, .4, -3.0, h - .08, .47, LAMP, 2.0, -1);
    return { m: m, g: g, lid: lid, h: h };
  }

  function roof() {                                        // the long wall with the red sign and the fins; the turned block of the logo wall and the canopy with its louvres and small lamps in front of it
    var m = new Mesh(), g = new Mesh(), h = 1.62, k, x, up = 4.15, FIN = 3.86, BEAM = .96;
    m.K = 0; plan(0, .06).forEach(function (p) { m.prism(p, 0, .14, [.30, .28, .26], 0, { bottom: .9, side: .2 }); });
    m.K = 10; m.prism([F(0, 0), F(TB, 0), [XK, ZW - .05], [XS, ZW - .05]], 0, h, LIME, .72, 0);                                                              // top of the logo wall
    m.K = 11; m.prism([F(TB, OG + .13), F(TG + .12, OG + .13), [XI + .14, ZW], [XK, ZW]], .02, .32, CREAM, .1, 0); m.box(XD - .13, .02, ZW - .1, XW, .32, ZG + .13, CREAM, .1, 0);      // ledges over the glass
    m.K = 10; m.box(XW - .01, 0, ZB, XR, 1.15, ZG + .04, LIME, .30, 0); m.prism([[XD + 1.3, ZG - 2.1], [XW, ZG + .02], [XW, ZG - .3], [XD + 1.3, ZG - 2.4]], .3, 1.15, LIME, .1, 0);     // the wing: plain end, and the wall that runs back from it over the glass
    m.K = 11; m.box(XK - .2, .1, ZW - .2, XU, .98, ZW, RIB, 1.1, 0); ribs(m, XK + .02, XD + .3, ZW, .32, .98);
    m.K = 10; m.slant(TP, -.85, TQ, 0, 0, BEAM + .02, LIME, .1, 0);                         // pillar, beams
    m.slant(TB - .01, -.85, TQ, 0, BEAM, h, LIME, .1, 0); m.prism([F(TP - .1, -.8), F(TQ, -.8), [XD + .95, ZW], [XD + .25, ZW]], BEAM + .05, h, LIME, .1, 0); m.box(XK, .98, ZW - .3, XD + .9, 1.26, ZW + .12, LIME, .1, 0);
    m.K = 11; var n = 24; for (k = 0; k < n; k++) {
      x = lerp(XK + .2, XD - .1, k / (n - 1)); var z1 = frontZ(x, -.8); m.box(x - .07, 1.0, ZW + .1, x + .07, 1.42, z1, CREAM, .1, 0);
      [k % 2 ? .24 : .42, k % 2 ? .62 : .82].forEach(function (f) { var z = lerp(ZW, z1, f); m.K = 0; m.box(x - .045, .955, z - .045, x + .045, 1.002, z + .045, [1, .80, .55], 3.6, 0); m.K = 11; });
    }
    // fins, with the sky between them; a thicker one after every 3 m or so
    var p0 = -9.23, near = function (x) { return Math.abs((x - p0) / 3 - Math.round((x - p0) / 3)) * 3; };
    m.K = 11; for (k = 0; k < 92; k++) { x = lerp(XF + .14, XU - .24, k / 91); if (near(x) > .15) m.box(x - .042, 1.26, ZW - .26, x + .042, FIN, ZW - .02, RIB, 2.34, 0); }
    for (x = p0; x < XU; x += 3) m.box(x - .13, 1.26, ZW - .28, x + .13, FIN, ZW, RIB, 2.34, 0);
    m.K = 10; m.box(XF - .01, FIN - .01, ZW - .32, XU, up, ZW, LIME, 2.24, 0); m.box(XU - .16, .3, ZW - .32, XU, FIN, ZW, LIME, 2.24, 0);
    m.box(XL, 0, ZB, XS, up, ZW, LIME, .86, 0); m.box(XS, 0, ZB, XF, up, ZW, LIME, 2.42, 0);         // the wall with the red sign; at its left end it comes down to the ground
    m.K = 0; var top = function (P, y, c) { P = P.map(function (p) { return [p[0], y, p[1]]; }); m.quad(P[0], P[1], P[2], P[3], [0, 1, 0], c); };
    top([F(.15, -.1), F(TB - .1, -.1), [XK - .1, ZW], [XS + .1, ZW]], h + .004, [.16, .14, .12]);
    top([[XL + .15, ZW - .15], [XF - .15, ZW - .15], [XF - .15, ZB + .15], [XL + .15, ZB + .15]], up + .004, [.15, .14, .13]);
    top([[XW + .12, ZG - .1], [XR - .12, ZG - .1], [XR - .12, ZB + .12], [XW + .12, ZB + .12]], 1.154, [.16, .14, .12]);
    for (k = 0; k < 8; k++) { x = -10.6 + k * 2.6; m.box(x, .14, -5.2, x + .9, .62, -4.4, [.30, .30, .31]); m.cyl(x + .45, -4.8, .62, .66, .28, .28, 14, DARK); }
    return { m: m, g: g, h: 100 };
  }

  // In front of the building: terrace, steps, pots, the blue letters
  function terrace() {
    var m = new Mesh(), k, x, y, t;
    m.K = 13; m.prism([F(TB, OT), F(TR, OT), F(TR, -3.6), [F(TR, -3.6)[0], ZW], [XK, ZW]], 0, POD, MARBLE, 0, 0);
    for (k = 0; k < 4; k++) { y = POD * (1 - (k + 1) / 5); m.K = 13; m.slant(TB - .02 * k, -3.6, TR + .27 * (k + 1), OT + .30 * (k + 1), 0, y, STEP, 0, 0); }
    m.K = 0; for (k = 0; k < 5; k++) { y = POD * (1 - k / 5); t = TR + .27 * k; m.slant(TB, OT + .30 * k - .012, t + .01, OT + .30 * k + .006, y - .016, y + .002, [.42, .35, .29], 0, 0); m.slant(t - .012, -3.4, t + .006, OT + .30 * k, y - .016, y + .002, [.42, .35, .29], 0, 0); }
    for (k = -3; k < 5; k++) { x = .83 * (k + .1); if (x > XI + .15 && x < XD - .1 && (x < DOOR[0] - .1 || x > DOOR[1] + .1)) m.box(x - .05, POD, ZW + .16, x + .05, POD + .03, ZW + .24, [1, .74, .44], 3.4); }
    m.K = 13; m.slant(TB - .9, .02, TB, OT + 1.3, 0, POD + .16, LIME, 0, 0);
    pot(m, -1.75, ZW + 1.35, POD, 1.25, 3); pot(m, 3.2, ZW + 1.0, POD, 1.25, 8);
    var end = letters(m, '#SAYLANI IT', .35, POD + .06, ZW + 3.5, .46, .15, BLUE); m.box(.25, POD, ZW + 3.42, end + .1, POD + .06, ZW + 3.76, GREEN, .05, 0);
    return { m: m, h: POD };
  }

  // Around it: plaza walls, palms, lawn, lamp posts, cars on the road
  function* site() {
    var m = new Mesh(), k, a, b;
    m.K = 7; m.slant(-1.9, .04, TB - 1.1, 1.45, 0, .10, PAVE, 0, 0); m.K = 0; m.slant(-1.8, .10, TB - 1.2, 1.36, .10, .16, SOIL, 0, 0);
    for (k = 0; k < 9; k++) { a = F(-1.6 + k, .7); hedge(m, a[0] - .1, a[1] - .42, a[0] + .9, a[1] + .60, .14, 11, 3 + k); } yield;
    m.box(9.2, 0, ZG + .1, XR + .4, .09, ZG + 3.4, LAWN); hedge(m, 9.6, ZG + .25, XR, ZG + .75, .08, 70, 6); yield;
    palm(m, 13.6, ZG + 1.9, 1.7, .95, 11); palm(m, 17.4, ZG + 1.5, 2.3, 1.05, 13); palm(m, 11.2, ZG + 2.7, 1.2, .8, 23); yield;
    fence(m, -21.6, -8, -21.6, 15); fence(m, 20.0, 15.0, 20.0, ZG + 3.6); yield;
    palm(m, -20.6, 6.4, 2.3, 1.0, 17); palm(m, -20.7, 1.4, 2.6, 1.05, 19); hedge(m, -21.3, 1, -20.4, 13.5, .06, 90, 4); yield;
    tree(m, -23.8, -4.0, 4.0, 1.4, 5); yield; tree(m, -25.0, 3.4, 3.8, 1.3, 8); yield;
    [[-22.6, 10.5, 1], [20.8, 11.5, -1], [-22.6, -6, 1]].forEach(function (q) { m.K = 0; m.cyl(q[0], q[1], 0, 6.2, .055, .035, 7, [.10, .11, .12], 0, 0); m.box(q[0] - (q[2] > 0 ? 0 : .7), 6.16, q[1] - .03, q[0] + (q[2] > 0 ? .7 : 0), 6.21, q[1] + .03, [.10, .11, .12]); m.box(q[0] + q[2] * .35 - .2, 6.12, q[1] - .06, q[0] + q[2] * .35 + .2, 6.16, q[1] + .06, [1, .90, .76], 4.0); });
    car(m, -24.0, 8.6, .12, [.42, .45, .49]); car(m, -25.6, 4.6, 3.2, [.012, .013, .017]); yield; car(m, 14.8, 9.6, 2.05, [.45, .47, .50]); car(m, -17.2, 9.4, 2.55, [.55, .56, .57]); yield; car(m, 17.9, 9.0, 2.05, [.012, .013, .017]);
    [[-.95, 1.9, POD], [.55, 1.0, POD], [-5.4, 2.5, POD], [4.6, 5.4, POD], [-2.9, 7.1, 0], [-3.4, 7.3, 0], [6.9, 9.4, 0], [7.4, 9.2, 0], [-9.6, 7.2, 0], [-12.9, 6.0, 0], [10.8, 8.4, 0]].forEach(function (q, n) { person(m, q[0], q[1], q[2], .86 + .02 * (n % 3)); }); yield;
    // towers of the city, then the dark line of trees and roofs far away
    [[30, -46, 5, 13], [37, -44, 4, 15.5], [43, -43, 5, 11], [-30, -52, 6, 8], [-40, -46, 5, 9.5], [52, -30, 5, 12]].forEach(function (t, n) {
      m.K = 0; m.box(t[0] - t[2] / 2, 0, t[1] - 3, t[0] + t[2] / 2, t[3], t[1], [.055, .058, .074]);
      m.K = 2; m.quad([t[0] - t[2] / 2 + .3, 1.2, t[1] + .02], [t[0] + t[2] / 2 - .3, 1.2, t[1] + .02], [t[0] + t[2] / 2 - .3, t[3] - .6, t[1] + .02], [t[0] - t[2] / 2 + .3, t[3] - .6, t[1] + .02], [0, 0, 1], [.20, .15, .11], .16 + .05 * (n % 3));
    });
    m.K = 0;
    var R = rnd(77), n = 150, h0 = 2.6;
    for (k = 0; k < n; k++) {
      var a = k / n * 6.2832, b = (k + 1) / n * 6.2832, r = 74, h1 = 3.2 + 2.6 * R() * R() + (R() > .9 ? 1.8 : 0);
      m.quad([Math.sin(b) * r, 0, Math.cos(b) * r], [Math.sin(a) * r, 0, Math.cos(a) * r], [Math.sin(a) * r, k % 3 ? h1 : h0, Math.cos(a) * r], [Math.sin(b) * r, h1, Math.cos(b) * r], [-Math.sin(a), 0, -Math.cos(a)], [.02, .022, .03]);
      h0 = h1;
    }
    return m;
  }

  function palms() { var m = new Mesh(), a; [[-.9, .8, 2.3, 1.0, 2], [2.0, .85, 1.7, .9, 5], [5.2, .8, 2.0, .95, 7], [6.7, 1.0, 1.3, .8, 9]].forEach(function (q) { a = F(q[0], q[1]); palm(m, a[0], a[1], q[2], q[3], q[4]); }); return m; }

  // The mosque next door: white walls, tall arched windows with a lattice, two open frames as minarets
  function mosque() {
    var m = new Mesh(), W = [.62, .60, .57], x0 = 14.4, x1 = 21.5, z1 = 0, h = 4.2, k;
    var arch = function (fx, fz, dir, w, y0, y1, glow) {     // dir 'z': looks to the front, 'x': looks to the left
      var P = function (u, y) { return dir === 'z' ? [fx + u, y, fz + .012] : [fx - .012, y, fz + u]; }, nn = dir === 'z' ? [0, 0, 1] : [-1, 0, 0], r = w / 2, i;
      var q = function (a, b, c, d) { m.quad(P(a[0], a[1]), P(b[0], b[1]), P(c[0], c[1]), P(d[0], d[1]), nn, [1, .74, .44], glow * .72); };
      m.K = 14; q([-r, y0], [r, y0], [r, y1 - r], [-r, y1 - r]);
      for (i = 0; i < 10; i++) { var a = i / 10 * Math.PI, b = (i + 1) / 10 * Math.PI, o = [0, y1 - r]; q(o, [Math.cos(a) * r, y1 - r + Math.sin(a) * r], [Math.cos(b) * r, y1 - r + Math.sin(b) * r], o); }
      m.K = 0;
    };
    m.K = 10; m.box(x0, 0, -7, x1, h, z1, W, .72, 0); m.box(x0 + 2.7, 0, z1, x0 + 5.2, h + .55, z1 + .5, W, .72, 0);
    m.K = 11; m.box(x0 - .06, h, -7.05, x1 + .06, h + .16, z1 + .06, W, .1, 0);
    [.55, 1.15, 1.75].forEach(function (u) { arch(x0 + u, z1, 'z', .42, .5, 3.55, .85); }); arch(x0 + 3.95, z1 + .5, 'z', .95, .2, 3.9, .8); arch(x0 + 5.9, z1, 'z', .42, .5, 3.55, .85); arch(x0 + 6.5, z1, 'z', .42, .5, 3.55, .85);
    for (k = 0; k < 6; k++) arch(x0, -.8 - k * 1.0, 'x', .46, .5, 3.55, .85);
    [[x0 + 2.55, 8.8], [x0 + 5.35, 7.2]].forEach(function (q) {
      m.K = 10; m.box(q[0] - .50, 0, .1, q[0] - .24, q[1], 1.0, W, .75, 0); m.box(q[0] + .24, 0, .1, q[0] + .50, q[1], 1.0, W, .75, 0); m.box(q[0] - .24, q[1] - .8, .1, q[0] + .24, q[1], 1.0, W, .3, 0); m.box(q[0] - .24, h, .2, q[0] + .24, h + .5, .9, W, .3, 0);
    });
    m.K = 11; m.cyl(x0 + 4.0, -3.4, h, h + .5, 1.25, 1.25, 26, W, .1, 0);
    var D = []; for (k = 0; k <= 7; k++) { var a = k / 7 * Math.PI / 2; D.push([x0 + 4.0, h + .5 + Math.sin(a) * 1.35, -3.4, Math.max(.001, Math.cos(a) * 1.22)]); } m.limb(D, 24, W, 0);
    m.K = 0; m.cyl(x0 + 4.0, -3.4, h + 1.8, h + 2.4, .03, .01, 6, LAMP, .6);
    return m;
  }

  /* ---------- lettering: the red sign on the upper wall and the blue letters on the terrace ---------- */
  var GLYPH = {                                            // capitals on a grid 100 high
    S: 'M68 6L61 25C54 21 46 19 39 19C31 19 27 22 27 27C27 33 32 35 43 40C62 48 71 56 71 71C71 90 56 101.5 34 101.5C20 101.5 9 99 1 94V72C11 78 22 82 32 82C41 82 46 79 46 73C46 67 41 64 30 59C11 51 3 43 3 29C3 10 17 -1.5 39 -1.5C50 -1.5 60 1 68 6Z',
    A: 'M32 0H61L93 100H67L61 79H31L25 100H0ZM46 24L37 59H55Z',
    Y: 'M0 0H27L45 37L63 0H89L57 62V100H33V62Z',
    L: 'M0 0H24V80H60V100H0Z',
    N: 'M0 0H29L60 62V0H83V100H54L23 38V100H0Z',
    I: 'M0 0H24V100H0Z',
    E: 'M0 0H64V20H24V39H60V59H24V80H65V100H0Z',
    D: 'M0 0H38C70 0 88 18 88 49C88 82 69 100 36 100H0ZM24 20V80H36C53 80 62 70 62 50C62 30 53 20 37 20Z',
    M: 'M0 0H33L55 62L77 0H110V100H87V36L64 100H46L23 36V100H0Z',
    T: 'M0 0H82V20H53V100H29V20H0Z',
    P: 'M0 0H40C63 0 75 11 75 32C75 53 62 65 39 65H24V100H0ZM24 20V46H37C46 46 51 41 51 32.5C51 24 46 20 38 20Z',
    R: 'M0 0H40C63 0 74 10 74 30C74 44 67 53 55 57L83 100H55L33 62H24V100H0ZM24 19V43H37C45 43 50 39 50 30.5C50 23 45 19 37 19Z',
    K: 'M0 0H24V42L53 0H81L48 46L84 100H55L30 60L24 68V100H0Z',
    V: 'M0 0H26L46 68L66 0H91L58 100H33Z',
    O: 'M48 -1.5C78 -1.5 96 18 96 50C96 82 78 101.5 48 101.5C18 101.5 0 82 0 50C0 18 18 -1.5 48 -1.5ZM48 19C32 19 25 31 25 50C25 69 32 81 48 81C64 81 71 69 71 50C71 31 64 19 48 19Z',
    C: 'M76 3L69 23C62 20 56 19 51 19C34 19 26 30 26 50C26 70 34 81 51 81C58 81 66 79 75 75V95C67 99 58 101.5 47 101.5C17 101.5 0 82 0 50C0 18 19 -1.5 49 -1.5C58 -1.5 67 0 76 3Z',
    '#': 'M26 0H44L42 24H62L64 0H82L80 24H98V40H79L77.5 60H95V76H76L74 100H56L58 76H38L36 100H18L20 76H2V60H21L22.5 40H5V24H24ZM40.5 40L39 60H59L60.5 40Z'
  };
  function outline(d) {                                    // loops of points: outer edge clockwise, holes the other way
    var loops = [], cur, p = [0, 0];
    d.replace(/([MLHVCZ])([^MLHVCZ]*)/g, function (_, c, a) {
      var v = (a.match(/-?[\d.]+/g) || []).map(Number), i, s, q;
      if (c === 'M') { p = v; cur = [p]; } else if (c === 'H') cur.push(p = [v[0], p[1]]); else if (c === 'V') cur.push(p = [p[0], v[0]]);
      else if (c === 'L') for (i = 0; i < v.length; i += 2) cur.push(p = [v[i], v[i + 1]]);
      else if (c === 'C') for (i = 0; i < v.length; i += 6) {
        q = p; for (s = 1; s <= 8; s++) { var k = s / 8, u = 1 - k; cur.push([0, 1].map(function (h) { return u * u * u * q[h] + 3 * u * u * k * v[i + h] + 3 * u * k * k * v[i + 2 + h] + k * k * k * v[i + 4 + h]; })); }
        p = [v[i + 4], v[i + 5]];
      } else loops.push(cur);
    });
    return loops;
  }
  // Letters of a line one after the other, 100 high: [{ x, loops }], and the width of the line
  function setLine(text, gap) {
    var x = 0, last = '', out = [];
    text.split('').forEach(function (c) {
      if (c === ' ') { x += 42; last = ''; return; }
      var l = outline(GLYPH[c]), w = Math.max.apply(0, l[0].map(function (p) { return p[0]; }));
      if (/AY|YA|LA|AV|VA|AT|LV|LY|KA|OA/.test(last + c)) x -= /LA|KA|OA/.test(last + c) ? 5 : 16;
      out.push({ x: x, loops: l }); x += w + (gap || 11); last = c;
    });
    return { list: out, w: x - (gap || 11) };
  }
  // Solid letters: every outline is cut into flat strips, which are easy to fill
  function letters(m, text, x0, y0, z, h, deep, col) {
    var s = h / 100; m.K = 0;
    var line = setLine(text, 12);
    line.list.forEach(function (G) {
      var X = function (x) { return x0 + (G.x + x) * s; }, Y = function (y) { return y0 + (100 - y) * s; }, E = [], ys = [];
      G.loops.forEach(function (l) { l.forEach(function (p, i) {
        var q = l[(i + 1) % l.length], dx = q[0] - p[0], dy = p[1] - q[1], g = Math.hypot(dx, dy); if (g < .001) return;
        m.quad([X(p[0]), Y(p[1]), z + deep], [X(q[0]), Y(q[1]), z + deep], [X(q[0]), Y(q[1]), z], [X(p[0]), Y(p[1]), z], [-dy / g, dx / g, 0], [col[0] * .55, col[1] * .55, col[2] * .55], .03, 0);
        E.push(p[1] < q[1] ? [p, q] : [q, p]); ys.push(p[1]);
      }); });
      ys.sort(function (a, b) { return a - b; });
      for (var i = 0; i + 1 < ys.length; i++) {
        var a = ys[i], b = ys[i + 1], mid = (a + b) / 2; if (b - a < .02) continue;
        var at = function (e, y) { return e[0][0] + (e[1][0] - e[0][0]) * (y - e[0][1]) / (e[1][1] - e[0][1]); };
        var cut = E.filter(function (e) { return e[0][1] < mid && e[1][1] > mid; }).sort(function (e, f) { return at(e, mid) - at(f, mid); });
        for (var k = 0; k + 1 < cut.length; k += 2) {
          var A = cut[k], B = cut[k + 1];
          m.quad([X(at(A, b)), Y(b), z + deep], [X(at(B, b)), Y(b), z + deep], [X(at(B, a)), Y(a), z + deep], [X(at(A, a)), Y(a), z + deep], [0, 0, 1], col, .32, 0);
          m.quad([X(at(B, b)), Y(b), z], [X(at(A, b)), Y(b), z], [X(at(A, a)), Y(a), z], [X(at(B, a)), Y(a), z], [0, 0, -1], col, .03, 0);
        }
      }
    });
    return x0 + line.w * s;                                 // where the line ends
  }
  var SIGN = (function () {
    var RED = '#fb2a35', H = 50, shapes = [], X = 76, WIDE = 134;                           // { colour, loops: [[x, y], ...] }
    // the mark: four bars 9.4 high with gaps of 4.1; the upper three join to an S, the "i" stands beside them
    ['M0 0H53.6V9.4H11.7V13.5H53.6V36.4H0V27H41.9V22.9H0Z', 'M0 40.5H53.6V49.9H0Z', 'M57 0H68.8V9.4H57Z', 'M57 13.5H68.8V49.9H57Z'].forEach(function (d) { shapes.push({ colour: RED, loops: outline(d) }); });
    [['SAYLANI', 0, 14.4, 0, '#ffffff'], ['SARDAR YASEEN MALIK', 19.6, 13, WIDE, RED], ['IT AND VOCATIONAL PARK', 37, 13, WIDE, RED]].forEach(function (l) {
      var s = setLine(l[0]), ky = l[2] / 100, kx = l[3] ? l[3] / s.w : ky;
      s.list.forEach(function (g) { shapes.push({ colour: l[4], loops: g.loops.map(function (o) { return o.map(function (p) { return [X + (g.x + p[0]) * kx, l[1] + p[1] * ky]; }); }) }); });
    });
    return { w: X + WIDE, h: H, shapes: shapes };
  })();

  /* ---------- shaders ---------- */
  var HEAD = '#version 300 es\nprecision highp float;\n';
  var NOISE = 'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}' +
    'float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}';
  // The evening sky. It is painted once: across = compass direction, up = root of the height, so the horizon gets the most room.
  var SUND = [-.4496, .7194, .5295];                       // where the sun stands by day: high, in front of the building on the left
  var DAY = 'uniform float day;const vec3 SUND=vec3(' + SUND + ');';
  var F_SKY = HEAD + 'in vec2 U;out vec4 o;const vec3 SUN=vec3(.0099,.0349,-.9993);' + DAY + NOISE +
    'float fbm(vec2 p,int n){float a=.5,s=0.;for(int i=0;i<n;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.53;}return s;}' +
    'vec3 grad(vec3 d,float w){float y=max(d.y,0.);' +
    'vec3 zen=vec3(.022,.060,.112),mid=mix(vec3(.056,.100,.165),vec3(.125,.210,.275),w),hor=mix(vec3(.185,.155,.175),vec3(1.05,.53,.25),w*w);' +
    'vec3 c=mix(hor,mid,smoothstep(0.,.24,y));c=mix(c,zen,smoothstep(.14,.80,y));' +
    'float s=max(dot(d,SUN),0.);return c+vec3(1.,.50,.20)*(pow(s,26.)*.42+pow(s,260.)*1.3+pow(s,2600.)*2.2);}' +
    'float dens(vec2 q,int n){return fbm(q,n)+.24*(vn(q*.42+7.)-.5);}' +
    'void main(){float a=(U.x-.5)*6.28318,y=U.y*U.y;vec3 d=vec3(sin(a)*sqrt(max(1.-y*y,0.)),y,-cos(a)*sqrt(max(1.-y*y,0.)));' +
    'float w=dot(normalize(d.xz+vec2(1e-4)),normalize(SUN.xz))*.5+.5;vec3 c=grad(d,w);' +
    'vec2 q=d.xz/(y+.16)*vec2(3.3,3.9)+vec2(2.3,4.7);float n,cov;' +
    // by day: deep blue above, pale at the horizon, long thin clouds and a few soft ones
    'if(day>.5){c=mix(vec3(.50,.66,.86),vec3(.165,.345,.72),smoothstep(0.,.32,y));c=mix(c,vec3(.060,.165,.47),smoothstep(.20,.95,y));' +
    'float s=max(dot(d,SUND),0.);c+=vec3(1.,.93,.80)*(pow(s,7.)*.09+pow(s,90.)*.30+pow(s,1800.)*5.);' +
    'vec2 g=d.xz/(y+.20);float w1=fbm(g*vec2(1.5,3.6)+vec2(11.,3.),7),w2=fbm(g*vec2(.55,.8)+vec2(4.,9.),4),veil=smoothstep(.42,.86,w1)*smoothstep(.30,.62,w2)*smoothstep(.02,.20,y);' +
    'n=dens(q*.95+vec2(5.3,1.7),8);cov=smoothstep(.56,.78,n)*smoothstep(.02,.16,y);float th=0.;for(int i=1;i<=5;i++)th+=max(dens(q*.95+vec2(5.3,1.7)+vec2(-.05,.06)*float(i),5)-.55,0.);' +
    'c=mix(c,vec3(.94,.96,1.),veil*.62);c=mix(c,mix(vec3(.52,.59,.72),vec3(1.06,1.04,1.02),exp(-th*3.4)),cov*.88);}else{' +
    'n=dens(q*1.25,8);cov=smoothstep(.455,.69,n)*smoothstep(.012,.13,y);' +
    // the low sun lights the clouds from the side: look how much cloud lies between this spot and the sun
    'float th=0.;for(int i=1;i<=6;i++)th+=max(dens(q*1.25+vec2(-.02,-.075*float(i)),5)-.49,0.);float lit=exp(-th*4.6),core=smoothstep(.50,.80,n);' +
    'vec3 dk=mix(vec3(.036,.047,.076),vec3(.082,.090,.120),w),br=mix(vec3(.30,.205,.205),vec3(1.02,.56,.31),w);' +
    'float top=smoothstep(.2,.8,y);vec3 cl=mix(dk,br,lit*lit*mix(1.,.40,top))*mix(1.12,.74,core);' +
    'float thin=cov*(1.-cov)*4.;cl+=br*thin*.20*(.35+w)*(1.-top*.5);' +
    'c=mix(c,cl,cov*.90);' +
    'float ci=smoothstep(.50,.86,fbm(d.xz/(y+.22)*vec2(1.1,5.2)+11.,5))*smoothstep(.05,.30,y)*(1.-cov);c+=mix(vec3(.05,.05,.06),vec3(.20,.13,.10),w)*ci*.55;}' +   // thin high veil
    'o=vec4(c,cov);}';
  // Reading the painted sky: l = blur (0 sharp, 6 very soft)
  var SKY = 'uniform sampler2D sky;const vec3 SUN=vec3(.0099,.0349,-.9993);' + DAY + NOISE +
    'vec3 env(vec3 d,float l){vec3 c=textureLod(sky,vec2(atan(d.x,-d.z)*.1591549+.5,sqrt(clamp(d.y,.00002,1.))),l).rgb;return SKYDEC;}';
  // By day: how much sun reaches a point (1 all, 0 shadow), read from a picture of the scene as the sun sees it
  var SHADE = 'uniform highp sampler2DShadow shd;uniform mat4 SM;float shade(vec3 P,vec3 n){vec3 q=(SM*vec4(P+n*.05,1.)).xyz*.5+.5;if(any(greaterThan(abs(q-.5),vec3(.498))))return 1.;' +
    'vec2 t=1.1/vec2(textureSize(shd,0));float s=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)s+=textureLod(shd,vec3(q.xy+vec2(i,j)*t,q.z),0.);return s/9.;}';
  // Numbers of the building for the shaders, and the lines that are turned with the logo wall and the canopy: x along them, y out to the front
  function n2(v) { return '(' + v.toFixed(3) + ')'; }
  var TURN = 'vec2 turned(vec2 q){q-=vec2(' + n2(XS) + ',' + n2(ZS) + ');return vec2(q.x*' + n2(CT) + '+q.y*' + n2(ST) + ',q.y*' + n2(CT) + '-q.x*' + n2(ST) + ');}';
  var OUTLINE = 'float edge(float y,float H){return smoothstep(.042,.012,min(abs(y),abs(H-y)));}';
  var V_SOLID = HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec3 c;layout(location=3) in vec3 m;' +
    'uniform mat4 VP;uniform vec3 T;uniform float mir;out vec3 P,L,N,C,M;invariant gl_Position;' +
    'void main(){L=p;P=p+T;N=n;C=c;M=m;gl_Position=VP*vec4(P.x,P.y*mir,P.z,1.0);}';
  var V_DEPTH = HEAD + 'layout(location=0) in vec3 p;uniform mat4 VP;uniform vec3 T;uniform float mir;invariant gl_Position;void main(){vec3 P=p+T;gl_Position=VP*vec4(P.x,P.y*mir,P.z,1.0);}', F_DEPTH = HEAD + 'void main(){}';
  // M: x glow, y light from inside the room, z kind: 0..1 metal, 2 lit window, 6 painted line, 7 paving, 8 car paint, 9 car window,
  // 10 limestone in courses, 11 smooth limestone (ribs, louvres), 12 roller blind with light behind it, 13 polished marble, 14 lattice window.
  // For 10 and 11, x says how the lamps on the ground light the wall: after the point how strong, before it where they stand
  // (0 at the foot of the building, 1 on the terrace in front of the deep wall, 2 on the roof).
  var F_SOLID = HEAD + 'in vec3 P,L,N,C,M;uniform float lit,hot,H,mir;uniform vec3 acc,eye;out vec4 o;' + SKY + SHADE + OUTLINE + TURN +
    'void main(){if(P.y<-.004)discard;vec3 n=normalize(N),v=normalize(eye-P);float k=M.z,metal=k<1.5?k:0.,ins=clamp(M.y,0.,1.),stone=step(9.5,k)*step(k,11.5),gl=M.x*(1.-stone),al=abs(n.x)>abs(n.z)?P.z:P.x;vec3 col,C0=C;' +
    'float far=length(eye-P),fine=smoothstep(46.,16.,far);vec3 r0=reflect(-v,n);float rl=log2(max(length(dFdx(r0)),length(dFdy(r0)))*900.+.0001);' +
    'if(k>1.5&&k<2.5){' +                                                             // lit rooms behind small windows
    'vec2 q=vec2(abs(n.x)>.5?L.z:L.x,L.y);vec3 vd=-v;float side=abs(n.x)>.5?1.:0.,dn=max(abs(side>.5?vd.x:vd.z),.15);float ql=side>.5?vd.z:vd.x;' +
    'float fy=fract(L.y*.62+.06),bay=q.x+ql/dn*1.1,fz=fy+vd.y/dn*.35;' +                    // a little depth: the back of the room moves behind the window
    'float room=floor(bay*.62+.5),tone=h21(vec2(room,floor(L.y*.6)*3.+2.)),px=fwidth(bay)*2.5+.015,py=fwidth(fz)*1.8+.010;' +
    'float u=fract(bay*.62+.5),base=mix(.30,.92,tone)*mix(.45,1.05,smoothstep(.05,.85,fz));' +
    'base*=.72+.55*exp(-pow((u-.5)*3.4,2.))*smoothstep(.95,.35,abs(fz-.62)*1.6);' +                   // light washing down the back wall
    'float wall=smoothstep(px*.62+.012,.012,min(u,1.-u));base*=1.-.55*wall;' +                         // walls between the rooms
    'float cab=h21(vec2(floor(bay*1.55),7.)),cu=fract(bay*1.55),ch=.20+.20*cab,inside=smoothstep(0.,px*1.5,min(cu,1.-cu)-.06)*step(.30,cab);base*=1.-.62*inside*smoothstep(ch+py,ch-py,fz);' +   // furniture
    'float pic=step(.45,h21(vec2(floor(bay*1.24+.5),5.)))*smoothstep(0.,px,.17-abs(fract(bay*1.24+.5)-.5))*smoothstep(0.,py,.10-abs(fz-.56));base*=1.-.45*pic;' +                               // pictures on the wall
    'float lampRow=smoothstep(py*1.5,0.,abs(fz-.86)-.010)*smoothstep(0.,px,.27-abs(u-.5));base+=1.15*lampRow;base+=.16*smoothstep(.30,.0,abs(fz-.86))*smoothstep(.45,.1,abs(u-.5));' +
    'vec3 r=reflect(-v,n);float f=.06+.94*pow(1.-max(dot(n,v),0.),4.);' +
    'col=C*M.x*base*mix(vec3(1.,.80,.58),vec3(1.,.90,.78),h21(vec2(room,8.)))*mix(.35,1.,min(lit*1.6,1.))*(1.-.80*day)+env(vec3(r.x,abs(r.y),r.z),1.5)*(f*.5+.20*day);}' +
    'else{' +
    'if(stone>.5){float row=floor(L.y/.27+.02),fy=fract(L.y/.27),wy=fwidth(L.y/.27);C0*=.93+.10*vn(vec2(al*1.1,L.y*6.))+fine*.16*(vn(vec2(al*7.,L.y*60.))-.5);' +
    'if(k<10.5&&abs(n.y)<.5){float b=al/1.62+h21(vec2(row,3.)),wx=fwidth(b);C0*=.965+.06*h21(vec2(floor(b),row));' +
    'float j=smoothstep(.050+wy,.010,.5-abs(fy-.5))*smoothstep(.55,.12,wy)*.42,jv=smoothstep(.010+wx,.003,.5-abs(fract(b)-.5))*smoothstep(.10,.02,wx)*.16;C0*=1.-max(j,jv)*(1.-.40*day);}}' +
    'else if(k>12.5&&k<13.5){vec2 s=abs(n.y)>.5?P.xz*vec2(1.05,1.7):vec2(al*1.05,P.y*3.);s.x+=.5*mod(floor(s.y),2.);vec2 e=abs(fract(s)-.5);float w=fwidth(s.x)+fwidth(s.y),id=h21(floor(s));' +
    'float ve=vn(P.xz*vec2(1.4,3.1)+id*17.+2.2*vn(P.xz*2.3+id*9.));C0*=(.80+.34*id)*(.86+.26*vn(P.xz*5.+id*5.))*(1.+.55*smoothstep(.035,.0,abs(ve-.5))*fine)*mix(1.,.62,smoothstep(.485-w*.5,.494,max(e.x,e.y))*smoothstep(.6,.1,w)*step(.5,n.y));}' +
    // materials: panels are never quite flat, metal is brushed, stone and render have grain, paving has joints
    'else if(k>.2&&k<1.5){vec2 cell=floor(vec2(P.x+P.z,P.y)*.57);n=normalize(n+(vec3(h21(cell),h21(cell+3.),h21(cell+7.))-.5)*.022+(vec3(vn(vec2(P.x+P.z,P.y)*1.3),vn(vec2(P.z-P.x,P.y)*1.1+5.),0.)-.5)*vec3(.011,.011,0.));' +
    'vec2 s=abs(n.y)>.6?P.xz:vec2(P.x+P.z,P.y);C0*=1.+fine*.16*(vn(s*vec2(5.,95.))-.5)+.10*(vn(s*1.7)-.5);}' +
    'else if(k<.2&&ins<.4){vec2 s=abs(n.y)>.6?P.xz:vec2(P.x+P.z,P.y);C0*=.90+.20*vn(s*6.)+fine*.22*(vn(s*42.)-.5);}' +
    'else if(k<.2&&M.y>.7){if(n.y>.9){vec2 g=P.xz*1.35,e=abs(fract(g)-.5);float w=fwidth(g.x)+fwidth(g.y);C0*=(.90+.16*h21(floor(g)))*mix(1.,.72,smoothstep(.485-w*.6,.495,max(e.x,e.y))*smoothstep(.5,.1,w));}' +
    'else{vec2 s=vec2(P.x+P.z,P.y);float wood=step(C.b*1.7,C.r);C0*=mix(.93+.14*vn(s*2.4),.80+.36*vn(vec2(s.x*26.,s.y*1.6)),wood*.8);' +
    'float sc=abs(fract(P.x*.72)-.5);C0*=.86+.42*step(.6,abs(n.z))*exp(-sc*sc*22.)*smoothstep(.1,.95,L.y/H);}}' +
    'else if(k>5.5&&k<6.5){float wear=vn(P.xz*3.1)*.55+vn(P.xz*17.)*.45;C0=mix(C0*.74,vec3(.02,.021,.024),smoothstep(.50,.74,wear)*.75);}' +
    'else if(k>6.5&&k<7.5){vec2 g=P.xz*vec2(1.25,1.9);g.x+=.5*mod(floor(g.y),2.);vec2 e=abs(fract(g)-.5);float w=fwidth(g.x)+fwidth(g.y);C0*=(.74+.46*h21(floor(g)))*mix(1.,.55,smoothstep(.482-w*.5,.492,max(e.x,e.y)))*(.86+.28*vn(P.xz*8.));}' +
    'float back=dot(n.xz,normalize(SUN.xz));' +
    'vec3 side=mix(vec3(.060,.080,.120),vec3(.34,.20,.12),smoothstep(-.25,1.,back)),up=vec3(.070,.098,.160),dn=vec3(.022,.020,.022);' +
    'vec3 light=(n.y>0.?mix(side,up,n.y):mix(side,dn,-n.y))*(1.-ins*.8);' +
    'float hgt=clamp(L.y/H,0.,1.);' +
    'float ao=mix(1.,mix(.55,1.,smoothstep(0.,1.1,min(min(L.x-' + n2(XL + .2) + ',' + n2(XR - .1) + '-L.x),L.z-' + n2(ZB + .1) + '))),step(.99,n.y)*step(.9,ins));' +
    'light+=max(M.y,0.)*vec3(1.,.58,.26)*lit*ao*.66*(.42+.62*max(n.y,0.)+.30*abs(n.z)+.12*abs(n.x)+.35*max(-n.y,0.))*mix(.8,1.25,hgt);' +
    'if(day>.5){if(k>13.5){vec2 q=vec2(al,P.y)*5.6;float w=fwidth(q.x)+fwidth(q.y),a=min(min(abs(fract(q.x+q.y)-.5),abs(fract(q.x-q.y)-.5)),min(abs(fract(q.x)-.5),abs(fract(q.y)-.5)));C0=mix(vec3(.55,.51,.46),vec3(.055,.065,.085),mix(smoothstep(.10-w*.5,.13+w*.5,a),.55,smoothstep(.3,1.1,w)));}' +
    'float sun=max(dot(n,SUND),0.);if(sun>0.)sun*=shade(P,n);if(k>6.5&&k<7.5)C0*=vec3(2.05,2.25,2.42);' +          // the paving is pale in the sun
    'light=mix(vec3(.38,.345,.30),vec3(.46,.55,.70),.5+.5*n.y)*mix(1.,.34,ins)+vec3(1.80,1.62,1.34)*sun*(1.-ins*.8)+max(M.y,0.)*vec3(1.,.80,.58)*lit*ao*.20;}else{' +
    // the lamps on the ground, the small lamps in the canopy, and the light that falls out of the rooms
    'if(stone>.5&&n.y<.6){float cd=floor(M.x+.001),pw=fract(M.x),sp=cd<.5?2.45:cd<1.5?.83:1.5,u=(fract(al/sp+(cd<.5?.62:cd<1.5?.40:.4133))-.5)*sp,h=max(P.y-(cd<.5?.05:cd<1.5?.36:5.67),0.),wd=(cd>.5&&cd<1.5?.13:cd<.5?.26:.17)+(cd>.5&&cd<1.5?.16:cd<.5?.34:.27)*h;' +
    'light+=vec3(1.,.56,.235)*pw*lit*((cd<.5?4.2:2.7)*exp(-u*u/(wd*wd))*exp(-h*(cd>.5&&cd<1.5?.62:cd<.5?.66:.78))+.50*exp(-h*(cd<.5?.26:.34)));if(cd>1.5&&k>10.5)light+=vec3(1.,.44,.12)*lit*(.42+.95*exp(-h*.9)+.55*smoothstep(1.4,2.3,h))*(.35+.65*step(-.5,n.z));}' +
    'vec2 to=turned(P.xz);float ahead=step(-.1,to.y)*step(.5,n.z),can=(1.-ins)*smoothstep(' + n2(TB - .1) + ',' + n2(TB + .15) + ',to.x)*smoothstep(' + n2(TQ + .9) + ',' + n2(TQ - .4) + ',to.x)*smoothstep(' + n2(ZW - .45) + ',' + n2(ZW + .2) + ',P.z)*smoothstep(1.2,-.8,to.y)*smoothstep(5.62,5.30,P.y)*(1.-ahead);' +
    'light+=vec3(1.,.62,.34)*.27*stone*max(ahead,step(' + n2(XS + .1) + ',-P.x+' + n2(2 * XS + .2) + ')*step(.5,n.z))*exp(-max(P.y,0.)*.09);' +
    'light+=vec3(1.,.60,.29)*can*(.20+.52*max(n.y,0.)+.34*max(-n.y,0.)+.16*abs(n.x))*(.75+.5*smoothstep(2.4,5.,P.y));' +
    'float d=length((P-vec3(.55,1.,' + n2(ZW + 2.4) + '))*vec3(.26,.9,.42));light+=(1.-ins)*vec3(1.,.55,.25)*.38*exp(-d*.75)*(.35+.65*max(max(-n.z,n.z)*.6,n.y));}' +
    'vec3 r=reflect(-v,n);float coat=step(7.5,k)*step(k,9.5),marble=step(12.5,k)*step(k,13.5),blur=coat>.5?max(k>8.5?.8:1.3,rl):mix(mix(4.8,2.4,marble),3.1,metal);' +
    'vec3 en=mix(mix(vec3(.010,.010,.014),vec3(.26,.23,.20),day),env(vec3(r.x,abs(r.y)+.02,r.z),blur),smoothstep(-.22,.20,r.y));' +
    'float nv=max(dot(n,v),0.),f=pow(1.-nv,5.);vec3 F=mix(vec3(.035),C0*1.5+.02,metal);F+=(1.-F)*f*mix(.25,.6,metal);if(coat>.5)F=vec3(.045+.80*pow(1.-nv,4.));if(marble>.5)F=vec3(.05+.62*f)*max(n.y,.15);if(stone>.5)F*=.35;' +
    'float pn=.90+.20*h21(floor(vec2(P.x+P.z,P.y)*.57));' +
    'if(M.y>.7&&n.y>.9&&k<.2){vec2 q=fract(P.xz*vec2(.55,.7))-.5;light+=vec3(1.,.72,.42)*lit*exp(-dot(q,q)*9.)*.22*(.4+.6*f);}' +
    'col=C0*light*(1.-metal*.45)+en*F*(1.-ins)*mix(1.,pn,metal);' +
    'if(k>13.5){vec2 q=vec2(al,P.y)*5.6;float w=fwidth(q.x)+fwidth(q.y),a=min(abs(fract(q.x+q.y)-.5),abs(fract(q.x-q.y)-.5)),b=min(abs(fract(q.x)-.5),abs(fract(q.y)-.5));gl*=mix(1.15*smoothstep(.10-w*.5,.13+w*.5,min(a,b)),.55,smoothstep(.3,1.1,w))*mix(1.25,.75,smoothstep(.5,3.,P.y));}' +
    'if(k>11.5&&k<12.5)gl*=(.80+.20*vn(vec2(al*1.7,P.y*2.)))*mix(.72,1.16,smoothstep(0.,1.,L.y/H));' +
    'col+=C*gl*(M.y<-.5?smoothstep(.22,1.,lit):mix(.30,1.,clamp(lit*1.3,0.,1.)))*(mir<0.&&M.y<-.5?.12:1.)*mix(1.,k>13.5?.0:ins>.3?.36:.10,day);' +
    'float rim=pow(1.-abs(dot(n,v)),2.5);' +
    'col+=acc*hot*(1.-ins)*step(gl,.9)*(1.5*edge(L.y,H)*step(abs(n.y),.5)+.02+.12*rim);}' +
    'if(day>.5&&mir>0.)col=mix(col,vec3(.50,.62,.78),.86*smoothstep(44.,92.,far));' +                    // haze over what is far away
    'if(mir<0.)col*=exp(-P.y*.30);' +
    'col/=1.+max(max(col.r,max(col.g,col.b))-1.1,0.)*.5;' +                                  // very bright lamps would leave jagged edges
    'o=vec4(col,1.);}';
  // Coated curtain-wall glass: mirrors the evening sky and the city line, rooms shine through
  var F_GLASS = HEAD + 'in vec3 P,L,N,C,M;uniform float lit,hot,mir,H;uniform vec3 acc,eye;out vec4 o;' + SKY + OUTLINE +
    'void main(){if(P.y<-.004)discard;vec3 n=normalize(N),v=normalize(eye-P);if(dot(n,v)<0.)n=-n;' +
    'float cur=C.z;if(cur>.5){float a=h21(vec2(C.y,2.)),b=h21(vec2(C.y+7.,5.));n=normalize(n+vec3(a-.5,(b-.5)*.8,0.)*.020);}' +
    'vec3 r=reflect(-v,n);float f=pow(1.-max(dot(n,v),0.),5.);' +
    'float R=C.x+(1.-C.x)*f*.8;R=mix(R,min(R*1.25+.16,1.),day*cur);R=mix(R,R*.42,hot*cur);' +
    'vec3 e=env(vec3(r.x,abs(r.y)+.002,r.z),cur>.5?.7:2.);' +
    // the city line opposite, far away and dim, with a few lamps
    'float az=atan(r.x,r.z),b1=az*15.,b2=az*34.,w=.03+fwidth(b1)*2.;' +
    'float u1=smoothstep(1.-w,1.,fract(b1)),u2=smoothstep(1.-w*2.,1.,fract(b2)),i1=floor(b1),i2=floor(b2);' +
    'float top=.016+max(.045*mix(pow(h21(vec2(i1,3.)),3.),pow(h21(vec2(i1+1.,3.)),3.),u1),.020*mix(h21(vec2(i2,8.)),h21(vec2(i2+1.,8.)),u2));' +
    'vec3 city=mix(mix(vec3(.024,.030,.048),e*.30,.55),vec3(.36,.38,.40)*(.75+.5*h21(vec2(i1,5.))),day);vec2 lc=vec2(az*150.,r.y*300.);city+=(1.-day)*vec3(1.,.62,.30)*.20*step(.965,h21(floor(lc)))*smoothstep(.5,.1,length(fract(lc)-.5))*step(0.,r.y);' +
    'float gr=smoothstep(.0,-.10,r.y);city=mix(city,mix(vec3(.026,.021,.020),vec3(.34,.31,.28),day),gr);' +
    'e=mix(city,e,smoothstep(top-.005,top+.005,r.y));' +
    'e+=(1.-day)*cur*vec3(.95,.72,.55)*.060*smoothstep(.56,.92,vn(vec2(r.x*2.2+3.,r.y*30.)))*smoothstep(.02,.10,r.y);' +       // long soft streaks of light
    'vec3 col=e*mix(vec3(1.),vec3(.80,1.,1.18),cur)*R;' +
    'col+=acc*hot*cur*(1.3*edge(L.y,H)+.03);' +
    'if(mir<0.)col*=exp(-P.y*.30);' +
    'col/=1.+max(max(col.r,max(col.g,col.b))-1.1,0.)*.5;o=vec4(col,R);}';
  var V_TEX = HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec2 t;uniform mat4 VP;uniform vec3 T;uniform float mir;out vec2 U;out vec3 P;' +
    'void main(){U=t;P=p+T;gl_Position=VP*vec4(P.x,P.y*mir,P.z,1.);}';
  var F_TEX = HEAD + 'in vec2 U;in vec3 P;uniform sampler2D tex;uniform float gain,mir,fade;out vec4 o;' +
    'void main(){vec4 c=texture(tex,U);vec3 l=pow(c.rgb/max(c.a,.001),vec3(2.2))*gain;if(mir<0.)l*=exp(-P.y*.30);o=vec4(l*c.a,c.a)*fade;}';
  var V_FULL = HEAD + 'out vec2 U;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));U=p;gl_Position=vec4(p*2.-1.,DEPTH,1.);}';
  var F_BG = HEAD + 'in vec2 U;uniform vec3 cx,cy,cz;uniform vec4 lens;out vec4 o;' + SKY +
    'void main(){vec2 q=(U*2.-1.-lens.zw)/lens.xy;vec3 d=normalize(cx*q.x+cy*q.y+cz);d.y=max(d.y,0.);' +
    'vec3 c=env(d,0.);float y=d.y;vec2 g=d.xz/(y+.16)*vec2(3.3,3.9);float hf=vn(g*19.)*.5+vn(g*43.)*.3+vn(g*91.)*.2-.5;c*=1.+hf*.05*smoothstep(.03,.2,y);' +
    'o=vec4(c*mix(.80,1.,day),1.);}';
  // The plaza: paving stones close to the building, asphalt further out, and the scene mirrored in it, sharper in the damp spots
  var F_GROUND = HEAD + 'in vec3 P,L,N,C,M;uniform vec3 eye;uniform vec2 res;uniform float refl;uniform sampler2D mirror;out vec4 o;' + SKY + SHADE + TURN +
    'float box(vec2 q,vec2 c,vec2 h){vec2 b=max(abs(q-c)-h,0.);return length(b);}' +
    'void main(){vec2 q=P.xz;vec3 v=normalize(eye-P);float d=length(q),px=length(fwidth(q));' +
    'vec2 to=turned(q);float sh=1.-.85*exp(-min(min(box(q,vec2(' + n2((XL + XR) / 2) + ',' + n2((ZB + ZW) / 2) + '),vec2(' + n2((XR - XL) / 2) + ',' + n2((ZW - ZB) / 2) + ')),box(q,vec2(' + n2((XD + XR) / 2) + ',' + n2((ZW + ZG) / 2) + '),vec2(' + n2((XR - XD) / 2) + ',' + n2((ZG - ZW) / 2) + '))),box(to,vec2(' + n2(TR / 2) + ',-1.),vec2(' + n2(TR / 2) + ',1.3)))*.85);' +
    'float g1=mix(.5,vn(q*46.),smoothstep(.030,.006,px)),g2=mix(.5,vn(q*17.),smoothstep(.08,.02,px)),g3=vn(q*2.3),g4=vn(q*.42+9.);' +
    'float away=smoothstep(18.,38.,d),wet=smoothstep(.44,.70,vn(q*.36+3.)*.55+vn(q*1.05+1.)*.30+g3*.15)*(1.-away);' +
    'vec3 col=vec3(.0118,.0126,.0158)*(.40+.55*g1+.40*g2+.35*g3+.30*g4)*mix(1.,.62,wet)*sh;' +
    'float pl=smoothstep(-21.6,-21.5,q.x)*smoothstep(20.,19.9,q.x)*smoothstep(' + n2(ZW) + ',' + n2(ZW + .1) + ',q.y);vec2 b=vec2(q.x*1.45,q.y*2.6);b.x+=.5*mod(floor(b.y),2.);vec2 be=abs(fract(b)-.5);float bw=fwidth(b.x)+fwidth(b.y),bid=h21(floor(b));' +
    'vec3 brick=vec3(.052,.040,.036)*mix(vec3(.80,.78,.80),vec3(1.22,1.06,1.),bid)*(.74+.34*g1+.24*g3)*mix(1.,.45,smoothstep(.478-bw*.45,.492,max(be.x,be.y))*smoothstep(1.3,.25,bw))*mix(1.,.70,wet)*sh;col=mix(col,brick,pl);' +
    'float stp=mix(1.,(.55+.55*bid)*mix(1.,.5,smoothstep(.478-bw*.45,.492,max(be.x,be.y))*smoothstep(1.3,.25,bw)),pl);' +
    'float sp=exp(-pow(abs(to.x-15.8)/8.4,4.))*exp(-max(to.y-1.4,0.)*.30)*step(-.4,to.y);col+=vec3(1.,.53,.25)*.085*sp*stp*(.6+.4*g1);' +
    'col+=vec3(1.,.53,.24)*stp*(.12*exp(-pow(abs(to.x-3.)/5.6,4.))*exp(-max(to.y,0.)*.50)*step(-.6,to.y)+.05*exp(-pow(abs(q.x-14.)/6.4,4.))*exp(-max(q.y-' + n2(ZG) + ',0.)*.55)*step(' + n2(ZG - .1) + ',q.y)+.05*exp(-length(max(abs(q-vec2(24.5,-.5))-vec2(3.6,3.4),0.))*.55)+.06*(exp(-dot(q-vec2(-22.2,10.5),q-vec2(-22.2,10.5))*.12)+exp(-dot(q-vec2(20.4,11.5),q-vec2(20.4,11.5))*.12)));' +
    'if(day>.5){wet=0.;vec3 sl=vec3(.46,.55,.70)*mix(.52,1.,smoothstep(.15,1.,sh))+vec3(1.80,1.62,1.34)*SUND.y*shade(P,vec3(0.,1.,0.));' +
    'float jt=smoothstep(.478-bw*.45,.492,max(be.x,be.y))*smoothstep(1.3,.25,bw);' +
    'col=mix(vec3(.150,.150,.158)*(.72+.20*g1+.18*g2+.16*g3+.22*g4),vec3(.385,.335,.312)*mix(vec3(.86,.85,.88),vec3(1.10,1.06,1.03),bid)*(.80+.24*g1+.16*g3)*mix(1.,.62,jt),pl)*sl;}' +
    'vec3 r=vec3(-v.x,v.y,-v.z);float fr=pow(1.-max(v.y,0.),4.),F=(1.-.72*day)*(mix(.045,.110,wet)+mix(.15,.38,wet)*fr)*mix(1.,.45,away);' +
    'vec2 nn=(vec2(vn(q*21.),vn(q*21.+37.))-.5)*mix(.020,.0035,wet);float bl=mix(3.3,1.0,wet);vec2 uv=gl_FragCoord.xy/res+nn;' +
    'vec4 R=vec4(0.);if(refl>.5){float s=mix(.030,.007,wet);R=(textureLod(mirror,uv,bl)*2.+textureLod(mirror,uv+vec2(0.,s),bl)+textureLod(mirror,uv-vec2(0.,s),bl))*.25;}' +
    'vec3 sk=env(r,3.2);col+=(R.rgb+(1.-R.a)*sk*mix(.35,.8,refl))*F*mix(sh,1.,.7);' +
    'float fog=smoothstep(36.,84.,d);vec3 h=env(normalize(vec3(-v.x,.01,-v.z)),4.)*mix(.30,.85,day);' +
    'o=vec4(mix(col,h,fog*.8),1.);}';
  // Soft contact shadows, worked out from the depth of the picture: x = light that reaches the spot, y = distance
  var DEPTHPOS = 'uniform sampler2D dep;uniform vec4 lens;float lin(float z){z=z*2.-1.;return 300./(300.5-z*299.5);}' +
    'vec3 pos(vec2 u){float z=lin(texture(dep,u).r);return vec3((u*2.-1.-lens.zw)/lens.xy*z,-z);}';
  var F_AO = HEAD + 'in vec2 U;uniform vec2 px;out vec4 o;' + DEPTHPOS +
    'void main(){float d0=texture(dep,U).r;vec3 p=pos(U);if(d0>.99999){o=vec4(1.,p.z,0.,1.);return;}' +
    'vec3 a=pos(U+vec2(px.x,0.))-p,b=p-pos(U-vec2(px.x,0.)),c=pos(U+vec2(0.,px.y))-p,e=p-pos(U-vec2(0.,px.y));' +
    'vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));' +
    'ivec2 g=ivec2(gl_FragCoord.xy)&3;float an=float((g.x*5+g.y*7+(g.x^g.y)*3)&15)/16.*6.2832,oc=0.;const float R=1.15;' +
    'for(int i=0;i<13;i++){float t=(float(i)+.6)/13.;an+=2.39996;vec2 uv=U+vec2(cos(an),sin(an))*R*t*sqrt(t)*lens.xy*.5/-p.z;' +
    'vec3 q=pos(uv)-p;float l=length(q);oc+=max(dot(q,n)/(l+.002)-.10,0.)*smoothstep(R*1.5,R*.25,l);}' +
    'o=vec4(clamp(1.-oc/13.*2.1,0.,1.),p.z,0.,1.);}';
  var F_AOBLUR = HEAD + 'in vec2 U;uniform sampler2D tex;uniform vec2 px;out vec4 o;void main(){vec2 c=texture(tex,U).xy;float s=0.,w=0.;' +
    'for(int y=0;y<4;y++)for(int x=0;x<4;x++){vec2 t=texture(tex,U+(vec2(x,y)-1.5)*px).xy;float k=exp(-abs(t.y-c.y)*(6./(1.-c.y*.12)));s+=t.x*k;w+=k;}o=vec4(s/max(w,.001),c.y,0.,1.);}';
  var F_BRIGHT = HEAD + 'in vec2 U;uniform sampler2D tex;out vec4 o;void main(){vec3 c=min(texture(tex,U).rgb,vec3(6.));float l=max(c.r,max(c.g,c.b));o=vec4(c*smoothstep(.75,1.7,l),1.);}';
  var F_BLUR = HEAD + 'in vec2 U;uniform sampler2D tex;uniform vec2 dir;out vec4 o;void main(){vec3 c=texture(tex,U).rgb*.227;' +
    'c+=(texture(tex,U+dir*1.385).rgb+texture(tex,U-dir*1.385).rgb)*.316;c+=(texture(tex,U+dir*3.231).rgb+texture(tex,U-dir*3.231).rgb)*.0703;o=vec4(c,1.);}';
  // Glow, then a deep blue veil where the title and the buttons are, so their text stays easy to read
  var F_FINAL = HEAD + 'in vec2 U;uniform sampler2D tex,b1,b2,ao;uniform float bloom,veil,shade;uniform vec4 stg;uniform vec2 vw;uniform float day;out vec4 o;' +
    'void main(){vec3 c=texture(tex,U).rgb;c*=mix(1.,texture(ao,U).x,shade*smoothstep(1.3,.35,max(c.r,max(c.g,c.b))));' +
    'c+=bloom*(texture(b1,U).rgb*.36+texture(b2,U).rgb*.50);' +
    'vec2 e=abs(vec2(U.x,1.-U.y)-stg.xy)/(stg.zw*.5);float k=smoothstep(.74,1.75,length(e*vw))*veil;' +
    'c=mix(c,day>.5?min(c,vec3(1.))*.44+vec3(.003,.016,.055):min(c,vec3(.8))*.13+vec3(.0022,.0085,.0330),k);' +
    'c*=1.25-.30*day;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));' +
    'o=vec4(c,1.);}';
  // Smooth edges (FXAA). When the scene is drawn with fewer pixels, this also brings it to full size and sharpens it.
  var F_AA = HEAD + 'in vec2 U;uniform sampler2D tex;uniform vec2 px;uniform float crisp;out vec4 o;const vec3 W=vec3(.299,.587,.114);' +
    'float h(vec2 p){return fract(sin(dot(p,vec2(12.99,78.23)))*43758.5);}' +
    'void main(){vec3 m=texture(tex,U).rgb,A=texture(tex,U+vec2(-.75,-.75)*px).rgb,B=texture(tex,U+vec2(.75,-.75)*px).rgb,C=texture(tex,U+vec2(-.75,.75)*px).rgb,D=texture(tex,U+vec2(.75,.75)*px).rgb;' +
    'float a=dot(A,W),b=dot(B,W),c=dot(C,W),d=dot(D,W),l=dot(m,W),lo=min(l,min(min(a,b),min(c,d))),hi=max(l,max(max(a,b),max(c,d)));vec3 col=m;' +
    'if(hi-lo>max(.030,hi*.09)){vec2 dir=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float rd=max((a+b+c+d)*.03125,.0078);dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+rd),-3.,3.)*px;' +
    'vec3 x=.5*(texture(tex,U-dir*.16667).rgb+texture(tex,U+dir*.16667).rgb),y=x*.5+.25*(texture(tex,U-dir*.5).rgb+texture(tex,U+dir*.5).rgb);float q=dot(y,W);col=(q<lo||q>hi)?x:y;}' +
    'vec3 av=(A+B+C+D)*.25;col=clamp(col+(col-av)*crisp,min(m,min(min(A,B),min(C,D)))-.02,max(m,max(max(A,B),max(C,D)))+.02);' +
    'o=vec4(col+(h(gl_FragCoord.xy)-.5)/255.*1.6,1.);}';

  /* ---------- create ---------- */
  // The building is prepared in steps. create() does them all at once. build() does a few at a time and lets the
  // screen breathe in between, so buttons keep working on a slow phone; done() gets the building, or null.
  function create(canvas, opt) {
    var g = steps(canvas, opt), s;
    do s = g.next(); while (!s.done);
    return s.value;
  }
  function build(canvas, opt, may, done, slice) {              // slice: behind a loading screen, longer steps right after one another
    var g = steps(canvas, opt);
    (function go() {
      if (!may()) { setTimeout(go, 100); return; }
      var began = performance.now(), s;
      try { do s = g.next(); while (!s.done && !s.value && performance.now() - began < (slice || 10)); }      // a step that gives true is waiting for the graphics card
      catch (e) { s = { done: true, value: null }; }                                             // the graphics memory was taken away in the middle of it
      if (s.done) done(s.value); else if (slice) setTimeout(go, s.value ? 12 : 0); else requestAnimationFrame(function () { setTimeout(go, 0); });
    })();
  }
  // opt.lite: for phones. The same building with fewer leaves on the trees, fewer pixels, no contact shadows, and 30 pictures a second while it only sways.
  function* steps(canvas, opt) {
    var gl = null, lite = !!opt.lite;
    LEAVES = lite ? .4 : 1;
    try { gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
    if (!gl) return null;

    var small = !!gl.getExtension('EXT_color_buffer_float'), hdr = small || !!gl.getExtension('EXT_color_buffer_half_float');
    var later = gl.getExtension('KHR_parallel_shader_compile');
    function program(vs, fs) {                                  // handed to the graphics card; the result is asked for afterwards
      var p = gl.createProgram();
      p.parts = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs.replace('SKYDEC', hdr ? 'c' : 'c*c*4.')]].map(function (s) {
        var sh = gl.createShader(s[0]); gl.shaderSource(sh, s[1]); gl.compileShader(sh); gl.attachShader(p, sh);
        return sh;
      });
      gl.linkProgram(p);
      return p;
    }
    function ready(p) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(p.parts.map(function (sh) { return gl.getShaderInfoLog(sh); }).join(' ') + gl.getProgramInfoLog(p));
      var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < n; i++) { var nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
      return { p: p, u: u };
    }
    var pSolid, pGlass, pTex, pBg, pGround, pBright, pBlur, pFinal, pSky, pAo, pAoBlur, pAa, pDepth;
    var full = V_FULL.replace('DEPTH', '0.'), P = [[V_SOLID, F_SOLID], [V_SOLID, F_GLASS], [V_TEX, F_TEX], [V_FULL.replace('DEPTH', '1.'), F_BG], [V_SOLID, F_GROUND], [full, F_BRIGHT], [full, F_BLUR], [full, F_FINAL],
      [full, hdr ? F_SKY : F_SKY.replace('o=vec4(c,cov)', 'o=vec4(sqrt(c*.25),cov)')], [full, F_AA], [V_DEPTH, F_DEPTH]].concat(lite ? [] : [[full, F_AO], [full, F_AOBLUR]]);
    // They are translated while the shapes below are being made, and asked for when both are done. A phone gets one per picture.
    var made = [];
    for (var pi = 0; pi < P.length; pi++) { made[pi] = program(P[pi][0], P[pi][1]); yield lite; }

    function vao(data, sizes) {
      var a = gl.createVertexArray(), b = gl.createBuffer(), stride = sizes.reduce(function (x, y) { return x + y; }, 0), off = 0;
      gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data.data ? data.data() : new Float32Array(data), gl.STATIC_DRAW);
      sizes.forEach(function (s, i) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, stride * 4, off * 4); off += s; });
      gl.bindVertexArray(null);
      return { a: a, n: (data.data ? data.n : data.length) / stride };
    }
    var SZ = [3, 3, 3, 3], empty = gl.createVertexArray();

    /* ---------- floors: 0 outside, 1 ground floor, 2 first floor, then the roof ---------- */
    var specs = opt.floors, atlasQuads = specs.map(function () { return []; }), N = specs.length;
    var parts = [], bases = [0, 0, HG, HG + HU];
    // lev: floors stand on 0, 1, 2; a lid (the walls in front of the rooms) belongs just above its floor, so it goes up with the rest when that floor is opened
    function part(mesh, glass, h, lev, lit) { return { m: vao(mesh, SZ), g: glass && glass.n ? vao(glass, SZ) : null, h: h, lev: lev, of: Math.floor(lev), lit: lit, litNow: 0, hot: 0, x: 0, y: opt.still ? bases[Math.floor(lev)] : 0, z: 0, tx: 0, ty: 0, tz: 0, base: bases[Math.floor(lev)] }; }
    var f0 = terrace(); yield; parts.push(part(f0.m, null, f0.h, 0, 1)); yield;
    var f1 = groundFloor(); yield; parts.push(part(f1.m, f1.g, f1.h, 1, 1.15)); yield;
    var f2 = firstFloor(); yield; parts.push(part(f2.m, f2.g, f2.h, 2, 1)); yield;
    var rf = roof(); parts.push(part(rf.m, null, rf.h, 3, 1)); yield;
    var ROOF = parts[3], lids = [part(f1.lid, null, f1.h, 1.5, 1), part(f2.lid, null, f2.h, 2.5, 1)]; yield;
    parts[0].box = [XB, 8.6, 0, .06, 4.6, 10.5]; parts[1].box = [XL, XR, .1, HG, ZB, 5]; parts[2].box = [XL, XR, 0, HU + 1.6, ZB, 5];                // where a tap picks the floor
    // the surroundings; the mosque sinks into the ground when it would stand in front of the building
    UNDER = new Mesh();
    var yard = yield* site(); yield;
    var around = [[yard, 0, 0, 0], [mosque(), 1, 6.5, 3], [palms(), 2, 0, 0]].map(function (w) { return { m: vao(w[0], SZ), g: null, h: 100, lit: 1, litNow: 0, hot: 0, x: w[2], y: 0, z: w[3], side: w[1] }; });
    if (UNDER.n) around.push({ m: vao(UNDER, SZ), g: null, h: 100, lit: 1, litNow: 0, hot: 0, x: 0, y: 0, z: 0, side: 0, night: true });

    /* ---------- pictures and signs: one texture ---------- */
    var aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    var AT = 2048, atlas = document.createElement('canvas');
    var AS = lite ? .5 : 1;                                     // phones: half the size
    atlas.width = atlas.height = AT * AS;
    var ax = atlas.getContext('2d'), atlasTex = gl.createTexture(), waiting = 0, sendT = 0;
    ax.scale(AS, AS);
    function arrived() {                                        // all pictures here, or the last one 0.4 s ago
      waiting--; clearTimeout(sendT);
      sendT = setTimeout(uploadAtlas, waiting ? 400 : 0);
    }
    function pushQuad(floor, x0, y0, x1, y1, z, r) { pushFace(floor, [x0, z], [x1, z], y0, y1, r); }
    function pushFace(floor, a, b, y0, y1, r) {          // from a to b [x, z]; r: rectangle in the atlas
      var u0 = r[0] / AT, v0 = r[1] / AT, u1 = (r[0] + r[2]) / AT, v1 = (r[1] + r[3]) / AT;
      atlasQuads[floor].push(a[0], y0, a[1], u0, v1, b[0], y0, b[1], u1, v1, b[0], y1, b[1], u1, v0, a[0], y0, a[1], u0, v1, b[0], y1, b[1], u1, v0, a[0], y1, a[1], u0, v0);
    }
    var slot = 0;
    specs.forEach(function (s, i) {
      var ph = s.photos || [], n = ph.length;
      if (!n || i === 0) return;                                 // the outside has no back wall
      var wide = XR - XL - 2, w = Math.min(i === 1 ? 2.2 : 2.1, wide / n - .16), hgt = w * 9 / 16, x = XL + 1 + (wide / n - w) / 2, low = i === 1 ? .84 : .62;
      ph.forEach(function (url) {
        if (slot >= 12) return;
        var r = [(slot % 4) * 512, 586 + Math.floor(slot / 4) * 288, 512, 288]; slot++;
        pushQuad(i, x, low, x + w, low + hgt, ZB + .17, [r[0] + 2, r[1] + 2, r[2] - 4, r[3] - 4]);
        x += wide / n;
        var im = new Image(); waiting++;
        im.onload = function () { ax.drawImage(im, r[0], r[1], r[2], r[3]); arrived(); };
        im.onerror = arrived;
        im.src = url;
      });
    });
    function uploadAtlas() {
      gl.bindTexture(gl.TEXTURE_2D, atlasTex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
    yield;
    // The signs. The red one: lit faces from the texture, with solid sides behind them. The logo on the wall below is the Saylani Welfare logo,
    // with a white edge. Both belong to the roof; they go dark before a floor opens, so they are never seen cut in half.
    var signs = [], signSides = null, SIGNPX = 9;
    (function () {
      var x0 = -18.38, wide = 5.84, k = wide / SIGN.w, y1 = 7.72, z0 = ZW, z1 = ZW + .07, m = new Mesh();
      var PAD = 26, paint = function (s) {
        ax.beginPath(); s.loops.forEach(function (l) { l.forEach(function (p, i) { if (i) ax.lineTo(p[0], p[1]); else ax.moveTo(p[0], p[1]); }); ax.closePath(); }); ax.fill('evenodd');
      };
      ax.save(); ax.translate(PAD, PAD); ax.scale(SIGNPX, SIGNPX);
      SIGN.shapes.forEach(function (s) {
        var silver = s.colour === '#ffffff', side = hex(s.colour).map(function (v) { return v * (silver ? .22 : .60); });
        s.loops.forEach(function (l) {
          l.forEach(function (p, i) {                    // one strip of the side for every bit of the outline
            var q = l[(i + 1) % l.length], dx = q[0] - p[0], dy = p[1] - q[1], g = Math.hypot(dx, dy); if (g < .001) return;
            var ax0 = x0 + p[0] * k, ay0 = y1 - p[1] * k - ROOF.base, bx0 = x0 + q[0] * k, by0 = y1 - q[1] * k - ROOF.base;
            m.quad([ax0, ay0, z1], [bx0, by0, z1], [bx0, by0, z0], [ax0, ay0, z0], [-dy / g, dx / g, 0], side, .10, 0);
          });
        });
        ax.fillStyle = s.colour; paint(s);
        if (silver) { ax.save(); ax.globalCompositeOperation = 'destination-over'; ax.lineWidth = 1.5; ax.lineJoin = 'round'; ax.strokeStyle = '#4d535c'; ax.stroke(); ax.restore(); }      // the real letters are silver with dark edges: readable on the pale wall by day too
      });
      ax.restore();
      signSides = vao(m, SZ);
      var add = function (r, a, b, c, d, z, gain) { var q = atlasQuads[0]; pushQuad(0, a, b - ROOF.base, c, d - ROOF.base, z, r); signs.push({ v: vao(q.splice(-30), [3, 2]), gain: gain }); };
      var pad = PAD / SIGNPX;
      add([0, 0, (SIGN.w + pad * 2) * SIGNPX, (SIGN.h + pad * 2) * SIGNPX], x0 - pad * k, y1 - (SIGN.h + pad) * k, x0 + (SIGN.w + pad) * k, y1 + pad * k, z1 + .002, .80);
      if (opt.sign) {                                           // the welfare logo: its outline in white, a few times behind one another, gives it the thickness of the real one
        var im = new Image(), at = [8, 1460, 1400, 340], back = [8, 1810, 840, 204], lw = 6.45, lt = .8, ly = 3.66, lh = lw * 340 / 1400; waiting++;
        im.onload = function () {
          ax.drawImage(im, at[0], at[1], at[2], at[3]);
          var c = document.createElement('canvas'), q = c.getContext('2d'); c.width = back[2] * AS; c.height = back[3] * AS;
          q.drawImage(im, 0, 0, c.width, c.height); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#cfcac2'; q.fillRect(0, 0, c.width, c.height);
          ax.drawImage(c, back[0], back[1], back[2], back[3]);
          arrived();
        };
        im.onerror = arrived; im.src = opt.sign;
        var turned = function (r, o, gain) { pushFace(0, F(lt, o), F(lt + lw, o), ly - ROOF.base, ly + lh - ROOF.base, r); signs.push({ v: vao(atlasQuads[0].splice(-30), [3, 2]), gain: gain }); };
        for (var li = 0; li < 5; li++) turned(back, .012 + li * .013, .46);
        turned(at, .08, .74);
      }
      uploadAtlas();
    })();
    yield;
    var texVaos = atlasQuads.map(function (q) { return q.length ? vao(q, [3, 2]) : null; });

    var gm = new Mesh(); gm.quad([-90, 0, 90], [90, 0, 90], [90, 0, -90], [-90, 0, -90], [0, 1, 0], [1, 1, 1]);
    var ground = vao(gm, SZ);

    try {
      for (pi = 0; pi < P.length; pi++) {
        for (var tries = 0; later && tries < 300 && !gl.getProgramParameter(made[pi], later.COMPLETION_STATUS_KHR); tries++) yield true;
        made[pi] = ready(made[pi]); yield;
      }
    } catch (err) { if (window.console) console.warn('[3D building]', err.message); return null; }
    pSolid = made[0]; pGlass = made[1]; pTex = made[2]; pBg = made[3]; pGround = made[4]; pBright = made[5]; pBlur = made[6]; pFinal = made[7]; pSky = made[8]; pAa = made[9]; pDepth = made[10]; pAo = made[11]; pAoBlur = made[12];

    /* ---------- render targets ---------- */
    // Full quality belongs to a building that stands (nearly) still. While it moves fast, a graphics card that is not known to be
    // quick draws fewer pixels, so that the movement is smooth; and when it only sways, such a card draws every second picture, with all pixels.
    var weak = lite ? true : null;                              // null: not known yet
    var quality = lite ? .85 : 1, fast = .7, quick = false, sets = {}, uses = 0, cw = 1, ch = 1, pw = 0, ph = 0, fw = 0, fh = 0, rt = null, asp = 1, depthOk = !lite;
    var asked = {};
    function target(w, h, kind) {                        // kind: 'mips' blurred copies, 'plain' 8 bits a colour
      var t = gl.createTexture(), f = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, t);
      var deep = hdr && kind !== 'plain', slim = deep && small && !kind;
      gl.texImage2D(gl.TEXTURE_2D, 0, slim ? gl.R11F_G11F_B10F : deep ? gl.RGBA16F : gl.RGBA8, w, h, 0, slim ? gl.RGB : gl.RGBA, slim ? gl.UNSIGNED_INT_10F_11F_11F_REV : deep ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, kind === 'mips' ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      // asked once for every kind: the answer comes only after everything else the graphics card still has to do
      if (hdr && !asked[kind] && (asked[kind] = true) && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { hdr = false; gl.deleteTexture(t); gl.deleteFramebuffer(f); return target(w, h, kind); }
      return { t: t, f: f, w: w, h: h };
    }
    // the sky: painted once, and again when day and night change
    var day = opt.day ? 1 : 0;
    var sky = (function () {
      var big = !lite && Math.max(window.innerWidth, window.innerHeight) > 900 && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096;
      var s = target(big ? 4096 : 2048, big ? 1024 : 512, 'mips');
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      return s;
    })();
    function paintSky() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, sky.f);
      gl.viewport(0, 0, sky.w, sky.h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.useProgram(pSky.p); gl.uniform1f(pSky.u.day, day); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sky.t); gl.generateMipmap(gl.TEXTURE_2D);
    }
    paintSky();
    // The scene as the sun sees it, for the shadows. It is made when day comes, and again only when something has moved.
    var sun = { tex: gl.createTexture(), f: gl.createFramebuffer(), size: 0, seen: '' };
    sun.M = mul(new Float32Array([1 / 31, 0, 0, 0, 0, 1 / 20, 0, 0, 0, 0, -2 / 89, 0, 0, 0, -91 / 89, 1]), lookAt([1 + SUND[0] * 45, 2 + SUND[1] * 45, 2 + SUND[2] * 45], [1, 2, 2]));
    function sunTexture(n) {
      sun.size = n;
      gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, sun.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, n, n, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]].forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p[0], p[1]); });
      gl.activeTexture(gl.TEXTURE0);
    }
    sunTexture(1);
    function sunSees() {
      var all = parts.concat(lids, around).filter(function (q) { return !q.night; }), at = all.map(function (p) { return p.y.toFixed(2) + p.z.toFixed(2); }).join(), u = pDepth.u;
      if (!day || at === sun.seen) return;
      if (sun.size < 2) {
        sunTexture(lite ? 1024 : 2048);
        gl.bindFramebuffer(gl.FRAMEBUFFER, sun.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sun.tex, 0);
        gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      }
      sun.seen = at;
      gl.bindFramebuffer(gl.FRAMEBUFFER, sun.f); gl.viewport(0, 0, sun.size, sun.size); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      gl.useProgram(pDepth.p); gl.uniformMatrix4fv(u.VP, false, sun.M); gl.uniform1f(u.mir, 1);
      all.forEach(function (p) { gl.uniform3f(u.T, p.x, p.y, p.z); gl.bindVertexArray(p.m.a); gl.drawArrays(gl.TRIANGLES, 0, p.m.n); });
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    function daylight(u) { gl.uniform1f(u.day, day); if (u.shd) { gl.uniform1i(u.shd, 6); gl.uniformMatrix4fv(u.SM, false, sun.M); } }
    function dropTargets(key) {
      var r = sets[key]; delete sets[key];
      [r.full, r.a4, r.b4, r.a8, r.b8, r.mirror, r.ldr, r.ao, r.ao2].forEach(function (x) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); });
      if (r.dep) { gl.deleteTexture(r.dep); gl.deleteFramebuffer(r.df); }
      gl.deleteRenderbuffer(r.md); gl.deleteRenderbuffer(r.rc); gl.deleteRenderbuffer(r.rd); gl.deleteFramebuffer(r.ms);
    }
    function buildTargets() {                                   // two sizes are kept, for standing still and for moving: changing between them costs nothing
      var key = pw + 'x' + ph;
      if (sets[key]) { rt = sets[key]; rt.used = ++uses; return; }
      Object.keys(sets).sort(function (a, b) { return sets[b].used - sets[a].used; }).slice(1).forEach(dropTargets);
      var q = function (n) { return [Math.max(2, Math.round(pw / n)), Math.max(2, Math.round(ph / n))]; };
      rt = sets[key] = { full: target(pw, ph), ldr: target(pw, ph, 'plain'), used: ++uses };
      var half = q(2);
      // depth of the picture, for the contact shadows: they are half the size, so it is too
      rt.dep = pAo ? gl.createTexture() : null;
      if (pAo) {
        gl.bindTexture(gl.TEXTURE_2D, rt.dep);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, half[0], half[1], 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
        [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST); });
        [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE); });
        rt.df = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, rt.df); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, rt.dep, 0);
        gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
        if (!asked.depth && (asked.depth = true) && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) depthOk = false;
      }
      var soft = pAo ? half : [2, 2]; rt.ao = target(soft[0], soft[1], 'deep'); rt.ao2 = target(soft[0], soft[1], 'deep');
      rt.mirror = target(half[0], half[1], 'mips'); rt.md = gl.createRenderbuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt.mirror.f); gl.bindRenderbuffer(gl.RENDERBUFFER, rt.md); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, half[0], half[1]);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rt.md);
      var a = q(4), b = q(12);
      rt.a4 = target(a[0], a[1]); rt.b4 = target(a[0], a[1]); rt.a8 = target(b[0], b[1]); rt.b8 = target(b[0], b[1]);
      var samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), fmt = hdr ? (small ? gl.R11F_G11F_B10F : gl.RGBA16F) : gl.RGBA8;
      rt.ms = gl.createFramebuffer(); rt.rc = gl.createRenderbuffer(); rt.rd = gl.createRenderbuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt.ms);
      gl.bindRenderbuffer(gl.RENDERBUFFER, rt.rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, pw, ph);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rt.rc);
      gl.bindRenderbuffer(gl.RENDERBUFFER, rt.rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, pw, ph);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rt.rd);
    }
    function resize() {
      cw = canvas.clientWidth || 1; ch = canvas.clientHeight || 1; asp = cw / ch;
      var dpr = Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 1.75), W = Math.max(2, Math.round(cw * dpr)), H = Math.max(2, Math.round(ch * dpr));
      // The canvas always has all its pixels. The scene is drawn with fewer on 4K screens and weak graphics cards, then sharpened.
      var part = Math.min(1, Math.sqrt(2.4e6 / (W * H))) * (quick ? Math.min(quality, fast) : quality), w = Math.max(2, Math.round(W * part)), h = Math.max(2, Math.round(H * part));
      if (W !== fw || H !== fh) { fw = canvas.width = W; fh = canvas.height = H; Object.keys(sets).forEach(dropTargets); pw = ph = 0; }
      if (w === pw && h === ph) return;
      pw = w; ph = h;
      buildTargets(); fresh = 2;
    }

    /* ---------- state ---------- */
    var running = false, last = 0, clock = 0, frames = 0, slow = 0, late = 0, signOn = 0, mirror = true, turn = false, fresh = 8, stood = 0, rush = 0, tried = 0, tick = 100;      // tick: the time from one picture of this screen to the next
    var drag = null;                                            // finger or mouse that is turning the building
    var listeners = {}, hot = -1, opened = -1, openT = 0, openDone = null, openDur = 1.35;
    var intro = opt.still ? 1 : 0;
    var orbit = { yaw: opt.yaw == null ? 14 : opt.yaw, dy: 0, dp: 0, back: 0 };
    var cam = { VP: null, eye: [0, 0, 1], open: 0 };
    var acc = hex(opt.accent || '#2076ee');
    var stage = { x: .5, y: .5, w: .4, h: .8 };                 // where the building stands on the canvas (0..1)

    function layout() {                                         // each floor's target position
      var gap = opt.still ? 0 : .5 * (1 - smooth(intro * 1.9 - .9));           // the storeys close up: no gaps in the finished building
      parts.concat(lids).forEach(function (p) {
        var y = p.base + gap * Math.max(0, p.of - 1), z = 0;
        p.drop = opt.still || !p.of ? 0 : Math.pow(1 - smooth(intro * 1.9 - p.of * .2), 2) * 9;
        if (opened > 0) {
          var k = smooth(openT * 1.25);
          if (p.lev > opened) y += (opened === 1 ? 3.7 : 3.8) * k;
          if (p.lev === opened && opened > 1) z = 3.4 * k;                       // the ground floor stays, the building lifts off it
        }
        p.ty = y; p.tz = z;
      });
    }
    // The building is wide and low: the longest side of its place on the screen decides how large it is drawn
    var CX = -.4, CY = 3.4, CZ = 1.0, EYE = 2.7, EDGES = [];
    [[XL, ZW, 0], [XL, ZW, 8.2], [XU, ZW, 8.2], [XL, ZB, 0], [XL, ZB, 8.2], [XR + .3, ZG, 0], [XR + .3, ZG, 5.2], [XR, ZB, 0]].concat([[0, 0, 0], [0, 0, TOP], [TQ, 0, 0], [TQ, 0, TOP], [TB, 1.5, 0], [TR + 1.1, 1.5, 0]].map(function (e) { return F(e[0], e[1]).concat(e[2]); })).forEach(function (e) { EDGES.push([e[0], e[2], e[1]]); });
    // On an upright screen there is little width: seen more from the left, with a wider lens, the near end of the long building becomes larger
    function narrow() { return stage.w * asp < .8; }
    function base() { return orbit.yaw + (narrow() ? -19 : 0); }
    function fit(sway) {
      var yaw = (base() + sway) * Math.PI / 180, dist = 26, f = 1, lens = narrow() ? .86 : 1.12 * Math.max(1.1, asp), x0, x1, y0, y1, pit;            // lens: never wider than this, or the ends of the long building are stretched
      for (var n = 0; n < 7; n++) {
        pit = Math.asin((EYE - CY) / dist);
        var e = [CX + Math.sin(yaw) * Math.cos(pit) * dist, EYE, CZ + Math.cos(yaw) * Math.cos(pit) * dist], V = lookAt(e, [CX, EYE, CZ]);
        x0 = y0 = 9; x1 = y1 = -9;
        EDGES.forEach(function (p) {
          var X = V[0] * p[0] + V[4] * p[1] + V[8] * p[2] + V[12], Y = V[1] * p[0] + V[5] * p[1] + V[9] * p[2] + V[13], Z = -(V[2] * p[0] + V[6] * p[1] + V[10] * p[2] + V[14]);
          x0 = Math.min(x0, X / Z); x1 = Math.max(x1, X / Z); y0 = Math.min(y0, Y / Z); y1 = Math.max(y1, Y / Z);
        });
        f = Math.min(2 * stage.w * asp / (x1 - x0), 2 * stage.h / (y1 - y0));
        if (Math.abs(f - lens) < .01) break;
        dist *= lens / f;                                         // small places on the screen get a longer lens, not a distorted picture
      }
      return { f: f, dist: dist, pit: pit, mx: (x0 + x1) / 2, my: (y0 + y1) / 2 };
    }
    function camera() {
      var open = opened >= 0 ? smooth(openT) : 0, p = opened >= 0 ? parts[opened] : null;
      var sway = opt.still ? 0 : Math.sin(clock * .16) * 4;
      var yaw = (lerp(base(), orbit.yaw, open) + orbit.dy + sway * (1 - open)) * Math.PI / 180;
      // away: the building is long, so the camera steps back when it comes round to one of the ends
      var F = fit(sway * (1 - open)), f = lerp(F.f, Math.max(F.f, opened > 0 ? 2.3 : 0), open), away = function (a) { return 1 + .85 * Math.pow(Math.sin(a), 2); }, dist = F.dist * away(yaw) / away(base() * Math.PI / 180), cx = CX, cy = CY, cz = CZ, pit = F.pit + orbit.dp * Math.PI / 180;
      if (p) {
        var od = opened ? Math.max(18.5 * f / asp, 7.6 * f) + 6 : 10.5 * Math.max(1, f * .8);        // outside: the camera walks up to the steps
        dist = lerp(dist, od, open); pit = lerp(pit, (opened ? 31 : 4) * Math.PI / 180, open);
        cx = lerp(cx, opened ? -.4 : .55, open); cy = lerp(cy, opened ? p.ty + .4 : 1.9, open); cz = lerp(cz, opened > 1 ? 2.6 : opened ? -.4 : ZW + 3, open);
      }
      var e = [cx + Math.sin(yaw) * Math.cos(pit) * dist, Math.max(1.0, cy + Math.sin(pit) * dist), cz + Math.cos(yaw) * Math.cos(pit) * dist];
      // Near eye level the camera looks straight ahead, so upright lines stay upright, as in architecture pictures.
      var level = 1 - smooth((pit * 180 / Math.PI - 2) / 20);
      var V = lookAt(e, [cx, lerp(cy, e[1], level), cz]);
      var vy = V[1] * cx + V[5] * cy + V[9] * cz + V[13], vz = V[2] * cx + V[6] * cy + V[10] * cz + V[14];
      var sx = lerp(stage.x * 2 - 1 - F.mx * f / asp, 0, open * open), sy = lerp(1 - stage.y * 2 - F.my * f, opened ? -.05 : vy * f / vz, open) + (opened > 0 ? vy * f / vz * open : 0);
      cam.VP = mul(perspective(f, asp, sx, sy, .5, 300), V);
      cam.eye = e; cam.open = open; cam.V = V; cam.lens = [f / asp, f, sx, sy];
      cam.yaw = (base() + orbit.dy) % 360;
    }
    function project(p, raw) {
      var m = cam.VP, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
      var x = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, y = (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w;
      return raw ? [x * .5 + .5, .5 - y * .5] : [(x * .5 + .5) * cw, (.5 - y * .5) * ch, w];
    }

    /* ---------- drawing ---------- */
    var solids = [];                                            // what drawFloors(1) has drawn
    function drawFloors(mir) {                                // solids, sky behind them, then everything see-through
      var i, p, u = pSolid.u;
      gl.useProgram(pSolid.p);
      gl.uniformMatrix4fv(u.VP, false, cam.VP); gl.uniform3fv(u.eye, cam.eye); gl.uniform1f(u.mir, mir); gl.uniform3fv(u.acc, acc); bind(3, sky.t, u.sky); daylight(u);
      gl.frontFace(mir < 0 ? gl.CW : gl.CCW);
      gl.enable(gl.CULL_FACE);
      var all = parts.concat(lids, around).filter(function (q) { return !(day && q.night) && !(q.side && q.y < (q.side > 1 ? -3.8 : -8.5)); });
      if (mir > 0) solids = all;
      if (mir > 0 && !lite) {                                  // depth first, so that hidden walls are never painted
        var w = pDepth.u; gl.useProgram(pDepth.p); gl.uniformMatrix4fv(w.VP, false, cam.VP); gl.uniform1f(w.mir, mir); gl.colorMask(false, false, false, false);
        for (i = 0; i < all.length; i++) { p = all[i]; gl.uniform3f(w.T, p.x, p.y, p.z); gl.bindVertexArray(p.m.a); gl.drawArrays(gl.TRIANGLES, 0, p.m.n); }
        gl.colorMask(true, true, true, true); gl.useProgram(pSolid.p); gl.depthFunc(gl.LEQUAL);
      }
      for (i = 0; i < all.length; i++) {
        p = all[i];
        gl.uniform3f(u.T, p.x, p.y, p.z); gl.uniform1f(u.lit, p.litNow); gl.uniform1f(u.hot, p.hot); gl.uniform1f(u.H, p.h);
        gl.bindVertexArray(p.m.a); gl.drawArrays(gl.TRIANGLES, 0, p.m.n);
      }
      gl.depthFunc(gl.LESS);
      if (signSides && signOn > .5) {
        p = ROOF; gl.uniform3f(u.T, p.x, p.y, p.z); gl.uniform1f(u.lit, 1); gl.uniform1f(u.hot, 0); gl.uniform1f(u.H, 100);
        gl.bindVertexArray(signSides.a); gl.drawArrays(gl.TRIANGLES, 0, signSides.n);
      }
      gl.disable(gl.CULL_FACE);
      if (mir > 0) { drawGround(); backdrop(); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      // pictures on the back walls first, then the glass in front of them, then the signs
      drawTex(mir, false);
      u = pGlass.u; gl.useProgram(pGlass.p);
      gl.uniformMatrix4fv(u.VP, false, cam.VP); gl.uniform3fv(u.eye, cam.eye); gl.uniform1f(u.mir, mir); gl.uniform3fv(u.acc, acc); bind(3, sky.t, u.sky); daylight(u);
      for (i = 0; i < parts.length; i++) {
        p = parts[i]; if (!p.g) continue;
        gl.uniform3f(u.T, p.x, p.y, p.z); gl.uniform1f(u.lit, p.litNow); gl.uniform1f(u.hot, p.hot); gl.uniform1f(u.H, p.h);
        gl.bindVertexArray(p.g.a); gl.drawArrays(gl.TRIANGLES, 0, p.g.n);
      }
      drawTex(mir, true);
      gl.depthMask(true); gl.disable(gl.BLEND); gl.frontFace(gl.CCW);
    }
    // How far away everything is, drawn once more in a small picture. (Taking it out of the big one is six times as much work for the graphics card)
    function depthPicture() {
      var u = pDepth.u, put = function (v, p) { gl.uniform3f(u.T, p.x, p.y, p.z); gl.bindVertexArray(v.a); gl.drawArrays(gl.TRIANGLES, 0, v.n); };
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt.df); gl.viewport(0, 0, rt.ao.w, rt.ao.h);
      gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE);
      gl.useProgram(pDepth.p); gl.uniformMatrix4fv(u.VP, false, cam.VP); gl.uniform1f(u.mir, 1);
      solids.forEach(function (p) { put(p.m, p); });
      gl.disable(gl.CULL_FACE); put(ground, { x: 0, y: 0, z: 0 }); gl.disable(gl.DEPTH_TEST);
    }
    function drawGround() {
      var u = pGround.u; gl.useProgram(pGround.p);
      gl.uniformMatrix4fv(u.VP, false, cam.VP); gl.uniform3f(u.T, 0, 0, 0); gl.uniform1f(u.mir, 1); gl.uniform1f(u.refl, mirror ? 1 : 0);
      gl.uniform3fv(u.eye, cam.eye); gl.uniform2f(u.res, pw, ph); bind(3, sky.t, u.sky); daylight(u); bind(4, rt.mirror.t, u.mirror);
      gl.bindVertexArray(ground.a); gl.drawArrays(gl.TRIANGLES, 0, ground.n);
    }
    function backdrop() {                                       // only where nothing else was drawn
      var u = pBg.u, V = cam.V;
      gl.useProgram(pBg.p); gl.depthFunc(gl.LEQUAL); bind(3, sky.t, u.sky); daylight(u);
      gl.uniform3f(u.cx, V[0], V[4], V[8]); gl.uniform3f(u.cy, V[1], V[5], V[9]); gl.uniform3f(u.cz, -V[2], -V[6], -V[10]); gl.uniform4fv(u.lens, cam.lens);
      gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS);
    }
    function drawTex(mir, sign) {
      var u = pTex.u, p; gl.useProgram(pTex.p);
      gl.uniformMatrix4fv(u.VP, false, cam.VP); gl.uniform1f(u.mir, mir); gl.uniform1f(u.fade, 1);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlasTex); gl.uniform1i(u.tex, 0);
      if (sign) signs.forEach(function (v) {
        if (signOn < .01) return;
        p = ROOF; gl.uniform3f(u.T, p.x, p.y, p.z); gl.uniform1f(u.gain, (.20 + .80 * signOn) * v.gain * (day ? 1.32 : 1)); gl.uniform1f(u.fade, clamp(signOn * 2, 0, 1));
        gl.bindVertexArray(v.v.a); gl.drawArrays(gl.TRIANGLES, 0, v.v.n);
      });
      else texVaos.forEach(function (v, i) {
        if (!v) return;
        p = parts[i]; gl.uniform3f(u.T, p.x, p.y, p.z); gl.uniform1f(u.gain, (day ? .5 : .95) * p.litNow);
        gl.bindVertexArray(v.a); gl.drawArrays(gl.TRIANGLES, 0, v.n);
      });
    }
    function pass(prog, dst, set) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null);
      gl.viewport(0, 0, dst ? dst.w : fw, dst ? dst.h : fh);
      gl.useProgram(prog.p); set(prog.u);
      gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function bind(unit, tex, loc) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unit); }

    function render() {
      var shade = depthOk && quality > .6; mirror = quality > .6;
      gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST);
      sunSees();
      // While the building only sways, or when the graphics card needs all its time for a movement, the mirror picture and the soft shadows take turns: one in every frame
      var calm = !fresh && (quick || (intro >= 1 && opened < 0 && !drag)), odd = (turn = !turn); if (intro >= 1 || quick) fresh = Math.max(0, fresh - 1);
      if (mirror && (odd || !calm)) {                           // the scene upside down, for the damp ground
        gl.bindFramebuffer(gl.FRAMEBUFFER, rt.mirror.f); gl.viewport(0, 0, rt.mirror.w, rt.mirror.h);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
        drawFloors(-1);
        gl.bindTexture(gl.TEXTURE_2D, rt.mirror.t); gl.generateMipmap(gl.TEXTURE_2D);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt.ms); gl.viewport(0, 0, pw, ph);
      gl.clearColor(.004, .008, .02, 1); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
      drawFloors(1);
      gl.disable(gl.DEPTH_TEST);

      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rt.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, rt.full.f);
      gl.blitFramebuffer(0, 0, pw, ph, 0, 0, pw, ph, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      if (shade && (!odd || !calm)) {
        depthPicture();
        pass(pAo, rt.ao, function (u) { bind(5, rt.dep, u.dep); gl.uniform4fv(u.lens, cam.lens); gl.uniform2f(u.px, 1 / rt.ao.w, 1 / rt.ao.h); });
        pass(pAoBlur, rt.ao2, function (u) { bind(0, rt.ao.t, u.tex); gl.uniform2f(u.px, 1 / rt.ao.w, 1 / rt.ao.h); });
      }
      pass(pBright, rt.a4, function (u) { bind(0, rt.full.t, u.tex); });
      [[rt.a4, rt.b4], [rt.a8, rt.b8]].forEach(function (pr, k) {
        if (k) pass(pBlur, pr[0], function (u) { bind(0, rt.a4.t, u.tex); gl.uniform2f(u.dir, 1 / rt.a4.w, 0); });
        for (var r = 0; r < 2; r++) {
          pass(pBlur, pr[1], function (u) { bind(0, pr[0].t, u.tex); gl.uniform2f(u.dir, (r + 1) / pr[0].w, 0); });
          pass(pBlur, pr[0], function (u) { bind(0, pr[1].t, u.tex); gl.uniform2f(u.dir, 0, (r + 1) / pr[0].h); });
        }
      });
      pass(pFinal, rt.ldr, function (u) { bind(5, rt.ao2.t, u.ao); gl.uniform1f(u.shade, shade ? .9 : 0); bind(0, rt.full.t, u.tex); bind(1, rt.a4.t, u.b1); bind(2, rt.a8.t, u.b2); gl.uniform1f(u.bloom, day ? .22 : 1); gl.uniform1f(u.day, day); gl.uniform1f(u.veil, opt.veil === false ? 0 : 1 - .85 * cam.open); gl.uniform4f(u.stg, stage.x, stage.y, stage.w, stage.h); gl.uniform2f(u.vw, 1, stage.w > .7 ? 1.15 : .45); });
      pass(pAa, null, function (u) { bind(0, rt.ldr.t, u.tex); gl.uniform2f(u.px, 1 / pw, 1 / ph); gl.uniform1f(u.crisp, pw < fw * .98 ? .55 : .18); });
    }

    /* ---------- loop ---------- */
    function frame(t) {
      if (!running) return;
      var going = intro < 1 || opened >= 0 || !!drag || (last - orbit.back < 400 && orbit.back > 0) || (Math.abs(orbit.dy) > 1 && t - orbit.back > 5000);
      if (quick !== (going && weak !== false)) {
        quick = !quick; resize();
        if (!quick && rush > 27 && fast > .55) { fast = .55; quick = true; resize(); quick = false; resize(); }      // that was not smooth: still fewer pixels the next time, made ready now
        frames = slow = rush = 0;
      }
      if (weak && !going && !fresh && t - last < (lite ? 30 : 25)) { requestAnimationFrame(frame); return; }
      if (stood > .15 && opened >= 0 && !fresh) { last = t; requestAnimationFrame(frame); return; }        // the opened floor stands still until its first photo is ready
      var dt = clamp((t - last) / 1000 || .016, 0, .05), real = t - last; last = t;
      clock += dt; stood = opened >= 0 && openT >= 1 ? stood + dt : 0;
      if (intro < 1) intro = Math.min(1, intro + dt / 2.6);
      if (opened >= 0 && openT < 1) openT = Math.min(1, openT + dt / openDur);
      if (!drag && (orbit.dy || orbit.dp) && t - orbit.back > 5000) { orbit.dy *= Math.exp(-dt * 1.2); orbit.dp *= Math.exp(-dt * 1.2); }
      layout();
      signOn = opened >= 0 ? Math.max(0, signOn - dt * 4) : lerp(signOn, clamp(intro * 2.2 - 1.2, 0, 1), 1 - Math.exp(-dt * 5));
      var k = 1 - Math.exp(-dt * 7);
      parts.concat(lids).forEach(function (p) {
        var i = p.of;
        p.y = opened >= 0 || p.drop <= .01 ? lerp(p.y, p.ty, opened >= 0 ? 1 - Math.exp(-dt * 12) : k) : p.ty + p.drop;
        if (p.drop > .01) p.y = p.ty + p.drop;
        p.z = lerp(p.z, p.tz, opened >= 0 ? 1 - Math.exp(-dt * 12) : k);
        var on = clamp(intro * 2.6 - 1.3 - i * .09, 0, 1), focus = i === hot || i === opened;
        p.litNow = lerp(p.litNow, on * (focus ? p.lit * 1.15 : p.lit), k);
        p.hot = lerp(p.hot, focus && i < N ? (opened >= 0 ? .15 : 1) : 0, k);
      });
      camera();
      around.forEach(function (w) {
        w.litNow = lerp(w.litNow, clamp(intro * 2, 0, 1), k);
        if (!w.side) return;
        var a = (cam.yaw + 540) % 360 - 180, hide = w.side > 1 ? opened === 2 : a > 48 && a < 172;
        w.y = lerp(w.y, hide ? (w.side > 1 ? -4 : -9) : 0, 1 - Math.exp(-dt * 4));
      });
      render();
      fire('frame');
      if (opened >= 0 && openT >= 1 && openDone) { var d = openDone; openDone = null; d(); }
      late = real > 120 ? late + 1 : 0;                         // one hiccup does not count
      if (real > 5) tick = Math.min(tick + .02, real);
      if (real > 0 && (real < 120 || late > 6)) {
        if (going) { if (!stood) rush = lerp(rush || real, real, .06); }
        else {
          slow = lerp(slow || real, real, .05); frames++;
          if (weak === null) {                                  // the first moments of standing still show what this graphics card can do
            if (frames > 50) { weak = slow > Math.max(18.5, tick * 1.15); frames = slow = 0; }
          } else if (!weak) {
            if (frames > 90 && slow > Math.max(19.5, tick * 1.2)) { weak = true; frames = slow = 0; }
          } else if (frames > (lite ? 45 : 60) && slow > (lite ? 42 : 40) && quality > .55) { quality = quality > .9 ? .85 : quality > .8 ? .7 : .55; frames = slow = 0; resize(); }
          else if (!lite && frames > 300 && slow < 35 && tried < 2) { tried++; weak = null; quality = 1; frames = slow = 0; resize(); }      // perhaps the computer was only busy with something else
        }
      }
      requestAnimationFrame(frame);
    }
    function fire(n, a) { (listeners[n] || []).forEach(function (fn) { fn(a); }); }

    /* ---------- touch: drag turns the building, a tap picks a floor ---------- */
    function pick(x, y) {
      var best = -1, bd = 1e9;
      for (var i = 0; i < N; i++) {
        var p = parts[i], pts = [];
        var B = p.box; [B[0], B[1]].forEach(function (a) { [B[2], B[3]].forEach(function (b) { [B[4], B[5]].forEach(function (c) { pts.push(project([a + p.x, b + p.y, c + p.z])); }); }); });
        var xs = pts.map(function (q) { return q[0]; }), ys = pts.map(function (q) { return q[1]; });
        var x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), mid = i ? project([CX, p.y + p.h * .5, ZI])[1] : (Math.min.apply(0, ys) + Math.max.apply(0, ys)) / 2;
        if (x < x0 - 10 || x > x1 + 10 || y < Math.min.apply(0, ys) || y > Math.max.apply(0, ys)) continue;
        var d = Math.abs(y - mid); if (d < bd) { bd = d; best = i; }
      }
      return best;
    }
    function local(e) { var r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    canvas.addEventListener('pointerdown', function (e) {
      if (opened >= 0) return;
      drag = { x: e.clientX, y: e.clientY, dy: orbit.dy, dp: orbit.dp, far: 0 };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag) { if (e.pointerType === 'mouse' && opened < 0) { var q = local(e), i = pick(q[0], q[1]); canvas.style.cursor = i >= 0 ? 'pointer' : 'grab'; fire('hover', i); } return; }
      var mx = e.clientX - drag.x, my = e.clientY - drag.y;
      drag.far = Math.max(drag.far, Math.abs(mx) + Math.abs(my));
      orbit.dy = drag.dy - mx * .32; orbit.dp = clamp(drag.dp + my * .16, -3, 50);
      if (drag.far > 10) fire('turn');
    });
    function up(e) {
      if (!drag) return;
      var tap = drag.far < 10 && e.type === 'pointerup'; drag = null; orbit.back = last;
      if (tap) { var q = local(e), i = pick(q[0], q[1]); if (i >= 0) fire('pick', i); }
    }
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', function () { if (!drag) fire('hover', -1); });

    var api = {
      on: function (n, fn) { (listeners[n] = listeners[n] || []).push(fn); return api; },
      start: function () { if (running) return; running = true; resize(); last = performance.now(); requestAnimationFrame(frame); },
      stop: function () { running = false; },
      resize: resize,
      setStage: function (s) { stage = s; resize(); },
      highlight: function (i) { hot = i; },
      open: function (i, done) { if (opened >= 0) return; opened = i; openT = 0; openDone = done; hot = -1; intro = 1; },
      reset: function () { opened = -1; openT = 0; openDone = null; hot = -1; orbit.dy = orbit.dp = 0; fresh = 8; },
      // where the line to the button of a floor begins: side 1 / -1 the right-most or left-most point of it on the screen, 0 a point on its front
      anchor: function (i, side) {
        var p = parts[i], best = null;
        if (!cam.VP) return null;
        if (!side) { var P0 = i === 0 ? [F(9.6, OT + 1.2)[0], .04, F(9.6, OT + 1.2)[1]] : i === 1 ? [(DOOR[0] + DOOR[1]) / 2, HG * .62, ZW + .1] : [12.4, HU * .5, ZG + .1]; return project([P0[0] + p.x, P0[1] + p.y, P0[2] + p.z]); }
        (i ? [[XL, ZW], [XR, ZG + .04], [XR, ZB], [XL, ZB]] : [F(TB, OT + 1.2), F(TR + 1.08, OT + 1.2)]).forEach(function (c) {
          var q = project([c[0] + p.x, p.y + p.h * .5, c[1] + p.z]);
          if (!best || (side < 0 ? q[0] < best[0] : q[0] > best[0])) best = q;
        });
        return best;
      },
      ready: function () { return intro >= .55; },
      // Day or night. While the building is on the screen the old picture stays in front and fades away over the new one.
      setDay: function (on) {
        on = on ? 1 : 0;
        if (on === day) return api;
        if (running && !opt.still && cam.VP && canvas.parentNode) {
          render();
          var old = document.createElement('canvas'), k = Math.min(1, 1600 / fw); old.width = Math.round(fw * k); old.height = Math.round(fh * k);
          old.getContext('2d').drawImage(canvas, 0, 0, old.width, old.height);
          old.className = 'k-building k-was'; canvas.parentNode.insertBefore(old, canvas.nextSibling);
          old.getBoundingClientRect(); requestAnimationFrame(function () { requestAnimationFrame(function () { old.classList.add('gone'); }); }); setTimeout(function () { old.remove(); }, 1300);
        }
        day = on; paintSky(); fresh = 8;
        return api;
      },
      isDay: function () { return !!day; },
      info: function () { return { quality: quality, ms: slow, hdr: hdr, size: [pw, ph], canvas: [fw, fh], shade: !!depthOk, weak: weak, moving: fast }; }
    };
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); running = false; fire('lost'); });
    return api;
  }

  window.Building3D = { create: create, build: build };
})();
