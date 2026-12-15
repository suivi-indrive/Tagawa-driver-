const SETTINGS_KEY = "indrive_tracker_settings_v1";

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatAr(amount) {
  const num = Math.round(Number(amount) || 0);
  const sign = num < 0 ? "-" : "";
  const formatted = Math.abs(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${sign}${formatted} Ar`;
}

export function getSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const driverPart = Math.max(0, Math.min(100, Number(parsed.driverPart ?? 40)));
    const ownerPart = 100 - driverPart;
    return { driverPart, ownerPart };
  } catch (_) {
    return { driverPart: 40, ownerPart: 60 };
  }
}

function getWeekBounds(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const day = dt.getDay(); // 0 = Dimanche, 1 = Lundi ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(dt);
  monday.setDate(dt.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const fmt = (obj) =>
    `${obj.getFullYear()}-${String(obj.getMonth() + 1).padStart(2, "0")}-${String(obj.getDate()).padStart(2, "0")}`;
  return { start: fmt(monday), end: fmt(sunday) };
}

function initDashboard() {
  const dateInput = document.getElementById("dash-date");
  if (dateInput && !dateInput.value) {
    dateInput.value = todayISO();
  }

  const renderDashboard = () => {
    const selectedDate = (dateInput && dateInput.value) || todayISO();
    const { driverPart, ownerPart } = getSettings();

    // Valeurs initiales Phase 1 (seront alimentées par les données aux phases suivantes)
    const recettesJour = 0;
    const depensesJour = 0;
    const netJour = recettesJour - depensesJour;
    const maPartJour = netJour > 0 ? Math.round((netJour * driverPart) / 100) : 0;
    const proprioPartJour = netJour > 0 ? netJour - maPartJour : 0;

    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setText("dash-period-label", `Journée du ${selectedDate}`);
    setText("dash-split-badge", `Part : ${driverPart} % / ${ownerPart} %`);
    setText("label-ma-part-jour", `Ma part (${driverPart} %)`);
    setText("label-proprio-part-jour", `Part propriétaire (${ownerPart} %)`);

    setText("kpi-recettes-jour", formatAr(recettesJour));
    setText("kpi-depenses-jour", formatAr(depensesJour));
    setText("kpi-net-jour", formatAr(netJour));
    setText("kpi-ma-part-jour", formatAr(maPartJour));
    setText("kpi-proprio-part-jour", formatAr(proprioPartJour));
    setText("kpi-cumul-benefice", formatAr(0));
    setText("kpi-cumul-ma-part", `Ma part cumulée : ${formatAr(0)}`);

    if (netJour < 0) {
      setText("dash-net-status", `Perte journalière de ${formatAr(Math.abs(netJour))} — Aucun bénéfice positif à répartir.`);
      setText("kpi-net-note", "Perte journalière");
    } else if (netJour === 0) {
      setText("dash-net-status", "Aucune recette ni bénéfice net enregistré pour cette date.");
      setText("kpi-net-note", "Recettes − Dépenses");
    } else {
      setText("dash-net-status", `Bénéfice net réparti (${driverPart} % / ${ownerPart} %).`);
      setText("kpi-net-note", "Bénéfice positif");
    }

    const week = getWeekBounds(selectedDate);
    setText("week-range-label", `${week.start} → ${week.end}`);
    setText("week-recettes", formatAr(0));
    setText("week-depenses", formatAr(0));
    setText("week-net", formatAr(0));
    setText("week-parts", `${formatAr(0)} / ${formatAr(0)}`);

    const monthKey = selectedDate.slice(0, 7);
    setText("month-label", monthKey);
    setText("month-recettes", formatAr(0));
    setText("month-depenses", formatAr(0));
    setText("month-net", formatAr(0));
    setText("month-parts", `${formatAr(0)} / ${formatAr(0)}`);
  };

  if (dateInput) {
    dateInput.addEventListener("change", renderDashboard);
  }
  renderDashboard();
}

document.addEventListener("DOMContentLoaded", () => {
  const page = document.body.dataset.page || "";
  if (page === "dashboard") {
    initDashboard();
  }
});
import { subscribeAuthState } from "./auth.js";

const SETTINGS_KEY = "indrive_tracker_settings_v1";

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatAr(amount) {
  const num = Math.round(Number(amount) || 0);
  const sign = num < 0 ? "-" : "";
  const formatted = Math.abs(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${sign}${formatted} Ar`;
}

export function getSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const driverPart = Math.max(0, Math.min(100, Number(parsed.driverPart ?? 40)));
    const ownerPart = 100 - driverPart;
    return { driverPart, ownerPart };
  } catch (_) {
    return { driverPart: 40, ownerPart: 60 };
  }
}

