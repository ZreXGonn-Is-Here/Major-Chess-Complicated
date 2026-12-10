
import { ref, get, update } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";

import {
  auth,
  db,
  logoutAccount
} from "./firebase-config.js";

import {
  clampElo,
  getRankLabel
} from "./ranked-config.js";

const $ = id => document.getElementById(id);

const DAY = 7 * 24 * 60 * 60 * 1000;
const AVATAR_COUNT = 15;

let avatar =
  localStorage.getItem("majorChessAvatar") ||
  "avatar-01.png";

let profile = null;
let isSaving = false;

function cleanName(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ");
}

function rankText(elo) {
  return getRankLabel(clampElo(elo));
}

function showMessage(text, error = false) {
  $("profileMessage").textContent = text;
  $("profileMessage").style.color =
    error ? "#ff9d91" : "#f1dba0";
}

function render() {
  const user = auth.currentUser;

  const name =
    profile?.username ||
    localStorage.getItem("majorChessGuestName") ||
    "Guest Player";

  const elo = Number(profile?.elo ?? 200);
  const avatarFile = profile?.avatar || avatar;

  $("lobbyUsername").textContent = name;
  $("lobbyElo").textContent = elo;
  $("lobbyTitle").textContent = rankText(elo);

  $("lobbyAvatar").src =
    `assets/avatars/${avatarFile}`;

  $("navProfileLabel").textContent =
    user && !user.isAnonymous
      ? "EMAIL PROFILE"
      : "GUEST PROFILE";

  $("profileModalName").textContent = name;
  $("profileModalRank").textContent = rankText(elo);

  $("profileModalStatus").textContent =
    user && !user.isAnonymous
      ? "Email account · Cloud saved"
      : "Guest · Saved on this device";

  $("profileAvatarPreview").src =
    `assets/avatars/${avatarFile}`;

  $("profileUsernameInput").value = name;

  const last = Number(
    profile?.lastUsernameChangeAt ||
    localStorage.getItem("majorChessNameChangedAt") ||
    0
  );

  const remaining = Math.max(
    0,
    DAY - (Date.now() - last)
  );

  $("usernameCooldown").textContent =
    remaining
      ? `Username change available in ${Math.ceil(remaining / 86400000)} day(s).`
      : "Username can be changed once every 7 days.";

  $("profileUsernameInput").disabled = remaining > 0;

  $("saveLobbyProfile").disabled =
    remaining > 0 &&
    cleanName($("profileUsernameInput").value) !== name;

  $("emailAccountButton").hidden =
    !!(user && !user.isAnonymous);

  $("profileLogoutButton").hidden =
    !(user && !user.isAnonymous);
}

function buildPicker() {
  const picker = $("lobbyAvatarPicker");

  picker.innerHTML = "";

  for (let i = 1; i <= AVATAR_COUNT; i++) {
    const file =
      `avatar-${String(i).padStart(2, "0")}.png`;

    const button = document.createElement("button");

    button.type = "button";
    button.className =
      file === avatar ? "selected" : "";

    const img = document.createElement("img");

    img.src = `assets/avatars/${file}`;
    img.alt = `Avatar ${i}`;

    button.append(img);

    button.addEventListener("click", () => {
      avatar = file;

      localStorage.setItem(
        "majorChessAvatar",
        file
      );

      buildPicker();

      $("profileAvatarPreview").src = img.src;
    });

    picker.append(button);
  }
}

async function loadProfile(user) {
  if (!user || user.isAnonymous) {
    profile = null;
    render();
    return;
  }

  const snap = await get(
    ref(db, `users/${user.uid}`)
  );

  profile = snap.val() || {};

  if (!profile.username) {
    profile.username =
      user.email?.split("@")[0] ||
      "Major Chess Player";
  }

  if (profile.elo == null) profile.elo = 200;

  if (!profile.avatar) {
    profile.avatar = "avatar-01.png";
  }

  avatar = profile.avatar;

  localStorage.setItem(
    "majorChessAvatar",
    avatar
  );

  render();
  buildPicker();
}

$("openPlayerProfile").addEventListener("click", () => {
  $("profileModal").hidden = false;
  buildPicker();
  render();
});

$("profileCardButton").addEventListener("click", () => {
  $("profileModal").hidden = false;
  buildPicker();
  render();
});

$("closeProfile").addEventListener("click", () => {
  $("profileModal").hidden = true;
});

$("profileModal").addEventListener("click", e => {
  if (e.target === $("profileModal")) {
    $("profileModal").hidden = true;
  }
});

$("emailAccountButton").addEventListener("click", () => {
  window.location.href = "./account.html";
});

$("profileUsernameInput").addEventListener("input", () => {
  const name = cleanName(
    $("profileUsernameInput").value
  );

  $("saveLobbyProfile").disabled =
    name.length < 3 ||
    name.length > 18 ||
    $("profileUsernameInput").disabled;
});

$("saveLobbyProfile").addEventListener("click", async () => {
  if (isSaving) return;

  isSaving = true;

  try {
    const name = cleanName(
      $("profileUsernameInput").value
    );

    if (name.length < 3 || name.length > 18) {
      throw new Error(
        "Username harus 3–18 karakter."
      );
    }

    const user = auth.currentUser;

    if (user && !user.isAnonymous) {
      const snap = await get(
        ref(db, `users/${user.uid}`)
      );

      const old = snap.val() || {};

      const changed =
        name !== (old.username || "");

      const last = Number(
        old.lastUsernameChangeAt || 0
      );

      if (changed && Date.now() - last < DAY) {
        throw new Error(
          "Username hanya bisa diganti sekali setiap 7 hari."
        );
      }

      await update(
        ref(db, `users/${user.uid}`),
        {
          username: name,
          avatar,
          elo: Number(old.elo ?? 200),
          lastUsernameChangeAt:
            changed ? Date.now() : last,
          updatedAt: Date.now()
        }
      );

      profile = {
        ...old,
        username: name,
        avatar,
        elo: Number(old.elo ?? 200),
        lastUsernameChangeAt:
          changed ? Date.now() : last
      };

    } else {
      const old =
        localStorage.getItem("majorChessGuestName") ||
        "Guest Player";

      const last = Number(
        localStorage.getItem("majorChessNameChangedAt") || 0
      );

      if (
        name !== old &&
        last &&
        Date.now() - last < DAY
      ) {
        throw new Error(
          "Username guest hanya bisa diganti sekali setiap 7 hari."
        );
      }

      localStorage.setItem(
        "majorChessGuestName",
        name
      );

      if (name !== old) {
        localStorage.setItem(
          "majorChessNameChangedAt",
          String(Date.now())
        );
      }

      localStorage.setItem(
        "majorChessAvatar",
        avatar
      );
    }

    render();
    showMessage("Profil berhasil disimpan.");

  } catch (e) {
    showMessage(e.message, true);

  } finally {
    isSaving = false;
  }
});

$("profileLogoutButton").addEventListener(
  "click",
  async () => {
    try {
      await logoutAccount();

      profile = null;
      render();

      showMessage("Logout berhasil.");

    } catch (e) {
      showMessage(e.message, true);
    }
  }
);

auth.onAuthStateChanged(async user => {
  try {
    await loadProfile(user);
  } catch (e) {
    showMessage(e.message, true);
  }
});

render();
buildPicker();
