import { auth, db } from "./firebase.js";
import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  getDocs,
  doc,
  deleteDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const LOGIN_URL = "./login.html";

const filterModeEl = document.getElementById("filter-mode");
const filterDateEl = document.getElementById("filter-date");
const filterMonthEl = document.getElementById("filter-month");
const resetBtn = document.getElementById("btn-reset-filter");
const logoutBtn = document.getElementById("btn-logout-top");

const summaryEl = document.getElementById("historique-summary");
const feedbackEl = document.getElementById("historique-feedback");
const totalsEl = document.getElementById("historique-totals");
const sharesEl = document.getElementById("historique-shares");
const listEl = document.getElementById("historique-list");

let currentUser = null;
let allDays = [];

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getCurrentMonthStr() {
  return getTodayStr().slice(0, 7);
}

function formatAr(amount) {
  const rounded = Math.round(Number(amount) || 0);
  return `${rounded.toLocaleString("fr-FR")} Ar`;
}

function setFeedback(msg, isOk = false) {
  if (!feedbackEl) return;
  feedbackEl.textContent = msg || "";
  feedbackEl.style.color = isOk ? "#4ade80" : "#fb7185";
}

function getWeekBounds(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const base = new Date(y, (m || 1) - 1, d || 1);
  const day = base.getDay();
  const diffMon = day === 0 ? -6 : 1 - day;

  const mon = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffMon);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);

  const fmt = (dt) => {
    const yy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const dd = String(dt.getDate()).padStart(2, "0");
    return `${yy}-${mm}-${dd}`;
  };

  return { start: fmt(mon), end: fmt(sun) };
}

function extractRecette(raw) {
  const val = raw.recette ?? raw.recettes ?? raw.montantRecette ?? 0;
  return Number(val) || 0;
}

function extractDepenses(raw) {
  if (Array.isArray(raw.depenses)) {
    return raw.depenses.reduce((acc, item) => acc + (Number(item.montant) || 0), 0);
  }
  const val = raw.totalDepenses ?? raw.depenseTotal ?? raw.depensesTotal ?? raw.depense ?? 0;
  return Number(val) || 0;
}

function normalizeDay(id, raw) {
  const date = raw.date || id;
  const recette = extractRecette(raw);
  const totalDepenses = extractDepenses(raw);
  const beneficeNet = recette - totalDepenses;
  const distributable = beneficeNet > 0 ? beneficeNet : 0;
  const partChauffeur = distributable * 0.4;
  const partProprietaire = distributable * 0.6;

  return {
    id,
    date,
    recette,
    totalDepenses,
    beneficeNet,
    partChauffeur,
    partProprietaire,
    note: raw.note || ""
  };
}

function syncFilterInputs() {
  const mode = filterModeEl ? filterModeEl.value : "all";
  if (filterDateEl) {
    filterDateEl.style.display = mode === "day" || mode === "week" ? "inline-block" : "none";
    if ((mode === "day" || mode === "week") && !filterDateEl.value) {
      filterDateEl.value = getTodayStr();
    }
  }
  if (filterMonthEl) {
    filterMonthEl.style.display = mode === "month" ? "inline-block" : "none";
    if (mode === "month" && !filterMonthEl.value) {
      filterMonthEl.value = getCurrentMonthStr();
    }
  }
}

function getFilteredDays() {
  const mode = filterModeEl ? filterModeEl.value : "all";
  const selectedDate = filterDateEl && filterDateEl.value ? filterDateEl.value : getTodayStr();
  const selectedMonth = filterMonthEl && filterMonthEl.value ? filterMonthEl.value : getCurrentMonthStr();

  if (mode === "day") {
    return allDays.filter((item) => item.date === selectedDate);
  }
  if (mode === "week") {
    const { start, end } = getWeekBounds(selectedDate);
    return allDays.filter((item) => item.date >= start && item.date <= end);
  }
  if (mode === "month") {
    return allDays.filter((item) => item.date.startsWith(selectedMonth));
  }
  return [...allDays];
}

