// Where the night camera stands for each screen shape. Only numbers in here, so tests can check them.
//
// `near` is the everyday view. `wide` is where it eases to when cats crowd the court or the town turns.
// dist = metres back from the look point, tilt = degrees down.
export const LENS = 40;              // vertical field of view, degrees
export const AHEAD = 1.2;            // the view leads Bella by this much, up the street
const TAN = Math.tan(LENS * Math.PI / 360), DEG = Math.PI / 180;
const mix = (a, b, k) => a + (b - a) * k;

export function nightShot(w, h, wide = 0) {
  const aspect = w / h;
  let near, far;
  if (aspect < 1) {
    // Tall phones see less to the sides, so the wide view steps back until the whole court fits across.
    near = [22, 50]; far = [Math.min(35, Math.max(28, 11.5 / (2 * TAN * aspect))), 54];
  } else if (h <= 480) { near = [13.5, 45]; far = [19, 50]; } else { near = [16.5, 46]; far = [22, 51]; }
  const dist = mix(near[0], far[0], wide), tilt = mix(near[1], far[1], wide) * DEG;
  return { dist, tilt, ahead: AHEAD * (1 - wide), fogNear: dist + 3, fogFar: Math.max(45, dist + 26) };
}
// Metres of street across the screen at the look point.
export const streetAcross = (w, h, wide = 0) => 2 * TAN * nightShot(w, h, wide).dist * w / h;
// The wide view slides from Bella toward the middle of the court, but never so far that she nears the edge of the picture.
// It can slide further on a sideways screen, where no buttons sit under her, and furthest when she is up the street,
// where the picture reaches much further.
export const COURT_PULL = 0.6;
export function lookPoint(w, h, wide, bx, bz) {
  const { dist, tilt } = nightShot(w, h, wide), half = TAN * dist, k = COURT_PULL * wide, slide = (v, room) => v - Math.sign(v) * Math.min(Math.abs(v) * k, room);
  return { x: slide(bx, 0.5 * half * w / h), z: slide(bz, (bz < 0 ? 0.85 : w < h ? 0.45 : 0.56) * half / Math.sin(tilt)) };
}
// When the court tips its riders down a street, the view leans just far enough to show where they land.
// Portrait steps back a little too, so Bella usually still fits. Landscape keeps clear of the buttons on its right.
export function catchShot(w, h, x, z, land) {
  const tall = w < h, dist = Math.max(nightShot(w, h, 1).dist, tall ? 12.8 / (2 * TAN * w / h) : 0), side = Math.max(0, TAN * dist * w / h - (tall ? 1.9 : 4.5));
  const hold = (v, to, room) => Math.min(to + room, Math.max(to - room, v));
  return { x: hold(x, land.x, side), z: hold(z, land.z, 5), dist };
}

// The whole night camera: where it stands and what it looks at, with Bella at (x, z).
// wide, show and lean each run from 0 to 1: step back, go to the court, lean toward the catch.
export function nightView({ w, h, x, z, yaw = 0, wide = 0, show = 0, lean = 0, land = { x: 9, z: 0 } }) {
  const shot = nightShot(w, h, wide), at = lookPoint(w, h, wide, x, z), cx = mix(at.x, 0, show), cz = mix(at.z, 1, show), to = catchShot(w, h, cx, cz, land);
  const fx = mix(cx, to.x, lean), fz = mix(cz, to.z, lean), dist = mix(shot.dist, Math.max(shot.dist, to.dist), lean), back = dist * Math.cos(shot.tilt) - shot.ahead;
  const s = Math.sin(yaw), c = Math.cos(yaw);
  return { look: [fx - s * shot.ahead, 0.5, fz - c * shot.ahead], pos: [fx + s * back, 0.5 + dist * Math.sin(shot.tilt), fz + c * back] };
}

// Cats on the court that open the wide view, and few enough to let it go again. Bella has to be on the court, in
// the street above or the square below, or at the mouth of the cellar. From the stores or the west alley a phone
// could not show her and the court together, so there the everyday view stays.
export const CROWD = 5, THIN = 3;
export const beside = (x, z) => Math.hypot(x, z) < 13 && Math.abs(x) < 10;
