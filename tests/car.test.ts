import { expect, test } from "bun:test";
import { carCorners, carDamage, carPoint, CENTER_AHEAD, crashCars, crashDamage, crashIntoBox, crashIntoRound, damageCar, driveCar, HALF_LENGTH, HALF_WIDTH, parkedCar, type Car, type CarControls, type Ground } from "../src/remaster/car.ts";

const DT = 1 / 120;
const idle: CarControls = { gas: false, brake: false, handbrake: false, steer: 0 };

/** Nine decimals keep the trace sensitive to physics changes, not round-off or negative zero. */
function readings(...values: number[]): string {
  return values.map((v) => Number(v.toFixed(9))).join(", ");
}

test("the parked sedan starts level and ready to drive", () => {
  expect(parkedCar(19, -23, 0.63)).toMatchObject({
    x: 19, z: -23, heading: 0.63, grip: "normal", driving: false,
    wheelY: [0, 0, 0, 0], airborne: false, burnout: false, husk: false, gas: false,
  });
});

test("rising suspension keeps the original rounding and an invalid wheel speed keeps the handbrake skid", () => {
  const rising = { ...parkedCar(0, 0), y: 0.376, vy: 4.947368421052632 };
  driveCar(rising, idle, DT);
  expect(rising.vy).toBe(4.6511955215303535);

  const skid: Car = { ...parkedCar(0, 0), vx: NaN, vz: 80, grip: "handbrake" };
  driveCar(skid, { ...idle, gas: true, handbrake: true }, DT);
  expect([skid.grip, skid.skid]).toEqual(["handbrake", 0.5]);

  const stopped: Car = { ...parkedCar(0, 0), grip: "handbrake" };
  driveCar(stopped, { ...idle, handbrake: true }, DT);
  expect([stopped.grip, stopped.skid]).toEqual(["normal", 0]);

  const braking = parkedCar(0, 0);
  driveCar(braking, { ...idle, brake: true, handbrake: true }, DT);
  expect([braking.grip, braking.skid]).toEqual(["slip", 0.5]);
});

