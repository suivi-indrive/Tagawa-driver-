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

const presetSelect = document.getElementById("compare-preset");
const customMonthsRow = document.getElementById("custom-months-row");
const monthAInput = document.getElementById("month-a");
const monthBInput = document.getElementById("month-b");
const logoutBtn = document.getElementById("btn-logout-top");

const statusEl = document.getElementById("comparatif-status");
const feedbackEl = document.getElementById("comparatif-feedback");

const labelAEl = document.getElementById("label-period-a");
const statsAEl = document.getElementById("stats-period-a");
const sharesAEl = document.getElementById("shares-period-a");

const labelBEl = document.getElementById("label-period-b");
const statsBEl = document.getElementById("stats-period-b");
const sharesBEl = document.getElementById("shares-period-b");

const diffRecettesEl = document.getElementById("diff-recettes");
const diffDepensesEl = document.getElementById("diff-depenses");
const diffNetEl = document.getElementById("diff-net");
const diffSharesEl = document.getElementById("diff-shares");

let currentUser = null;
let allDays = [];

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getMonthStrFromDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function formatAr(amount) {
  const rounded = Math.round(Number(amount) || 0);
  return `${rounded.toLocaleString("fr-FR")} Ar`;
}

function formatSignedAr(amount) {
  const rounded = Math.round(Number(amount) || 0);
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toLocaleString("fr-FR")} Ar`;
}

function formatPct(diff, base) {
  if (!base || base === 0) {
    return diff === 0 ? "0 %" : diff > 0 ? "+100 %" : "-100 %";
  }
  const pct = (diff / Math.abs(base)) * 100;
  const rounded = Math.round(pct * 10) / 10;
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded} %`;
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

function getWeekRange(dateObj, offsetWeeks = 0) {
  const base = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate() + offsetWeeks * 7);
  const day = base.getDay();
  const diffMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffMon);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  return { start: toDateStr(mon), end: toDateStr(sun) };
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
  return { date, recette, totalDepenses, beneficeNet };
}

function aggregateDays(list) {
  const recettes = list.reduce((s, d) => s + d.recette, 0);
  const depenses = list.reduce((s, d) => s + d.totalDepenses, 0);
  const net = recettes - depenses;
  const distributable = net > 0 ? net : 0;
  const chauffeur = distributable * 0.4;
  const proprietaire = distributable * 0.6;
  return { count: list.length, recettes, depenses, net, chauffeur, proprietaire };
}

function getPeriods() {
  const mode = presetSelect ? presetSelect.value : "month";
  const now = new Date();
  const curMonth = getMonthStrFromDate(now);
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonth = getMonthStrFromDate(prevMonthDate);

  if (customMonthsRow) {
    customMonthsRow.style.display = mode === "custom-month" ? "flex" : "none";
  }

  if (monthAInput && !monthAInput.value) monthAInput.value = prevMonth;
  if (monthBInput && !monthBInput.value) monthBInput.value = curMonth;

  if (mode === "week") {
    const wA = getWeekRange(now, -1);
    const wB = getWeekRange(now, 0);
    return {
      labelA: `Semaine précédente (${wA.start} → ${wA.end})`,
      labelB: `Semaine actuelle (${wB.start} → ${wB.end})`,
      daysA: allDays.filter((d) => d.date >= wA.start && d.date <= wA.end),
      daysB: allDays.filter((d) => d.date >= wB.start && d.date <= wB.end)
    };
  }

  if (mode === "custom-month") {
    const mA = monthAInput && monthAInput.value ? monthAInput.value : prevMonth;
    const mB = monthBInput && monthBInput.value ? monthBInput.value : curMonth;
    return {
      labelA: `Mois A (${mA})`,
      labelB: `Mois B (${mB})`,
      daysA: allDays.filter((d) => d.date.startsWith(mA)),
      daysB: allDays.filter((d) => d.date.startsWith(mB))
    };
  }

  return {
    labelA: `Mois précédent (${prevMonth})`,
    labelB: `Mois actuel (${curMonth})`,
    daysA: allDays.filter((d) => d.date.startsWith(prevMonth)),
    daysB: allDays.filter((d) => d.date.startsWith(curMonth))
  };
}

