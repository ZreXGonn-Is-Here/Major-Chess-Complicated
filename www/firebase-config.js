import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";

import {
  getAuth,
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

// Login Guest hanya jika memang belum ada sesi aktif.
export const guestLogin = () => signInAnonymously(auth);

// Tunggu Firebase selesai memulihkan sesi sebelumnya.
export async function ensureAuthReady() {
  await auth.authStateReady();

  if (!auth.currentUser) {
    await guestLogin();
  }

  return auth.currentUser;
}

export const registerAccount = (email, password) =>
  createUserWithEmailAndPassword(auth, email, password);

export const loginAccount = (email, password) =>
  signInWithEmailAndPassword(auth, email, password);

export const logoutAccount = () =>
  signOut(auth);

export const resetAccountPassword = email =>
  sendPasswordResetEmail(auth, email);

export const googleProvider = new GoogleAuthProvider();

export const loginWithGoogle = () =>
  signInWithPopup(auth, googleProvider);

export const loginWithGoogleRedirect = () =>
  signInWithRedirect(auth, googleProvider);

export const getGoogleRedirectResult = () =>
  getRedirectResult(auth);
