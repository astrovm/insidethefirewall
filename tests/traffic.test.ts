import { expect, test } from "bun:test";
import { parkedCar } from "../src/remaster/car.ts";
import { CELL, cellCoins, cellRamp, driveTraffic, grabs, hitTraffic, rampHeight, rampWall, roadX, spawnTraffic, trafficGone, type Ramp, type Traffic } from "../src/remaster/streets.ts";
import { seeded } from "./support.ts";

const DT = 1 / 120;
const numbers = (...values: number[]) => values.map((n) => Number(n.toFixed(7)));

test("each map cell keeps its ramp, lane coins and arc over the ramp", () => {
  const cells = [[0, 0], [-2, -1], [1, -2], [2, 4], [-3, 5], [6, -4], [1, 1]] as const;
  expect(cells.map(([i, j]) => {
    const ramp = cellRamp(i, j);
    const coins = cellCoins(i, j);
    return `${i},${j} ramp ${ramp ? numbers(ramp.x, ramp.z, ramp.heading, ramp.length, ramp.width, ramp.height) : "none"} | ` +
      coins.map(({ id, x, y, z }) => `${id} @ ${numbers(x, y, z)}`).join(" | ");
  })).toMatchInlineSnapshot(`
    [
      "0,0 ramp 150,1000,0,160,112,44.8 | 0,0,0 @ 744,16,162.1570374 | 0,0,1 @ 744,16,232.1570374 | 0,0,2 @ 744,16,302.1570374 | 0,0,3 @ 744,16,372.1570374 | 0,0,4 @ 744,16,442.1570374 | 0,0,r0 @ 150,91.52,1256 | 0,0,r1 @ 150,101.12,1352 | 0,0,r2 @ 150,99.2,1448 | 0,0,r3 @ 150,85.76,1544 | 0,0,r4 @ 150,60.8,1640",
      "-2,-1 ramp -2809.1704073,-1082.2454188,1.5435767,160,112,44.8 | -2,-1,0 @ -2456,16,-949.6021799 | -2,-1,1 @ -2456,16,-879.6021799 | -2,-1,2 @ -2456,16,-809.6021799 | -2,-1,3 @ -2456,16,-739.6021799 | -2,-1,4 @ -2456,16,-669.6021799 | -2,-1,5 @ -2456,16,-599.6021799 | -2,-1,r0 @ -2553.2652379,91.52,-1075.278046 | -2,-1,r1 @ -2457.3007994,101.12,-1072.6652813 | -2,-1,r2 @ -2361.3363609,99.2,-1070.0525165 | -2,-1,r3 @ -2265.3719224,85.76,-1067.4397517 | -2,-1,r4 @ -2169.4074839,60.8,-1064.8269869",
      "1,-2 ramp none | 1,-2,0 @ 2344,16,-2547.508509 | 1,-2,1 @ 2344,16,-2477.508509 | 1,-2,2 @ 2344,16,-2407.508509 | 1,-2,3 @ 2344,16,-2337.508509 | 1,-2,4 @ 2344,16,-2267.508509",
      "2,4 ramp 3422.698984,6779.9196701,4.351681,160,112,44.8 | 2,4,0 @ 3944,16,6668.8480596 | 2,4,1 @ 3944,16,6738.8480596 | 2,4,2 @ 3944,16,6808.8480596 | 2,4,3 @ 3944,16,6878.8480596 | 2,4,4 @ 3944,16,6948.8480596 | 2,4,5 @ 3944,16,7018.8480596 | 2,4,r0 @ 3183.1733085,91.52,6689.5678535 | 2,4,r1 @ 3093.3511802,101.12,6655.6859222 | 2,4,r2 @ 3003.5290519,99.2,6621.8039909 | 2,4,r3 @ 2913.7069236,85.76,6587.9220597 | 2,4,r4 @ 2823.8847953,60.8,6554.0401284",
      "-3,5 ramp -4456.0661148,8218.1356372,1.8711443,160,112,44.8 | -3,5,0 @ -3944,16,8953.8863338 | -3,5,1 @ -3944,16,9023.8863338 | -3,5,2 @ -3944,16,9093.8863338 | -3,5,3 @ -3944,16,9163.8863338 | -3,5,4 @ -3944,16,9233.8863338 | -3,5,5 @ -3944,16,9303.8863338 | -3,5,r0 @ -4211.5263147,91.52,8142.3973633 | -3,5,r1 @ -4119.8238896,101.12,8113.9955105 | -3,5,r2 @ -4028.1214646,99.2,8085.5936578 | -3,5,r3 @ -3936.4190395,85.76,8057.191805 | -3,5,r4 @ -3844.7166145,60.8,8028.7899523",
      "6,-4 ramp none | 6,-4,0 @ 10344,16,-5708.0490326 | 6,-4,1 @ 10344,16,-5638.0490326 | 6,-4,2 @ 10344,16,-5568.0490326 | 6,-4,3 @ 10344,16,-5498.0490326 | 6,-4,4 @ 10344,16,-5428.0490326",
      "1,1 ramp none | 1,1,0 @ 2344,16,1928.8574388 | 1,1,1 @ 2344,16,1998.8574388 | 1,1,2 @ 2344,16,2068.8574388 | 1,1,3 @ 2344,16,2138.8574388 | 1,1,4 @ 2344,16,2208.8574388 | 1,1,5 @ 2344,16,2278.8574388",
    ]
  `);
});

