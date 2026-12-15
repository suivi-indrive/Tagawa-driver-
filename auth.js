import { auth, db } from "./firebase.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const DASHBOARD_URL = "./dashboard.html";

export function subscribeAuthState(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function registerEmailPassword(email, password) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const user = cred.user;
  await setDoc(
    doc(db, "users", user.uid),
    {
      uid: user.uid,
      email: user.email || email,
      role: "driver",
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
  return user;
}

export async function loginEmailPassword(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function logoutCurrentUser() {
  await signOut(auth);
}

function initLoginPage() {
  const form = document.getElementById("login-form");
  const emailEl = document.getElementById("login-email");
  const passEl = document.getElementById("login-password");
  const loginBtn = document.getElementById("btn-login");
  const registerBtn = document.getElementById("btn-register");
  const errorEl = document.getElementById("auth-error");

  if (!form && !loginBtn && !registerBtn) return;

  const setError = (msg) => {
    if (errorEl) errorEl.textContent = msg || "";
  };

  const setBusy = (busy) => {
    if (loginBtn) loginBtn.disabled = busy;
    if (registerBtn) registerBtn.disabled = busy;
  };

  const openDashboard = () => {
    window.location.assign(DASHBOARD_URL);
  };

  const handleLogin = async (e) => {
    if (e) e.preventDefault();
    setError("");

    const emailVal = emailEl ? emailEl.value.trim() : "";
    const passVal = passEl ? passEl.value : "";

    if (!emailVal || !passVal) {
      setError("Saisissez votre adresse e-mail et votre mot de passe.");
      return;
    }

    setBusy(true);
    try {
      await loginEmailPassword(emailVal, passVal);
      openDashboard();
    } catch (err) {
      setError(`Connexion impossible : ${(err && (err.code || err.message)) || err}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e) => {
    if (e) e.preventDefault();
    setError("");

    const emailVal = emailEl ? emailEl.value.trim() : "";
    const passVal = passEl ? passEl.value : "";

    if (!emailVal || passVal.length < 6) {
      setError("Saisissez une adresse e-mail valide et un mot de passe d'au moins 6 caractères.");
      return;
    }

    setBusy(true);
    try {
      await registerEmailPassword(emailVal, passVal);
      openDashboard();
    } catch (err) {
      setError(`Création de compte impossible : ${(err && (err.code || err.message)) || err}`);
    } finally {
      setBusy(false);
    }
  };

  if (form) form.addEventListener("submit", handleLogin);
  if (registerBtn) registerBtn.addEventListener("click", handleRegister);
}

initLoginPage();