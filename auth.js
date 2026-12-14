import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const FIREBASE_CONFIG = {
  apiKey: "TON_API_KEY",
  authDomain: "suividriver-3cf7e.firebaseapp.com",
  projectId: "suividriver-3cf7e",
  storageBucket: "suividriver-3cf7e.appspot.com",
  messagingSenderId: "TON_SENDER_ID",
  appId: "TON_APP_ID"
};

export const DRIVER_EMAIL = "tagawa.driver@gmail.com";

export const app = initializeApp(FIREBASE_CONFIG);
export const auth = getAuth(app);
export const db = getFirestore(app);

export function isDriverEmail(email) {
  return String(email || "").trim().toLowerCase() === DRIVER_EMAIL;
}

export function loginUser(email, password) {
  const cleanEmail = String(email || "").trim();
  return signInWithEmailAndPassword(auth, cleanEmail, password);
}

export function logoutUser() {
  return signOut(auth);
}

export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback);
}