test("ramp walls begin at bumper height, only within the actual ramp bounds", () => {
  const ramp: Ramp = { x: 19, z: 13, heading: Math.PI / 6, width: 96, length: 120, height: 48 };
  const point = (across: number, up: number): [number, number] => [
    19 + 0.5 * up + Math.sqrt(3) / 2 * across,
    13 + Math.sqrt(3) / 2 * up - 0.5 * across,
  ];
  expect(rampHeight(ramp, ...point(13, 38))).toBeCloseTo(15.2, 9);
  expect(rampHeight(ramp, ...point(47, 80))).toBeCloseTo(32, 9);
  expect(rampHeight(ramp, ...point(49, 38))).toBe(0);
  expect(rampHeight(ramp, ...point(-49, 38))).toBe(0);
  expect(rampHeight(ramp, ...point(3, 121))).toBe(0);
  expect(rampHeight(ramp, ...point(3, -1))).toBe(0);
  const straight = { ...ramp, x: 0, z: 0, heading: 0 };
  expect(rampHeight(straight, 48, 120)).toBe(48);
  expect(rampHeight(straight, -48, 60)).toBe(24);
  expect(rampWall(straight, 11, 0, -100)).toBeNull();
  expect(rampWall(straight, 0, 60, 9.6)).not.toBeNull();
  expect(rampWall(straight, 0, 60, 9.61)).toBeNull();
  expect(rampWall(ramp, ...point(-13, 101), 5)).toMatchObject({ halfWidth: 48, halfLength: 60, heading: Math.PI / 6 });
  expect(numbers(rampWall(ramp, ...point(-13, 101), 5)?.x ?? NaN, rampWall(ramp, ...point(-13, 101), 5)?.z ?? NaN)).toEqual([49, 64.9615242]);
});

test("the ramp and coin lane include the exact midpoint of their random range", () => {
  // These coordinates produce the midpoint with the production cell hash.
  expect(cellRamp(36415, 20118)).not.toBeNull();
  expect(cellCoins(-6558, -36253)[0]?.x).toBe(roadX(-6558) + 56);
  expect(cellRamp(36415, 0)?.x).not.toBe(150);
  expect(cellRamp(0, 1)?.z).not.toBe(1000);
  const ramp = { x: 0, z: 0, heading: 0, width: 10, length: 20, height: 8 };
  expect(Object.is(rampHeight(ramp, -0, -0), -0)).toBe(true);
});

test("coin pickup uses the cut corners of its range, with more reach in a sedan", () => {
  const coin = { id: "fixture", x: 7, y: 21, z: -23 };
  for (const [dx, dy, dz, inCar, touched] of [
    [0, 0, 0, false, true], [71, 0, 0, false, true], [72, 0, 0, false, false],
    [0, 71, 0, false, true], [0, 72, 0, false, false], [0, 0, 72, false, false],
    [48, 0, 48, false, false], [48, 0, 47, false, true], [-48, 0, -49, false, false],
    [0, 90, 100, true, true], [0, 108, 100, true, false], [162, 0, 0, true, false],
    [107, 0, 108, true, true], [108, 0, 108, true, false],
  ] as const) expect(grabs(coin, coin.x + dx, coin.y + dy, coin.z + dz, inCar)).toBe(touched);
});