test("a physics tick preserves the sedan's tuned response to controls and terrain", () => {
  const trace: string[] = [];
  function tick(name: string, state: Partial<Car>, controls: Partial<CarControls>, floor?: Ground) {
    const car = { ...parkedCar(9, -14), ...state };
    driveCar(car, { ...idle, ...controls }, DT, floor);
    trace.push(`${name} (${car.grip}${car.gas ? ", gas" : ""}${car.burnout ? ", burnout" : ""}${car.airborne ? ", airborne" : ""})\n` +
      `  movement x/y/z: ${readings(car.x, car.y, car.z)} | velocity x/y/z: ${readings(car.vx, car.vy, car.vz)}\n` +
      `  heading/spin/steer: ${readings(car.heading, car.spin, car.steer)} | speed/skid/wheel turns: ${readings(car.speed, car.skid, car.wheelTurn)}\n` +
      `  pitch and roll with rates: ${readings(car.pitch, car.pitchRate, car.roll, car.rollRate)} | wheels: ${readings(...car.wheelY)}`);
  }

  tick("parked", {}, {});
  tick("pull away", {}, { gas: true });
  tick("burnout tapers while pulling away", { vz: 37 }, { gas: true });
  tick("burnout ends at 10.8 km/h", { vz: 96 }, { gas: true });
  tick("reverse from rest", {}, { brake: true });
  tick("reverse slowly with inside wheel unloaded", { vz: -60 }, { brake: true, steer: -1 }, (x) => x < 0 ? -20 : 0);
  tick("reverse at 50 km/h", { vz: -50 / 3.6 * 32 }, { brake: true, steer: 1 });
  tick("reverse fast", { vz: -500, vx: 12, spin: -0.4, steer: -0.2 }, { brake: true });
  tick("accelerator and brake together", { vx: 30, vz: 350, heading: 0.2, spin: 0.7 }, { gas: true, brake: true, steer: -1 });
  tick("coast diagonally below drag speed", { vx: 12, vz: 25, heading: 0.2, spin: 0.5 }, {});
  tick("settle at the friction threshold", { vz: 0.05 * 32, spin: 0.4 }, {});
  tick("coast at the drag threshold", { vz: 32 }, {});
  tick("coast at the settle threshold", { vz: 64 }, {});
  tick("coast at 50 km/h", { vz: 50 / 3.6 * 32 }, {});
  tick("coast fast with lighter drag", { vx: -320, vz: 600, heading: 0.6, spin: 1.2, steer: 0.2 }, {});
  tick("straight at highway speed", { vz: 860 }, { gas: true });
  tick("turning just at the power-slide steering limit", { vz: 880, heading: 0.4, steer: 0.1 }, { gas: true, steer: 0.251414204902577 });
  tick("coast around a sharp turn above 90 km/h", { vx: -45, vz: 880, heading: 0.4, spin: -1.3, steer: 0.25 }, { steer: 1 });
  tick("sharp, fast power turn", { vx: -45, vz: 880, heading: 0.4, spin: -1.3, steer: 0.25 }, { gas: true, steer: 1 });
  tick("sharp turn at 90 km/h", { vz: 800, heading: 0.4, steer: 0.25 }, { gas: true, steer: 1 });
  tick("sharp turn below 90 km/h", { vz: 770, heading: 0.4, steer: 0.25 }, { gas: true, steer: 1 });
  tick("recover from a slide", { vx: -80, vz: 450, grip: "slip", spin: 0.7 }, { gas: true });
  tick("sliding at the angle for recovery", { vx: 512 * Math.sqrt(1 - 0.9659 ** 2), vz: 512 * 0.9659, grip: "slip" }, { gas: true });
  tick("sliding right at the straightening threshold", { vz: 450, grip: "slip", steer: 0.1 }, { gas: true, steer: 0.14450214495371413 });
  tick("sliding at 1 m/s under power", { vx: 32, grip: "slip" }, { gas: true });
  tick("sliding below 1 m/s under power", { vx: 29, grip: "slip" }, { gas: true });
  tick("accelerate while sliding sideways", { vx: -360, vz: 190, heading: 0.6, grip: "slip", spin: -1.2, steer: -0.22 }, { gas: true, steer: -1 });
  tick("recover a slide by lifting off", { vx: -200, vz: 600, grip: "slip", steer: 0.5 }, {});
  tick("brake with no forward movement", { vx: 250 }, { brake: true });
  tick("brake with only the front wheels down and no forward movement", { vx: 250 }, { brake: true }, (_x, z) => z < -40 ? -30 : 0);
  tick("brake at the low skid cutoff", { vz: 120 / 3.6 * 32 * 0.07 }, { brake: true });
  tick("brake at the skid cutoff", { vz: 120 / 3.6 * 32 * 0.5 }, { brake: true });
  tick("handbrake at the lock speed", { vx: 16 }, { handbrake: true });
  tick("handbrake below the lock speed", { vx: 15 }, { handbrake: true });
  tick("handbrake at the grip adjustment cutoff", { vx: 120 / 3.6 * 32 * 0.02 }, { handbrake: true });
  tick("handbrake at the slide speed", { vz: 120 / 3.6 * 32 * 0.05 }, { handbrake: true });
  tick("handbrake at the skid speed", { vz: 120 / 3.6 * 32 * 0.07 }, { handbrake: true });
  tick("handbrake at the skid speed while coming out of a slide", { vz: 120 / 3.6 * 32 * 0.07, grip: "slip" }, { handbrake: true });
  tick("handbrake above the skid speed while coming out of a slide", { vz: 75, grip: "slip" }, { handbrake: true });
  tick("handbrake above the skid speed", { vx: 28, vz: 70, heading: -0.3, spin: 0.2 }, { handbrake: true });
  tick("power through a handbrake turn", { vx: 440, vz: 240, heading: -0.4, grip: "handbrake", spin: 1.2 }, { gas: true, handbrake: true, steer: 1 });
  tick("airborne coasting with a lean", { y: 91, vy: -12, vx: 160, vz: 340, pitch: 0.2, roll: -0.15, pitchRate: 0.2, rollRate: -0.3 }, {});
  tick("airborne with gas and wheels spinning", { y: 91, vy: 60, vx: -70, vz: 520, pitch: -0.1, roll: 0.2 }, { gas: true });
  tick("landing crooked and bottoming out", { y: -15, vy: -260, pitch: -0.18, roll: 0.26, rollRate: -0.8, pitchRate: 0.9 }, {}, (x, z) => 6 + 0.02 * x + 0.04 * z);
  const travel = 0.7 * 0.37 * 32;
  tick("suspension at the extra spring force cutoff", { y: -travel * 0.75, vy: -12 }, {});
  tick("suspension at its travel limit", { y: -travel, vy: -12 }, {});
  // The rear axle loses contact at its share of the resting weight divided by spring stiffness.
  const rearHang = (1500 * 16 * 1.12 / (2 * (2.17 + 1.12))) / ((1500 * 16 / (0.7 * 0.37)) * 0.3) * 32;
  tick("gas as the rear springs just lose contact", { y: rearHang, vy: -12 }, { gas: true });
  tick("body starts against its limits", { y: 40, pitch: 0.51, roll: -0.31, pitchRate: 1.2, rollRate: -1.1 }, {});
  tick("fresh wreck with controls held", { wrecked: 0, vx: 130, vz: -220, heading: -0.4, steer: 0.6 }, { gas: true, brake: true, steer: -1 });
  expect(trace.join("\n")).toMatchSnapshot();
});

