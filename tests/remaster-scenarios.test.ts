import { expect, test } from "bun:test";
import { CELL, cellCoins, spawnTraffic } from "../src/remaster/streets.ts";
import { restingBall } from "../src/remaster/balls.ts";
import { parkedCar } from "../src/remaster/car.ts";
import { cellBalls, cellShapes, DT, Game, noInput, THIRD_IN, type Cheat, type Input } from "../src/remaster/game.ts";
import { seeded } from "./support.ts";

function room(seed = 17): Game {
  const game = new Game(seeded(seed));
  game.start();
  game.player.setXY(0, -100);
  game.events.length = 0;
  return game;
}

function tick(game: Game, input: Partial<Input> = {}): void {
  game.update({ ...noInput, ...input });
}

function world(cheat: "dive" | "drive" = "dive") {
  const game = room();
  game.cheat(cheat);
  const third = game.third;
  if (!third) throw new Error("Expected the 3D world");
  third.time = THIRD_IN;
  Object.assign(third.player, { x: 570, y: 0, z: 135 });
  if (cheat === "drive") Object.assign(third.car, { x: 570, y: 0, z: 135 });
  Object.assign(third.virus, { x: 410, y: 220, z: 620, warning: Infinity });
  game.events.length = 0;
  return { game, third };
}

function numbers(...values: number[]): number[] {
  return values.map((value) => Number(value.toFixed(7)));
}

test("the world generates distinct stable cells with scenery and balls off the roads", () => {
  const cells = [[0, 0], [1, 0], [-1, 0], [0, -1], [-2, 1], [2, 3], [5, -2]] as const;
  expect(cells.map(([i, j]) => {
    const shapes = cellShapes(i, j);
    expect(cellShapes(i, j)).toBe(shapes);
    expect(cellBalls(i, j).every((shape) => shape.kind === "sphere")).toBe(true);
    return `${i},${j}: ${shapes.map(({ id, kind, x, z, r, color }) => [id, kind, ...numbers(x, z, r), color.join("/")].join(" ")).join(" | ")}`;
  })).toMatchInlineSnapshot(`
    [
      "0,0: ",
      "1,0: 1,0,0 cylinder 1048.2904803 556.9958847 73.0544013 255/210/0 | 1,0,1 cone 1147.9134555 1066.4157422 66.5534574 60/90/220 | 1,0,2 cone 1083.5002052 428.6372881 34.9548419 210/100/30 | 1,0,3 cylinder 1502.1008452 670.8156854 45.1854037 255/210/0",
      "-1,0: -1,0,0 sphere -1876.919213 541.3301664 67.2273265 60/90/220 | -1,0,1 box -2025.1594557 974.3040411 50.0046819 150/70/210 | -1,0,2 sphere -1732.4927244 88.6737454 79.4214991 30/170/120 | -1,0,4 sphere -1812.7013598 1164.480543 55.3843396 150/70/210",
      "0,-1: 0,-1,0 cylinder 493.8198088 -1228.8938176 48.0076152 210/100/30 | 0,-1,2 box 434.272244 -1056.2634797 60.1972602 255/210/0 | 0,-1,3 cone 162.8020972 -1517.3909204 30.9636372 30/170/120 | 0,-1,4 cylinder -413.921038 -1300.4055352 65.119092 230/30/20",
      "-2,1: -2,1,0 cylinder -3229.6437149 2032.6542688 79.9929188 70/100/230 | -2,1,1 cylinder -3247.4519424 1897.8167534 55.346883 230/30/20 | -2,1,2 sphere -3700.6292845 2298.5906012 58.2679028 70/100/230 | -2,1,3 sphere -2979.0139854 1880.8005956 50.3546686 30/170/120 | -2,1,4 sphere -2925.8772638 1917.3392958 73.146857 60/90/220 | -2,1,5 cone -3345.4859345 2004.7242865 65.3351098 255/210/0",
      "2,3: 2,3,1 box 2762.8526964 5892.8296409 72.1421319 70/100/230 | 2,3,2 sphere 3147.6748676 5089.5943675 34.357533 210/100/30 | 2,3,3 cone 2746.1638089 5620.1820599 49.4904966 70/100/230 | 2,3,4 box 2652.1099465 5198.0485515 42.8481984 210/100/30",
      "5,-2: 5,-2,0 cone 8563.8912792 -2176.1532514 44.9815979 150/70/210 | 5,-2,1 cylinder 8084.1212401 -2171.4526391 48.1022997 150/70/210 | 5,-2,2 box 8433.6466258 -2586.1257735 64.4602023 150/70/210 | 5,-2,3 cone 7607.3829826 -3154.7897756 64.8409549 210/100/30 | 5,-2,4 cylinder 8059.8562894 -2959.9433346 62.9398668 30/170/120",
    ]
  `);
  const before = cellShapes(-7, 11);
  for (let i = 1; i <= 401; i++) cellShapes(i, 31);
  const after = cellShapes(-7, 11);
  expect(after).not.toBe(before);
  expect(after).toEqual(before);
});