test("cars spawn in either lane on either road, facing and moving along their lane", () => {
  expect([0, 0.5].flatMap((axis) => [0.1, 0.5].map((dir) => {
    const draws = [axis, dir, 0.318, 0.67, axis + dir * 0.5];
    const traffic = spawnTraffic(-580, 2600, () => draws.shift() ?? 0);
    const c = traffic.car;
    return [traffic.along, traffic.way, traffic.line, traffic.paint, traffic.loose, traffic.turn,
      ...numbers(c.x, c.z, c.heading, c.vx, c.vz, c.speed, c.hitPoints), c.driving];
  }))).toMatchInlineSnapshot(`
    [
      [
        "x",
        1,
        3000,
        [
          80,
          140,
          255,
        ],
        false,
        null,
        1060.0109592,
        2944,
        1.5707963,
        444.4444444,
        0,
        444.4444444,
        2,
        true,
      ],
      [
        "x",
        -1,
        3000,
        [
          90,
          220,
          120,
        ],
        false,
        null,
        1060.0109592,
        3056,
        -1.5707963,
        -444.4444444,
        0,
        444.4444444,
        2,
        true,
      ],
      [
        "z",
        1,
        2400,
        [
          240,
          240,
          240,
        ],
        false,
        null,
        2456,
        1853.2952031,
        0,
        0,
        444.4444444,
        444.4444444,
        2,
        true,
      ],
      [
        "z",
        -1,
        2400,
        [
          255,
          140,
          60,
        ],
        false,
        null,
        2344,
        1853.2952031,
        3.1415927,
        0,
        -444.4444444,
        444.4444444,
        2,
        true,
      ],
    ]
  `);
});

test("all six traffic paints keep their visible RGB colors", () => {
  expect(Array.from({ length: 6 }, (_, i) => spawnTraffic(0, 600, () => (i + 0.5) / 6).paint)).toEqual([
    [80, 140, 255], [90, 220, 120], [255, 220, 90], [240, 240, 240], [255, 140, 60], [170, 110, 255],
  ]);
});

function onRoad(along: "x" | "z", way: -1 | 1, position: number, speed = 430, steer = 0): Traffic {
  const traffic = spawnTraffic(0, 600, seeded(7));
  const heading = along === "x" ? way * Math.PI / 2 : way > 0 ? 0 : Math.PI;
  const line = along === "x" ? 1400 : 800;
  const car = parkedCar(along === "x" ? position : line + way * 56, along === "z" ? position : line - way * 56, heading);
  Object.assign(car, { speed, steer, vx: Math.sin(heading) * speed, vz: Math.cos(heading) * speed, hitPoints: 2, driving: true });
  return { ...traffic, along, way, line, turn: null, car, loose: false };
}

test("a driver chooses the next intersection on its own road and turns only after reaching the lane marker", () => {
  for (const [axis, way, position, next] of [
    ["x", 1, 1100, 2400], ["z", 1, 1100, 1400], ["x", -1, 1100, 800], ["z", -1, 1100, -200],
    ["x", 1, 800.0008, 2400], ["x", -1, 799.9992, -800],
  ] as const) {
    const driver = onRoad(axis, way, position);
    driveTraffic(driver, [], DT, () => 0.1);
    expect(driver.turn?.at).toBe(next);
  }
  for (const position of [1176, 1176.01, 1400, 1400.01]) {
    const driver = onRoad("z", 1, position);
    const turning = position < 1400;
    driver.turn = { at: 1400, line: turning ? 1400 : 800, way: 1, along: turning ? "x" : "z" };
    driveTraffic(driver, [], DT, () => 0.1);
    expect(driver.turn === null).toBe(position === 1176.01 || position === 1400.01);
    expect([driver.along, driver.line, driver.way]).toEqual(position === 1176.01 ? ["x", 1400, 1] : ["z", 800, 1]);
  }
});

