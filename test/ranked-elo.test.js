
import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateRankedElo,
  randomRankedWinGain
} from "../ranked-elo.js";

test("Menang mendapatkan 8 sampai 15 Elo", () => {
  for (let gain = 8; gain <= 15; gain++) {
    const result = calculateRankedElo(200, "win", gain);

    assert.equal(result.delta, gain);
    assert.equal(result.nextElo, 200 + gain);
  }
});

test("Bonus kemenangan memiliki rentang 8-15", () => {
  assert.equal(randomRankedWinGain(() => 0), 8);
  assert.equal(randomRankedWinGain(() => 0.5), 12);
  assert.equal(randomRankedWinGain(() => 0.999999), 15);
});

test("Kalah pada Elo awal tidak membuat Elo kurang dari 200", () => {
  const result = calculateRankedElo(200, "loss");

  assert.equal(result.nextElo, 200);
  assert.equal(result.delta, 0);
});

test("Kalah setelah memperoleh Elo mengurangi 8", () => {
  const result = calculateRankedElo(220, "loss");

  assert.equal(result.nextElo, 212);
  assert.equal(result.delta, -8);
});

test("Elo tidak bisa turun di bawah 200", () => {
  const result = calculateRankedElo(204, "loss");

  assert.equal(result.nextElo, 200);
});

test("Seri tidak mengubah Elo", () => {
  const result = calculateRankedElo(487, "draw");

  assert.equal(result.nextElo, 487);
  assert.equal(result.delta, 0);
});

test("Elo tidak melewati maksimum 2500", () => {
  const result = calculateRankedElo(2498, "win", 15);

  assert.equal(result.nextElo, 2500);
  assert.equal(result.delta, 2);
});

test("Hasil dan bonus tidak valid ditolak", () => {
  assert.throws(
    () => calculateRankedElo(200, "unknown")
  );

  assert.throws(
    () => calculateRankedElo(200, "win", 7)
  );

  assert.throws(
    () => calculateRankedElo(200, "win", 16)
  );
});