test("cheats obey the current screen and leave the next run in a clean state", () => {
  const game = new Game(() => 0.42);
  const all: Cheat[] = ["god", "heart", "dive", "drive", "escape", "skip", "penguinNow", "powerUpNow", "ball", "shield", "jetpack", "freeze", "shoes", "portal", "pill"];
  for (const cheat of all) game.cheat(cheat);
  expect([game.phase, game.health, game.time, game.cheated, game.god, game.third, game.breakout]).toEqual(["title", 1, 0, false, false, null, null]);
  game.start();
  for (let i = 0; i < 7; i++) game.cheat("heart");
  expect(game.health).toBe(5);
  game.cheat("skip");
  expect(game.time).toBe(30);
  game.cheat("powerUpNow");
  tick(game);
  expect(game.powerUp.visible).toBe(true);
  game.cheat("penguinNow");
  tick(game);
  expect(game.pickup.visible).toBe(true);
  game.cheat("dive");
  const third = game.third;
  if (!third) throw new Error("Expected the 3D world");
  for (const cheat of ["dive", "escape", "ball"] as const) game.cheat(cheat);
  expect(game.third).toBe(third);
  expect(game.escapeTime).toBe(Infinity);
  expect(game.breakout).toBeNull();
  game.cheat("drive");
  expect(third.car.driving).toBe(true);
  game.cheat("drive");
  expect(game.events.filter((event) => event.type === "drive")).toHaveLength(1);
  game.cheat("god");
  expect(game.god).toBe(true);
  game.start();
  expect([game.god, game.cheated, game.time, game.health, game.third, game.breakout]).toEqual([true, true, 0, 1, null, null]);
  game.cheat("god");
  game.start();
  expect([game.god, game.cheated]).toEqual([false, false]);
});

test("a game restarts after damaged, hidden or borrowed sprites and clears old replay state", () => {
  const game = room();
  game.player.setDirection(-90);
  game.player.setCostume("hit");
  game.player.size = 2;
  game.monitor.setXY(173, 18);
  game.pickup.setXY(-98, 51);
  game.gameOver.visible = game.hl3.visible = true;
  game.virus.visible = game.monitor.visible = false;
  game.powers.shield = 10;
  game.powers.jetpack = 5;
  game.invincible = game.frozen = 1;
  game.flying = true;
  game.onGround = false;
  game.vx = 200;
  game.vy = -19;
  game.warning = -2;
  game.sinceThird = 0;
  game.timeScale = 0.36;
  game.grabbed.push("ball");
  game.coins = 42;
  game.start();
  expect([game.player.direction, game.player.currentCostume.name, game.player.y, game.monitor.x, game.monitor.y, game.pickup.y]).toEqual([90, "normal", -100, 0, 110, -25]);
  expect([game.hl3.visible, game.gameOver.visible, game.virus.visible, game.monitor.visible, game.onGround, game.flying]).toEqual([false, false, true, true, true, false]);
  expect([game.vx, game.vy, game.timeScale, game.sinceThird, game.invincible, game.frozen, game.coins]).toEqual([0, 0, 1, Infinity, 0, 0, 0]);
  expect(Object.values(game.powers)).toEqual(Array(7).fill(0));
  expect([game.replay, game.grabbed]).toEqual([[], []]);
  tick(game);
  const frame = game.replay[0];
  if (!frame) throw new Error("Expected a replay frame");
  expect(frame.sprites.map((shot) => shot.costume.name)).toEqual(["normal", "monitor", "virus"]);
  expect([frame.player, frame.jetpack, frame.shield, frame.flying]).toEqual([0, false, false, false]);
  game.toTitle();
  expect(game.layers).toEqual([]);
  expect([game.player.visible, game.virus.visible, game.monitor.visible]).toEqual([false, false, false]);
});

