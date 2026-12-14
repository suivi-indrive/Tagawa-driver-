import {
  DEFAULT_PART_PERCENT,
  todayISO,
  nowTimeHM,
  formatAriary,
  normalizePartPercent,
  computeDaySummary,
  computeAllDaysSummary
} from "./calc.js";
import {
  isDriverEmail,
  loginUser,
  logoutUser,
  watchAuth
} from "./auth.js";
import {
  subscribeEntries,
  subscribeDriverPart,
  addEntry,
  deleteEntryById,
  saveDriverPart
} from "./storage.js";

const THEME_STORAGE_KEY = "suivi_driver_theme_mode";

const authScreen = document.getElementById("auth-screen");
const appScreen = document.getElementById("app-screen");
const loginForm = document.getElementById("login-form");
const emailInput = document.getElementById("auth-email");
const passInput = document.getElementById("auth-password");
const loginBtn = document.getElementById("login-btn");
const authError = document.getElementById("auth-error");

const syncStatus = document.getElementById("sync-status");
const greetingTitle = document.getElementById("greeting-title");
const roleHint = document.getElementById("role-hint");
const themeBtn = document.getElementById("theme-btn");
const pdfBtn = document.getElementById("pdf-btn");
const logoutBtn = document.getElementById("logout-btn");
const exportStatus = document.getElementById("export-status");

const selectedDateInput = document.getElementById("selected-date");
const partInput = document.getElementById("part-percent");

const reportDateLabel = document.getElementById("report-date-label");
const reportCountLabel = document.getElementById("report-count-label");
const pdfRowsBody = document.getElementById("pdf-rows");

const sumIndriveEl = document.getElementById("sum-indrive");
const sumSurplusEl = document.getElementById("sum-surplus");
const sumDepensesEl = document.getElementById("sum-depenses");
const sumNetEl = document.getElementById("sum-net");
const labelMaPartEl = document.getElementById("label-ma-part");
const sumMaPartEl = document.getElementById("sum-ma-part");
const labelProprioEl = document.getElementById("label-proprio");
const sumProprioEl = document.getElementById("sum-proprio");
const sumTotalBeneficeEl = document.getElementById("sum-total-benefice");
const dailyProfitListEl = document.getElementById("daily-profit-list");

let currentUser = null;
let canWrite = false;
let entriesByDate = {};
let partPercent = DEFAULT_PART_PERCENT;
let unsubscribeEntriesFn = null;
let unsubscribePartFn = null;
let themeMode = localStorage.getItem(THEME_STORAGE_KEY) || "auto";

const EXPENSE_LABELS = {
  carburant: "Carburant",
  repas: "Repas",
  parking: "Parking",
  imprevu: "Imprévu"
};

function applyTheme(mode) {
  themeMode = mode;
  localStorage.setItem(THEME_STORAGE_KEY, mode);

  const prefersLight =
    window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
  const useLight = mode === "light" || (mode === "auto" && prefersLight);

  document.body.classList.toggle("light-theme", useLight);

  if (themeBtn) {
    const labelMap = {
      auto: "Couleur : Auto",
      dark: "Couleur : Sombre",
      light: "Couleur : Clair"
    };
    themeBtn.textContent = labelMap[mode] || "Couleur : Auto";
  }
}

function cycleTheme() {
  const order = ["auto", "dark", "light"];
  const next = order[(order.indexOf(themeMode) + 1) % order.length];
  applyTheme(next);
}

function clearLoginFields() {
  if (emailInput) emailInput.value = "";
  if (passInput) passInput.value = "";
}

function stopRealtimeListeners() {
  if (typeof unsubscribeEntriesFn === "function") {
    try { unsubscribeEntriesFn(); } catch (_) {}
    unsubscribeEntriesFn = null;
  }
  if (typeof unsubscribePartFn === "function") {
    try { unsubscribePartFn(); } catch (_) {}
    unsubscribePartFn = null;
  }
}

function showAuthScreen(message = "") {
  stopRealtimeListeners();
  currentUser = null;
  canWrite = false;
  entriesByDate = {};
  document.body.classList.remove("readonly-mode");

  if (appScreen) appScreen.style.display = "none";
  if (authScreen) authScreen.style.display = "flex";
  if (authError) authError.textContent = message;
  if (loginBtn) {
    loginBtn.disabled = false;
    loginBtn.textContent = "Se connecter";
  }
}

function showAppScreen(user) {
  currentUser = user;
  canWrite = isDriverEmail(user && user.email);

  if (authScreen) authScreen.style.display = "none";
  if (appScreen) appScreen.style.display = "block";
  if (authError) authError.textContent = "";

  document.body.classList.toggle("readonly-mode", !canWrite);
  if (partInput) partInput.disabled = !canWrite;

  const emailText = (user && user.email) || "Compte connecté";
  if (greetingTitle) {
    greetingTitle.textContent = canWrite ? "Bonjour Chauffeur" : "Bonjour Propriétaire";
  }
  if (syncStatus) {
    syncStatus.textContent = `Connecté (${emailText}) — Synchronisation en cours...`;
  }
  if (roleHint) {
    roleHint.textContent = canWrite
      ? "Mode édition actif : chaque ajout ou suppression est synchronisé en direct."
      : "Mode lecture seule : consultation en temps réel des journées et du partage.";
  }

  render();
}

