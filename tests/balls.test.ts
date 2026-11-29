import { describe, expect, test } from "bun:test";
import { ballStuck, carHitsBall, collideBalls, hitBall, kickBall, KICK_SPEED, moveBall, nudgeBall, pushBall, restingBall, type Ball, type Floor, type Round } from "../src/remaster/balls.ts";
import { CENTER_AHEAD, HALF_LENGTH, HALF_WIDTH, METER, parkedCar } from "../src/remaster/car.ts";

const DT = 1 / 120;
const flat: Floor = () => 0;
const ball = (x = 0, z = 0, r = 30): Ball => restingBall("test", x, z, r, [200, 40, 40]);
/** Moves `b` for `seconds`, and gives the bounces, as how hard. */
function roll(b: Ball, seconds: number, floor: Floor = flat, shapes: Round[] = []): number[] {
  const bounces: number[] = [];
  for (let t = 0; t < seconds; t += DT) {
    const bounce = moveBall(b, DT, floor, shapes);
    if (bounce > 0) bounces.push(bounce);
  }
  return bounces;
}
const length = ([x, y, z]: [number, number, number]) => Math.hypot(x, y, z);

function expectVector(actual: readonly number[], expected: readonly number[]): void {
  expect(actual).toHaveLength(expected.length);
  expected.forEach((value, i) => expect(actual[i]).toBeCloseTo(value, 7));
}