test("a flying virus slows the room only while close, with no slow-down in the 3D world", () => {
  const observations: unknown[] = [];
  for (const [label, x, visible, warning, freeze, pill] of [
    ["near", 106, true, 0, 0, 4], ["far", 160, true, 0, 0, 4], ["hidden", 106, false, 0, 0, 4],
    ["warning", 106, true, 0.2, 0, 4], ["frozen", 106, true, 0, 1, 4], ["no pill", 106, true, 0, 0, 0],
  ] as const) {
    const game = room();
    game.invincible = 1;
    game.warning = warning;
    game.virus.visible = visible;
    game.virus.setXY(x, -99);
    game.virus.setDirection(90);
    game.powers.pill = pill;
    game.powers.freeze = freeze;
    tick(game);
    observations.push([label, ...numbers(game.timeScale, game.warning, game.virus.x)]);
  }
  const { game, third } = world();
  game.powers.pill = 4;
  game.warning = 0;
  game.virus.visible = true;
  game.virus.setXY(106, -99);
  tick(game);
  observations.push(["3D", ...numbers(game.timeScale, third.time)]);
  expect(observations).toMatchInlineSnapshot(`
    [
      [
        "near",
        0.93,
        0,
        107.375,
      ],
      [
        "far",
        1,
        0,
        161.375,
      ],
      [
        "hidden",
        1,
        0,
        106,
      ],
      [
        "warning",
        1,
        0.1916667,
        106,
      ],
      [
        "frozen",
        1,
        0,
        106,
      ],
      [
        "no pill",
        1,
        0,
        107.375,
      ],
      [
        "3D",
        1,
        1.6083333,
      ],
    ]
  `);
});

test("walking enters only an intact sedan within reach and within one step in height", () => {
  for (const [distance, height, wrecked, husk, enters] of [
    [79, 0, -1, false, true], [80, 0, -1, false, false], [81, 0, -1, false, false],
    [79, 11, -1, false, true], [79, 11.2, -1, false, false],
    [79, 0, 0, false, false], [79, 0, -1, true, false],
  ] as const) {
    const { game, third } = world();
    Object.assign(third.car, { x: 300, y: height, z: 300, wrecked, husk });
    Object.assign(third.player, { x: 300 - distance, y: 0, z: 300 });
    tick(game);
    expect(third.car.driving).toBe(enters);
    expect(game.events.some((event) => event.type === "drive")).toBe(enters);
    if (enters) expect([third.player.x, third.player.z, third.player.kick]).toEqual([300, 300, Infinity]);
  }
});

