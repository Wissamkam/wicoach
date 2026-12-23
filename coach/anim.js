// Mannequin 3D sans visage et ses machines, vu de face et de profil. Glisser pour tourner.
// Repère (cm) : x = droite de la personne, y = haut, z = devant elle.
window.DEMO = (() => {
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => mul(a, 1 / (Math.hypot(...a) || 1)), mix = (a, b, t) => add(a, mul(sub(b, a), t));
  const orth = (v, u, fallback) => { let o = sub(v, mul(u, dot(v, u))); if (Math.hypot(...o) < 2) o = sub(fallback, mul(u, dot(fallback, u))); if (Math.hypot(...o) < .1) o = [0, 0, 1]; return unit(o); };

  /* ---------- formes : chaque forme connaît ses points 3D et sa profondeur ---------- */
  const C = { body: '#c3cede', edge: '#46546b', line: '#6b7a92', main: '#e5352b', help: '#ff9a1f', frame: '#39424f', steel: '#8d98a8', pad: '#161b24', weight: '#20262f', cable: '#1d232d', head: '#cdd6e4' };
  const cap = (a, b, ra, rb, color = C.body, extra = {}) => ({ t: 'cap', p: [a, b], ra, rb, color, ...extra });
  const beam = (a, b, r = 2.4, color = C.frame) => { const n = Math.max(1, Math.ceil(Math.hypot(...sub(b, a)) / 22)); return Array.from({ length: n }, (_, i) => cap(mix(a, b, i / n), mix(a, b, (i + 1) / n), r, r, color, { flat: true })); };
  const cable = (a, b) => beam(a, b, .7, C.cable);
  const box = (c, w, h, d, tilt = 0, color = C.pad) => { const a = tilt * Math.PI / 180, ay = [0, Math.cos(a), Math.sin(a)], az = [0, -Math.sin(a), Math.cos(a)]; const p = []; for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) p.push(add(c, add([i * w / 2, 0, 0], add(mul(ay, j * h / 2), mul(az, k * d / 2))))); return [{ t: 'hull', p, color, edge: '#000' }]; };
  const disc = (c, r, axis, color = C.weight) => { const u = unit(axis), v = unit(cross(u, Math.abs(u[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), w = cross(u, v), p = []; for (const s of [-2.6, 2.6]) for (let i = 0; i < 14; i++) { const a = i / 14 * 2 * Math.PI; p.push(add(add(c, mul(u, s)), add(mul(v, Math.cos(a) * r), mul(w, Math.sin(a) * r)))); } return [{ t: 'hull', p, color, edge: '#8d98a8' }, cap(add(c, mul(u, -3)), add(c, mul(u, 3)), 2, 2, C.steel, { flat: true })]; };
  const dumbbell = (at, axis = [1, 0, 0]) => { const u = unit(axis); return [...beam(add(at, mul(u, -8)), add(at, mul(u, 8)), 1.5, C.steel), ...disc(add(at, mul(u, -9)), 7, u), ...disc(add(at, mul(u, 9)), 7, u)]; };
  const barbell = (a, b, r = 15, over = 26) => { const u = unit(sub(b, a)), e1 = add(a, mul(u, -over)), e2 = add(b, mul(u, over)); return [...beam(e1, e2, 1.6, C.steel), ...disc(add(e1, mul(u, 5)), r, u), ...disc(add(e2, mul(u, -5)), r, u)]; };
  const post = (x, z, top) => [...beam([x, 0, z], [x, top, z], 3), ...box([x, 2, z], 16, 4, 26, 0, C.frame)];
  const seat = (y, z, w = 34, d = 30) => [...box([0, y - 10, z], w, 6, d), ...beam([0, 0, z], [0, y - 13, z], 3), ...beam([-24, 2, z], [24, 2, z], 2.5)];
  const stack = (x, z, h = 60) => box([x, h / 2 + 6, z], 20, h, 9, 0, C.weight);
  const tower = (x, z, top = 190) => [...post(x, z, top), ...stack(x, z - 7), ...disc([x, top, z], 6, [1, 0, 0], C.steel)];
  const both = (j, k) => [j[k], j['l' + k]];
  const mid = (j, k) => mix(j[k], j['l' + k], .5);

  /* ---------- poses ---------- */
  const SIDE = ['S', 'E', 'W', 'Hp', 'K', 'A', 'T'];
  const full = p => { const j = { ...p }; SIDE.forEach(k => { if (!j['l' + k]) j['l' + k] = [-j[k][0], j[k][1], j[k][2]]; }); return j; };
  const M = {};
  const mv = (name, a, b, gear, o = {}) => { const A = full(a), B = full({ ...a, ...b }); M[name] = { pose: o.pose || (t => Object.fromEntries(Object.keys(A).map(k => [k, mix(A[k], B[k], t)]))), gear: gear || (() => []), ...o }; };
  const stand = { H: [0, 164, 1], C: [0, 147, 0], P: [0, 95, 0], S: [19, 142, 0], E: [24, 113, -1], W: [26, 86, 3], Hp: [10, 95, 0], K: [11, 51, 1], A: [12, 9, 0], T: [13, 3, 13] };
  const sit = { H: [0, 122, 1], C: [0, 106, 0], P: [0, 54, 0], S: [19, 101, 0], E: [26, 73, 2], W: [26, 55, 16], Hp: [11, 54, 2], K: [14, 54, 42], A: [15, 10, 45], T: [16, 4, 58] };

  const push = (w, e) => [
    { H: [0, 62, 80], C: [0, 52, 62], P: [0, 36, 8], S: [19, 50, 58], E: [(w + 19) / 2 + e, 27, 56], W: [w, 3, 58], Hp: [10, 36, 8], K: [10, 24, -36], A: [10, 13, -76], T: [10, 3, -82] },
    { H: [0, 28, 82], C: [0, 19, 64], P: [0, 16, 8], S: [19, 18, 60], E: [w + e + 10, 24, 36], Hp: [10, 16, 8], K: [10, 13, -36], A: [10, 11, -76] }];
  mv('pushup', ...push(6, 8));
  mv('pushwide', ...push(42, 6));
  mv('plank', { H: [0, 40, 78], C: [0, 34, 60], P: [0, 27, 8], S: [18, 33, 56], E: [18, 4, 56], W: [8, 4, 82], Hp: [10, 27, 8], K: [10, 19, -36], A: [10, 13, -76], T: [10, 3, -82] }, { C: [0, 36, 60], P: [0, 29, 8], Hp: [10, 29, 8], H: [0, 42, 78] });
  mv('dips', { ...stand, H: [0, 168, 6], C: [0, 150, 4], P: [0, 98, -2], S: [22, 145, 3], E: [28, 119, 1], W: [29, 93, 4], Hp: [10, 98, -2], K: [10, 57, 0], A: [9, 40, -32], T: [9, 36, -40] },
    { H: [0, 142, 28], C: [0, 123, 20], P: [0, 74, -6], S: [22, 118, 18], E: [32, 112, -12], Hp: [10, 74, -6], K: [10, 36, 4], A: [9, 24, -30], T: [9, 20, -38] },
    () => [-29, 29].flatMap(x => [...beam([x, 90, -24], [x, 90, 30], 2.6, C.steel), ...beam([x, 0, -20], [x, 90, -20]), ...beam([x, 0, 26], [x, 90, 26])]));

  const bench = () => [...box([0, 40, 2], 30, 8, 28), ...box([0, 64, -34], 30, 8, 62, 45), ...beam([0, 0, 6], [0, 37, 6], 3), ...beam([0, 0, -34], [0, 57, -34], 3), ...beam([-22, 2, 6], [22, 2, 6]), ...beam([-22, 2, -34], [22, 2, -34])];
  const inc = [{ H: [0, 106, -52], C: [0, 93, -41], P: [0, 52, -5], S: [20, 89, -36], E: [23, 115, -33], W: [23, 141, -28], Hp: [11, 52, -3], K: [20, 53, 33], A: [23, 10, 40], T: [25, 4, 53] },
    { E: [42, 74, -30], W: [38, 101, -24] }];
  mv('incline', ...inc, j => [...bench(), ...barbell(j.lW, j.W), ...post(-50, -52, 120), ...post(50, -52, 120)]);
  mv('inclinedb', ...inc, j => [...bench(), ...dumbbell(j.W), ...dumbbell(j.lW)]);
  const flat = () => [...box([0, 40, -18], 28, 8, 98), ...beam([0, 0, 24], [0, 37, 24], 3), ...beam([0, 0, -58], [0, 37, -58], 3), ...beam([-22, 2, 24], [22, 2, 24]), ...beam([-22, 2, -58], [22, 2, -58])];
  mv('flyflat', { H: [0, 56, -57], C: [0, 53, -40], P: [0, 51, 10], S: [20, 55, -34], E: [23, 82, -32], W: [8, 108, -30], Hp: [11, 51, 12], K: [22, 52, 50], A: [25, 9, 56], T: [27, 4, 69] },
    { E: [45, 45, -31], W: [64, 62, -30] }, j => [...flat(), ...dumbbell(j.W, [0, 0, 1]), ...dumbbell(j.lW, [0, 0, 1])]);

  mv('butterfly', { ...sit, E: [47, 97, -4], W: [52, 114, 16] }, { E: [24, 96, 30], W: [7, 111, 40] }, j => [...seat(54, 0), ...box([0, 82, -14], 26, 56, 8), ...post(0, -28, 158),
    ...[['W', 1], ['lW', -1]].flatMap(([k, s]) => [...beam([s * 8, 156, -26], [j[k][0], 156, j[k][2]], 2.6), ...beam([j[k][0], 156, j[k][2]], [j[k][0], 122, j[k][2]], 2.6), ...beam([j[k][0], 122, j[k][2]], [j[k][0], 98, j[k][2]], 2.8, C.pad)]), ...stack(0, -40)]);
  const press = { ...sit, E: [39, 91, 5], W: [36, 119, 8] };
  mv('press', press, { E: [26, 132, 3], W: [13, 160, 2] }, j => [...seat(54, 0), ...box([0, 84, -14], 28, 60, 8), ...dumbbell(j.W), ...dumbbell(j.lW)]);
  mv('crossover', { ...stand, C: [0, 145, 9], H: [0, 162, 13], S: [20, 141, 8], E: [46, 135, -2], W: [70, 126, 8] }, { E: [30, 114, 20], W: [6, 94, 38] }, j => [...tower(-95, -8), ...tower(95, -8), ...cable([95, 190, -8], j.W), ...cable([-95, 190, -8], j.lW), ...disc(j.W, 3.5, [0, 0, 1], C.pad), ...disc(j.lW, 3.5, [0, 0, 1], C.pad)]);
  mv('lateral', { ...stand, E: [25, 113, 1], W: [28, 85, 5] }, { E: [48, 139, 3], W: [75, 140, 9] }, j => [...dumbbell(j.W, [0, 0, 1]), ...dumbbell(j.lW, [0, 0, 1])]);
  mv('pushdown', { ...stand, C: [0, 145, 8], H: [0, 162, 11], S: [19, 140, 7], E: [18, 112, 4], W: [10, 134, 24] }, { W: [13, 85, 15] }, j => [...tower(0, 62, 195), ...cable([0, 195, 62], mid(j, 'W')), ...beam(add(j.W, [6, 0, 0]), add(j.lW, [-6, 0, 0]), 1.8, C.steel)]);

  const pull = w => [{ H: [0, 168, 2], C: [0, 152, 0], P: [0, 100, 4], S: [20, 150, 0], E: [w * .7 + 8, 178, 0], W: [w, 205, 0], Hp: [10, 100, 4], K: [11, 58, 7], A: [9, 32, -26], T: [9, 26, -33] },
    { H: [0, 214, 6], C: [0, 197, 2], P: [0, 145, 4], S: [20, 194, 2], E: [w + 12, 170, 4], Hp: [10, 145, 4], K: [11, 103, 7], A: [9, 77, -26], T: [9, 71, -33] }];
  const rig = () => [...post(-72, 0, 208), ...post(72, 0, 208), ...beam([-72, 207, 0], [72, 207, 0], 2.4, C.steel)];
  mv('pullup', ...pull(42), rig, { back: true });
  mv('chinup', ...pull(14), rig);
  const lat = (a, b) => [{ ...sit, H: [0, 122, -3], E: a[0], W: a[1] }, { E: b[0], W: b[1], C: [0, 105, -7], S: [19, 100, -6], H: [0, 121, -9] }];
  const latGear = half => j => [...seat(54, 0), ...box([0, 68, 30], 40, 9, 11), ...post(0, 58, 205), ...beam([0, 205, 58], [0, 205, 10], 3), ...stack(0, 72, 80), ...cable([0, 205, 12], mix(mid(j, 'W'), [0, mid(j, 'W')[1] + 6, mid(j, 'W')[2]], 1)), ...beam([-half, j.W[1] + 6, j.W[2]], [half, j.W[1] + 6, j.W[2]], 1.8, C.steel)];
  mv('pulldown', ...lat([[34, 137, 5], [42, 170, 8]], [[37, 74, -8], [34, 111, 12]]), latGear(52), { back: true });
  mv('pulltri', ...lat([[15, 136, 12], [6, 166, 16]], [[19, 75, -8], [6, 106, 20]]), latGear(10), { back: true });

  const curl = [{ ...stand, E: [23, 112, 0], W: [25, 84, 7] }, { W: [21, 134, 22] }];
  mv('hammer', ...curl, j => [...dumbbell(j.W, [0, 0, 1]), ...dumbbell(j.lW, [0, 0, 1])]);
  mv('curl', ...curl, j => barbell(j.lW, j.W, 13, 22));

  mv('row', { H: [0, 108, 8], C: [0, 93, 0], P: [0, 43, -20], S: [19, 89, -1], E: [17, 74, 22], W: [7, 69, 45], Hp: [11, 43, -20], K: [15, 57, 18], A: [15, 34, 56], T: [16, 46, 62] },
    { H: [0, 113, -26], C: [0, 96, -27], S: [19, 91, -25], E: [23, 66, -34], W: [8, 66, -5] },
    j => [...box([0, 33, -18], 30, 8, 44), ...beam([0, 0, -18], [0, 30, -18], 3), ...box([0, 36, 66], 40, 34, 5, -20, C.frame), ...tower(0, 108, 90), ...cable([0, 52, 106], mid(j, 'W')), ...beam(j.W, j.lW, 2, C.steel)]);
  mv('shrug', { H: [0, 133, 26], C: [0, 119, 14], P: [0, 80, -22], S: [20, 110, 17], E: [23, 84, 20], W: [23, 58, 22], Hp: [11, 80, -22], K: [13, 45, -30], A: [13, 9, -46], T: [14, 4, -34] },
    { S: [17, 117, 7], E: [20, 91, 10], W: [20, 65, 12] }, j => [...box([0, 92, 4], 28, 66, 8, 45), ...beam([0, 0, 14], [0, 78, 14], 3), ...beam([-22, 2, 14], [22, 2, 14]), ...dumbbell(j.W, [0, 0, 1]), ...dumbbell(j.lW, [0, 0, 1])]);
  mv('rear', { ...sit, E: [19, 101, 26], W: [7, 103, 50] }, { E: [45, 102, -3], W: [70, 103, -6] }, j => [...seat(54, -2), ...box([0, 84, 15], 18, 34, 8), ...post(0, 62, 135), ...beam([0, 135, 62], [0, 135, 50], 2.6), ...cable([0, 135, 52], j.W), ...cable([0, 135, 52], j.lW), ...stack(0, 76), ...disc(j.W, 3.5, [1, 0, 0], C.pad), ...disc(j.lW, 3.5, [1, 0, 0], C.pad)], { back: true });
  mv('pullover', { ...stand, H: [0, 160, 24], C: [0, 144, 15], P: [0, 95, -4], S: [19, 140, 14], E: [18, 156, 40], W: [14, 168, 62], Hp: [10, 95, -4], K: [12, 52, 3] }, { E: [23, 113, 6], W: [23, 87, 12] },
    j => [...tower(0, 96, 195), ...cable([0, 195, 94], mid(j, 'W')), ...beam(add(j.W, [6, 0, 0]), add(j.lW, [-6, 0, 0]), 1.8, C.steel)]);

  // vélo : les pédales tournent, les genoux suivent
  const knee = (hip, ankle) => { const d = sub(ankle, hip), l = Math.min(Math.hypot(...d), 86), m = mix(hip, ankle, .5), h = Math.sqrt(Math.max(0, 43 * 43 - l * l / 4)); return add(m, mul(orth([0, .4, 1], unit(d), [0, 1, 0]), h)); };
  const crank = a => [0, 36 + 15 * Math.sin(a), 14 + 15 * Math.cos(a)];
  mv('bike', stand, {}, (j, p) => { const a = p * 2 * Math.PI, r = add(crank(a), [13, -7, 0]), l = add(crank(a + Math.PI), [-13, -7, 0]); return [...disc([0, 36, 14], 17, [1, 0, 0], C.frame), ...beam([r[0], r[1], r[2]], [0, 36, 14], 1.8, C.steel), ...beam([l[0], l[1], l[2]], [0, 36, 14], 1.8, C.steel), ...beam([0, 36, 14], [0, 86, -14], 3), ...box([0, 82, -16], 16, 5, 22), ...beam([0, 36, 14], [0, 108, 50], 3), ...beam([-22, 108, 46], [22, 108, 46], 2, C.pad), ...beam([0, 36, 14], [0, 5, -30], 3), ...beam([0, 36, 14], [0, 5, 55], 3), ...beam([-22, 3, -30], [22, 3, -30]), ...beam([-22, 3, 55], [22, 3, 55])]; }, {
    spin: true,
    pose: p => { const a = p * 2 * Math.PI, Hp = [10, 89, -13], lHp = [-10, 89, -13], A = add(crank(a), [12, 4, -4]), lA = add(crank(a + Math.PI), [-12, 4, -4]); return full({ H: [0, 146, 28], C: [0, 132, 17], P: [0, 89, -14], S: [19, 128, 16], E: [22, 110, 29], W: [19, 108, 46], Hp, lHp, A, lA, K: knee(Hp, A), lK: knee(lHp, lA), T: add(A, [0, -5, 12]), lT: add(lA, [0, -5, 12]) }); }
  });

  const chair = back => [...seat(64, -4, 34, 40), ...box([0, 96, -24 + back], 30, 62, 8, -10)];
  const roller = (j, dz) => [...beam(add(j.A, [7, 0, dz]), add(j.lA, [-7, 0, dz]), 5.5, C.pad)];
  const lever = (j, x, dz) => [...beam([x, 60, 30], [x, j.A[1], j.A[2] + dz], 2.4), ...beam([x, j.A[1], j.A[2] + dz], [0, j.A[1], j.A[2] + dz], 2)];
  const seated = { ...sit, H: [0, 130, -20], C: [0, 114, -17], P: [0, 63, -10], S: [19, 109, -16], E: [27, 84, -12], W: [25, 60, 0], Hp: [11, 63, -8], K: [13, 63, 33], A: [13, 21, 35], T: [14, 17, 48] };
  const ext = { A: [13, 62, 74], T: [14, 74, 76] };
  mv('legext', seated, ext, j => [...chair(0), ...roller(j, 7), ...lever(j, 24, 7), ...stack(0, -46)]);
  mv('legcurlsit', { ...seated, ...ext }, { A: [13, 25, 19], T: [14, 17, 30] }, j => [...chair(0), ...roller(j, -7), ...lever(j, 24, -7), ...box([0, 76, 24], 34, 8, 12), ...stack(0, -46)]);
  mv('legcurl', { H: [0, 74, 66], C: [0, 67, 49], P: [0, 68, 0], S: [19, 66, 45], E: [27, 48, 52], W: [20, 40, 66], Hp: [10, 68, 0], K: [11, 66, -42], A: [11, 65, -84], T: [11, 56, -90] }, { A: [11, 105, -52], T: [11, 115, -60] },
    j => [...box([0, 56, 18], 30, 9, 80), ...box([0, 55, -34], 30, 9, 18), ...beam([0, 0, 40], [0, 52, 40], 3), ...beam([0, 0, -28], [0, 52, -28], 3), ...beam([-22, 2, 40], [22, 2, 40]), ...beam([-22, 2, -28], [22, 2, -28]), ...beam(add(j.A, [6, 8, 0]), add(j.lA, [-6, 8, 0]), 5.5, C.pad), ...beam([22, 58, -42], add(j.A, [12, 8, 0]), 2.4)]);
  mv('squat', { ...stand, E: [36, 118, -10], W: [30, 143, -10], T: [15, 3, 13] }, { H: [0, 116, 14], C: [0, 100, 6], P: [0, 52, -22], S: [19, 96, 4], E: [35, 74, -8], W: [30, 98, -6], Hp: [11, 52, -22], K: [21, 50, 18], A: [17, 9, 0] },
    j => [...barbell(add(j.lS, [-6, 5, -10]), add(j.S, [6, 5, -10]), 19, 34), ...post(-62, -16, 150), ...post(62, -16, 150)]);
  mv('crunch', { ...sit, H: [0, 124, -12], C: [0, 108, -10], S: [19, 103, -9], E: [23, 90, 8], W: [11, 112, 2] }, { H: [0, 100, 32], C: [0, 92, 18], S: [19, 88, 16], E: [23, 72, 32], W: [11, 94, 34] },
    j => [...seat(54, 0), ...post(0, -30, 140), ...beam([0, 138, -30], add(mid(j, 'W'), [0, 14, -4]), 2.6), ...beam(add(mid(j, 'W'), [0, 14, -4]), mid(j, 'W'), 2), ...beam(j.W, j.lW, 4.5, C.pad), ...stack(0, -42)]);
  const calfB = { H: [0, 178, 1], C: [0, 161, 0], P: [0, 109, 0], S: [19, 156, 0], E: [33, 133, 4], W: [27, 160, 10], Hp: [10, 109, 0], K: [11, 65, 1], A: [12, 23, -1], T: [13, 9, 12] };
  mv('calf', { ...calfB, H: [0, 164, 1], C: [0, 147, 0], P: [0, 95, 0], S: [19, 142, 0], E: [33, 119, 4], W: [27, 146, 10], Hp: [10, 95, 0], K: [11, 51, 1], A: [12, 9, -1] }, calfB,
    j => [...box([0, 3, 20], 52, 8, 18, 0, C.frame), ...both(j, 'S').flatMap(s => box(add(s, [0, 9, 2]), 13, 9, 22)), ...beam([-24, j.S[1] + 14, -2], [24, j.S[1] + 14, -2], 3), ...beam([0, j.S[1] + 14, -2], [0, j.S[1] + 14, -34], 3), ...post(0, -36, 190), ...stack(0, -46, 70)]);
  mv('calfsit', { ...sit, E: [22, 74, 10], W: [14, 65, 30], K: [12, 54, 40], A: [12, 12, 40], T: [13, 8, 54] }, { K: [12, 66, 40], A: [12, 24, 41], W: [14, 77, 30] },
    j => [...seat(54, -4), ...box([0, 4, 56], 44, 9, 14, 0, C.frame), ...beam(add(j.K, [8, 8, -3]), add(j.lK, [-8, 8, -3]), 6, C.pad), ...beam(add(mid(j, 'K'), [0, 8, -3]), add(mid(j, 'K'), [0, 2, 30]), 2.6), ...disc(add(mid(j, 'K'), [0, 2, 30]), 16, [1, 0, 0])]);
  mv('abduct', { ...sit, E: [27, 74, -2], W: [23, 54, 10], K: [10, 54, 42], A: [10, 10, 44], T: [11, 4, 57] }, { K: [37, 54, 32], A: [42, 12, 34], T: [50, 6, 45] },
    j => [...seat(54, 0), ...box([0, 84, -14], 28, 60, 8), ...[['K', 1], ['lK', -1]].flatMap(([k, s]) => [...box(add(j[k], [s * 10, 4, -4]), 7, 18, 20), ...beam([s * 10, 30, -6], add(j[k], [s * 12, -6, -4]), 2.4)]), ...stack(0, -34)]);
  mv('legpress', { H: [0, 82, -86], C: [0, 71, -73], P: [0, 39, -32], S: [19, 68, -68], E: [27, 46, -54], W: [23, 34, -32], Hp: [11, 39, -30], K: [20, 80, -8], A: [17, 67, 26], T: [18, 80, 32] },
    { K: [15, 79, 17], A: [16, 103, 56], T: [17, 116, 60] },
    j => { const f = add(mid(j, 'A'), [0, 6, 7]); return [...box([0, 24, -28], 32, 8, 24), ...box([0, 52, -60], 32, 8, 62, -48), ...box(f, 56, 40, 6, 45, C.frame), ...[-30, 30].flatMap(x => [...beam([x, 4, -10], [x, 122, 84], 2.6, C.steel), ...beam([x, 0, 84], [x, 122, 84])]), ...disc(add(f, [-38, 0, 0]), 17, [1, 0, 0]), ...disc(add(f, [38, 0, 0]), 17, [1, 0, 0]), ...beam([-26, 4, -60], [26, 4, -60], 3), ...beam([0, 4, -60], [0, 22, -28], 3)]; });
  mv('lunge', { ...stand, E: [24, 113, 0], W: [25, 86, 2] },
    { H: [0, 129, 3], C: [0, 112, 2], P: [0, 61, 0], S: [19, 107, 2], E: [24, 78, 2], W: [25, 51, 4], Hp: [10, 61, 0], lHp: [-10, 61, 0], K: [12, 49, 35], A: [12, 9, 34], T: [13, 3, 47], lK: [-12, 18, -13], lA: [-12, 17, -55], lT: [-12, 4, -52] },
    j => [...dumbbell(j.W, [0, 0, 1]), ...dumbbell(j.lW, [0, 0, 1])]);
  mv('rowdb', { H: [0, 108, 40], C: [0, 99, 23], P: [0, 91, -28], S: [19, 96, 18], E: [20, 72, 22], W: [20, 50, 27], Hp: [10, 91, -28], K: [13, 54, -22], A: [13, 52, -64], T: [13, 46, -74], lS: [-19, 96, 18], lE: [-23, 71, 18], lW: [-23, 46, 21], lHp: [-10, 91, -28], lK: [-19, 50, -22], lA: [-21, 9, -30], lT: [-22, 3, -17] },
    { lE: [-25, 112, -8], lW: [-23, 86, 6] },
    j => [...box([15, 43, -18], 26, 8, 100), ...beam([15, 0, 20], [15, 40, 20], 3), ...beam([15, 0, -56], [15, 40, -56], 3), ...dumbbell(j.lW, [0, 0, 1])]);

  mv('pushdown1', { ...stand, C: [0, 145, 8], H: [0, 162, 11], S: [19, 140, 7], E: [24, 113, 4], W: [20, 94, 8], lS: [-19, 140, 7], lE: [-18, 112, 4], lW: [-12, 134, 24] }, { lW: [-15, 85, 15] },
    j => [...tower(-10, 62, 195), ...cable([-10, 195, 62], j.lW), ...disc(j.lW, 3.5, [1, 0, 0], C.pad)]);
  mv('preacher', { ...sit, C: [0, 105, 2], H: [0, 122, 1], S: [19, 100, 1], E: [17, 79, 25], W: [16, 66, 47] }, { W: [15, 101, 28] },
    j => [...seat(54, -2), ...box([0, 76, 21], 50, 34, 6, -40), ...beam([0, 0, 30], [0, 68, 24], 3), ...beam([-22, 2, 30], [22, 2, 30]), ...barbell(j.lW, j.W, 11, 14)]);
  mv('machinerow', { ...sit, C: [0, 105, 3], H: [0, 122, 5], S: [19, 100, 2], E: [20, 96, 27], W: [18, 96, 52] }, { lE: [-23, 88, -17], lW: [-21, 92, 7] },
    j => [...seat(54, 0), ...box([0, 86, 15], 22, 30, 7), ...beam([0, 0, 24], [0, 72, 17], 3), ...post(0, 76, 130), ...beam([-30, 118, 76], [30, 118, 76], 2.6), ...both(j, 'W').flatMap((w, i) => [...beam([i ? -24 : 24, 118, 76], w, 2.2, C.steel), ...disc(w, 3.5, [0, 1, 0], C.pad)]), ...stack(0, 88)], { back: false });
  // banc à lombaires : le buste pivote autour des hanches
  mv('backext', stand, {}, () => [...box([0, 63, 9], 34, 22, 9, 45), ...beam([0, 56, 10], [0, 0, 16], 3), ...beam([0, 56, 10], [0, 4, -52], 3), ...box([0, 6, -52], 36, 22, 5, 45, C.frame), ...beam([-18, 30, -54], [18, 30, -54], 5.5, C.pad), ...beam([0, 30, -54], [0, 4, -52], 3), ...beam([-26, 2, 16], [26, 2, 16]), ...beam([-26, 2, -52], [26, 2, -52])], {
    pose: t => { const g = (-42 + 87 * t) * Math.PI / 180, u = [0, Math.sin(g), Math.cos(g)], f = [0, -Math.cos(g), Math.sin(g)], P = [0, 76, 2], at = (x, along, front) => add(add(P, [x, 0, 0]), add(mul(u, along), mul(f, front)));
      return full({ P, C: at(0, 52, 0), H: at(0, 69, 1), S: at(19, 47, 0), E: at(20, 29, 12), W: at(-5, 40, 15), lW: at(5, 36, 15), Hp: [10, 74, 2], K: [11, 46, -22], A: [11, 19, -46], T: [12, 12, -35] }); }
  });
  mv('adduct', { ...sit, E: [27, 74, -2], W: [23, 54, 10], K: [37, 54, 32], A: [42, 12, 34], T: [50, 6, 45] }, { K: [10, 54, 42], A: [10, 10, 44], T: [11, 4, 57] },
    j => [...seat(54, 0), ...box([0, 84, -14], 28, 60, 8), ...[['K', 1], ['lK', -1]].flatMap(([k, s]) => [...box(add(j[k], [-s * 9, 4, -4]), 6, 18, 20), ...beam([s * 4, 30, -6], add(j[k], [-s * 9, -8, -4]), 2.4)]), ...stack(0, -34)]);

  // au sol ou face à un poteau, la vue de face ne montre rien : on la prend de trois quarts
  ['pushup', 'pushwide', 'plank', 'flyflat', 'legcurl', 'legpress', 'row', 'pushdown', 'pushdown1', 'preacher', 'machinerow', 'backext'].forEach(n => { M[n].quarter = true; });

  /* ---------- corps ---------- */
  const TORSO = [[0, 9, 7], [.09, 19, 9.5], [.3, 17, 12], [.62, 12, 8.5], [.86, 15, 10.5], [1.08, 11, 8]];
  function body(j, main, help) {
    const out = [], tone = k => main.includes(k) ? C.main : help.includes(k) ? C.help : null;
    const u = unit(sub(j.C, j.P)), r = orth(sub(j.S, j.lS), u, [1, 0, 0]), f = unit(cross(r, u));
    const ring = t => { let i = 0; while (i < TORSO.length - 2 && t > TORSO[i + 1][0]) i++; const [t0, w0, d0] = TORSO[i], [t1, w1, d1] = TORSO[i + 1], k = (t - t0) / (t1 - t0); return { c: mix(j.C, j.P, t), w: w0 + (w1 - w0) * k, d: d0 + (d1 - d0) * k }; };
    const skin = (t, deg, lift = 1.04) => { const g = ring(t), a = deg * Math.PI / 180; return add(g.c, add(mul(r, Math.sin(a) * g.w * lift), mul(f, Math.cos(a) * g.d * lift))); };
    // muscle posé sur le tronc : t0..t1 le long de la colonne, a0..a1 autour (0 = devant)
    const patch = (key, t0, t1, a0, a1) => {
      const am = (a0 + a1) / 2 * Math.PI / 180, n = unit(add(mul(r, Math.sin(am)), mul(f, Math.cos(am)))), tm = (t0 + t1) / 2;
      const p = [skin(t0, a0 + (a1 - a0) * .3), skin(t0, a1 - (a1 - a0) * .3), skin(tm, a1), skin(t1, a1 - (a1 - a0) * .25), skin(t1, a0 + (a1 - a0) * .25), skin(tm, a0)];
      return { p, n, color: tone(key) };
    };
    const slice = (ts, patches) => {
      const p = [];
      ts.forEach(t => { for (let a = 0; a < 360; a += 30) p.push(skin(t, a, 1)); });
      out.push({ t: 'hull', p, color: C.body, edge: C.edge, patches });
    };
    const sides = (key, t0, t1, a0, a1) => [patch(key, t0, t1, a0, a1), patch(key, t0, t1, -a1, -a0)];
    slice([0, .09, .3, .42], [...sides('pecs', .08, .34, 6, 68), ...sides('traps', -.02, .2, 140, 178), ...sides('mid', .17, .44, 142, 178), ...sides('lats', .24, .44, 95, 140)]);
    slice([.34, .5, .62, .74], [...[[.44, .56], [.58, .7]].flatMap(([a, b]) => sides('abs', a, b, 3, 30)), ...sides('lats', .42, .68, 105, 160), ...sides('abs', .44, .76, 40, 62)]);
    slice([.72, .86, 1, 1.08], [...sides('abs', .72, .9, 3, 28), ...sides('glutes', .86, 1.1, 122, 178), ...sides('glutes', .88, 1.08, 66, 108), ...sides('low', .62, .86, 112, 176)]);
    const limb = (a, b, ra, rb, muscles = []) => {
      const axis = unit(sub(b, a));
      const patches = muscles.map(([key, n, t0, t1, spread = 55]) => {
        const side = unit(cross(axis, n)), pt = (t, ang) => { const rad = ra + (rb - ra) * t, x = ang * Math.PI / 180; return add(mix(a, b, t), add(mul(n, Math.cos(x) * rad * 1.08), mul(side, Math.sin(x) * rad * 1.08))); };
        const q = (t1 - t0) / 4, tm = (t0 + t1) / 2;
        return { p: [pt(t0, 0), pt(tm - q, spread), pt(tm + q, spread * .85), pt(t1, 0), pt(tm + q, -spread * .85), pt(tm - q, -spread)], n, color: tone(key) };
      });
      out.push(cap(a, b, ra, rb, C.body, { patches }));
    };
    for (const s of ['', 'l']) {
      const S = j[s + 'S'], E = j[s + 'E'], W = j[s + 'W'], Hp = j[s + 'Hp'], K = j[s + 'K'], A = j[s + 'A'], T = j[s + 'T'];
      const arm = unit(sub(E, S)), flex = orth(sub(W, E), arm, f), out_ = orth(mul(r, s ? -1 : 1), arm, f);
      limb(S, E, 6, 4.2, [['biceps', flex, .25, .92], ['triceps', mul(flex, -1), .18, .9, 65]]);
      const fore = unit(sub(W, E)), o2 = orth(f, fore, [0, 1, 0]);
      limb(E, W, 4.4, 2.6, [['forearms', o2, .05, .7], ['forearms', mul(o2, -1), .05, .6]]);
      out.push(cap(W, add(W, mul(fore, 8)), 3, 2.2, C.body));
      const thigh = unit(sub(K, Hp)), quad = mul(orth(sub(A, K), thigh, mul(f, -1)), -1), latq = unit(cross(thigh, quad));
      limb(Hp, K, 8.6, 5.2, [['quads', unit(add(quad, mul(latq, .55))), .1, .9, 38], ['quads', unit(add(quad, mul(latq, -.55))), .15, .93, 34], ['hams', mul(quad, -1), .14, .88], ['adduct', unit(add(mul(out_, -1), mul(quad, .5))), .08, .72, 40]]);
      const shin = unit(sub(A, K)), back = mul(orth(sub(T, A), shin, f), -1);
      limb(K, A, 5.4, 3, [['calves', back, .08, .62, 62]]);
      out.push(cap(A, T, 4, 3, C.body));
      // épaule : avant/côté et arrière
      const lateral = unit(add(out_, mul(f, .5))), rearDir = unit(add(mul(f, -1), mul(r, s ? -.5 : .5)));
      const cap3 = n => { const side = unit(cross(n, u)), top = cross(side, n); return Array.from({ length: 8 }, (_, i) => { const a = i / 8 * 2 * Math.PI; return add(S, add(mul(n, 5.4), add(mul(side, Math.cos(a) * 5.2), mul(top, Math.sin(a) * 6.2)))); }); };
      out.push({ t: 'ball', p: [S], ra: 7.2, color: C.body, patches: [{ p: cap3(lateral), n: lateral, color: tone('delts') }, { p: cap3(rearDir), n: rearDir, color: tone('rear') }] });
    }
    out.push(cap(mix(j.C, j.P, .02), mix(j.C, j.H, .7), 4.6, 4, C.body));
    out.push(cap(mix(j.H, j.C, .12), add(j.H, mul(unit(sub(j.H, j.C)), 3)), 7.4, 9, C.head));
    return out;
  }

  /* ---------- rendu ---------- */
  const E = {};
  `diamond pushup triceps pecs,delts
pompes-larges pushwide pecs delts,triceps
dips dips pecs,triceps delts
incline incline pecs delts,triceps
butterfly pushdown triceps -
shoulder press delts triceps,traps
cable pushdown1 triceps -
lat-raise lateral delts traps
flys butterfly pecs delts
pullup-wide pullup lats biceps,mid
pullup-close chinup lats,biceps mid
lat-pull pulldown lats biceps,mid
hammer hammer biceps,forearms -
triangle row mid,lats biceps
ez preacher biceps forearms
row-cable machinerow lats,mid biceps,rear
kelso shrug mid,traps -
rear-delt rear rear mid
pullover backext low glutes,hams
velo bike quads glutes,calves
leg-ext legext quads -
leg-curl legcurlsit hams calves
adduction adduct adduct -
squat squat quads,glutes hams,abs
abs crunch abs -
calves calf calves -
abduction abduct glutes -
incline-db inclinedb pecs delts,triceps
pull-or-lat pulldown lats biceps,mid
shoulder-db press delts triceps,traps
row-db rowdb lats,mid biceps,rear
lat-raise-u lateral delts traps
curl curl biceps forearms
triceps pushdown triceps -
velo-l bike quads glutes,calves
press legpress quads,glutes hams
leg-curl-s legcurlsit hams calves
fentes lunge quads,glutes hams
leg-ext-s legext quads -
abduction-l abduct glutes -
calves-s calfsit calves -
planche plank abs delts,glutes
upper-pompes pushwide pecs delts,triceps
upper-tractions pullup lats biceps,mid
upper-butterfly pushdown triceps -`.split('\n').forEach(l => { const [id, m, a, b] = l.split(' '); E[id] = [m, a.split(','), b === '-' ? [] : b.split(',')]; });

  const PITCH = 12 * Math.PI / 180;
  const camera = deg => { const y = deg * Math.PI / 180, c = Math.cos(y), s = Math.sin(y); const view = [s * Math.cos(PITCH), Math.sin(PITCH), c * Math.cos(PITCH)];
    return { view, at: p => { const x = p[0] * c - p[2] * s, z = p[0] * s + p[2] * c; return [x, p[1] * Math.cos(PITCH) - z * Math.sin(PITCH)]; } }; };
  function hull(pts) {
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = list => { const h = []; for (const p of list) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
    return half(pts).concat(half([...pts].reverse()));
  }
  const poly = (g, p) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); };
  const smooth = (g, p) => { const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; g.beginPath(); g.moveTo(...m(p[p.length - 1], p[0])); p.forEach((q, i) => g.quadraticCurveTo(q[0], q[1], ...m(q, p[(i + 1) % p.length]))); g.closePath(); };

  const frameAt = (e, t) => { const [name, main, help] = e, m = M[name], j = m.pose(t); return { j, shapes: [...m.gear(j, t).flat(), ...body(j, main, help)] }; };
  const fits = {};
  function fit(e, deg) {
    const key = `${e[0]}|${deg}`;
    if (!fits[key]) {
      const cam = camera(deg); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const t of [0, .25, .5, .75, 1]) for (const s of frameAt(e, t).shapes) for (const p of s.p) { const [x, y] = cam.at(p), r = Math.max(s.ra || 0, s.rb || 0); x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); }
      fits[key] = [x0, x1, Math.min(y0, -4), y1];
    }
    return fits[key];
  }

  function scene(g, e, t, deg, x, w, h) {
    const cam = camera(deg), [x0, x1, y0, y1] = fit(e, deg);
    const k = Math.min((w - 16) / (x1 - x0), (h - 30) / (y1 - y0));
    const P = p => { const [a, b] = cam.at(p); return [x + w / 2 + (a - (x0 + x1) / 2) * k, h - 8 - (b - y0) * k]; };
    g.save(); g.beginPath(); g.rect(x, 0, w, h); g.clip();
    g.strokeStyle = '#c3cbd8'; g.lineWidth = 1;
    for (let i = -100; i <= 100; i += 25) { for (const [a, b] of [[[i, 0, -100], [i, 0, 100]], [[-100, 0, i], [100, 0, i]]]) { g.beginPath(); g.moveTo(...P(a)); g.lineTo(...P(b)); g.stroke(); } }
    const { shapes } = frameAt(e, t);
    shapes.forEach(s => { s.z = s.p.reduce((n, p) => n + dot(p, cam.view), 0) / s.p.length; });
    shapes.sort((a, b) => a.z - b.z);
    for (const s of shapes) {
      g.lineJoin = 'round';
      if (s.t === 'hull') { poly(g, hull(s.p.map(P))); g.fillStyle = s.color; g.fill(); g.strokeStyle = s.edge; g.lineWidth = 1; g.stroke(); }
      else if (s.t === 'ball') { const c = P(s.p[0]); g.beginPath(); g.arc(c[0], c[1], s.ra * k, 0, 7); g.fillStyle = s.color; g.fill(); g.strokeStyle = C.edge; g.lineWidth = 1; g.stroke(); }
      else {
        const a = P(s.p[0]), b = P(s.p[1]), ra = Math.max(.6, s.ra * k), rb = Math.max(.6, s.rb * k), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), off = Math.acos(Math.max(-1, Math.min(1, (ra - rb) / d)));
        const path = () => { g.beginPath(); g.arc(a[0], a[1], ra, ang + off, ang - off + 2 * Math.PI); g.arc(b[0], b[1], rb, ang - off, ang + off); g.closePath(); };
        if (!s.flat) { path(); g.strokeStyle = C.edge; g.lineWidth = 2; g.stroke(); }
        path(); g.fillStyle = s.color; g.fill();
      }
      for (const m of s.patches || []) {
        if (dot(m.n, cam.view) < .08) continue;
        smooth(g, m.p.map(P));
        if (m.color) { g.fillStyle = m.color; g.fill(); }
        g.strokeStyle = m.color ? '#7a1b15' : C.line; g.lineWidth = m.color ? 1 : .8; g.stroke();
      }
    }
    g.restore();
  }

  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function draw(canvas, t, turn = +canvas.dataset.turn || 0) {
    const e = E[canvas.dataset.demo], w = canvas.clientWidth, h = canvas.clientHeight, ratio = window.devicePixelRatio || 1;
    if (!e || !w) return;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
    const g = canvas.getContext('2d');
    g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, h);
    const back = M[e[0]].back;
    [M[e[0]].quarter ? [-38, 'Trois quarts'] : [back ? 180 : 0, back ? 'Vu de dos' : 'Face'], [-90, 'Profil']].forEach(([deg, label], i) => {
      scene(g, e, t, deg + turn, i * w / 2, w / 2, h);
      g.fillStyle = '#4a566b'; g.font = '600 12px "Avenir Next", system-ui, sans-serif'; g.fillText(turn ? 'Vue tournée' : label, i * w / 2 + 10, 18);
    });
    g.strokeStyle = '#c3cbd8'; g.beginPath(); g.moveTo(w / 2, 10); g.lineTo(w / 2, h - 10); g.stroke();
  }

  const ease = x => x * x * (3 - 2 * x);
  const phase = (e, ms) => { if (M[e[0]].spin) return (ms / 2200) % 1; const x = (ms % 3200) / 3200; return x < .4 ? ease(x / .4) : x < .55 ? 1 : x < .95 ? 1 - ease((x - .55) / .4) : 0; };
  let last = 0;
  const loop = ms => {
    if (ms - last > 32) {
      last = ms;
      document.querySelectorAll('canvas[data-demo]').forEach(c => {
        const r = c.getBoundingClientRect();
        if (r.bottom > 0 && r.top < innerHeight && !(still && c.dataset.done === String(c.dataset.turn || 0))) { draw(c, still ? .5 : phase(E[c.dataset.demo], ms)); c.dataset.done = c.dataset.turn || 0; }
      });
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  // glisser pour tourner autour du mannequin
  let drag = null;
  document.addEventListener('pointerdown', ev => { const c = ev.target.closest && ev.target.closest('canvas[data-demo]'); if (c) drag = { c, x: ev.clientX, turn: +c.dataset.turn || 0 }; });
  document.addEventListener('pointermove', ev => { if (drag) drag.c.dataset.turn = Math.round(drag.turn + (ev.clientX - drag.x) * .7); });
  document.addEventListener('pointerup', () => { drag = null; });
  document.addEventListener('dblclick', ev => { const c = ev.target.closest && ev.target.closest('canvas[data-demo]'); if (c) c.dataset.turn = 0; });

  const NAMES = { pecs: 'pectoraux', delts: 'épaules', biceps: 'biceps', forearms: 'avant-bras', abs: 'abdos', quads: 'quadriceps', traps: 'trapèzes', rear: 'arrière d’épaule', mid: 'milieu du dos', lats: 'grand dorsal', triceps: 'triceps', glutes: 'fessiers', hams: 'ischios', calves: 'mollets', low: 'lombaires', adduct: 'adducteurs' };
  const demo = (id, label) => {
    const e = E[id];
    if (!e) return '';
    const [, main, help] = e;
    return `<div class="demo"><canvas data-demo="${id}" role="img" aria-label="Mouvement : ${String(label).replace(/"/g, '')}, de face et de profil" title="Glisse pour tourner, double-clic pour revenir"></canvas></div><p class="muscles"><span class="key m1"></span>${main.map(k => NAMES[k]).join(', ')}${help.length ? ` <span class="key m2"></span><span class="mute">aussi : ${help.map(k => NAMES[k]).join(', ')}</span>` : ''}</p>`;
  };
  demo.ids = Object.keys(E);
  demo.draw = draw;
  return demo;
})();