test("traffic adjusts its aim with speed and checks obstacles in the direction the sedan faces", () => {
  const aim = [100, 400].map((speed) => {
    const driver = onRoad("z", 1, 470, speed);
    driver.car.x += 12;
    driveTraffic(driver, [], DT, () => 0.1);
    return numbers(driver.car.steer, driver.car.heading, driver.car.speed);
  });
  expect(aim).toMatchInlineSnapshot(`
    [
      [
        -0.0282187,
        -0.0000163,
        102.3789088,
      ],
      [
        -0.037037,
        -0.0000343,
        402.062511,
      ],
    ]
  `);
  const straight = onRoad("z", 1, 470, 50 / 3.6 * 32 - 10);
  driveTraffic(straight, [], DT, () => 0.1);
  expect(straight.car.gas).toBe(false);
  const justTurned = onRoad("z", 1, 470, 300);
  justTurned.car.heading = -0.25;
  driveTraffic(justTurned, [], DT, () => 0.1);
  expect(justTurned.car.gas).toBe(true);

  // Keep the steering corrections small enough that the wheel does not reach its per-frame limit.
  for (const [speed, steer] of [[100, -0.0121296], [400, -0.0037825]] as const) {
    const driver = onRoad("z", 1, 470, speed);
    driver.car.x += 0.5;
    driveTraffic(driver, [], DT, () => 0.1);
    expect(driver.car.steer).toBeCloseTo(steer, 6);
  }

  for (const [ahead, side, gas] of [[100, -60, false], [140, 30, false], [140, 65, true]] as const) {
    const driver = onRoad("z", 1, 470, 170);
    driver.car.heading = Math.PI / 3;
    const [sin, cos] = [Math.sin(driver.car.heading), Math.cos(driver.car.heading)];
    const leader = parkedCar(driver.car.x + ahead * sin + side * cos, driver.car.z + ahead * cos - side * sin);
    driveTraffic(driver, [leader], DT, () => 0.1);
    expect(driver.car.gas).toBe(gas);
  }

  for (const side of [-46, 20]) {
    const driver = onRoad("z", 1, 470, 220);
    driver.car.heading = Math.PI / 6;
    const [sin, cos] = [Math.sin(driver.car.heading), Math.cos(driver.car.heading)];
    const leader = parkedCar(driver.car.x + 178 * sin + side * cos, driver.car.z + 178 * cos - side * sin);
    driveTraffic(driver, [driver.car, leader], DT, () => 0.1);
    expect(driver.car.speed).toBeLessThan(215);
  }
});