test("on-foot controls approach target speed on both axes and turn the short way", () => {
  const { game, third } = world();
  const p = third.player;
  p.facing = -3.09;
  const observations: unknown[] = [];
  for (const [label, input, frames] of [
    ["diagonal", { right: true, forward: true }, 6], ["reverse", { left: true, down: true }, 4],
    ["hop", { hopPressed: true, left: true }, 1], ["second hop", { hopPressed: true }, 1],
    ["no third hop", { hopPressed: true }, 1], ["coast", {}, 3], ["in-air kick", { kickPressed: true }, 1],
  ] as const) {
    for (let i = 0; i < frames; i++) tick(game, input);
    observations.push([label, game.player.direction, game.player.currentCostume.name, numbers(p.x, p.y, p.z, p.vx, p.vy, p.vz, p.facing, p.step, p.jumps, p.kick), game.events.splice(0)]);
  }
  expect(observations).toMatchInlineSnapshot(`
    [
      [
        "diagonal",
        90,
        "walk1",
        [
          577.7022006,
          0,
          142.7022006,
          212.1320344,
          0,
          212.1320344,
          -3.79,
          10.8925565,
          0,
          Infinity,
        ],
        [],
      ],
      [
        "reverse",
        -90,
        "walk1",
        [
          578.7316017,
          0,
          143.7316017,
          -62.8679656,
          0,
          -62.8679656,
          -3.79,
          14.1334626,
          0,
          Infinity,
        ],
        [],
      ],
      [
        "hop",
        -90,
        "walk1",
        [
          577.7910353,
          1.7493192,
          143.7316017,
          -112.8679656,
          209.9183001,
          0,
          -3.6733333,
          15.074029,
          1,
          Infinity,
        ],
        [
          {
            "double": false,
            "type": "hop",
          },
        ],
      ],
      [
        "second hop",
        -90,
        "normal",
        [
          577.475469,
          3.4986383,
          143.7316017,
          -37.8679656,
          209.9183001,
          0,
          -3.6733333,
          15.3895954,
          2,
          Infinity,
        ],
        [
          {
            "double": true,
            "type": "hop",
          },
        ],
      ],
      [
        "no third hop",
        -90,
        "normal",
        [
          577.475469,
          5.2124019,
          143.7316017,
          0,
          205.6516335,
          0,
          -3.6733333,
          15.3895954,
          2,
          Infinity,
        ],
        [],
      ],
      [
        "coast",
        -90,
        "normal",
        [
          577.475469,
          10.1403595,
          143.7316017,
          0,
          192.8516335,
          0,
          -3.6733333,
          15.3895954,
          2,
          Infinity,
        ],
        [],
      ],
      [
        "in-air kick",
        -90,
        "normal",
        [
          577.475469,
          11.7119008,
          143.7316017,
          0,
          188.5849668,
          0,
          -3.6733333,
          15.3895954,
          2,
          0.0083333,
        ],
        [
          {
            "type": "kick",
          },
        ],
      ],
    ]
  `);
});

test("three-dimensional virus aiming, launch, flight and respawn use all axes", () => {
  const observations: unknown[] = [];
  for (const scene of ["aim", "lock", "launch", "flight", "kicked", "at range", "beyond range", "floor", "parked car", "above parked car"] as const) {
    const { game, third } = world();
    const v = third.virus;
    Object.assign(v, { x: 470, y: 161, z: 575, dx: 0.36, dy: -0.48, dz: 0.8, warning: 0 });
    game.speed = 1350;
    if (scene === "aim") v.warning = 0.4;
    if (scene === "lock") v.warning = 0.150000001;
    if (scene === "launch") v.warning = DT;
    if (scene === "kicked") v.kicked = true;
    if (scene === "at range" || scene === "beyond range") Object.assign(v, { x: third.player.x + (scene === "at range" ? 650 : 650.5), y: 400, z: third.player.z, dx: 0, dy: 0, dz: 0 });
    if (scene === "floor") Object.assign(v, { x: 604, z: 256, y: -20, dx: 0, dy: 0, dz: 0 });
    if (scene === "parked car" || scene === "above parked car") {
      Object.assign(third.car, { x: 600, y: 4, z: 480, heading: 0.53 });
      Object.assign(v, { x: 615, z: 508, y: scene === "parked car" ? 48.8 : 49, dx: 0, dy: 0, dz: 0 });
    }
    tick(game);
    observations.push(`${scene}: ${numbers(v.x, v.y, v.z, v.dx, v.dy, v.dz, v.warning).join(" ")} | ${game.events.map((e) => e.type).join(" ")}`);
  }
  expect(observations).toMatchInlineSnapshot(`
    [
      "aim: 470 161 575 0.2140582 -0.2590104 -0.941856 0.3916667 | ",
      "lock: 470 161 575 0.36 -0.48 0.8 0.1416667 | ",
      "launch: 474.05 155.6 584 0.36 -0.48 0.8 0 | launch",
      "flight: 474.05 155.6 584 0.36 -0.48 0.8 0 | ",
      "kicked: 478.1 150.2 593 0.36 -0.48 0.8 0 | ",
      "at range: 1220 400 135 0 0 0 0 | ",
      "beyond range: 516 120 615 0 0 0 0.3 | ",
      "floor: 516 120 615 0 0 0 0.3 | splat",
      "parked car: 516 120 615 0 0 0 0.3 | splat",
      "above parked car: 615 49 508 0 0 0 0 | ",
    ]
  `);
});