function startRealtimeListeners() {
  stopRealtimeListeners();

  unsubscribeEntriesFn = subscribeEntries(
    function (data) {
      entriesByDate = data || {};
      if (syncStatus && currentUser) {
        syncStatus.textContent = `Connecté (${currentUser.email}) — Temps réel actif`;
      }
      render();
    },
    function (err) {
      if (syncStatus) {
        const code = err && (err.code || err.message) ? (err.code || err.message) : "Erreur Firestore";
        syncStatus.textContent = `Sync Firestore : ${code}`;
      }
      render();
    }
  );

  unsubscribePartFn = subscribeDriverPart(
    function (pct) {
      partPercent = normalizePartPercent(pct);
      if (partInput && document.activeElement !== partInput) {
        partInput.value = String(partPercent);
      }
      render();
    },
    function () {
      render();
    }
  );
}

function formatEntryLabel(item) {
  if (item.label && String(item.label).trim()) {
    return String(item.label).trim();
  }
  if (item.type === "indrive") return "Course inDrive";
  if (item.type === "surplus") return "Surplus hors app";
  if (item.type === "depense") {
    const catLabel = EXPENSE_LABELS[item.category] || item.category || "Dépense";
    return `Dépense — ${catLabel}`;
  }
  return "Ligne";
}

function renderEntriesTable(dayEntries) {
  if (!pdfRowsBody) return;
  pdfRowsBody.innerHTML = "";

  if (!dayEntries || dayEntries.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 4;
    td.className = "empty-row";
    td.textContent = "Aucune ligne enregistrée pour cette date.";
    tr.appendChild(td);
    pdfRowsBody.appendChild(tr);
    return;
  }

  for (const item of dayEntries) {
    const tr = document.createElement("tr");

    const tdTime = document.createElement("td");
    tdTime.textContent = item.time || "--:--";

    const tdLabel = document.createElement("td");
    tdLabel.textContent = formatEntryLabel(item);

    const tdAmount = document.createElement("td");
    tdAmount.className = "num";
    const signPrefix = item.type === "depense" ? "- " : "";
    tdAmount.textContent = `${signPrefix}${formatAriary(item.amount)}`;

    const tdAction = document.createElement("td");
    tdAction.className = "num col-action";

    if (canWrite && item.id) {
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-del";
      delBtn.textContent = "Suppr.";
      delBtn.addEventListener("click", async function () {
        delBtn.disabled = true;
        try {
          await deleteEntryById(item.id);
        } catch (err) {
          delBtn.disabled = false;
          if (syncStatus) {
            syncStatus.textContent = `Suppression refusée : ${(err && (err.code || err.message)) || err}`;
          }
        }
      });
      tdAction.appendChild(delBtn);
    }

    tr.appendChild(tdTime);
    tr.appendChild(tdLabel);
    tr.appendChild(tdAmount);
    tr.appendChild(tdAction);
    pdfRowsBody.appendChild(tr);
  }
}

function renderDailyHistory(allSummary) {
  if (!dailyProfitListEl) return;
  dailyProfitListEl.innerHTML = "";

  const list = (allSummary && allSummary.dailyList) || [];
  if (list.length === 0) {
    const emptyDiv = document.createElement("div");
    emptyDiv.className = "stat-sub";
    emptyDiv.textContent = "Aucun historique enregistré pour le moment.";
    dailyProfitListEl.appendChild(emptyDiv);
    return;
  }

  for (const dayItem of list) {
    const row = document.createElement("div");
    row.className = "daily-profit-item";

    const dateSpan = document.createElement("span");
    dateSpan.textContent = dayItem.date;

    const valStrong = document.createElement("strong");
    valStrong.textContent = formatAriary(dayItem.maPart);

    row.appendChild(dateSpan);
    row.appendChild(valStrong);
    dailyProfitListEl.appendChild(row);
  }
}

function render() {
  const activeDate = (selectedDateInput && selectedDateInput.value) || todayISO();
  if (selectedDateInput && !selectedDateInput.value) {
    selectedDateInput.value = activeDate;
  }

  const pct = normalizePartPercent(partInput ? partInput.value : partPercent);
  partPercent = pct;
  const proprioPct = 100 - pct;

  const dayEntries = entriesByDate[activeDate] || [];
  const daySummary = computeDaySummary(dayEntries, pct);
  const allSummary = computeAllDaysSummary(entriesByDate, pct);

  if (reportDateLabel) {
    reportDateLabel.textContent = `Journée du ${activeDate}`;
  }
  if (reportCountLabel) {
    const n = dayEntries.length;
    reportCountLabel.textContent = `${n} ligne${n > 1 ? "s" : ""} ajoutée${n > 1 ? "s" : ""}`;
  }

  renderEntriesTable(dayEntries);

  if (sumIndriveEl) sumIndriveEl.textContent = formatAriary(daySummary.indrive);
  if (sumSurplusEl) sumSurplusEl.textContent = formatAriary(daySummary.surplus);
  if (sumDepensesEl) sumDepensesEl.textContent = formatAriary(daySummary.depenses);
  if (sumNetEl) sumNetEl.textContent = formatAriary(daySummary.net);

  if (labelMaPartEl) labelMaPartEl.textContent = `Ta part (${pct}%)`;
  if (sumMaPartEl) sumMaPartEl.textContent = formatAriary(daySummary.maPart);

  if (labelProprioEl) labelProprioEl.textContent = `Part propriétaire (${proprioPct}%)`;
  if (sumProprioEl) sumProprioEl.textContent = formatAriary(daySummary.proprioPart);

  if (sumTotalBeneficeEl) sumTotalBeneficeEl.textContent = formatAriary(allSummary.totalMaPart);

  renderDailyHistory(allSummary);
}

