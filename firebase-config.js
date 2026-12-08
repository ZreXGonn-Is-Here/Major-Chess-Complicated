
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";

import {
  getAuth,
  browserLocalPersistence,
  setPersistence,
  signInAnonymously,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";

import {
  getDatabase
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyAQqjBSZQ6yA3Vfoz151ioX5jMcXHo6QRc",
  authDomain: "catur-game-a4e48.firebaseapp.com",
  databaseURL: "https://catur-game-a4e48-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "catur-game-a4e48",
  storageBucket: "catur-game-a4e48.firebasestorage.app",
  messagingSenderId: "748901261195",
  appId: "1:748901261195:web:480f13d03857770e3f198e"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getDatabase(app);

// Simpan sesi login agar bertahan saat berpindah halaman.
export const authPersistenceReady = setPersistence(
  auth,
  browserLocalPersistence
);

// Guest hanya dibuat jika Online Duel memerlukannya
// dan memang belum ada sesi akun yang aktif.
export async function guestLogin() {
  await authPersistenceReady;
  await auth.authStateReady();

  if (auth.currentUser) {
    return auth.currentUser;
  }

  const result = await signInAnonymously(auth);
  return result.user;
}

// Tunggu Firebase memulihkan sesi sebelum mengambil akun.
export async function ensureAuthReady() {
  await authPersistenceReady;
  await auth.authStateReady();

  if (!auth.currentUser) {
    await guestLogin();
  }

  return auth.currentUser;
}

export async function registerAccount(email, password) {
  await authPersistenceReady;

  return createUserWithEmailAndPassword(
    auth,
    email,
    password
  );
}

export async function loginAccount(email, password) {
  await authPersistenceReady;

  return signInWithEmailAndPassword(
    auth,
    email,
    password
  );
}

export async function logoutAccount() {
  await authPersistenceReady;

  return signOut(auth);
}

export async function resetAccountPassword(email) {
  await authPersistenceReady;

  return sendPasswordResetEmail(auth, email);
}

export const googleProvider = new GoogleAuthProvider();

export async function loginWithGoogle() {
  await authPersistenceReady;

  return signInWithPopup(auth, googleProvider);
}

export async function loginWithGoogleRedirect() {
  await authPersistenceReady;

  return signInWithRedirect(auth, googleProvider);
}

export async function getGoogleRedirectResult() {
  await authPersistenceReady;

  return getRedirectResult(auth);
}