test("traffic wrecks, stale effects, ball contact and coin pickup update the public world", () => {
  const { game, third } = world("drive");
  const t = spawnTraffic(0, 600, seeded(10));
  Object.assign(t, { car: parkedCar(430, 430), loose: true });
  t.car.wrecked = 0;
  third.traffic = [t];
  third.sparks.push({ x: 10, y: 20, z: 30, time: third.time - 0.7, power: 0.2 }, { x: 5, y: 20, z: -30, time: third.time - 0.1, power: 0.3 });
  third.blasts.push({ x: 10, z: 30, time: third.time - 1.5 });
  third.splats.push({ x: 30, y: 40, z: 50, time: third.time - 0.8 });
  const coin = cellCoins(-1, -1)[0];
  if (!coin) throw new Error("Expected the first road coin");
  Object.assign(third.car, { x: coin.x - 45, y: 0, z: coin.z - 30, heading: 0.28, vx: 120, vz: 150 });
  Object.assign(third.player, { x: third.car.x, y: 0, z: third.car.z });
  third.balls.set("a", Object.assign(restingBall("a", coin.x + 148, coin.z + 60, 25, [1, 2, 3]), { vx: 42, vz: 33, asleep: false }));
  third.balls.set("b", restingBall("b", coin.x + 174, coin.z + 82, 25, [4, 5, 6]));
  tick(game, { gas: true, right: true });
  expect(t.car.husk).toBe(true);
  expect(third.sparks.map(({ x }) => x)).toEqual([5]);
  expect(third.blasts.map(({ x }) => x)).toEqual([430]);
  expect(third.splats).toHaveLength(0);
  expect(third.coins.has(coin.id)).toBe(true);
  expect(game.events.map((e) => e.type)).toEqual(["explode", "coin", "coin"]);
  const trace = [third.car, third.player, third.balls.get("a"), third.balls.get("b")].map((obj) => {
    if (!obj) throw new Error("Expected the 3D body");
    return numbers(obj.x - coin.x, obj.y, obj.z - coin.z, obj.vx, obj.vy, obj.vz);
  });
  expect(trace).toMatchInlineSnapshot(`
    [
      [
        -44.0709679,
        0,
        -28.7094054,
        111.4838534,
        0,
        154.8713477,
      ],
      [
        -44.0709679,
        0,
        -28.7094054,
        0,
        0,
        0,
      ],
      [
        142.0959811,
        0,
        54.9782895,
        5.2799377,
        0,
        1.9291038,
      ],
      [
        180.2499576,
        0,
        87.2935194,
        36.2327019,
        0,
        30.6879702,
      ],
    ]
  `);
  tick(game);
  expect(game.coins).toBe(2);
});

test("the game brings traffic and balls near the player's new cell", () => {
  const { game, third } = world();
  const p = third.player;
  [p.x, p.z] = [-3 * CELL + 110, 2 * CELL + 570];
  tick(game, { forward: true, left: true });
  expect(third.traffic).toHaveLength(5);
  expect(third.balls.size).toBeGreaterThan(0);
  expect([...third.balls.keys()].some((id) => id.startsWith("-3,2,"))).toBe(cellBalls(-3, 2).length > 0);
});
