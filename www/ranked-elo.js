
import {
  RANKED_MIN_ELO,
  RANKED_MAX_ELO,
  clampElo
} from "./ranked-config.js";

export const RANKED_WIN_MIN = 8;
export const RANKED_WIN_MAX = 15;
export const RANKED_LOSS_PENALTY = 8;

export function randomRankedWinGain(random = Math.random) {
  const value = random();

  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError("Random value tidak valid.");
  }

  return 8 + Math.floor(value * 8);
}

export function calculateRankedElo(currentElo, outcome, winGain) {
  const current = clampElo(currentElo);

  if (outcome === "win") {
    const gain = winGain ?? randomRankedWinGain();

    if (!Number.isInteger(gain) || gain < 8 || gain > 15) {
      throw new RangeError("Bonus kemenangan harus 8-15.");
    }

    const nextElo = Math.min(
      RANKED_MAX_ELO,
      current + gain
    );

    return {
      previousElo: current,
      nextElo,
      delta: nextElo - current,
      outcome
    };
  }

  if (outcome === "loss") {
    const nextElo = Math.max(
      RANKED_MIN_ELO,
      current - RANKED_LOSS_PENALTY
    );

    return {
      previousElo: current,
      nextElo,
      delta: nextElo - current,
      outcome
    };
  }

  if (outcome === "draw") {
    return {
      previousElo: current,
      nextElo: current,
      delta: 0,
      outcome
    };
  }

  throw new TypeError(
    'Outcome harus "win", "loss", atau "draw".'
  );
}
