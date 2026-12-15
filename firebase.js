import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyA4tHuSFJbw-lkPCsE8JwPpJ2uAXrYFWJo",
  authDomain: "suividriver-3cf7e.firebaseapp.com",
  projectId: "suividriver-3cf7e",
  storageBucket: "suividriver-3cf7e.firebasestorage.app",
  messagingSenderId: "186637688389",
  appId: "1:186637688389:web:d3de0534b21d0420f48d2c",
  measurementId: "G-TJ3FPL7P3F"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Persistance de session authentifiée
setPersistence(auth, browserLocalPersistence).catch(() => {});

// Cloud Firestore avec cache persistant multi-onglets / hors connexion
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
});
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
