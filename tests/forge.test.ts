import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ACHIEVEMENTS, allTime, type ForgeState, applyStarBonus, availableUpgrades, checkAchievements, exportSave, FORGE_START, forgeBuy,
  forgeBuyPerk, forgeBuyTap, forgeBuyUpgrade, forgeCost, forgeRate, forgeRebirth, forgeSell, forgeSellValue, forgeTap,
  forgeTapValue, forgeTick, importSave, newsFor, nextStarDelay, offlineEarnings, pendingShards, rollStarBonus,
  shardsFor, UPGRADES,
} from "../src/lib/games/forge";

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const T = 1_000_000;

test("tap, buy buildings in bulk, sell for half back", () => {
  let s: ForgeState = FORGE_START;
  s = forgeTap(s, T, 15);
  assert.equal(s.dust, 15);
  assert.equal(forgeBuy(FORGE_START, "probe"), null);
  s = forgeBuy(s, "probe")!;
  assert.equal(s.owned.probe, 1);
  close(forgeRate(s), 0.1);
  s = forgeTick(s, 10, T);
  close(s.dust, 1);
  s = { ...s, dust: 1000 };
  const ten = forgeBuy(s, "probe", 10)!;
  assert.equal(ten.owned.probe, 11);
  close(s.dust - ten.dust, forgeCost(s, "probe", 10));
  const sold = forgeSell(ten, "probe", 5)!;
  assert.equal(sold.owned.probe, 6);
  assert.ok(sold.dust - ten.dust === forgeSellValue(ten, "probe", 5));
  assert.ok(forgeSellValue(ten, "probe", 5) < forgeCost(sold, "probe", 5));
  assert.equal(forgeSell(FORGE_START, "probe"), null);
  const tapUp = forgeBuyTap({ ...s, dust: 100 })!;
  assert.equal(forgeTapValue(tapUp), 2);
});

test("upgrades unlock, double buildings and boost everything", () => {
  let s: ForgeState = { ...FORGE_START, dust: 1e6, owned: { scope: 1 } };
  close(forgeRate(s), 1);
  const up = availableUpgrades(s).find((u) => u.id === "scope-1");
  assert.ok(up, "Telescope Mk II shows after owning one");
  assert.ok(!availableUpgrades(s).some((u) => u.id === "scope-2"), "Mk III needs 10 Telescopes");
  s = forgeBuyUpgrade(s, "scope-1")!;
  close(forgeRate(s), 2);
  assert.equal(forgeBuyUpgrade(s, "scope-1"), null, "can't buy twice");
  s = { ...s, total: 1e5 };
  s = forgeBuyUpgrade(s, "global-1")!;
  close(forgeRate(s), 2 * 1.05);
  assert.equal(new Set(UPGRADES.map((u) => u.id)).size, UPGRADES.length);
  // Tap upgrades add 1% of per-second to every tap.
  s = forgeBuyUpgrade({ ...s, taps: 100, dust: 1e6 }, "tap-1")!;
  close(forgeTapValue(s), 1 + forgeRate(s) * 0.01);
});

test("shooting stars: lucky, supernova and star shower", () => {
  const s = { ...FORGE_START, dust: 1000, owned: { scope: 10 } };
  const lucky = rollStarBonus(s, () => 0.1);
  assert.equal(lucky.kind, "lucky");
  const afterLucky = applyStarBonus(s, lucky, T);
  assert.equal(afterLucky.stars, 1);
  assert.ok(afterLucky.dust > s.dust);

  const nova = rollStarBonus(s, () => 0.5);
  assert.equal(nova.kind, "supernova");
  const boosted = applyStarBonus(s, nova, T);
  close(forgeRate(boosted, T + 1000), forgeRate(s) * 5);
  close(forgeRate(boosted, T + 61_000), forgeRate(s));
  assert.equal(forgeTick(boosted, 1, T + 61_000).buffs.length, 0, "expired buffs are cleared");

  const shower = applyStarBonus(s, rollStarBonus(s, () => 0.95), T);
  close(forgeTapValue(shower, T + 1000), forgeTapValue(s) * 50);

  const charmed = rollStarBonus({ ...s, perks: ["charm"] }, () => 0.5);
  assert.equal(charmed.kind === "supernova" && charmed.seconds, 120);
  assert.equal(nextStarDelay({ ...s, perks: ["magnet"] }, () => 0), 22.5);
});

test("achievements give +2% each and are only earned once", () => {
  const s = { ...FORGE_START, total: 2000, taps: 150, owned: { scope: 1 } };
  const { state, earned } = checkAchievements(s);
  const ids = earned.map((a) => a.id);
  assert.ok(ids.includes("made-100") && ids.includes("made-1000") && ids.includes("taps-100") && ids.includes("own-scope-1"));
  close(forgeRate(state), 1 * (1 + 0.02 * earned.length));
  assert.equal(checkAchievements(state).earned.length, 0);
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, ACHIEVEMENTS.length);
  assert.ok(ACHIEVEMENTS.length >= 70);
});

test("rebirth: shards from all-time stardust, perks, head start", () => {
  assert.equal(shardsFor(1e8 - 1), 0);
  assert.equal(shardsFor(1e8), 1);
  assert.equal(shardsFor(8e8), 2);
  let s: ForgeState = { ...FORGE_START, dust: 5e8, total: 8e8, owned: { probe: 50, scope: 20 }, upgrades: ["probe-1", "tap-1"], tapLevel: 3, achievements: ["made-100"] };
  assert.equal(pendingShards(s), 2);
  s = forgeRebirth(s);
  assert.equal(s.shards, 2);
  assert.equal(s.dust, 0);
  assert.equal(allTime(s), 8e8);
  assert.deepEqual(s.owned, {});
  assert.deepEqual(s.upgrades, []);
  assert.equal(s.tapLevel, 0);
  assert.deepEqual(s.achievements, ["made-100"], "achievements are kept");
  assert.equal(pendingShards(s), 0);
  s = forgeBuyPerk(s, "headstart")!;
  assert.equal(s.shardsSpent, 2);
  assert.equal(forgeBuyPerk(s, "magnet"), null, "not enough shards");
  close(forgeRate({ ...s, owned: { scope: 1 } }), 1 * 1.02 * 1.04, );
  const again = forgeRebirth({ ...s, total: 1e3 });
  assert.deepEqual(again.owned, { probe: 10, scope: 5 });
  const keep = forgeRebirth({ ...s, perks: ["keepsake"], tapLevel: 4, upgrades: ["tap-1", "probe-1"] });
  assert.equal(keep.tapLevel, 4);
  assert.deepEqual(keep.upgrades, ["tap-1"]);
});

test("offline earnings, news and save codes", () => {
  const s = { ...FORGE_START, owned: { scope: 10 } };
  const r = forgeRate(s);
  close(offlineEarnings(s, 3600).gained, r * 1800);
  close(offlineEarnings(s, 10 * 3600).gained, r * 3600);
  close(offlineEarnings({ ...s, perks: ["nightshift"] }, 10 * 3600).gained, r * 8 * 3600);
  assert.ok(newsFor(s, () => 0).length > 10);
  const code = exportSave({ ...s, dust: 1234.5, achievements: ["made-100"] });
  const back = importSave(code)!;
  assert.equal(back.dust, 1234.5);
  assert.deepEqual(back.achievements, ["made-100"]);
  assert.equal(importSave("not a save"), null);
  assert.equal(importSave(btoa(JSON.stringify({ g: "other", s: { dust: 1 } }))), null);
});
