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
  authDomain: "TON_PROJET.firebaseapp.com",
  projectId: "TON_PROJET",
  storageBucket: "TON_PROJET.appspot.com",
  messagingSenderId: "TON_SENDER_ID",
  appId: "TON_APP_ID"
};

export const DRIVER_EMAIL = "tagawa.driver@gmail.com";

const app = initializeApp(FIREBASE_CONFIG);
export const auth = getAuth(app);
export const db = getFirestore(app);

export function isDriverEmail(email) {
  return (email || "").toLowerCase() === DRIVER_EMAIL.toLowerCase();
}

export function loginUser(email, password) {
  return signInWithEmailAndPassword(auth, (email || "").trim(), password);
}

export function logoutUser() {
  return signOut(auth);
}

export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback);
}
// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyA4tHuSFJbw-lkPCsE8JwPpJ2uAXrYFWJo",
  authDomain: "suividriver-3cf7e.firebaseapp.com",
  projectId: "suividriver-3cf7e",
  storageBucket: "suividriver-3cf7e.firebasestorage.app",
  messagingSenderId: "186637688389",
  appId: "1:186637688389:web:d3de0534b21d0420f48d2c",
  measurementId: "G-TJ3FPL7P3F"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);