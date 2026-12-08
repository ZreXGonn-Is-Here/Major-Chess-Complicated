
import { clampElo } from "./ranked-config.js";

import {
  calculateRankedElo,
  randomRankedWinGain
} from "./ranked-elo.js";

export async function saveRankedResult({
  db,
  uid,
  matchId,
  outcome,
  ref,
  runTransaction,
  winGain
}) {
  if (!db || !ref || !runTransaction) {
    throw new Error("Firebase belum terhubung.");
  }

  if (!uid || !matchId) {
    throw new Error("UID dan Match ID wajib tersedia.");
  }

  if (!["win", "loss", "draw"].includes(outcome)) {
    throw new Error("Hasil pertandingan tidak valid.");
  }

  // Bonus dipilih sekali agar konsisten saat transaction retry.
  const chosenGain = outcome === "win"
    ? (winGain ?? randomRankedWinGain())
    : undefined;

  const userRef = ref(db, `users/${uid}`);

  let alreadyProcessed = false;

  const processedAt = Date.now();

  const transaction = await runTransaction(
    userRef,
    current => {
      current = current || {};

      const rankedResults = current.rankedResults || {};

      // Cegah hasil pertandingan diproses dua kali.
      if (rankedResults[matchId]) {
        alreadyProcessed = true;
        return current;
      }

      alreadyProcessed = false;

      const oldElo = clampElo(current.elo ?? 200);

      const result = calculateRankedElo(
        oldElo,
        outcome,
        chosenGain
      );

      return {
        ...current,

        elo: result.nextElo,

        rankedResults: {
          ...rankedResults,

          [matchId]: {
            outcome,
            previousElo: result.previousElo,
            newElo: result.nextElo,
            delta: result.delta,
            processedAt
          }
        }
      };
    },
    {
      applyLocally: false
    }
  );

  if (!transaction.committed) {
    throw new Error("Elo gagal disimpan ke Firebase.");
  }

  const profile = transaction.snapshot.val();

  const savedResult = profile?.rankedResults?.[matchId];

  if (!savedResult) {
    throw new Error("Data hasil Ranked tidak ditemukan.");
  }

  return {
    ...savedResult,
    alreadyProcessed,
    elo: clampElo(profile.elo ?? 200)
  };
}
