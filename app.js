import { isDriverEmail, loginUser, logoutUser, watchAuth } from "./auth.js";
import {
  getTodayISO,
  formatAr,
  getExpenseLabel,
  formatDisplayDate,
  computeDayTotals,
  groupByDay
} from "./calc.js";
import {
  subscribeEntries,
  subscribeDriverPart,
  addEntryDoc,
  deleteEntryDoc,
  saveDriverPartDoc
} from "./storage.js";

const authScreen = document.getElementById("auth-screen");
const appScreen = document.getElementById("app-screen");
const loginForm = document.getElementById("login-form");
const loginBtn = document.getElementById("login-btn");
const authError = document.getElementById("auth-error");
const logoutBtn = document.getElementById("logout-btn");
const syncStatus = document.getElementById("sync-status");
const roleHint = document.getElementById("role-hint");

const emailInput = document.getElementById("auth-email");
const passInput = document.getElementById("auth-password");

const dateInput = document.getElementById("selected-date");
const partInput = document.getElementById("part-percent");
const exportStatus = document.getElementById("export-status");
const greetingTitle = document.getElementById("greeting-title");
const themeBtn = document.getElementById("theme-btn");

let entries = [];
let selectedDate = getTodayISO();
let partPercent = 60;
let canWrite = false;
let unsubscribeEntries = null;
let unsubscribeSettings = null;

function clearLoginFields() {
  if (emailInput) emailInput.value = "";
  if (passInput) passInput.value = "";
  authError.textContent = "";
}

dateInput.value = selectedDate;
partInput.value = partPercent;

const h = new Date().getHours();
greetingTitle.textContent = h >= 18 ? "Bonsoir, faisons les comptes de la journée" : "Bonjour";

const modes = ["auto", "morning", "afternoon", "evening"];
const modeLabels = {
  auto: "Couleur : Auto",
  morning: "Couleur : Matin",
  afternoon: "Couleur : Après-midi",
  evening: "Couleur : Soir"
};
let modeIndex = 0;

function applyColorMode(mode) {
  document.body.classList.remove("afternoon", "evening");
  let chosen = mode;
  if (mode === "auto") {
    const hour = new Date().getHours();
    if (hour >= 12 && hour < 18) chosen = "afternoon";
    else if (hour >= 18 || hour < 6) chosen = "evening";
    else chosen = "morning";
  }
  if (chosen === "afternoon") document.body.classList.add("afternoon");
  if (chosen === "evening") document.body.classList.add("evening");
  themeBtn.textContent = modeLabels[mode] || "Couleur : Auto";
}
applyColorMode("auto");

themeBtn.addEventListener("click", function () {
  modeIndex = (modeIndex + 1) % modes.length;
  applyColorMode(modes[modeIndex]);
});

document.querySelectorAll(".toggle-section-btn").forEach(function (btn) {
  btn.addEventListener("click", function () {
    const targetId = btn.getAttribute("data-target");
    const panel = targetId ? document.getElementById(targetId) : null;
    if (!panel) return;
    const isOpen = panel.classList.toggle("is-open");
    btn.textContent = isOpen ? "Fermer" : "+ Saisir";
    if (isOpen) {
      const input = panel.querySelector(".quick-amount");
      if (input) setTimeout(function () { input.focus(); }, 60);
    }
  });
});

dateInput.addEventListener("change", function () {
  selectedDate = dateInput.value || getTodayISO();
  render();
});

partInput.addEventListener("change", async function () {
  if (!canWrite) return;
  let val = Number(partInput.value);
  if (isNaN(val) || val < 0) val = 0;
  if (val > 100) val = 100;
  partPercent = val;
  partInput.value = val;
  render();
  try {
    await saveDriverPartDoc(val);
  } catch (e) {
    syncStatus.textContent = "Erreur de mise à jour du pourcentage";
  }
});

document.querySelectorAll(".quick-add-btn").forEach(function (btn) {
  btn.addEventListener("click", async function () {
    if (!canWrite) return;
    const box = btn.closest(".quick-add-box");
    if (!box) return;
    const type = box.getAttribute("data-type");
    const amountInput = box.querySelector(".quick-amount");
    const catSelect = box.querySelector(".expense-category");
    const amount = Number(amountInput.value);
    const category = type === "depense" && catSelect ? catSelect.value : "";

    if (!amount || amount <= 0) return;

    const now = new Date();
    const timeStr =
      String(now.getHours()).padStart(2, "0") +
      ":" +
      String(now.getMinutes()).padStart(2, "0");

    btn.disabled = true;
    try {
      await addEntryDoc({
        day: selectedDate,
        time: timeStr,
        type: type,
        category: category,
        amount: amount,
        createdAt: Date.now()
      });
      amountInput.value = "";
      syncStatus.textContent = "Enregistré et synchronisé en direct";
    } catch (e) {
      syncStatus.textContent = "Échec d'enregistrement Firestore";
    } finally {
      btn.disabled = false;
    }
  });
});