test("the damage grace period ends at zero and a hit at the damage cutoff counts", () => {
  const car = parkedCar(0, 0);
  car.safe = DT;
  expect(damageCar(car, 2)).toBe(false);
  driveCar(car, idle, DT);
  expect(car.safe).toBe(0);
  driveCar(car, idle, DT);
  expect(car.safe).toBe(0);
  car.hitPoints = 0.04;
  expect(damageCar(car, 0.02, 1)).toBe(false);
  expect(car.hitPoints).toBeCloseTo(0.02, 10);
  car.hitPoints = 0.02;
  expect(damageCar(car, 1, 1)).toBe(true);
  const traffic = parkedCar(0, 0);
  traffic.hitPoints = 6;
  expect(damageCar(traffic, 5.94, 6)).toBe(false);
  expect(traffic.safe).toBe(1);
  expect(carDamage(traffic, 6)).toBeCloseTo(1 - 0.001 / 6, 10);
  traffic.safe = 0;
  traffic.hitPoints = 0.06;
  expect(damageCar(traffic, 0.001, 6)).toBe(true);
  expect(crashDamage(6000)).toBe(0.06);
});

test("the four corners are in body order and the nose is closer to the center of mass", () => {
  const car = parkedCar(30, 70, Math.PI / 2);
  expect(carCorners(car).map((p) => readings(...p))).toEqual(["-77.2, 105.2", "-77.2, 34.8", "94, 34.8", "94, 105.2"]);
});

test("glancing crashes transfer sideways velocity and spin to both bodies", () => {
  const trace: string[] = [];
  function impact(label: string, crash: ReturnType<typeof crashCars>, ...cars: Car[]) {
    if (!crash) throw new Error(`Expected contact in ${label}`);
    expect(crash.impulse).toBeGreaterThan(0);
    trace.push(`${label} impact: ${readings(crash.x, crash.z, crash.impulse)}`);
    for (const car of cars) trace.push(`  position, velocity, spin, speed: ${readings(car.x, car.z, car.vx, car.vz, car.spin, car.speed)}`);
  }

  const a = { ...parkedCar(0, 0, 0.32), vx: 360, vz: 590, spin: -0.54 };
  const b = { ...parkedCar(64, 49, -0.48), vx: -240, vz: 105, spin: 0.35 };
  const momentum = [a.vx + b.vx, a.vz + b.vz];
  impact("two cars scrape at an angle", crashCars(a, b), a, b);
  expect(a.vx + b.vx).toBeCloseTo(momentum[0] ?? 0, 8);
  expect(a.vz + b.vz).toBeCloseTo(momentum[1] ?? 0, 8);

  const intoWall = { ...parkedCar(-21, -20, -0.48), vx: 450, vz: 180, spin: 0.4 };
  impact("side of a raised barrier", crashIntoBox(intoWall, { x: 36, z: 16, heading: -0.22, halfWidth: 25, halfLength: 100 }), intoWall);

  const intoProp = { ...parkedCar(-3, -17, 0.41), vx: 410, vz: 520, spin: -0.3 };
  impact("front edge hits a round prop", crashIntoRound(intoProp, 61, 48, 27), intoProp);
  const corner = { ...parkedCar(0, 0, Math.PI / 4), vx: 410, vz: 290, spin: 0.08 };
  impact("round prop hits a rotated front corner", crashIntoRound(corner, 83, 16, 22), corner);

  const cross = { ...parkedCar(0, 0, 0), vx: 125, vz: 565 };
  const other = { ...parkedCar(8, -13, Math.PI / 2), vx: -165, vz: 50 };
  const hit = crashCars(cross, other);
  if (!hit) throw new Error("Expected the cross to overlap even though no corners are inside");
  expect(readings(cross.x, cross.z, other.x, other.z)).toBe("35.2, 0, -27.2, -13");
  trace.push(`crossed bodies contact: ${readings(hit.x, hit.z, hit.impulse)}`);
  expect(trace.join("\n")).toMatchSnapshot();
});