function getWeekBounds(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const day = dt.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(dt);
  monday.setDate(dt.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const fmt = (obj) =>
    `${obj.getFullYear()}-${String(obj.getMonth() + 1).padStart(2, "0")}-${String(obj.getDate()).padStart(2, "0")}`;
  return { start: fmt(monday), end: fmt(sunday) };
}

function initDashboard() {
  const dateInput = document.getElementById("dash-date");
  if (dateInput && !dateInput.value) {
    dateInput.value = todayISO();
  }

  let currentUser = null;

  const renderDashboard = () => {
    const selectedDate = (dateInput && dateInput.value) || todayISO();
    const { driverPart, ownerPart } = getSettings();

    const recettesJour = 0;
    const depensesJour = 0;
    const netJour = recettesJour - depensesJour;
    const maPartJour = netJour > 0 ? Math.round((netJour * driverPart) / 100) : 0;
    const proprioPartJour = netJour > 0 ? netJour - maPartJour : 0;

    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setText("dash-period-label", `Journée du ${selectedDate}`);
    setText("dash-split-badge", `Part : ${driverPart} % / ${ownerPart} %`);
    setText("label-ma-part-jour", `Ma part (${driverPart} %)`);
    setText("label-proprio-part-jour", `Part propriétaire (${ownerPart} %)`);

    setText("kpi-recettes-jour", formatAr(recettesJour));
    setText("kpi-depenses-jour", formatAr(depensesJour));
    setText("kpi-net-jour", formatAr(netJour));
    setText("kpi-ma-part-jour", formatAr(maPartJour));
    setText("kpi-proprio-part-jour", formatAr(proprioPartJour));
    setText("kpi-cumul-benefice", formatAr(0));
    setText("kpi-cumul-ma-part", `Ma part cumulée : ${formatAr(0)}`);

    const accountLabel = currentUser
      ? `Compte : ${currentUser.email || currentUser.uid}`
      : "Non connecté (ouverture de login.html recommandée)";

    if (netJour < 0) {
      setText("dash-net-status", `${accountLabel} — Perte journalière de ${formatAr(Math.abs(netJour))}.`);
      setText("kpi-net-note", "Perte journalière");
    } else if (netJour === 0) {
      setText("dash-net-status", `${accountLabel} — Aucune recette ni bénéfice net enregistré pour cette date.`);
      setText("kpi-net-note", "Recettes − Dépenses");
    } else {
      setText("dash-net-status", `${accountLabel} — Bénéfice net réparti (${driverPart} % / ${ownerPart} %).`);
      setText("kpi-net-note", "Bénéfice positif");
    }

    const week = getWeekBounds(selectedDate);
    setText("week-range-label", `${week.start} → ${week.end}`);
    setText("week-recettes", formatAr(0));
    setText("week-depenses", formatAr(0));
    setText("week-net", formatAr(0));
    setText("week-parts", `${formatAr(0)} / ${formatAr(0)}`);

    const monthKey = selectedDate.slice(0, 7);
    setText("month-label", monthKey);
    setText("month-recettes", formatAr(0));
    setText("month-depenses", formatAr(0));
    setText("month-net", formatAr(0));
    setText("month-parts", `${formatAr(0)} / ${formatAr(0)}`);
  };

  if (dateInput) {
    dateInput.addEventListener("change", renderDashboard);
  }

  subscribeAuthState((user) => {
    currentUser = user || null;
    renderDashboard();
  });

  renderDashboard();
}

document.addEventListener("DOMContentLoaded", () => {
  const page = document.body.dataset.page || "";
  if (page === "dashboard") {
    initDashboard();
  }
});