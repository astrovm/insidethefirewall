import { expect, test } from "bun:test";
import { costumes } from "../src/game/classic.ts";
import { Game, THIRD_IN } from "../src/remaster/game.ts";
import { fitStage } from "../src/remaster/render.ts";
import { ThirdRenderer } from "../src/remaster/third.ts";
import { seeded } from "./support.ts";

function scene(x: number, z: number) {
  const game = new Game(seeded(42));
  game.start();
  game.cheat("dive");
  const world = game.third;
  if (!world) throw new Error("Expected the 3D world");
  Object.assign(world.player, { x, z });
  Object.assign(world.car, { x: 10000, z: 10000 });
  world.virus.warning = 0.09;
  world.time = THIRD_IN + 1.4;

  // Draw the real software scene without WebGL or a raster canvas.
  const ellipses: number[][] = [];
  let fills = 0;
  const noop = () => {};
  const gradient = () => ({ addColorStop: noop });
  const canvas = {
    beginPath: noop, clip: noop, closePath: noop, fillRect: noop, fillText: noop, arc: noop,
    lineTo: noop, moveTo: noop, restore: noop, save: noop, scale: noop, stroke: noop, translate: noop,
    createLinearGradient: gradient, createRadialGradient: gradient,
    fill: () => fills++,
    ellipse: (...args: number[]) => ellipses.push(args.slice(0, 4).map((value) => Number(value.toFixed(6)))),
  };
  const renderer = new ThirdRenderer(canvas as unknown as CanvasRenderingContext2D, new Map(), costumes.stage);
  renderer.draw(game, world, fitStage(480, 360));
  return { fills, ellipses };
}

test("the 3D canvas finds the same scenery and coins near either side of a cell boundary", () => {
  const frames = [scene(799.5, 600), scene(800.5, 600)];
  for (const { fills, ellipses } of frames) {
    expect(fills).toBeGreaterThan(0);
    expect(ellipses.length).toBeGreaterThan(0);
  }
  expect(frames.map(({ fills, ellipses }) => [fills, ellipses.length, ellipses[0], ellipses.at(-1)])).toMatchInlineSnapshot(`
    [
      [
        1322,
        55,
        [
          230.5675,
          57.72199,
          1.415848,
          1.903496,
        ],
        [
          -431.339413,
          2157.828068,
          80.616118,
          108.382003,
        ],
      ],
      [
        1308,
        41,
        [
          230.397545,
          57.72199,
          1.415848,
          1.903496,
        ],
        [
          -443.435619,
          2157.828068,
          80.616118,
          108.382003,
        ],
      ],
    ]
  `);
});

test("the 3D canvas returns without walking its grid if the camera position is invalid", () => {
  expect(scene(Infinity, 600)).toEqual({ fills: 0, ellipses: [] });
});
