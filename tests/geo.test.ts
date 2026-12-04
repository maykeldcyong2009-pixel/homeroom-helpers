import assert from "node:assert/strict";
import { test } from "node:test";
import { distanceKm, formatKm, fromMap, MAX_POINTS, roundPoints, shuffledPlaces, toMap } from "../src/lib/games/geo";
import { PLACES, REGIONS } from "../src/lib/games/places";

test("pinpoint: distances are right", () => {
  // Paris -> London is about 344 km; the same point is 0.
  const d = distanceKm([48.8566, 2.3522], [51.5074, -0.1278]);
  assert.ok(Math.abs(d - 344) < 5, String(d));
  assert.equal(distanceKm([10, 20], [10, 20]), 0);
  // Half way round the world is about 20,000 km.
  assert.ok(Math.abs(distanceKm([0, 0], [0, 180]) - 20015) < 5);
});

test("pinpoint: points fade with distance and a hint halves them", () => {
  assert.equal(roundPoints(3), MAX_POINTS);
  assert.ok(roundPoints(500) > roundPoints(2000));
  assert.ok(roundPoints(15000) < 50);
  assert.equal(roundPoints(3, true), MAX_POINTS / 2);
  assert.equal(formatKm(0.4), "less than 1 km");
  assert.equal(formatKm(1234.4), "1,234 km");
});

test("pinpoint: map coordinates round-trip", () => {
  assert.deepEqual(toMap(0, 0), [180, 90]);
  const [lat, lon] = fromMap(...toMap(-33.9, 151.2));
  assert.ok(Math.abs(lat + 33.9) < 1e-9 && Math.abs(lon - 151.2) < 1e-9);
});

test("pinpoint: places are valid and every region has enough", () => {
  const titles = new Set<string>();
  for (const p of PLACES) {
    assert.ok(Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180, p.wiki);
    assert.ok(!/\s/.test(p.wiki), `${p.wiki} uses spaces`);
    assert.ok(!titles.has(p.wiki), `${p.wiki} twice`);
    titles.add(p.wiki);
  }
  for (const r of REGIONS) assert.ok(PLACES.filter((p) => p.region === r.id).length >= 6, r.id);
  const world = shuffledPlaces("world", () => 0.3);
  assert.equal(world.length, PLACES.length);
  assert.equal(new Set(world.slice(0, 5).map((p) => p.region)).size, 5, "first rounds come from different regions");
  assert.ok(shuffledPlaces("oceania").every((p) => p.region === "oceania"));
});
