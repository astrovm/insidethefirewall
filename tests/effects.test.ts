import { expect, test } from "bun:test";
import { Effects } from "../src/remaster/effects.ts";
import { seeded } from "./support.ts";

test("hits gently shake the screen and flash red", () => {
  const effects = new Effects(seeded(1));
  effects.handle({ type: "hit", x: 10, y: -100, last: false });
  expect([effects.shakeTime, effects.shakeStrength, effects.flash]).toEqual([0.15, 2, 0.3]);
});

test("the last hit is bigger", () => {
  const effects = new Effects(seeded(1));
  effects.handle({ type: "hit", x: 0, y: 0, last: true });
  expect([effects.shakeTime, effects.shakeStrength, effects.flash]).toEqual([0.3, 4, 0.6]);
});

test("a blocked hit only shakes a little, with no flash", () => {
  const effects = new Effects(seeded(1));
  effects.handle({ type: "shield", x: 0, y: 0 });
  expect([effects.shakeTime, effects.shakeStrength, effects.flash]).toEqual([0.1, 2, 0]);
});

test("bursting out of the monitor shakes, with no red flash", () => {
  const effects = new Effects(seeded(1));
  effects.handle({ type: "escape", x: 0, y: 0 });
  expect([effects.shakeTime, effects.shakeStrength, effects.flash]).toEqual([0.3, 4, 0]);
});

test("other events do not shake or flash", () => {
  const effects = new Effects(seeded(5));
  for (const type of ["land", "jump", "launch"] as const) effects.handle({ type, x: 0, y: 0 });
  effects.handle({ type: "pickup", x: 0, y: 0, full: false });
  effects.handle({ type: "nearMiss" });
  effects.handle({ type: "bounce", power: 0.5 });
  effects.handle({ type: "carLand", power: 0.5 });
  effects.handle({ type: "appear", thing: "penguin" });
  effects.handle({ type: "ending", kind: "jetpack", left: 1 });
  effects.handle({ type: "lost", time: 3 });
  expect([effects.shakeTime, effects.flash]).toEqual([0, 0]);
  expect(effects.shakeOffset()).toEqual([0, 0]);
});

test.each([
  ["splat", 0.1, 2],
  ["smash", 0.2, 4],
  ["explode", 0.4, 8],
] as const)("%s shakes without flashing", (type, duration, strength) => {
  const effects = new Effects();
  effects.handle({ type });
  expect([effects.shakeTime, effects.shakeStrength, effects.flash]).toEqual([duration, strength, 0]);
});

test.each([
  [-0.5, 0, 0],
  [0, 0, 0],
  [0.25, 0.195, 5.5],
  [0.8, 0.36, 11],
])("crash power %s controls the shake", (power, duration, strength) => {
  const effects = new Effects();
  effects.handle({ type: "crash", power });
  expect(effects.shakeTime).toBeCloseTo(duration, 10);
  expect(effects.shakeStrength).toBeCloseTo(strength, 10);
  expect(effects.flash).toBe(0);
});

test("shards start at the break, fly apart, fall, then expire after 0.7 s", () => {
  // Use two launch directions so a shard moves along both axes and a second flies the other way.
  const draws = [0.125, 0.5, 0.25, 0.75, 0.625, 0.5, 0.75, 0.25];
  let next = 0;
  const effects = new Effects(() => draws[next++ % draws.length] ?? 0);
  effects.handle({ type: "shatter", x: 13, y: -19 });
  expect([effects.shakeTime, effects.shakeStrength, effects.flash]).toEqual([0.15, 3, 0]);
  expect(effects.shards).toHaveLength(14);
  expect(effects.shards.every(({ x, y }) => x === 13 && y === -19)).toBe(true);
  const [first, second] = effects.shards;
  if (!first || !second) throw new Error("Expected two shards");
  expect(first.vx).toBeCloseTo(162.63456, 4);
  expect(first.vy).toBeCloseTo(282.63456, 4);
  expect(second.vx).toBeCloseTo(-162.63456, 4);
  expect(second.vy).toBeCloseTo(-42.63456, 4);
  expect([first.spin, first.size, second.spin, second.size]).toEqual([-5, 8.5, 5, 5.5]);

  effects.update(0.1);
  expect(first.x).toBeCloseTo(29.26346, 4);
  expect(first.y).toBeCloseTo(9.26346, 4);
  expect(first.vy).toBeCloseTo(192.63456, 4);
  effects.update(0.6);
  expect(effects.shards).toHaveLength(14);
  effects.update(0.001);
  expect(effects.shards).toEqual([]);
});

test("the shake stays within its strength and fades out", () => {
  const effects = new Effects(seeded(4));
  effects.shake(0.3, 6);
  const offsets = Array.from({ length: 40 }, () => effects.shakeOffset());
  for (const axis of [0, 1]) {
    const values = offsets.map((offset) => offset[axis]!);
    expect(Math.max(...values.map(Math.abs))).toBeLessThanOrEqual(6);
    // Both ways on each axis, and most of the strength.
    expect(Math.max(...values)).toBeGreaterThan(3);
    expect(Math.min(...values)).toBeLessThan(-3);
  }
  // It eases out over the last 0.15 s.
  effects.update(0.25);
  for (let i = 0; i < 20; i++) {
    const [dx, dy] = effects.shakeOffset();
    expect(Math.max(Math.abs(dx), Math.abs(dy))).toBeLessThanOrEqual(2 + 1e-9);
  }
  effects.update(1);
  expect(effects.shakeTime).toBe(0);
  expect(effects.shakeOffset()).toEqual([0, 0]);
  expect(effects.shakeStrength).toBe(0);
});

test("a weaker shake doesn't cut a stronger one short", () => {
  const effects = new Effects(seeded(4));
  effects.shake(0.5, 9);
  effects.shake(0.2, 3);
  expect([effects.shakeTime, effects.shakeStrength]).toEqual([0.5, 9]);
  effects.update(0.1);
  effects.shake(0.2, 3);
  expect(effects.shakeStrength).toBe(9);
});

test("a new shake after the last one ended has its own strength", () => {
  const effects = new Effects(seeded(4));
  effects.shake(0.1, 9);
  effects.update(0.2);
  effects.shake(0.2, 3);
  expect(effects.shakeStrength).toBe(3);
});

test("a zero-duration shake does not hold the strength of the preceding one", () => {
  const effects = new Effects(seeded(4));
  effects.shake(0, 8);
  effects.shake(0, 3);
  expect(effects.shakeStrength).toBe(3);
  expect(effects.shakeOffset()).toEqual([0, 0]);
});

test("the flash fades in a quarter second", () => {
  const effects = new Effects(seeded(7));
  effects.flash = 1;
  effects.update(0.125);
  expect(effects.flash).toBeCloseTo(0.5, 6);
  effects.update(1);
  expect(effects.flash).toBe(0);
});

test("clearing stops the shake, the flash and flying shards", () => {
  const effects = new Effects(seeded(8));
  effects.handle({ type: "hit", x: 0, y: 0, last: true });
  effects.handle({ type: "shatter", x: 0, y: 0 });
  effects.clear();
  expect([effects.shakeTime, effects.shakeStrength, effects.flash]).toEqual([0, 0, 0]);
  expect(effects.shards).toEqual([]);
});