function renderComparison() {
  const { labelA, labelB, daysA, daysB } = getPeriods();
  const aggA = aggregateDays(daysA);
  const aggB = aggregateDays(daysB);

  if (labelAEl) labelAEl.textContent = `${labelA} (${aggA.count} j)`;
  if (statsAEl) {
    statsAEl.textContent = `Recettes : ${formatAr(aggA.recettes)} • Dépenses : ${formatAr(aggA.depenses)} • Net : ${formatAr(aggA.net)}`;
  }
  if (sharesAEl) {
    sharesAEl.textContent = `Chauffeur (40 %) : ${formatAr(aggA.chauffeur)} • Propriétaire (60 %) : ${formatAr(aggA.proprietaire)}`;
  }

  if (labelBEl) labelBEl.textContent = `${labelB} (${aggB.count} j)`;
  if (statsBEl) {
    statsBEl.textContent = `Recettes : ${formatAr(aggB.recettes)} • Dépenses : ${formatAr(aggB.depenses)} • Net : ${formatAr(aggB.net)}`;
  }
  if (sharesBEl) {
    sharesBEl.textContent = `Chauffeur (40 %) : ${formatAr(aggB.chauffeur)} • Propriétaire (60 %) : ${formatAr(aggB.proprietaire)}`;
  }

  const diffRec = aggB.recettes - aggA.recettes;
  const diffDep = aggB.depenses - aggA.depenses;
  const diffNet = aggB.net - aggA.net;
  const diffChauf = aggB.chauffeur - aggA.chauffeur;
  const diffProp = aggB.proprietaire - aggA.proprietaire;

  if (diffRecettesEl) {
    diffRecettesEl.textContent = `Recettes : ${formatSignedAr(diffRec)} (${formatPct(diffRec, aggA.recettes)})`;
  }
  if (diffDepensesEl) {
    diffDepensesEl.textContent = `Dépenses : ${formatSignedAr(diffDep)} (${formatPct(diffDep, aggA.depenses)})`;
  }
  if (diffNetEl) {
    diffNetEl.textContent = `Bénéfice net : ${formatSignedAr(diffNet)} (${formatPct(diffNet, aggA.net)})`;
    diffNetEl.style.color = diffNet >= 0 ? "#4ade80" : "#fb7185";
  }
  if (diffSharesEl) {
    diffSharesEl.textContent = `Chauffeur (40 %) : ${formatSignedAr(diffChauf)} • Propriétaire (60 %) : ${formatSignedAr(diffProp)}`;
  }

  if (statusEl) {
    statusEl.textContent = `${allDays.length} journée(s) chargée(s) depuis Firestore.`;
  }
}

async function loadComparisonData() {
  if (!currentUser) return;
  if (statusEl) statusEl.textContent = "Chargement des données...";

  try {
    const snap = await getDocs(collection(db, "users", currentUser.uid, "journees"));
    const list = [];
    snap.forEach((docSnap) => {
      list.push(normalizeDay(docSnap.id, docSnap.data()));
    });
    list.sort((a, b) => b.date.localeCompare(a.date));
    allDays = list;
    renderComparison();
  } catch (err) {
    if (statusEl) statusEl.textContent = "Erreur de chargement.";
    setFeedback(`Firestore : ${(err && (err.code || err.message)) || err}`);
  }
}

if (presetSelect) {
  presetSelect.addEventListener("change", () => {
    setFeedback("");
    renderComparison();
  });
}

if (monthAInput) {
  monthAInput.addEventListener("change", () => {
    setFeedback("");
    renderComparison();
  });
}

if (monthBInput) {
  monthBInput.addEventListener("change", () => {
    setFeedback("");
    renderComparison();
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
  await loadComparisonData();
});