function render() {
  const dayEntries = entries.filter(function (item) {
    return item.day === selectedDate;
  });

  const dayTotals = computeDayTotals(dayEntries, partPercent);
  const proprioPercent = 100 - partPercent;
  const { days, totalBeneficeTousJours } = groupByDay(entries, partPercent);

  const dailyListHtml = days.map(function (row) {
    return (
      '<div class="daily-profit-item">' +
        "<span>" + formatDisplayDate(row.day) + " (Net : " + formatAr(row.totals.net) + ")</span>" +
        '<strong style="color:var(--accent);">' + formatAr(row.totals.maPart) + "</strong>" +
      "</div>"
    );
  }).join("");

  document.getElementById("report-date-label").textContent =
    "Journée : " + formatDisplayDate(selectedDate);
  document.getElementById("report-count-label").textContent =
    dayEntries.length + (dayEntries.length > 1 ? " lignes ajoutées" : " ligne ajoutée");

  document.getElementById("sum-indrive").textContent = formatAr(dayTotals.indrive);
  document.getElementById("sum-surplus").textContent = formatAr(dayTotals.surplus);
  document.getElementById("sum-depenses").textContent = formatAr(dayTotals.depenses);
  document.getElementById("sum-net").textContent = formatAr(dayTotals.net);
  document.getElementById("label-ma-part").textContent = "Ta part (" + partPercent + "%)";
  document.getElementById("sum-ma-part").textContent = formatAr(dayTotals.maPart);
  document.getElementById("label-proprio").textContent = "Part propriétaire (" + proprioPercent + "%)";
  document.getElementById("sum-proprio").textContent = formatAr(dayTotals.proprietaire);
  document.getElementById("sum-total-benefice").textContent = formatAr(totalBeneficeTousJours);

  const dailyListEl = document.getElementById("daily-profit-list");
  dailyListEl.innerHTML = days.length > 0
    ? dailyListHtml
    : '<div class="stat-sub">Aucun bénéfice journalier enregistré pour le moment.</div>';

  const tbody = document.getElementById("pdf-rows");
  if (dayEntries.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="4" class="stat-sub">Aucune ligne enregistrée pour cette journée.</td></tr>';
    return;
  }

  tbody.innerHTML = dayEntries.map(function (item) {
    let label = "Course inDrive";
    let cls = "amount-indrive";
    let sign = "+ ";

    if (item.type === "surplus") {
      label = "Surplus hors app";
      cls = "amount-surplus";
    } else if (item.type === "depense") {
      label = getExpenseLabel(item.category);
      cls = "amount-depense";
      sign = "- ";
    }

    return (
      "<tr>" +
        "<td>" + (item.time || "—") + "</td>" +
        "<td>" + label + "</td>" +
        '<td class="num ' + cls + '">' + sign + formatAr(item.amount) + "</td>" +
        '<td class="num col-action">' +
          '<button type="button" class="btn btn-danger delete-btn" data-id="' + item.id + '">Retirer</button>' +
        "</td>" +
      "</tr>"
    );
  }).join("");

  tbody.querySelectorAll(".delete-btn").forEach(function (btn) {
    btn.addEventListener("click", async function () {
      if (!canWrite) return;
      const id = btn.getAttribute("data-id");
      if (!id) return;
      try {
        await deleteEntryDoc(id);
        syncStatus.textContent = "Ligne retirée et synchronisée";
      } catch (e) {
        syncStatus.textContent = "Impossible de retirer cette ligne";
      }
    });
  });
}

function startRealtimeListeners(userEmail) {
  if (unsubscribeEntries) unsubscribeEntries();
  if (unsubscribeSettings) unsubscribeSettings();

  canWrite = isDriverEmail(userEmail);
  document.body.classList.toggle("readonly-mode", !canWrite);
  partInput.disabled = !canWrite;
  roleHint.textContent = canWrite
    ? "Mode chauffeur actif : tes saisies apparaissent en direct sur le téléphone du propriétaire."
    : "Mode consultation propriétaire : affichage en direct des courses, dépenses et bénéfices.";

  unsubscribeEntries = subscribeEntries(
    function (list) {
      entries = list;
      syncStatus.textContent = "Connecté (" + userEmail + ") — Temps réel actif";
      render();
    },
    function () {
      syncStatus.textContent = "Erreur de lecture Firestore (vérifie les règles)";
    }
  );

  unsubscribeSettings = subscribeDriverPart(function (percent) {
    partPercent = percent;
    partInput.value = partPercent;
    render();
  });
}

loginForm.addEventListener("submit", async function (e) {
  e.preventDefault();
  authError.textContent = "";
  loginBtn.disabled = true;
  try {
    await loginUser(emailInput.value, passInput.value);
  } catch (err) {
    authError.textContent = "Connexion refusée. Vérifie l'adresse e-mail et le mot de passe.";
  } finally {
    loginBtn.disabled = false;
  }
});

logoutBtn.addEventListener("click", async function () {
  if (unsubscribeEntries) unsubscribeEntries();
  if (unsubscribeSettings) unsubscribeSettings();
  await logoutUser();
  clearLoginFields();
});

watchAuth(function (user) {
  if (user) {
    authScreen.style.display = "none";
    appScreen.style.display = "block";
    startRealtimeListeners(user.email);
  } else {
    appScreen.style.display = "none";
    authScreen.style.display = "flex";
    clearLoginFields();
    entries = [];
    render();
  }
});

document.getElementById("pdf-btn").addEventListener("click", function () {
  if (exportStatus) exportStatus.textContent = "Préparation de l'impression / PDF...";
  try { window.print(); } catch (e) {}
});