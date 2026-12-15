import { auth, db } from "./firebase.js";
import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const LOGIN_URL = "./login.html";
const STORAGE_KEY = "indrive_tracker_params";

const formEl = document.getElementById("parametres-form");
const chauffeurInput = document.getElementById("part-chauffeur-pct");
const proprietaireInput = document.getElementById("part-proprietaire-pct");
const vehiculeInput = document.getElementById("vehicule-label");
const resetBtn = document.getElementById("btn-reset-params");
const logoutBtn = document.getElementById("btn-logout-top");

const statusEl = document.getElementById("params-status");
const feedbackEl = document.getElementById("params-feedback");

let currentUser = null;

function setFeedback(msg, isOk = false) {
  if (!feedbackEl) return;
  feedbackEl.textContent = msg || "";
  feedbackEl.style.color = isOk ? "#4ade80" : "#fb7185";
}

function syncOwnerPct() {
  if (!chauffeurInput || !proprietaireInput) return;
  let val = Number(chauffeurInput.value);
  if (Number.isNaN(val)) val = 40;
  val = Math.max(0, Math.min(100, Math.round(val)));
  chauffeurInput.value = String(val);
  proprietaireInput.value = String(100 - val);
}

function applyParamsToForm(params) {
  const chauf =
    params && params.partChauffeurPct !== undefined
      ? Number(params.partChauffeurPct)
      : 40;
  if (chauffeurInput) chauffeurInput.value = String(chauf);
  if (vehiculeInput) vehiculeInput.value = (params && params.vehiculeNote) || "";
  syncOwnerPct();
}

async function loadParams() {
  if (!currentUser) return;
  if (statusEl) statusEl.textContent = "Chargement des paramètres...";

  try {
    const cached = localStorage.getItem(STORAGE_KEY);
    if (cached) {
      applyParamsToForm(JSON.parse(cached));
    }
  } catch (_) {}

  try {
    const snap = await getDoc(doc(db, "users", currentUser.uid, "config", "parametres"));
    if (snap.exists()) {
      const data = snap.data();
      applyParamsToForm(data);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } else {
      applyParamsToForm({ partChauffeurPct: 40, partProprietairePct: 60, vehiculeNote: "" });
    }
    if (statusEl) statusEl.textContent = "Paramètres chargés.";
  } catch (err) {
    if (statusEl) statusEl.textContent = "Chargement local uniquement.";
    setFeedback(`Firestore : ${(err && (err.code || err.message)) || err}`);
  }
}

if (chauffeurInput) {
  chauffeurInput.addEventListener("input", syncOwnerPct);
  chauffeurInput.addEventListener("change", syncOwnerPct);
}

if (resetBtn) {
  resetBtn.addEventListener("click", () => {
    setFeedback("");
    applyParamsToForm({ partChauffeurPct: 40, partProprietairePct: 60, vehiculeNote: "" });
    setFeedback("Valeurs par défaut (40 % / 60 %) restaurées. Cliquez sur Enregistrer.", true);
  });
}

if (formEl) {
  formEl.addEventListener("submit", async (e) => {
    e.preventDefault();
    setFeedback("");

    if (!currentUser) {
      window.location.replace(LOGIN_URL);
      return;
    }

    syncOwnerPct();
    const partChauffeurPct = Number(chauffeurInput ? chauffeurInput.value : 40);
    const partProprietairePct = 100 - partChauffeurPct;
    const vehiculeNote = vehiculeInput ? vehiculeInput.value.trim() : "";

    const payload = {
      partChauffeurPct,
      partProprietairePct,
      vehiculeNote,
      updatedAt: new Date().toISOString()
    };

    try {
      await setDoc(
        doc(db, "users", currentUser.uid, "config", "parametres"),
        payload,
        { merge: true }
      );
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      if (statusEl) statusEl.textContent = "Paramètres enregistrés.";
      setFeedback("Répartition enregistrée avec succès.", true);
    } catch (err) {
      setFeedback(`Erreur d'enregistrement : ${(err && (err.code || err.message)) || err}`);
    }
  });
}

if (logoutBtn) {
  logoutBtn.addEventListener("click", async () => {
    await signOut(auth);
    window.location.replace(LOGIN_URL);
  });
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.replace(LOGIN_URL);
    return;
  }
  currentUser = user;
  await loadParams();
});