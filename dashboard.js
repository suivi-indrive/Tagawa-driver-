import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  getDoc,
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

let currentUser = null;
let allDaysMap = new Map();

function formatAr(value) {
  const num = Math.round(Number(value) || 0);
  return `${num.toLocaleString("fr-FR")} Ar`;
}

function normalizeDateKey(rawVal) {
  if (!rawVal) return "";
  const str = String(rawVal).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const frMatch = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (frMatch) return `${frMatch[3]}-${frMatch[2]}-${frMatch[1]}`;
  return str;
}

function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseLocalDate(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toDateKey(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getWeekBounds(dateKey) {
  const base = parseLocalDate(dateKey);
  const day = base.getDay();
  const diffMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffMon);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  return { start: toDateKey(mon), end: toDateKey(sun) };
}

function findDateControl() {
  return (
    document.getElementById("dashboard-date") ||
    document.getElementById("date-select") ||
    document.getElementById("select-date") ||
    document.getElementById("date") ||
    document.querySelector('input[type="date"]') ||
    document.querySelector("select")
  );
}

function extractDayAmounts(data) {
  if (!data) {
    return { recette: 0, depenses: 0, net: 0, partChauffeur: 0, partProprietaire: 0 };
  }
  const recette = Number(data.recette ?? data.recettes ?? data.montantRecette ?? 0) || 0;
  let depenses = 0;
  if (Array.isArray(data.depenses)) {
    depenses = data.depenses.reduce((acc, item) => acc + (Number(item.montant) || 0), 0);
  } else {
    depenses =
      Number(data.totalDepenses ?? data.depenseTotal ?? data.depensesTotal ?? data.depense ?? 0) || 0;
  }
  const net = recette - depenses;
  const distributable = net > 0 ? net : 0;
  return {
    recette,
    depenses,
    net,
    partChauffeur: distributable * 0.4,
    partProprietaire: distributable * 0.6
  };
}

function sumPeriod(list) {
  const recettes = list.reduce((s, x) => s + x.recette, 0);
  const depenses = list.reduce((s, x) => s + x.depenses, 0);
  const net = recettes - depenses;
  const distributable = net > 0 ? net : 0;
  return {
    recettes,
    depenses,
    net,
    chauffeur: distributable * 0.4,
    proprietaire: distributable * 0.6
  };
}

function setTextIfChanged(el, nextText) {
  if (el && el.textContent !== nextText) {
    el.textContent = nextText;
  }
}

function updateCardAmount(card, targetText) {
  const all = Array.from(card.querySelectorAll("p, div, span, strong"));
  const leafAmount = all.find((el) => {
    const txt = (el.textContent || "").trim();
    if (!txt.endsWith("Ar")) return false;
    const childHasAr = Array.from(el.children).some((ch) =>
      (ch.textContent || "").trim().endsWith("Ar")
    );
    return !childHasAr;
  });
  setTextIfChanged(leafAmount, targetText);
}

function updateSummaryLine(card, prefixLower, prefixDisplay, valueText) {
  const rows = Array.from(card.querySelectorAll("p, div, li, span"));
  const row = rows.find((el) => {
    const t = (el.textContent || "").trim().toLowerCase();
    return t.startsWith(prefixLower) && !t.includes("résumé");
  });
  if (!row) return;

  const span = row.querySelector("span, strong, b");
  if (span && span.parentElement === row) {
    setTextIfChanged(span, valueText);
    let next = span.nextSibling;
    while (next) {
      const toRemove = next;
      next = next.nextSibling;
      if (toRemove.nodeType === Node.TEXT_NODE && toRemove.textContent.trim() === "0 Ar") {
        row.removeChild(toRemove);
      }
    }
    return;
  }

  setTextIfChanged(row, `${prefixDisplay} ${valueText}`);
}

function renderDashboard(dateKey) {
  const entries = Array.from(allDaysMap.entries()).map(([key, raw]) => ({
    date: raw && raw.date ? raw.date : key,
    ...extractDayAmounts(raw)
  }));

  const day = extractDayAmounts(allDaysMap.get(dateKey) || null);
  const cumul = sumPeriod(entries);
  const { start, end } = getWeekBounds(dateKey);
  const week = sumPeriod(entries.filter((x) => x.date >= start && x.date <= end));
  const monthPrefix = dateKey.slice(0, 7);
  const month = sumPeriod(entries.filter((x) => x.date.startsWith(monthPrefix)));

  const dailyMap = [
    { match: "recettes du jour", text: formatAr(day.recette) },
    { match: "dépenses du jour", text: formatAr(day.depenses) },
    { match: "bénéfice net du jour", text: formatAr(day.net) },
    { match: "ma part (40 %)", text: formatAr(day.partChauffeur) },
    { match: "part propriétaire (60 %)", text: formatAr(day.partProprietaire) }
  ];

  const cards = document.querySelectorAll(".card, section, article");
  cards.forEach((card) => {
    const cardText = (card.textContent || "").toLowerCase();

    if (cardText.includes("journée sélectionnée")) {
      const infoP = Array.from(card.querySelectorAll("p")).find((p) => {
        const t = p.textContent.toLowerCase();
        return (
          t.includes("attente") ||
          t.includes("recette") ||
          t.includes("aucune") ||
          t.includes("date ")
        );
      });
      if (infoP) {
        const hasAny = day.recette > 0 || day.depenses > 0;
        setTextIfChanged(
          infoP,
          hasAny
            ? `Date ${dateKey} : Recettes ${formatAr(day.recette)} • Dépenses ${formatAr(day.depenses)} • Net ${formatAr(day.net)}`
            : `Aucune donnée enregistrée pour le ${dateKey}.`
        );
      }
      return;
    }

    if (cardText.includes("cumul des bénéfices")) {
      updateCardAmount(card, formatAr(cumul.net));
      updateSummaryLine(card, "ma part cumulée", "Ma part cumulée :", formatAr(cumul.chauffeur));
      return;
    }

    if (cardText.includes("résumé hebdomadaire")) {
      updateSummaryLine(card, "recettes semaine", "Recettes semaine", formatAr(week.recettes));
      updateSummaryLine(card, "dépenses semaine", "Dépenses semaine", formatAr(week.depenses));
      updateSummaryLine(card, "bénéfice net semaine", "Bénéfice net semaine", formatAr(week.net));
      updateSummaryLine(
        card,
        "ma part / propriétaire",
        "Ma part / Propriétaire",
        `${formatAr(week.chauffeur)} / ${formatAr(week.proprietaire)}`
      );
      return;
    }

    if (cardText.includes("résumé mensuel")) {
      updateSummaryLine(card, "recettes mois", "Recettes mois", formatAr(month.recettes));
      updateSummaryLine(card, "dépenses mois", "Dépenses mois", formatAr(month.depenses));
      updateSummaryLine(card, "bénéfice net mois", "Bénéfice net mois", formatAr(month.net));
      updateSummaryLine(
        card,
        "ma part / propriétaire",
        "Ma part / Propriétaire",
        `${formatAr(month.chauffeur)} / ${formatAr(month.proprietaire)}`
      );
      return;
    }

    const rule = dailyMap.find((r) => cardText.includes(r.match));
    if (rule) {
      updateCardAmount(card, rule.text);
    }
  });
}

async function refreshForDate(rawDateValue) {
  if (!currentUser) return;
  const dateKey = normalizeDateKey(rawDateValue) || getTodayKey();

  try {
    const snap = await getDoc(doc(db, "users", currentUser.uid, "journees", dateKey));
    if (snap.exists()) {
      allDaysMap.set(dateKey, snap.data());
    }
  } catch (_) {}

  renderDashboard(dateKey);
}

async function loadAllDaysAndRender() {
  if (!currentUser) return;
  try {
    const snap = await getDocs(collection(db, "users", currentUser.uid, "journees"));
    allDaysMap.clear();
    snap.forEach((d) => {
      allDaysMap.set(d.id, d.data());
    });
  } catch (_) {}

  const ctrl = findDateControl();
  const dateKey = normalizeDateKey(ctrl && ctrl.value) || getTodayKey();
  renderDashboard(dateKey);
}

function attachDateControl() {
  const ctrl = findDateControl();
  if (!ctrl) return;
  const handler = () => refreshForDate(ctrl.value);
  ctrl.addEventListener("change", handler);
  ctrl.addEventListener("input", handler);
}

document.addEventListener("DOMContentLoaded", attachDateControl);
attachDateControl();

onAuthStateChanged(auth, async (user) => {
  if (!user) return;
  currentUser = user;
  await loadAllDaysAndRender();
});