test("turning cars choose the next crossing and steer onto the new lane", () => {
  const observations: unknown[] = [];
  for (const [along, way, position, pick, newWay] of [
    ["x", 1, 480, 0.5, 0.1], ["z", 1, 1401, 0.8, 0.8], ["z", -1, 1550, 0.8, 0.5],
    ["x", -1, 799, 0.8, 0.3], ["z", 1, 1300, 0.49, 0.8], ["x", 1, 632, 0.8, 0.5],
    ["x", 1, 631.999, 0.8, 0.5], ["x", 1, 800, 0.8, 0.5],
  ] as const) {
    const traffic = onRoad(along, way, position);
    traffic.car.heading += 0.21;
    const draws = [pick, newWay];
    driveTraffic(traffic, [traffic.car], DT, () => draws.shift() ?? 0);
    const c = traffic.car;
    observations.push([along, way, position, traffic.along, traffic.way, traffic.line, traffic.turn, numbers(c.x, c.z, c.heading, c.speed, c.vx, c.vz, c.steer)]);
  }
  for (const distance of [1, 96, 159, 168, 169, 200, CELL * 0.25, 452]) {
    const traffic = onRoad("z", 1, 1400 - distance);
    traffic.turn = { at: 1400, along: "x", line: 1400, way: -1 };
    driveTraffic(traffic, [], DT, () => { throw new Error("An existing turn does not choose again"); });
    observations.push([distance, traffic.along, traffic.way, traffic.turn, numbers(traffic.car.vx, traffic.car.vz, traffic.car.steer)]);
  }
  expect(observations).toMatchInlineSnapshot(`
    [
      [
        "x",
        1,
        480,
        "x",
        1,
        1400,
        {
          "along": "z",
          "at": 800,
          "line": 800,
          "way": 1,
        },
        [
          483.5192384,
          1343.9699112,
          1.780502,
          413.8084112,
          422.3086124,
          -3.6106547,
          -0.0390635,
        ],
      ],
      [
        "z",
        1,
        1401,
        "z",
        1,
        800,
        {
          "along": "x",
          "at": 3000,
          "line": 3000,
          "way": -1,
        },
        [
          856.0444494,
          1404.5910583,
          0.2097056,
          422.5967267,
          5.3339232,
          430.9270013,
          -0.0390635,
        ],
      ],
      [
        "z",
        -1,
        1550,
        "z",
        -1,
        800,
        {
          "along": "x",
          "at": -200,
          "line": -200,
          "way": -1,
        },
        [
          743.9555506,
          1546.4089417,
          3.3512983,
          422.5967267,
          -5.3339232,
          -430.9270013,
          -0.0390635,
        ],
      ],
      [
        "x",
        -1,
        799,
        "x",
        -1,
        1400,
        {
          "along": "z",
          "at": -800,
          "line": -800,
          "way": 1,
        },
        [
          795.4089417,
          1456.0444494,
          -1.3610907,
          422.5967267,
          -430.9270013,
          5.3339232,
          -0.0390635,
        ],
      ],
      [
        "z",
        1,
        1300,
        "z",
        1,
        800,
        {
          "along": "z",
          "at": 3000,
          "line": 800,
          "way": 1,
        },
        [
          856.0444494,
          1303.5910583,
          0.2097056,
          422.5967267,
          5.3339232,
          430.9270013,
          -0.0390635,
        ],
      ],
      [
        "x",
        1,
        632,
        "z",
        -1,
        800,
        null,
        [
          635.5180648,
          1343.9644048,
          1.7805726,
          413.8022962,
          422.1677738,
          -4.2714267,
          0.0390635,
        ],
      ],
      [
        "x",
        1,
        631.999,
        "z",
        -1,
        800,
        null,
        [
          635.5170648,
          1343.9644048,
          1.7805726,
          413.8022962,
          422.1677738,
          -4.2714267,
          0.0390635,
        ],
      ],
      [
        "x",
        1,
        800,
        "x",
        1,
        1400,
        {
          "along": "z",
          "at": 2400,
          "line": 2400,
          "way": -1,
        },
        [
          803.5910583,
          1343.9555506,
          1.780502,
          422.5967267,
          430.9270013,
          -5.3339232,
          -0.0390635,
        ],
      ],
      [
        1,
        "x",
        -1,
        null,
        [
          -0.3453954,
          423.2099766,
          -0.0390635,
        ],
      ],
      [
        96,
        "x",
        -1,
        null,
        [
          -0.3453954,
          423.2099766,
          -0.0390635,
        ],
      ],
      [
        159,
        "z",
        1,
        {
          "along": "x",
          "at": 1400,
          "line": 1400,
          "way": -1,
        },
        [
          0,
          423.2099766,
          0,
        ],
      ],
      [
        168,
        "z",
        1,
        {
          "along": "x",
          "at": 1400,
          "line": 1400,
          "way": -1,
        },
        [
          0,
          423.2099766,
          0,
        ],
      ],
      [
        169,
        "z",
        1,
        {
          "along": "x",
          "at": 1400,
          "line": 1400,
          "way": -1,
        },
        [
          0,
          423.2099766,
          0,
        ],
      ],
      [
        200,
        "z",
        1,
        {
          "along": "x",
          "at": 1400,
          "line": 1400,
          "way": -1,
        },
        [
          0,
          423.2099766,
          0,
        ],
      ],
      [
        400,
        "z",
        1,
        {
          "along": "x",
          "at": 1400,
          "line": 1400,
          "way": -1,
        },
        [
          0,
          432.0099766,
          0,
        ],
      ],
      [
        452,
        "z",
        1,
        {
          "along": "x",
          "at": 1400,
          "line": 1400,
          "way": -1,
        },
        [
          0,
          432.0099766,
          0,
        ],
      ],
    ]
  `);
});

