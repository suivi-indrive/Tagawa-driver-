import { auth, db } from "./firebase.js";
import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const LOGIN_URL = "./login.html";

const form = document.getElementById("recette-form");
const dateInput = document.getElementById("recette-date");
const montantInput = document.getElementById("recette-montant");
const noteInput = document.getElementById("recette-note");
const saveBtn = document.getElementById("btn-save-recette");
const logoutBtn = document.getElementById("btn-logout-top");
const feedbackEl = document.getElementById("recette-feedback");
const summaryEl = document.getElementById("recette-current-summary");

let currentUser = null;

document.documentElement.style.visibility = "hidden";

function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getInitialDate() {
  const params = new URLSearchParams(window.location.search);
  const queryDate = params.get("date");
  if (queryDate && /^\d{4}-\d{2}-\d{2}$/.test(queryDate)) {
    return queryDate;
  }
  return getTodayDateString();
}

function formatAriary(value) {
  const num = Number(value) || 0;
  return `${num.toLocaleString("fr-FR")} Ar`;
}

function setFeedback(message, isSuccess = false) {
  if (!feedbackEl) return;
  feedbackEl.textContent = message || "";
  feedbackEl.style.color = isSuccess ? "#4ade80" : "#fb7185";
}

function setBusy(busy) {
  if (saveBtn) saveBtn.disabled = busy;
  if (dateInput) dateInput.disabled = busy;
  if (montantInput) montantInput.disabled = busy;
  if (noteInput) noteInput.disabled = busy;
}

function getDayDocRef(uid, dateStr) {
  return doc(db, "users", uid, "journees", dateStr);
}

async function loadRecetteForDate(dateStr) {
  if (!currentUser || !dateStr) return;
  if (summaryEl) {
    summaryEl.textContent = `Chargement du ${dateStr}...`;
  }

  try {
    const snap = await getDoc(getDayDocRef(currentUser.uid, dateStr));
    if (snap.exists()) {
      const data = snap.data();
      const recette = Number(data.recette ?? data.recettes ?? 0) || 0;
      const note = data.note || "";
      if (montantInput) montantInput.value = recette > 0 ? String(recette) : "";
      if (noteInput) noteInput.value = note;
      if (summaryEl) {
        summaryEl.textContent = `Date ${dateStr} : recette actuelle = ${formatAriary(recette)}${note ? ` — ${note}` : ""}`;
      }
    } else {
      if (montantInput) montantInput.value = "";
      if (noteInput) noteInput.value = "";
      if (summaryEl) {
        summaryEl.textContent = `Aucune recette enregistrée pour le ${dateStr} (0 Ar).`;
      }
    }
  } catch (err) {
    if (summaryEl) {
      summaryEl.textContent = "Impossible de charger la recette de cette date.";
    }
    setFeedback(`Erreur de chargement : ${(err && (err.code || err.message)) || err}`);
  }
}

async function handleSaveRecette(e) {
  if (e) e.preventDefault();
  setFeedback("");

  if (!currentUser) {
    window.location.replace(LOGIN_URL);
    return;
  }

  const dateStr = dateInput ? dateInput.value : "";
  const rawMontant = montantInput ? montantInput.value.trim() : "";
  const montant = Number(rawMontant);
  const note = noteInput ? noteInput.value.trim() : "";

  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    setFeedback("Veuillez sélectionner une date valide.");
    return;
  }

  if (rawMontant === "" || Number.isNaN(montant) || montant < 0) {
    setFeedback("Veuillez saisir un montant valide en Ariary (0 ou plus).");
    return;
  }

  setBusy(true);
  try {
    await setDoc(
      getDayDocRef(currentUser.uid, dateStr),
      {
        date: dateStr,
        recette: montant,
        note,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );

    setFeedback(`Recette enregistrée (${formatAriary(montant)}) pour le ${dateStr}.`, true);
    await loadRecetteForDate(dateStr);
  } catch (err) {
    setFeedback(`Échec de l'enregistrement : ${(err && (err.code || err.message)) || err}`);
  } finally {
    setBusy(false);
  }
}

if (dateInput && !dateInput.value) {
  dateInput.value = getInitialDate();
}

if (dateInput) {
  dateInput.addEventListener("change", () => {
    setFeedback("");
    loadRecetteForDate(dateInput.value);
  });
}

if (form) {
  form.addEventListener("submit", handleSaveRecette);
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
  document.documentElement.style.visibility = "visible";
  const activeDate = dateInput && dateInput.value ? dateInput.value : getInitialDate();
  if (dateInput) dateInput.value = activeDate;
  await loadRecetteForDate(activeDate);
});