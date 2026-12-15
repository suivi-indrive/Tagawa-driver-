import { auth, db } from "./firebase.js";
import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const LOGIN_URL = "./login.html";

const periodSelect = document.getElementById("report-period");
const monthInput = document.getElementById("report-month");
const dateInput = document.getElementById("report-date");
const printBtn = document.getElementById("btn-print-pdf");
const logoutBtn = document.getElementById("btn-logout-top");

const statusEl = document.getElementById("report-status");
const feedbackEl = document.getElementById("report-feedback");
const titleEl = document.getElementById("report-title");
const periodLabelEl = document.getElementById("report-period-label");
const totalsEl = document.getElementById("report-totals");
const sharesEl = document.getElementById("report-shares");
const linesEl = document.getElementById("report-lines");

let currentUser = null;
let allDays = [];

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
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

function parseLocalDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toDateStr(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getWeekBounds(dateStr) {
  const base = parseLocalDate(dateStr);
  const day = base.getDay();
  const diffMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffMon);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  return { start: toDateStr(mon), end: toDateStr(sun) };
}

function normalizeDay(id, raw) {
  const date = raw.date || id;
  const recette = Number(raw.recette ?? raw.recettes ?? raw.montantRecette ?? 0) || 0;
  let totalDepenses = 0;
  if (Array.isArray(raw.depenses)) {
    totalDepenses = raw.depenses.reduce((acc, item) => acc + (Number(item.montant) || 0), 0);
  } else {
    totalDepenses =
      Number(raw.totalDepenses ?? raw.depenseTotal ?? raw.depensesTotal ?? raw.depense ?? 0) || 0;
  }
  const beneficeNet = recette - totalDepenses;
  const distributable = beneficeNet > 0 ? beneficeNet : 0;
  return {
    date,
    recette,
    totalDepenses,
    beneficeNet,
    partChauffeur: distributable * 0.4,
    partProprietaire: distributable * 0.6
  };
}

function syncControls() {
  const mode = periodSelect ? periodSelect.value : "month";
  const today = getTodayStr();
  if (monthInput) {
    monthInput.style.display = mode === "month" ? "inline-block" : "none";
    if (!monthInput.value) monthInput.value = today.slice(0, 7);
  }
  if (dateInput) {
    dateInput.style.display = mode === "week" || mode === "day" ? "inline-block" : "none";
    if (!dateInput.value) dateInput.value = today;
  }
}

function getFilteredReportDays() {
  const mode = periodSelect ? periodSelect.value : "month";
  const today = getTodayStr();
  const selMonth = (monthInput && monthInput.value) || today.slice(0, 7);
  const selDate = (dateInput && dateInput.value) || today;

  if (mode === "day") {
    return {
      label: `Journée du ${selDate}`,
      rows: allDays.filter((d) => d.date === selDate)
    };
  }
  if (mode === "week") {
    const { start, end } = getWeekBounds(selDate);
    return {
      label: `Semaine du ${start} au ${end}`,
      rows: allDays.filter((d) => d.date >= start && d.date <= end)
    };
  }
  if (mode === "all") {
    return {
      label: "Tout l'historique enregistré",
      rows: [...allDays]
    };
  }
  return {
    label: `Mois ${selMonth}`,
    rows: allDays.filter((d) => d.date.startsWith(selMonth))
  };
}

function renderReport() {
  syncControls();
  const { label, rows } = getFilteredReportDays();

  const totalRec = rows.reduce((s, r) => s + r.recette, 0);
  const totalDep = rows.reduce((s, r) => s + r.totalDepenses, 0);
  const totalNet = totalRec - totalDep;
  const distributable = totalNet > 0 ? totalNet : 0;
  const totalChauf = distributable * 0.4;
  const totalProp = distributable * 0.6;

  if (titleEl) titleEl.textContent = "INDRIVE TRACKER — Rapport financier";
  if (periodLabelEl) {
    periodLabelEl.textContent = `${label} • ${rows.length} journée(s)`;
  }
  if (totalsEl) {
    totalsEl.textContent = `Recettes : ${formatAr(totalRec)} • Dépenses : ${formatAr(totalDep)} • Bénéfice net : ${formatAr(totalNet)}`;
  }
  if (sharesEl) {
    sharesEl.textContent = `Chauffeur (40 %) : ${formatAr(totalChauf)} • Propriétaire (60 %) : ${formatAr(totalProp)}`;
  }
  if (statusEl) {
    statusEl.textContent = `${rows.length} journée(s) incluse(s) dans le rapport.`;
  }

  if (!linesEl) return;
  linesEl.innerHTML = "";

  if (!rows.length) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = "Aucune journée trouvée pour cette période.";
    linesEl.appendChild(p);
    return;
  }

  rows.forEach((r) => {
    const line = document.createElement("p");
    line.className = "muted";
    line.style.margin = "8px 0";
    line.textContent = `${r.date} — Recette : ${formatAr(r.recette)} | Dépenses : ${formatAr(r.totalDepenses)} | Net : ${formatAr(r.beneficeNet)} | 40% : ${formatAr(r.partChauffeur)} / 60% : ${formatAr(r.partProprietaire)}`;
    linesEl.appendChild(line);
  });
}

async function loadReportData() {
  if (!currentUser) return;
  if (statusEl) statusEl.textContent = "Chargement des données...";

  try {
    const snap = await getDocs(collection(db, "users", currentUser.uid, "journees"));
    const items = [];
    snap.forEach((docSnap) => {
      items.push(normalizeDay(docSnap.id, docSnap.data()));
    });
    items.sort((a, b) => b.date.localeCompare(a.date));
    allDays = items;
    renderReport();
  } catch (err) {
    if (statusEl) statusEl.textContent = "Erreur de chargement.";
    setFeedback(`Firestore : ${(err && (err.code || err.message)) || err}`);
  }
}

if (periodSelect) {
  periodSelect.addEventListener("change", () => {
    setFeedback("");
    renderReport();
  });
}
if (monthInput) {
  monthInput.addEventListener("change", () => {
    setFeedback("");
    renderReport();
  });
}
if (dateInput) {
  dateInput.addEventListener("change", () => {
    setFeedback("");
    renderReport();
  });
}
if (printBtn) {
  printBtn.addEventListener("click", () => {
    window.print();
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
  await loadReportData();
});