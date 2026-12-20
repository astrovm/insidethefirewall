import { expect, test } from "bun:test";
import { Sprite, type Costume } from "../src/engine/sprite.ts";

const box = (overrides: Partial<Costume> = {}): Costume => ({
  name: "box",
  file: "box.svg",
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  centerX: 5,
  centerY: 5,
  smooth: true,
  ...overrides,
});

test("only pixels in the intersection are sampled, including the last column and row", () => {
  const make = (x: number, y: number) => new Sprite("box", [box()], {
    x, y, size: 100, direction: 90, costume: 0, visible: true, rotationStyle: "don't rotate",
  });
  const a = make(0, 0);
  const probes: [number, number][] = [];
  a.isOpaqueAt = (x, y) => {
    if (probes.length >= 4) throw new Error("Scanned outside the intersection");
    probes.push([x, y]);
    return false;
  };
  expect(a.isTouching(make(11, 0))).toBe(false);
  expect(a.isTouching(make(0, 11))).toBe(false);
  expect(probes).toEqual([]);
  expect(a.isTouching(make(9, 9))).toBe(false);
  expect(probes).toEqual([[4, 4], [4, 5], [5, 4], [5, 5]]);
});

test("opaque sprites touch even when the overlap exceeds the maximum array length", () => {
  const limit = Number.MAX_SAFE_INTEGER;
  const wide = box({ width: 2 ** 32, height: 1, centerX: 0, centerY: 0 });
  const tall = box({ width: 1, height: 2 ** 32, centerX: 0, centerY: 0 });
  const signed = box({ width: limit * 2, height: 1, centerX: limit, centerY: 0 });
  const make = (costume: Costume, x = 0, y = 0) => {
    const sprite = new Sprite("opaque sprite", [costume], {
      x, y, size: 100, direction: 90, costume: 0, visible: true, rotationStyle: "don't rotate",
    });
    const isOpaqueAt = sprite.isOpaqueAt.bind(sprite);
    let probes = 0;
    sprite.isOpaqueAt = (px, py) => {
      if (++probes > 16) throw new Error("The large overlap did not resolve near its first pixel");
      return isOpaqueAt(px, py);
    };
    return sprite;
  };
  expect(make(wide).isTouching(make(wide))).toBe(true);
  const atColumnLimit = { ...wide, width: 2 ** 32 - 1 };
  const atRowLimit = { ...tall, height: 2 ** 32 - 1 };
  expect(make(atColumnLimit).isTouching(make(atColumnLimit))).toBe(true);
  expect(make(atRowLimit).isTouching(make(atRowLimit))).toBe(true);
  expect(make(wide).isTouching(make(wide, 128))).toBe(true);
  expect(make(box()).isTouching(make(wide, 128))).toBe(false);
  expect(make(tall).isTouching(make(tall, 0, 128))).toBe(true);
  expect(make(box({ height: 64 }), 0, 128).isTouching(make(tall))).toBe(false);
  expect(make(signed).isTouching(make(signed))).toBe(true);
});

test("a huge overlap probes both masks at the same pixel, in order, across negative coordinates", () => {
  const limit = Number.MAX_SAFE_INTEGER;
  const make = (width: number, centerX: number, x: number) => new Sprite("wide", [
    box({ width, height: 1, centerX, centerY: 0 }),
  ], { x, y: 0, size: 100, direction: 90, costume: 0, visible: true, rotationStyle: "don't rotate" });
  for (const [width, center, origin] of [[2 ** 32, 0, 17], [limit * 2, limit, 0]] as const) {
    const a = make(width, center, origin);
    const b = make(width, center, origin);
    const start = origin - center;
    const probes: [number, number][] = [];
    a.isOpaqueAt = (x, y) => {
      if (probes.length >= 4) throw new Error("Missed the second column");
      probes.push([x, y]);
      return y === 0;
    };
    b.isOpaqueAt = (x, y) => x === start + 1;
    expect(a.isTouching(b)).toBe(true);
    expect(probes).toEqual([[start, -1], [start, 0], [start + 1, -1], [start + 1, 0]]);
  }
});