test("traffic brakes for close leaders but not for cars behind or outside its lane", () => {
  const readings: unknown[] = [];
  for (const [front, side, speed] of [
    [0, 0, 430], [130, 0, 430], [288, 0, 430], [287, 0, 430], [180, 64, 430], [180, 63, 430],
    [180, -63, 430], [-80, 0, 480], [195, 10, 100], [180, 1, 60], [180, 1, 100], [190, 0, 130],
  ] as const) {
    const t = onRoad("z", 1, 2000, speed);
    t.turn = { at: 3000, along: "z", line: 800, way: 1 };
    const other = parkedCar(t.car.x + side, t.car.z + front, 0);
    driveTraffic(t, [t.car, other], DT, () => 0.4);
    readings.push([front, side, speed, t.car.gas, t.car.skid, numbers(t.car.vz)]);
  }
  for (const reason of ["loose", "husk", "wrecked"] as const) {
    const t = onRoad("z", 1, 2100, 300);
    if (reason === "loose") t.loose = true;
    if (reason === "husk") t.car.husk = true;
    if (reason === "wrecked") t.car.wrecked = 0;
    driveTraffic(t, [], DT, () => { throw new Error("Disabled traffic does not choose a turn"); });
    readings.push([reason, t.turn, t.car.gas, numbers(t.car.vz)]);
  }
  expect(readings).toMatchInlineSnapshot(`
    [
      [
        0,
        0,
        430,
        true,
        0,
        [
          432.0099766,
        ],
      ],
      [
        130,
        0,
        430,
        false,
        1,
        [
          423.2099766,
        ],
      ],
      [
        288,
        0,
        430,
        true,
        0,
        [
          432.0099766,
        ],
      ],
      [
        287,
        0,
        430,
        false,
        1,
        [
          423.2099766,
        ],
      ],
      [
        180,
        64,
        430,
        true,
        0,
        [
          432.0099766,
        ],
      ],
      [
        180,
        63,
        430,
        false,
        1,
        [
          423.2099766,
        ],
      ],
      [
        180,
        -63,
        430,
        false,
        1,
        [
          423.2099766,
        ],
      ],
      [
        -80,
        0,
        480,
        false,
        0,
        [
          479.3451667,
        ],
      ],
      [
        195,
        10,
        100,
        false,
        0,
        [
          99.4455729,
        ],
      ],
      [
        180,
        1,
        60,
        false,
        0,
        [
          35.6754437,
        ],
      ],
      [
        180,
        1,
        100,
        false,
        0,
        [
          99.4455729,
        ],
      ],
      [
        190,
        0,
        130,
        false,
        0,
        [
          129.4310182,
        ],
      ],
      [
        "loose",
        null,
        false,
        [
          299.2768229,
        ],
      ],
      [
        "husk",
        null,
        false,
        [
          297.6768229,
        ],
      ],
      [
        "wrecked",
        null,
        false,
        [
          297.6768229,
        ],
      ],
    ]
  `);
});

test("traffic stays exactly at the edge of range", () => {
  const t = onRoad("z", 1, 1700);
  expect(trafficGone(t, t.car.x, t.car.z - 2600)).toBe(false);
  expect(trafficGone(t, t.car.x + 0.1, t.car.z - 2600)).toBe(true);
  expect(trafficGone(t, t.car.x - 2601, t.car.z)).toBe(true);
});

test("a nudge does not wreck a smoking car", () => {
  const t = onRoad("z", 1, 1700);
  expect(hitTraffic(t, 5999)).toBe(false);
  expect(t.loose).toBe(false);
  expect(hitTraffic(t, 6000)).toBe(false);
  expect(t.loose).toBe(true);
  expect(t.car.hitPoints).toBeCloseTo(1.94, 9);
  t.car.hitPoints = 0.01;
  expect(hitTraffic(t, 200)).toBe(false);
  expect(hitTraffic(t, NaN)).toBe(false);
  expect(t.car.wrecked).toBe(-1);
  expect(t.car.hitPoints).toBe(0.01);
  expect(hitTraffic(t, 7000)).toBe(true);
});