describe("balls", () => {
  test("an invalid velocity does not spread into the other axis during prop contact", () => {
    const b = { ...ball(10, 0), y: 5, vx: NaN, vz: 13, asleep: false };
    const bounce = moveBall(b, DT, flat, [{ x: 0, z: 0, r: 16, top: 70 }]);
    expect(bounce).toBe(0);
    expect(b.vx).toBeNaN();
    expect(b.vz).toBe(13);

    const pushed = { ...ball(0, 8), vx: 1, vz: 2 };
    expect(pushBall(pushed, 0, 0, NaN, 5, 14, 0, 50)).toBe(true);
    expect([pushed.vx, pushed.vz]).toEqual([1, 2]);
  });

  test("separating stationary balls do not change a signed-zero velocity", () => {
    const first = ball(0, 0, 10);
    const second = { ...ball(10, 0, 10), vy: -0 };
    expect(collideBalls(first, second)).toBe(0);
    expect(Object.is(second.vy, -0)).toBe(true);
    expect(second.x - first.x).toBe(20);
  });

  test("the center and side wall probes do not snag a ball at signed zero", () => {
    const b = { ...ball(), x: -0 };
    expect(ballStuck(b, (x) => Object.is(x, -0) ? 100 : 0, [])).toBe(false);
    expect(ballStuck({ ...ball(), z: -0 }, (_x, z) => Object.is(z, -0) ? 100 : 0, [])).toBe(false);
  });

  test("tangent contact and a still push preserve signed zero instead of applying a zero impulse", () => {
    const tangent = { ...ball(), y: 5, vx: -0, vz: 13, asleep: false };
    expect(moveBall(tangent, DT, flat, [{ x: 20, z: 13 * DT, r: 16, top: 70 }])).toBe(0);
    expect(Object.is(tangent.vx, -0)).toBe(true);
    expect(tangent.vz).toBe(13);

    const still = { ...ball(0, 8), vx: -0, vz: -0 };
    expect(pushBall(still, 0, 0, 0, 0, 14, 0, 50)).toBe(true);
    expect(still.asleep).toBe(false);
    expect(Object.is(still.vx, -0)).toBe(true);
    expect(Object.is(still.vz, -0)).toBe(true);
  });

  test("a ball lying still stays put", () => {
    const b = ball();
    expect(b.asleep).toBe(true);
    expect(moveBall(b, 0.25, (x, z) => x / 3 - z / 4, [])).toBe(0);
    expect(roll(b, 1)).toEqual([]);
    expect(b).toMatchObject({ x: 0, y: 0, z: 0, asleep: true });
  });

  test("a dropped ball bounces lower each time, then rests on the floor", () => {
    const b = { ...ball(), y: 3 * METER, asleep: false };
    const bounces = roll(b, 4);
    expect(bounces.length).toBeGreaterThan(2);
    for (let i = 1; i < bounces.length; i++) expect(bounces[i]!).toBeLessThan(bounces[i - 1]!);
    // Falling 3 m: about 9.8 m/s at 16 m/s².
    expect(bounces[0]! / METER).toBeCloseTo(Math.sqrt(2 * 16 * 3), 0);
    expect([b.y, b.vy]).toEqual([0, 0]);
    expect(b.spot).toEqual([0, 0.6, 0.8]);
  });

  test("a rolling ball slows down, stops and goes to sleep, its spot turning as it rolls", () => {
    const b = { ...ball(), vx: 6 * METER, asleep: false };
    const spot = b.spot;
    roll(b, 0.1);
    expect(b.x).toBeGreaterThan(0);
    expect(b.spot).not.toEqual(spot);
    expect(length(b.spot)).toBeCloseTo(1, 9);
    roll(b, 10);
    expect(b.asleep).toBe(true);
    expect([b.vx, b.vz]).toEqual([0, 0]);
    // A few meters on, not forever.
    expect(b.x / METER).toBeGreaterThan(3);
    expect(b.x / METER).toBeLessThan(15);
  });

  test("a ball rolling forward turns its spot forward, down its front", () => {
    const b = { ...ball(), spot: [0, 1, 0] as [number, number, number], vz: 1 * METER, asleep: false };
    roll(b, DT * 2);
    // From the top, toward +z.
    expect(b.spot[2]).toBeGreaterThan(0);
    expect(Math.abs(b.spot[0])).toBeLessThan(1e-9);
  });

  test("a ball bounces off the side of a shape it's lower than, and rolls over one it's above", () => {
    const shape: Round = { x: 0, z: 200, r: 50, top: 70 };
    const b = { ...ball(0, 0), vz: 8 * METER, asleep: false };
    const bounces = roll(b, 1, flat, [shape]);
    expect(bounces.length).toBeGreaterThan(0);
    expect(b.vz).toBeLessThan(0);
    expect(Math.hypot(b.x - shape.x, b.z - shape.z)).toBeGreaterThanOrEqual(shape.r + b.r - 1e-6);
    // Up on a box's top, it rolls off it.
    const over = { ...ball(0, 200), y: 70, vz: 4 * METER, asleep: false };
    const onTop: Floor = (x, z, y) => (Math.hypot(x, z - 200) < 50 && y >= 70 - 0.35 * METER ? 70 : 0);
    roll(over, 4, onTop, [shape]);
    expect(over.z).toBeGreaterThan(250);
    expect(over.y).toBe(0);
  });

  test("a ball rolls down a slope, and bounces back off a wall", () => {
    // Rising 1 in 4 toward +z, up to a wall at z 300.
    const slope: Floor = (_x, z) => (z > 300 ? 200 : Math.max(0, z / 4));
    const b = { ...ball(0, 200), y: 50, asleep: false };
    roll(b, 0.5, slope);
    expect(b.vz).toBeLessThan(0);
    expect(b.z).toBeLessThan(200);
    const toWall = { ...ball(0, 250, 20), y: 0, vz: 20 * METER, asleep: false };
    const wall: Floor = (_x, z) => (z > 300 ? 200 : 0);
    roll(toWall, 0.3, wall);
    expect(toWall.vz).toBeLessThan(0);
    expect(toWall.z).toBeLessThan(300);
  });

  test("off the top of a ramp, a rolling ball flies on", () => {
    const ramp: Floor = (_x, z) => (z >= 0 && z <= 400 ? z * 0.28 : 0);
    const b = { ...ball(0, 300), y: 300 * 0.28, vz: 10 * METER, asleep: false };
    let highest = 0;
    for (let t = 0; t < 0.5; t += DT) {
      moveBall(b, DT, ramp, []);
      if (b.z > 400) highest = Math.max(highest, b.y);
    }
    expect(highest).toBeGreaterThan(400 * 0.28);
  });

  test("walked into, a ball rolls away ahead, faster than the walker", () => {
    const b = ball(0, 40);
    expect(pushBall(b, 0, 0, 0, 300, 13, 0, 58)).toBe(true);
    expect(b.asleep).toBe(false);
    expect(b.z).toBeCloseTo(43, 9);
    expect(b.vz).toBeGreaterThan(300);
    // Too far, or jumped over, it isn't touched.
    expect(pushBall(ball(0, 100), 0, 0, 0, 300, 13, 0, 58)).toBe(false);
    expect(pushBall(ball(0, 40), 0, 0, 0, 300, 13, 61, 119)).toBe(false);
  });

  test("a kick sends a ball flying the way the player faces, once", () => {
    const b = ball(0, 40);
    expect(kickBall(b, [0, 26, 20], Math.PI / 2, 42)).toBe(true);
    expect(b.vx).toBeCloseTo(KICK_SPEED, 6);
    expect(b.vy).toBeGreaterThan(0);
    expect(Math.abs(b.vz)).toBeLessThan(1e-6);
    expect(kickBall(b, [0, 26, 20], Math.PI / 2, 42)).toBe(false);
    expect(kickBall(ball(0, 200), [0, 26, 20], 0, 42)).toBe(false);
  });

  test("a car knocks a ball flying, faster than it goes, and up", () => {
    const car = { ...parkedCar(0, 0), vz: 10 * METER };
    // Its front is ahead of its middle.
    const front = HALF_LENGTH - CENTER_AHEAD;
    const b = ball(0, front + 20);
    const hard = carHitsBall(car, b, 1.4 * METER);
    expect(hard).toBeCloseTo(10 * METER, 6);
    expect(b.vz).toBeGreaterThan(car.vz);
    expect(b.vy).toBeGreaterThan(0);
    // Off its side, and not when it's flying over it.
    const side = ball(HALF_WIDTH + 20, 0);
    expect(carHitsBall({ ...parkedCar(0, 0), vx: 5 * METER }, side, 1.4 * METER)).toBeGreaterThan(0);
    expect(side.vx).toBeGreaterThan(5 * METER);
    const high = { ...ball(0, front + 20), y: 2 * METER };
    expect(carHitsBall(car, high, 1.4 * METER)).toBe(0);
    expect(high.vz).toBe(0);
  });

  test("two balls the same size swap their speeds, and a big one barely slows for a small one", () => {
    const a = { ...ball(0, 0), vz: 5 * METER, asleep: false };
    const b = ball(0, 59);
    expect(collideBalls(a, b)).toBeCloseTo(5 * METER, 6);
    expect(a.vz).toBeCloseTo(0.5 * METER, 6);
    expect(b.vz).toBeCloseTo(4.5 * METER, 6);
    expect(b.asleep).toBe(false);
    const big = { ...ball(0, 0, 60), vz: 5 * METER, asleep: false };
    const small = { ...ball(0, 75, 20), y: 40 };
    collideBalls(big, small);
    expect(big.vz).toBeGreaterThan(4.5 * METER);
    expect(small.vz).toBeGreaterThan(5 * METER);
  });

  test("a ball pushed into a wall or a shape's side is stuck", () => {
    const wall: Floor = (x) => (x > 100 ? 200 : 0);
    expect(ballStuck(ball(90, 0), wall, [])).toBe(true);
    expect(ballStuck(ball(0, 0), wall, [])).toBe(false);
    const shape: Round = { x: 0, z: 70, r: 50, top: 70 };
    expect(ballStuck(ball(0, 0), flat, [shape])).toBe(true);
    expect(ballStuck({ ...ball(0, 0), y: 70 }, flat, [shape])).toBe(false);
  });

  test("a diagonal shot slides along one wall and reflects off both at a corner", () => {
    for (const [wall, position, velocity, impact] of [
      [(x) => x > 20, [12, 21], [-84, 180], 120],
      [(_x, z) => z > 20, [18, 12], [120, -126], 180],
      [(x, z) => x > 20 || z > 20, [12, 12], [-84, -126], Math.hypot(120, 180)],
    ] satisfies [((x: number, z: number) => boolean), number[], number[], number][]) {
      const b = { ...ball(12, 12, 10), y: 5, vx: 120, vy: 10, vz: 180, asleep: false };
      const floor: Floor = (x, z) => wall(x, z) ? 100 : 0;
      expect(moveBall(b, 0.05, floor, [])).toBeCloseTo(impact, 7);
      expectVector([b.x, b.z], position);
      expectVector([b.vx, b.vz], velocity);
      expectVector([b.y, b.vy], [4.22, -15.6]);
    }
  });

  test("a bank accelerates a rolling ball down both axes, even above the ground", () => {
    const floor: Floor = (x, z) => 30 + x * 0.3 - z * 0.2 + Math.max(0, x - 11) * 0.1;
    const b = { ...ball(11, -7), y: 34.7, vx: 40, vz: 25, asleep: false };
    moveBall(b, 0.05, floor, []);
    expectVector([b.vx, b.vz], [31.11289431, 26.53591241]);
    expect(b.y).toBeCloseTo(floor(b.x, b.z, 0), 8);
  });

  test("a ledge is not a slope, but the steepest usable floor sample still pulls the ball", () => {
    const rise = 0.35 * METER / 2;
    const oneSlope: Floor = (x) => x === 4 ? rise : x === -4 ? -10 : 0;
    const b = { ...ball(), asleep: false };
    moveBall(b, 0.05, oneSlope, []);
    expect(b.vx).toBeLessThan(-20);
    expect(b.z).toBe(0);
    const ledge: Floor = (x) => Math.abs(x) >= 4 ? Math.sign(x) * 9 : 0;
    const c = { ...ball(), asleep: false, vx: 70 };
    moveBall(c, 0.01, ledge, []);
    expect(c.vx).toBeGreaterThan(69);
    expect(c.vx).toBeLessThan(70);
  });

  test("a floor drop equal to one step follows the step, not the airborne path", () => {
    const b = { ...ball(0, 0, 1), vx: 200, asleep: false };
    moveBall(b, 0.01, (x) => x >= 1 ? -0.35 * METER : 0, []);
    expect(b.x).toBeGreaterThan(1);
    expect(b.y).toBe(-0.35 * METER);
    expect(b.vy).toBe(0);
  });

  test("resting includes the floor tolerance, and a ball at its slowest bounce speed settles", () => {
    const rolling = { ...ball(), y: 1e-6, vx: 100, asleep: false };
    moveBall(rolling, DT, flat, []);
    expect(rolling.vx).toBeLessThan(100);
    expect([rolling.y, rolling.vy]).toEqual([0, 0]);
    const landing = { ...ball(), y: 4, vy: 32, asleep: false };
    expect(moveBall(landing, 0.125, flat, [])).toBe(0);
    expect([landing.y, landing.vy]).toEqual([0, 0]);
  });

  test("a shallow slope can stop a ball without putting it to sleep", () => {
    const floor: Floor = (x) => x * 0.01;
    const b = { ...ball(), vx: (5 / 7) * 512 * 0.01 * DT, asleep: false };
    moveBall(b, DT, floor, []);
    expect([b.x, b.z, b.vx, b.vz, b.asleep]).toEqual([0, 0, 0, 0, false]);

    const slowest = { ...ball(), vx: 0.05 * METER / Math.exp(-0.8 * DT) + METER * DT, asleep: false };
    moveBall(slowest, DT, flat, []);
    expect(slowest.vx).toBeCloseTo(1.6, 9);
    expect(slowest.asleep).toBe(false);
    const belowStop = { ...ball(), vx: 1, asleep: false };
    moveBall(belowStop, DT, flat, []);
    expect([belowStop.vx, belowStop.asleep]).toEqual([0, true]);
  });

  test("the whole ball checks for walls, including the back and left edges", () => {
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const floor: Floor = (px, pz) => px * x + pz * z > 20 ? 30 : 0;
      expect(ballStuck(ball(14 * x, 14 * z, 10), floor, [])).toBe(true);
      expect(ballStuck(ball(12 * x, 12 * z, 10), floor, [])).toBe(false);
    }
    expect(ballStuck(ball(), (x, z) => x === 0 && z === 0 ? 12 : 0, [])).toBe(true);
    expect(ballStuck(ball(), () => 0.35 * METER, [])).toBe(false);
  });

  test("the ball is stuck only inside the prop and below its top tolerance", () => {
    const shape = { x: 130, z: 72, r: 20, top: 40 };
    const inside = ball(136, 80, 10);
    expect(ballStuck(inside, flat, [shape])).toBe(true);
    expect(ballStuck({ ...inside, y: shape.top - 1e-6 }, flat, [shape])).toBe(false);
    const atEdge = ball(30 - 1e-6, 72, 10);
    expect(ballStuck(atEdge, flat, [{ ...shape, x: 0 }])).toBe(false);
    expect(ballStuck(ball(30, 72, 10), flat, [{ ...shape, x: 0 }])).toBe(false);
  });

  test("a glancing hit on a round prop changes both velocity components", () => {
    const b = { ...ball(7, 10, 5), y: 5, vx: 30, vy: 8, vz: 40, asleep: false };
    const shape = { x: 14, z: 19, r: 8, top: 15 };
    const impact = moveBall(b, 0.05, flat, [shape]);
    expectVector([b.x - shape.x, b.z - shape.z], [-8.03168018, -10.22213840]);
    expectVector([b.vx, b.vz, impact], [-22.50157729, -26.82018927, 49.98738011]);
    const fromCenter = { ...ball(14, 19, 5), y: 5, asleep: false };
    expect(moveBall(fromCenter, DT, flat, [shape])).toBe(0);
    expect([fromCenter.x, fromCenter.z]).toEqual([14, 6]);
    const onTop = { ...ball(14, 19, 5), y: 15 - 1e-6, asleep: false };
    moveBall(onTop, DT, flat, [shape]);
    expect([onTop.x, onTop.z]).toEqual([14, 19]);
  });

  test("a shot tangent to a prop is not a hit, and an overlapping shot can move away", () => {
    const shape = { x: 20, z: 5, r: 8, top: 30 };
    const tangent = { ...ball(5, 5, 5), y: 20, vx: 20, asleep: false };
    expect(moveBall(tangent, 0.1, flat, [shape])).toBe(0);
    expect(tangent.vx).toBe(20);
    const leaving = { ...ball(9, 5, 5), y: 20, vx: -10, asleep: false };
    expect(moveBall(leaving, 0.1, flat, [shape])).toBe(0);
    expect([leaving.x, leaving.vx]).toEqual([7, -10]);
  });

  test("diagonal rolling turns a ball's spot without changing its distance from the middle", () => {
    const b = { ...ball(9, -13, 20), vx: 140, vz: 70, spot: [0.8, 0.6, 0] satisfies Ball["spot"], asleep: false };
    roll(b, 0.2);
    expect(length(b.spot)).toBeCloseTo(1, 9);
    expectVector([b.x, b.z, b.vx, b.vz, ...b.spot], [35.16740563, 0.08370282, 113.03329248, 56.51664624, 0.76251175, -0.64670279, -0.01874413]);
  });

  test("a walker pushes diagonally while preserving the ball's sideways velocity", () => {
    const b = { ...ball(13, 14, 10), y: 50, vx: -30, vz: 40 };
    expect(pushBall(b, 7, 6, 90, 120, 5, 0, 50)).toBe(true);
    expectVector([b.x, b.z, b.vx, b.vz], [16, 18, 87.6, 196.8]);
    expect(b.asleep).toBe(false);
    // Do not slow a ball already rolling away, or wake a ball outside of reach.
    expect(pushBall(b, 8.2, 8.4, 0, 0, 5, 0, 50)).toBe(true);
    expectVector([b.vx, b.vz], [87.6, 196.8]);
    const centered = ball(7, 6, 10);
    expect(pushBall(centered, 7, 6, 0, 120, 5, 20, 40)).toBe(true);
    expectVector([centered.x, centered.z, centered.vz], [7, 21, 168]);
    expect(pushBall(ball(7, 21, 10), 7, 6, 0, 120, 5, 0, 40)).toBe(false);
    expect(pushBall(ball(7, 6, 10), 7, 6, 0, 120, 5, 0, -1)).toBe(false);
    const slower = { ...ball(7, 8, 10), vz: 150 };
    expect(pushBall(slower, 7, 6, 0, 120, 5, 0, 50)).toBe(true);
    expect(slower.vz).toBe(168);
  });

  test("the kick reaches a ball at its limit and does not kick one already leaving at speed", () => {
    const b = ball(13, 13, 10);
    expect(kickBall(b, [10, 6, 1], Math.PI / 6, 8)).toBe(true);
    expectVector([b.vx, b.vy, b.vz], [224, 160, 387.9793808954285]);
    const leaving = { ...ball(), vz: KICK_SPEED * 0.9 };
    expect(kickBall(leaving, [0, 30, 0], 0, 10)).toBe(false);
    expect(kickBall(ball(14, 13, 10), [10, 6, 1], Math.PI / 6, 8)).toBe(false);
    const across = { ...ball(), vz: 400 };
    expect(kickBall(across, [0, 30, 0], Math.PI / 6, 10)).toBe(true);
  });

  test("a car pushes a ball out through the nearest face without adding speed if they separate", () => {
    const car = parkedCar(40, -30);
    const side = ball(40, -30, 8);
    expect(carHitsBall(car, side, 45)).toBe(0);
    expect([side.x, side.z, side.asleep]).toEqual([40 + HALF_WIDTH + 8, -30, false]);
    const back = { ...ball(38, -130, 8), vz: -20 };
    expect(carHitsBall(car, back, 45)).toBe(0);
    expectVector([back.x, back.z, back.vz], [38, -30 - CENTER_AHEAD - HALF_LENGTH - 8, -20]);
    const left = ball(38, -30, 8);
    expect(carHitsBall(car, left, 45)).toBe(0);
    expectVector([left.x, left.z], [40 - HALF_WIDTH - 8, -30]);
  });

  test("the car respects tangent contacts, height limits, and a nearest-face tie", () => {
    const car = { ...parkedCar(0, 0), y: 20, vz: 150 };
    const below = ball(0, 65, 10);
    expect(carHitsBall(car, below, 45)).toBeGreaterThan(0);
    expect(carHitsBall({ ...car, y: 21 }, ball(0, 65, 10), 45)).toBe(0);
    const tangent = ball(0, 74, 10);
    expect(carHitsBall(car, tangent, 45)).toBe(0);
    expect(tangent.asleep).toBe(true);
    const corner = ball(HALF_WIDTH - 16, HALF_LENGTH - 16 - CENTER_AHEAD, 10);
    expect(carHitsBall(car, corner, 45)).toBeGreaterThan(0);
    expectVector([corner.x, corner.z], [HALF_WIDTH - 16, 74]);
    const brushing = { ...ball(0, 65, 10), vz: car.vz, vy: -15 };
    expect(carHitsBall(car, brushing, 45)).toBe(0);
    expect(brushing.vy).toBe(-15);
  });

  test("a tilted car clips an elevated ball on its front corner", () => {
    const car = { ...parkedCar(15, 17, Math.PI / 6), vx: 80, vz: 250 };
    const b = { ...ball(84, 65, 24), y: 45, vx: -12, vy: -10, vz: 30 };
    expectVector([carHitsBall(car, b, 45), b.x, b.z, b.vx, b.vy, b.vz], [234.88029830, 90.42745087, 75.03625469, 216.01046042, 82.20810440, 386.03088997]);
    expect(carHitsBall({ ...car, y: 94 }, b, 45)).toBe(0);
  });

  test("an oblique impact moves two different balls apart and transfers momentum along the contact", () => {
    const a = { ...ball(7, -9, 30), y: 6, vx: 90, vy: -12, vz: 130 };
    const b = { ...ball(34, 21, 20), y: 18, vx: -10, vy: 2, vz: -20 };
    expect(collideBalls(a, b)).toBeCloseTo(177.47908806, 7);
    expectVector([a.x, a.z, a.vx, a.vy, a.vz], [5.53548661, -10.62723710, 41.21207943, -15.61392004, 75.79119937]);
    expectVector([b.x, b.z, b.vx, b.vy, b.vz], [38.94273269, 26.49192521, 154.65923191, 14.19698014, 162.95470213]);
    expect(a.asleep || b.asleep).toBe(false);
    const leaving = { ...ball(1, 0), vx: 10 };
    expect(collideBalls(ball(), leaving)).toBe(0);
    expect(leaving.vx).toBe(10);
    expect(collideBalls(ball(), ball())).toBe(0);
    expect(collideBalls({ ...ball(), vx: 100 }, ball(60))).toBe(0);
  });

  test("hits exclude the surface and a nudge adds momentum on every axis and wakes the ball", () => {
    const b = ball(20, 10, 30);
    expect([hitBall(b, 20, 30, 10), hitBall(b, 20, 60, 10), hitBall(b, 20, 61, 10)]).toEqual([true, false, false]);
    nudgeBall(b, -50, 30, 90);
    nudgeBall(b, 10, 10, -10);
    expect([b.vx, b.vy, b.vz, b.asleep]).toEqual([-40, 40, 80, false]);
  });
});
