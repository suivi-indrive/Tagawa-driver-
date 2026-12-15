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
const CATEGORIES = ["Carburant", "Repas", "Parking", "Imprévu", "Autres"];

const form = document.getElementById("depense-form");
const dateInput = document.getElementById("depense-date");
const categorieSelect = document.getElementById("depense-categorie");
const montantInput = document.getElementById("depense-montant");
const noteInput = document.getElementById("depense-note");
const saveBtn = document.getElementById("btn-save-depense");
const logoutBtn = document.getElementById("btn-logout-top");
const feedbackEl = document.getElementById("depense-feedback");
const totalSummaryEl = document.getElementById("depense-total-summary");
const listEl = document.getElementById("depense-list");

let currentUser = null;
let currentExpenses = [];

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
  if (categorieSelect) categorieSelect.disabled = busy;
  if (montantInput) montantInput.disabled = busy;
  if (noteInput) noteInput.disabled = busy;
}

function getDayDocRef(uid, dateStr) {
  return doc(db, "users", uid, "journees", dateStr);
}

function computeTotal(expenses) {
  return expenses.reduce((sum, item) => sum + (Number(item.montant) || 0), 0);
}

function renderExpenses(dateStr, expenses) {
  const total = computeTotal(expenses);
  if (totalSummaryEl) {
    totalSummaryEl.textContent = `Date ${dateStr} : total dépenses = ${formatAriary(total)} (${expenses.length} ligne${expenses.length > 1 ? "s" : ""})`;
  }

  if (!listEl) return;
  listEl.innerHTML = "";

  if (!expenses.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "Aucune dépense enregistrée pour cette date.";
    listEl.appendChild(empty);
    return;
  }

  expenses.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "feature-item";

    const topLine = document.createElement("div");
    topLine.style.display = "flex";
    topLine.style.alignItems = "center";
    topLine.style.justifyContent = "space-between";
    topLine.style.gap = "10px";

    const title = document.createElement("strong");
    title.textContent = `${item.categorie || "Autres"} — ${formatAriary(item.montant)}`;

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-secondary";
    delBtn.style.padding = "6px 10px";
    delBtn.style.fontSize = "0.8rem";
    delBtn.textContent = "Supprimer";
    delBtn.addEventListener("click", () => handleDeleteExpense(dateStr, index));

    topLine.appendChild(title);
    topLine.appendChild(delBtn);
    row.appendChild(topLine);

    if (item.note) {
      const noteSpan = document.createElement("span");
      noteSpan.textContent = item.note;
      row.appendChild(noteSpan);
    }

    listEl.appendChild(row);
  });
}

async function persistExpenses(dateStr, expenses) {
  if (!currentUser) return;
  const totalDepenses = computeTotal(expenses);
  await setDoc(
    getDayDocRef(currentUser.uid, dateStr),
    {
      date: dateStr,
      depenses: expenses,
      totalDepenses,
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
}

async function loadExpensesForDate(dateStr) {
  if (!currentUser || !dateStr) return;
  if (totalSummaryEl) {
    totalSummaryEl.textContent = `Chargement du ${dateStr}...`;
  }

  try {
    const snap = await getDoc(getDayDocRef(currentUser.uid, dateStr));
    if (snap.exists()) {
      const data = snap.data();
      currentExpenses = Array.isArray(data.depenses) ? data.depenses : [];
    } else {
      currentExpenses = [];
    }
    renderExpenses(dateStr, currentExpenses);
  } catch (err) {
    if (totalSummaryEl) {
      totalSummaryEl.textContent = "Impossible de charger les dépenses de cette date.";
    }
    setFeedback(`Erreur de chargement : ${(err && (err.code || err.message)) || err}`);
  }
}

async function handleDeleteExpense(dateStr, indexToRemove) {
  setFeedback("");
  if (!currentUser) {
    window.location.replace(LOGIN_URL);
    return;
  }

  const updated = currentExpenses.filter((_, idx) => idx !== indexToRemove);
  setBusy(true);
  try {
    await persistExpenses(dateStr, updated);
    currentExpenses = updated;
    renderExpenses(dateStr, currentExpenses);
    setFeedback("Dépense supprimée.", true);
  } catch (err) {
    setFeedback(`Suppression impossible : ${(err && (err.code || err.message)) || err}`);
  } finally {
    setBusy(false);
  }
}

async function handleAddExpense(e) {
  if (e) e.preventDefault();
  setFeedback("");

  if (!currentUser) {
    window.location.replace(LOGIN_URL);
    return;
  }

  const dateStr = dateInput ? dateInput.value : "";
  const categorie = categorieSelect ? categorieSelect.value : "Autres";
  const rawMontant = montantInput ? montantInput.value.trim() : "";
  const montant = Number(rawMontant);
  const note = noteInput ? noteInput.value.trim() : "";

  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    setFeedback("Veuillez sélectionner une date valide.");
    return;
  }

  if (!CATEGORIES.includes(categorie)) {
    setFeedback("Catégorie invalide.");
    return;
  }

  if (rawMontant === "" || Number.isNaN(montant) || montant <= 0) {
    setFeedback("Veuillez saisir un montant supérieur à 0 Ar.");
    return;
  }

  const newItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    categorie,
    montant,
    note,
    createdAt: new Date().toISOString()
  };

  const updated = [...currentExpenses, newItem];

  setBusy(true);
  try {
    await persistExpenses(dateStr, updated);
    currentExpenses = updated;
    if (montantInput) montantInput.value = "";
    if (noteInput) noteInput.value = "";
    renderExpenses(dateStr, currentExpenses);
    setFeedback(`Dépense (${categorie} : ${formatAriary(montant)}) ajoutée pour le ${dateStr}.`, true);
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
    loadExpensesForDate(dateInput.value);
  });
}

if (form) {
  form.addEventListener("submit", handleAddExpense);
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
  await loadExpensesForDate(activeDate);
});