test("one push frees the sedan when a round prop starts inside its body", () => {
  const car = parkedCar(0, 0);
  const hit = crashIntoRound(car, 30, 14, 11);
  expect(hit).toMatchObject({ x: 19, z: 14, impulse: 0 });
  expect(car.x).toBeCloseTo(-16.2, 8);
  expect(car.z).toBe(0);

  const left = parkedCar(0, 0);
  expect(crashIntoRound(left, -30, 14, 11)?.x).toBeCloseTo(-19, 9);
  expect(left.x).toBeCloseTo(16.2, 9);

  const tail = parkedCar(0, 0);
  expect(crashIntoRound(tail, -3, -100, 9)?.z).toBeCloseTo(-91, 8);
  expect(tail.z).toBeCloseTo(16.2, 8);
  expect(tail.x).toBe(0);

  const center = parkedCar(0, 0);
  expect(crashIntoRound(center, 0, 0, 8)?.x).toBeCloseTo(-8, 9);
  expect(center.x).toBeCloseTo(-43.2, 9);
  const front = parkedCar(0, 0);
  expect(crashIntoRound(front, HALF_WIDTH - 16, HALF_LENGTH - 16 - CENTER_AHEAD, 10)?.z).toBeCloseTo(38, 9);
  expect(front.z).toBeCloseTo(-26, 9);
  expect(crashIntoRound(parkedCar(0, 0), 0, 80, 16)).toBeNull();
});

test("a spin over the first cylinder rebounds at the separated face without damage", () => {
  const car = { ...parkedCar(-110, 920), vx: 100, vz: 88, spin: 2.5 };
  const crash = crashIntoRound(car, -110, 920, 52);
  if (!crash) throw new Error("Expected the car to hit the cylinder");
  expect(crash.x).toBeCloseTo(-162, 9);
  expect(crash.z).toBe(920);
  expect(crash.impulse).toBeCloseTo(5859.375, 8);
  expect(crashDamage(crash.impulse)).toBe(0);
  expect([car.vx, car.vz, car.spin]).toEqual([-25, 88, 2.5]);
});

test("an exterior round prop at the exact side radius has no contact", () => {
  const parked = parkedCar(0, 0);
  expect(crashIntoRound(parked, HALF_WIDTH + 16, 0, 16)).toBeNull();
  const car = { ...parkedCar(0, 0), vx: 100, spin: 0.6 };
  const contact = crashIntoRound(car, 40, 7, 12);
  expect(contact?.x).toBe(HALF_WIDTH);
  expect(contact?.z).toBeCloseTo(7, 9);
  expect(contact?.impulse).toBeGreaterThan(0);
});

test("an exterior prop almost coincident with a corner still uses the original face normal", () => {
  const car = parkedCar(0, 0);
  const contact = crashIntoRound(car, 35.2 + 3e-7, 64 + 4e-7, 10);
  expect(contact).toEqual({ impulse: 0, x: 35.2, z: 63.99999999999999 });
  expect([car.x, car.z]).toEqual([0, -10]);

  const atLimit = parkedCar(-HALF_WIDTH, 0);
  expect(crashIntoRound(atLimit, 1e-6, 0, 8)).toEqual({ impulse: 0, x: 0, z: 0 });
  expect(atLimit.x).toBe(-HALF_WIDTH - (8 - 1e-6));
});