function renderList() {
  syncFilterInputs();
  const rows = getFilteredDays();

  const totalRecettes = rows.reduce((s, r) => s + r.recette, 0);
  const totalDepenses = rows.reduce((s, r) => s + r.totalDepenses, 0);
  const totalNet = totalRecettes - totalDepenses;
  const distributable = totalNet > 0 ? totalNet : 0;
  const totalChauffeur = distributable * 0.4;
  const totalProprietaire = distributable * 0.6;

  if (summaryEl) {
    const mode = filterModeEl ? filterModeEl.value : "all";
    if (mode === "week") {
      const ref = filterDateEl && filterDateEl.value ? filterDateEl.value : getTodayStr();
      const { start, end } = getWeekBounds(ref);
      summaryEl.textContent = `${rows.length} journée(s) • Semaine du ${start} au ${end}`;
    } else {
      summaryEl.textContent = `${rows.length} journée(s) affichée(s)`;
    }
  }

  if (totalsEl) {
    totalsEl.textContent = `Recettes : ${formatAr(totalRecettes)} • Dépenses : ${formatAr(totalDepenses)} • Bénéfice net : ${formatAr(totalNet)}`;
  }

  if (sharesEl) {
    sharesEl.textContent = `Chauffeur (40 %) : ${formatAr(totalChauffeur)} • Propriétaire (60 %) : ${formatAr(totalProprietaire)}`;
  }

  if (!listEl) return;
  listEl.innerHTML = "";

  if (!rows.length) {
    const empty = document.createElement("div");
    empty.className = "card";
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = "Aucune donnée disponible pour ce filtre.";
    empty.appendChild(p);
    listEl.appendChild(empty);
    return;
  }

  rows.forEach((day) => {
    const card = document.createElement("div");
    card.className = "card";

    const top = document.createElement("div");
    top.style.display = "flex";
    top.style.alignItems = "center";
    top.style.justifyContent = "space-between";
    top.style.gap = "8px";
    top.style.marginBottom = "6px";

    const title = document.createElement("h3");
    title.textContent = day.date;

    const net = document.createElement("strong");
    net.textContent = `Net : ${formatAr(day.beneficeNet)}`;
    net.style.color = day.beneficeNet >= 0 ? "#4ade80" : "#fb7185";

    top.appendChild(title);
    top.appendChild(net);
    card.appendChild(top);

    const p1 = document.createElement("p");
    p1.className = "muted";
    p1.style.margin = "0 0 4px";
    p1.textContent = `Recette : ${formatAr(day.recette)} • Dépenses : ${formatAr(day.totalDepenses)}`;
    card.appendChild(p1);

    const p2 = document.createElement("p");
    p2.className = "muted";
    p2.style.margin = "0 0 10px";
    p2.textContent = `Chauffeur (40 %) : ${formatAr(day.partChauffeur)} • Propriétaire (60 %) : ${formatAr(day.partProprietaire)}`;
    card.appendChild(p2);

    if (day.note) {
      const pNote = document.createElement("p");
      pNote.className = "muted";
      pNote.style.margin = "0 0 10px";
      pNote.textContent = `Note : ${day.note}`;
      card.appendChild(pNote);
    }

    const actions = document.createElement("div");
    actions.className = "actions";

    const linkRecette = document.createElement("a");
    linkRecette.href = `./recettes.html?date=${encodeURIComponent(day.date)}`;
    linkRecette.className = "btn btn-secondary";
    linkRecette.textContent = "Recette";

    const linkDepense = document.createElement("a");
    linkDepense.href = `./depenses.html?date=${encodeURIComponent(day.date)}`;
    linkDepense.className = "btn btn-secondary";
    linkDepense.textContent = "Dépenses";

    const btnDel = document.createElement("button");
    btnDel.type = "button";
    btnDel.className = "btn btn-secondary";
    btnDel.textContent = "Supprimer";
    btnDel.addEventListener("click", () => handleDelete(day.id, day.date));

    actions.appendChild(linkRecette);
    actions.appendChild(linkDepense);
    actions.appendChild(btnDel);
    card.appendChild(actions);

    listEl.appendChild(card);
  });
}

async function handleDelete(docId, dateStr) {
  setFeedback("");
  if (!currentUser) {
    window.location.replace(LOGIN_URL);
    return;
  }

  try {
    await deleteDoc(doc(db, "users", currentUser.uid, "journees", docId));
    allDays = allDays.filter((item) => item.id !== docId);
    renderList();
    setFeedback(`Journée du ${dateStr} supprimée.`, true);
  } catch (err) {
    setFeedback(`Erreur suppression : ${(err && (err.code || err.message)) || err}`);
  }
}

async function loadDays() {
  if (!currentUser) return;
  if (summaryEl) summaryEl.textContent = "Chargement des journées...";

  try {
    const snap = await getDocs(collection(db, "users", currentUser.uid, "journees"));
    const items = [];
    snap.forEach((docSnap) => {
      items.push(normalizeDay(docSnap.id, docSnap.data()));
    });
    items.sort((a, b) => b.date.localeCompare(a.date));
    allDays = items;
    renderList();
  } catch (err) {
    if (summaryEl) summaryEl.textContent = "Erreur de chargement.";
    setFeedback(`Firestore : ${(err && (err.code || err.message)) || err}`);
  }
}

if (filterModeEl) {
  filterModeEl.addEventListener("change", () => {
    setFeedback("");
    renderList();
  });
}

if (filterDateEl) {
  filterDateEl.addEventListener("change", () => {
    setFeedback("");
    renderList();
  });
}

if (filterMonthEl) {
  filterMonthEl.addEventListener("change", () => {
    setFeedback("");
    renderList();
  });
}

if (resetBtn) {
  resetBtn.addEventListener("click", () => {
    setFeedback("");
    if (filterModeEl) filterModeEl.value = "all";
    if (filterDateEl) filterDateEl.value = getTodayStr();
    if (filterMonthEl) filterMonthEl.value = getCurrentMonthStr();
    renderList();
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
  await loadDays();
});