function initTogglePanels() {
  const toggleButtons = document.querySelectorAll(".toggle-section-btn");
  toggleButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      const targetId = btn.getAttribute("data-target");
      if (!targetId) return;
      const panel = document.getElementById(targetId);
      if (!panel) return;
      panel.classList.toggle("open");
      if (panel.classList.contains("open")) {
        const amtInput = panel.querySelector(".quick-amount");
        if (amtInput) amtInput.focus();
      }
    });
  });
}

function initQuickAddBoxes() {
  const boxes = document.querySelectorAll(".quick-add-box");
  boxes.forEach(function (box) {
    const type = box.getAttribute("data-type");
    const amountInput = box.querySelector(".quick-amount");
    const categorySelect = box.querySelector(".expense-category");
    const addBtn = box.querySelector(".quick-add-btn");

    if (!addBtn || !amountInput) return;

    addBtn.addEventListener("click", async function () {
      if (!canWrite) return;

      const rawAmount = Number(amountInput.value);
      if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
        amountInput.focus();
        return;
      }

      const activeDate = (selectedDateInput && selectedDateInput.value) || todayISO();
      const category = categorySelect ? categorySelect.value : "";
      let label = "Course inDrive";
      if (type === "surplus") label = "Surplus hors app";
      if (type === "depense") {
        label = `Dépense — ${EXPENSE_LABELS[category] || category || "Dépense"}`;
      }

      addBtn.disabled = true;
      try {
        await addEntry({
          date: activeDate,
          type,
          category,
          label,
          amount: Math.round(rawAmount),
          time: nowTimeHM(),
          createdAt: Date.now()
        });
        amountInput.value = "";
      } catch (err) {
        if (syncStatus) {
          syncStatus.textContent = `Ajout refusé : ${(err && (err.code || err.message)) || err}`;
        }
      } finally {
        addBtn.disabled = false;
      }
    });
  });
}

function initEvents() {
  if (loginForm) {
    loginForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (authError) authError.textContent = "";
      if (loginBtn) {
        loginBtn.disabled = true;
        loginBtn.textContent = "Connexion...";
      }

      try {
        await loginUser(emailInput ? emailInput.value : "", passInput ? passInput.value : "");
        clearLoginFields();
      } catch (err) {
        const code = err && (err.code || err.message) ? (err.code || err.message) : String(err);
        if (authError) {
          authError.textContent = `Connexion refusée (${code}). Vérifie l'adresse e-mail et le mot de passe.`;
        }
      } finally {
        if (loginBtn) {
          loginBtn.disabled = false;
          loginBtn.textContent = "Se connecter";
        }
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", async function () {
      try {
        await logoutUser();
      } catch (_) {}
      showAuthScreen("");
    });
  }

  if (themeBtn) {
    themeBtn.addEventListener("click", cycleTheme);
  }

  if (pdfBtn) {
    pdfBtn.addEventListener("click", function () {
      if (exportStatus) exportStatus.textContent = "Préparation de l'impression / PDF...";
      try {
        window.print();
      } catch (_) {}
      setTimeout(function () {
        if (exportStatus) exportStatus.textContent = "";
      }, 2500);
    });
  }

  if (selectedDateInput) {
    selectedDateInput.value = todayISO();
    selectedDateInput.addEventListener("change", render);
  }

  if (partInput) {
    partInput.value = String(partPercent);
    partInput.addEventListener("change", async function () {
      if (!canWrite) return;
      const pct = normalizePartPercent(partInput.value);
      partInput.value = String(pct);
      partPercent = pct;
      render();
      try {
        await saveDriverPart(pct);
      } catch (err) {
        if (syncStatus) {
          syncStatus.textContent = `Part non enregistrée : ${(err && (err.code || err.message)) || err}`;
        }
      }
    });
  }

  if (window.matchMedia) {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    mq.addEventListener("change", function () {
      if (themeMode === "auto") {
        applyTheme("auto");
      }
    });
  }

  initTogglePanels();
  initQuickAddBoxes();
}

applyTheme(themeMode);
if (partInput) partInput.value = String(partPercent);
if (selectedDateInput) selectedDateInput.value = todayISO();
initEvents();
render();

watchAuth(function (user) {
  if (user) {
    showAppScreen(user);
    startRealtimeListeners();
  } else {
    showAuthScreen("");
  }
});