test("a round contact reports a nonfinite impulse the same way as the sedan's other impacts", () => {
  const car = { ...parkedCar(0, 0), vx: NaN, vz: 5 };
  const contact = crashIntoRound(car, 50, 0, 20);
  expect(contact?.impulse).toBeNaN();
  expect(car.vz).toBeNaN();
  expect(car.spin).toBeNaN();
  expect(car.x).toBeCloseTo(-5.2, 10);
});

test("a round prop starts inside a turned sedan and clears the nearest side or end", () => {
  const heading = 0.65;
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  for (const [across, along, nx, nz] of [
    [10, 10, -cos, sin], [1, -(HALF_LENGTH + CENTER_AHEAD) + 6, sin, cos],
  ] as const) {
    const car = parkedCar(10, 20, heading);
    const [x, z] = carPoint(car, across, along);
    const contact = crashIntoRound(car, x, z, 11);
    expect(contact?.x).toBeCloseTo(x + 11 * nx, 9);
    expect(contact?.z).toBeCloseTo(z + 11 * nz, 9);
  }
});

test("a small barrier inside the sedan needs one push to clear its whole width", () => {
  const car = parkedCar(0, 0);
  const barrier = { x: 27, z: 0, heading: 0, halfWidth: 3, halfLength: 10 };
  expect(crashIntoBox(car, barrier)).not.toBeNull();
  expect(car.x).toBeCloseTo(-11.2, 8);
  expect(car.z).toBe(0);
  expect(crashIntoBox(car, barrier)).toBeNull();
});

test("cars still collide when their height difference is exactly one body high", () => {
  const a = { ...parkedCar(0, 0), y: 1, vz: 300 };
  const b = { ...parkedCar(0, 150), y: 45.8 };
  expect(crashCars(a, b)?.impulse).toBeGreaterThan(0);
  expect(b.vz).toBeGreaterThan(0);
});

test("an exact edge is part of the contact, and a corner tie resolves on the across axis first", () => {
  const car = () => parkedCar(0, CENTER_AHEAD);
  const widthEdge = crashIntoBox(car(), { x: 0, z: 80, heading: 0, halfWidth: HALF_WIDTH, halfLength: 40 });
  expect(widthEdge?.z).toBeCloseTo(62.8, 9);
  const lengthEdge = crashIntoBox(car(), { x: 50, z: 0, heading: 0, halfWidth: 24, halfLength: HALF_LENGTH });
  expect(lengthEdge?.x).toBeCloseTo(30.6, 9);
  const corner = car();
  expect(crashIntoBox(corner, { x: HALF_WIDTH + 19, z: HALF_LENGTH + 19, heading: 0, halfWidth: 20, halfLength: 20 })).not.toBeNull();
  expect(corner.x).toBeCloseTo(-1, 9);
  expect(corner.z).toBe(CENTER_AHEAD);
});

test("a centered barrier clears the body in the deterministic positive direction", () => {
  const center = parkedCar(0, CENTER_AHEAD);
  expect(crashIntoBox(center, { x: 0, z: 0, heading: 0, halfWidth: 10, halfLength: 20 })).not.toBeNull();
  expect(center.x).toBeCloseTo(45.2, 9);
});

test("two angled bodies meet at the mean of their overlapping corners", () => {
  const car = parkedCar(0, 0, 0.4);
  const contact = crashIntoBox(car, { x: -50, z: 30, heading: 0.4, halfWidth: 25, halfLength: 45 });
  expect(contact?.x).toBeCloseTo(-26.97347515, 8);
  expect(contact?.z).toBeCloseTo(20.26454144, 8);
});

test("an overlap while backing away separates without a crash impulse", () => {
  const car = { ...parkedCar(0, 0), vx: 40, vz: -160, speed: -160 };
  expect(crashIntoRound(car, 0, 70, 12)?.impulse).toBe(0);
  expect([car.vx, car.vz, car.spin, car.speed]).toEqual([40, -160, 0, -160]);
});

test("a tangential speed too small to scrape does not change sideways velocity", () => {
  const car = { ...parkedCar(0, 0), vx: 32e-6, vz: 160 };
  expect(crashIntoRound(car, 0, 70, 12)?.impulse).toBeGreaterThan(0);
  expect(car.vx).toBe(32e-6);
});
