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

const prevMonthBtn = document.getElementById("btn-prev-month");
const nextMonthBtn = document.getElementById("btn-next-month");
const logoutBtn = document.getElementById("btn-logout-top");
const monthLabelEl = document.getElementById("calendar-month-label");
const statusEl = document.getElementById("calendar-status");
const feedbackEl = document.getElementById("calendar-feedback");
const gridEl = document.getElementById("calendar-grid");

const selectedTitleEl = document.getElementById("selected-day-title");
const selectedSummaryEl = document.getElementById("selected-day-summary");
const selectedSharesEl = document.getElementById("selected-day-shares");
const linkRecetteEl = document.getElementById("link-day-recette");
const linkDepenseEl = document.getElementById("link-day-depense");

let currentUser = null;
let daysMap = new Map();

const now = new Date();
let viewYear = now.getFullYear();
let viewMonth = now.getMonth(); // 0-11
let selectedDateStr = formatDateKey(now.getFullYear(), now.getMonth(), now.getDate());

function formatDateKey(year, monthIndex, day) {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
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

function normalizeDay(id, raw) {
  const date = raw.date || id;
  const recette = Number(raw.recette ?? raw.recettes ?? 0) || 0;
  const depensesArr = Array.isArray(raw.depenses) ? raw.depenses : [];
  const sumArr = depensesArr.reduce((acc, item) => acc + (Number(item.montant) || 0), 0);
  const totalDepenses =
    raw.totalDepenses !== undefined && raw.totalDepenses !== null
      ? Number(raw.totalDepenses) || 0
      : sumArr;
  const beneficeNet = recette - totalDepenses;
  const distributable = beneficeNet > 0 ? beneficeNet : 0;
  const partChauffeur = distributable * 0.4;
  const partProprietaire = distributable * 0.6;

  return {
    date,
    recette,
    totalDepenses,
    beneficeNet,
    partChauffeur,
    partProprietaire,
    note: raw.note || ""
  };
}

function renderSelectedDay() {
  if (linkRecetteEl) {
    linkRecetteEl.href = `./recettes.html?date=${encodeURIComponent(selectedDateStr)}`;
  }
  if (linkDepenseEl) {
    linkDepenseEl.href = `./depenses.html?date=${encodeURIComponent(selectedDateStr)}`;
  }

  const entry = daysMap.get(selectedDateStr);
  if (selectedTitleEl) {
    selectedTitleEl.textContent = `Journée du ${selectedDateStr}`;
  }

  if (!entry) {
    if (selectedSummaryEl) {
      selectedSummaryEl.textContent = "Aucune donnée enregistrée pour cette date (0 Ar).";
    }
    if (selectedSharesEl) {
      selectedSharesEl.textContent = "Chauffeur (40 %) : 0 Ar • Propriétaire (60 %) : 0 Ar";
    }
    return;
  }

  if (selectedSummaryEl) {
    selectedSummaryEl.textContent = `Recette : ${formatAr(entry.recette)} • Dépenses : ${formatAr(entry.totalDepenses)} • Net : ${formatAr(entry.beneficeNet)}`;
  }
  if (selectedSharesEl) {
    selectedSharesEl.textContent = `Chauffeur (40 %) : ${formatAr(entry.partChauffeur)} • Propriétaire (60 %) : ${formatAr(entry.partProprietaire)}${entry.note ? ` • Note : ${entry.note}` : ""}`;
  }
}

function renderCalendar() {
  if (monthLabelEl) {
    const labelDate = new Date(viewYear, viewMonth, 1);
    const formatted = labelDate.toLocaleDateString("fr-FR", {
      month: "long",
      year: "numeric"
    });
    monthLabelEl.textContent = formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }

  if (!gridEl) return;
  gridEl.innerHTML = "";

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
  const startWeekday = (firstDayOfMonth.getDay() + 6) % 7; // 0 = lundi ... 6 = dimanche
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  let monthRecordedCount = 0;

  for (let i = 0; i < startWeekday; i += 1) {
    const spacer = document.createElement("div");
    spacer.style.minHeight = "44px";
    gridEl.appendChild(spacer);
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = formatDateKey(viewYear, viewMonth, day);
    const entry = daysMap.get(dateKey);
    const hasData = Boolean(entry);
    if (hasData) monthRecordedCount += 1;

    const isSelected = dateKey === selectedDateStr;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.style.minHeight = "48px";
    btn.style.padding = "6px 4px";
    btn.style.flexDirection = "column";
    btn.style.gap = "2px";
    btn.style.fontSize = "0.84rem";

    if (isSelected) {
      btn.style.background = "#22c55e";
      btn.style.color = "#052e16";
      btn.style.borderColor = "#22c55e";
    } else if (hasData) {
      btn.style.background = "rgba(34, 197, 94, 0.16)";
      btn.style.borderColor = "rgba(74, 222, 128, 0.45)";
    }

    const dayNum = document.createElement("span");
    dayNum.textContent = String(day);
    dayNum.style.fontWeight = "700";

    const dot = document.createElement("span");
    dot.textContent = hasData ? "•" : " ";
    dot.style.fontSize = "0.75rem";
    dot.style.lineHeight = "1";
    dot.style.color = isSelected ? "#052e16" : hasData ? "#4ade80" : "transparent";

    btn.appendChild(dayNum);
    btn.appendChild(dot);

    btn.addEventListener("click", () => {
      selectedDateStr = dateKey;
      renderCalendar();
      renderSelectedDay();
    });

    gridEl.appendChild(btn);
  }

  if (statusEl) {
    statusEl.textContent = `${monthRecordedCount} journée(s) enregistrée(s) ce mois-ci.`;
  }

  renderSelectedDay();
}

async function loadCalendarData() {
  if (!currentUser) return;
  if (statusEl) statusEl.textContent = "Chargement des données du calendrier...";

  try {
    const snap = await getDocs(collection(db, "users", currentUser.uid, "journees"));
    const nextMap = new Map();
    snap.forEach((docSnap) => {
      const norm = normalizeDay(docSnap.id, docSnap.data());
      nextMap.set(norm.date, norm);
    });
    daysMap = nextMap;
    renderCalendar();
  } catch (err) {
    if (statusEl) statusEl.textContent = "Erreur de chargement du calendrier.";
    setFeedback(`Firestore : ${(err && (err.code || err.message)) || err}`);
  }
}

if (prevMonthBtn) {
  prevMonthBtn.addEventListener("click", () => {
    viewMonth -= 1;
    if (viewMonth < 0) {
      viewMonth = 11;
      viewYear -= 1;
    }
    renderCalendar();
  });
}

if (nextMonthBtn) {
  nextMonthBtn.addEventListener("click", () => {
    viewMonth += 1;
    if (viewMonth > 11) {
      viewMonth = 0;
      viewYear += 1;
    }
    renderCalendar();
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
  await loadCalendarData();
});