document.addEventListener("DOMContentLoaded", () => {
  const STORAGE_KEY = "indrive_entries_v3";
  const SPLIT_KEY = "indrive_split_ratio_v1";
  const EXPENSE_CATEGORIES = ["Carburant", "Repas", "Parking", "Imprévu"];
  const PERIOD_LABELS = {
    day: "Jour",
    week: "Semaine",
    month: "Mois"
  };

  let currentPeriod = "day";
  let chartInstance = null;

  const elements = {
    form: document.getElementById("entryForm"),
    date: document.getElementById("entryDate"),
    indrive: document.getElementById("indriveAmount"),
    surplus: document.getElementById("surplusAmount"),
    carburant: document.getElementById("catCarburant"),
    repas: document.getElementById("catRepas"),
    parking: document.getElementById("catParking"),
    imprevu: document.getElementById("catImprevu"),
    splitRatio: document.getElementById("splitRatio"),
    clearAllBtn: document.getElementById("clearAllBtn"),
    exportPdfAllDaysBtn: document.getElementById("exportPdfAllDaysBtn"),
    weeklyPdfReport: document.getElementById("weeklyPdfReport"),
    historyList: document.getElementById("historyList"),
    chartCanvas: document.getElementById("evolutionChart"),
    chartTitle: document.getElementById("chartTitle"),
    catPeriodLabel: document.getElementById("catPeriodLabel"),
    categorySummary: document.getElementById("categorySummary"),
    liveTotal: document.getElementById("liveTotalCourses"),
    liveExpenses: document.getElementById("liveTotalExp"),
    liveNet: document.getElementById("liveNet"),
    kpiTotalCourses: document.getElementById("kpiTotalCourses"),
    kpiCoursesDetail: document.getElementById("kpiCoursesDetail"),
    kpiSurplus: document.getElementById("kpiSurplus"),
    kpiSurplusCount: document.getElementById("kpiSurplusCount"),
    kpiExpenses: document.getElementById("kpiExpenses"),
    kpiExpenseBreakdown: document.getElementById("kpiExpenseBreakdown"),
    kpiNet: document.getElementById("kpiNet"),
    kpiDriverShare: document.getElementById("kpiDriverShare"),
    tabs: Array.from(document.querySelectorAll(".tab"))
  };

  function getTodayISO() {
    if (typeof todayISO === "function") return todayISO();
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function formatMoney(amount) {
    if (typeof formatAr === "function") return formatAr(amount);
    const n = Number(amount) || 0;
    return `${Math.round(n).toLocaleString("fr-FR")} Ar`;
  }

  function getEntries() {
    if (typeof loadEntries === "function") return loadEntries();
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  }

  function setEntries(entries) {
    if (typeof saveEntries === "function") {
      saveEntries(entries);
      return;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  }

  function getRatio() {
    if (typeof loadSplitRatio === "function") return loadSplitRatio();
    const n = Number(localStorage.getItem(SPLIT_KEY));
    return n >= 1 && n <= 100 ? n : 60;
  }

  function setRatio(val) {
    const clean = Math.min(100, Math.max(1, Number(val) || 60));
    if (typeof saveSplitRatio === "function") return saveSplitRatio(clean);
    localStorage.setItem(SPLIT_KEY, String(clean));
    return clean;
  }

  function getWeekCode(dateStr) {
    if (typeof getWeekKey === "function") return getWeekKey(dateStr);
    const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return "";
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    return `${d.getUTCFullYear()}-S${String(weekNo).padStart(2, "0")}`;
  }

  function getKeyForPeriod(dateStr, period) {
    if (typeof getPeriodKey === "function") return getPeriodKey(dateStr, period);
    const clean = String(dateStr || "").slice(0, 10);
    if (!clean) return "";
    if (period === "day") return clean;
    if (period === "month") return clean.slice(0, 7);
    return getWeekCode(clean);
  }

  function parseAmount(input) {
    if (!input) return 0;
    const raw = String(input.value).replace(/\s+/g, "").replace(",", ".");
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : 0;
  }

  function clearInputs() {
    if (elements.indrive) elements.indrive.value = "";
    if (elements.surplus) elements.surplus.value = "";
    if (elements.carburant) elements.carburant.value = "";
    if (elements.repas) elements.repas.value = "";
    if (elements.parking) elements.parking.value = "";
    if (elements.imprevu) elements.imprevu.value = "";
    updateLiveBar();
  }

  function updateLiveBar() {
    const indrive = parseAmount(elements.indrive);
    const surplus = parseAmount(elements.surplus);
    const expenses =
      parseAmount(elements.carburant) +
      parseAmount(elements.repas) +
      parseAmount(elements.parking) +
      parseAmount(elements.imprevu);

    const total = indrive + surplus;
    const net = total - expenses;

    if (elements.liveTotal) elements.liveTotal.textContent = `Total: ${formatMoney(total)}`;
    if (elements.liveExpenses) elements.liveExpenses.textContent = `Dépenses: -${formatMoney(expenses)}`;
    if (elements.liveNet) elements.liveNet.textContent = `Net: ${formatMoney(net)}`;
  }

  function computeSummary(entries, period, ratio) {
    const refDate = (elements.date && elements.date.value) || getTodayISO();
    const targetKey = getKeyForPeriod(refDate, period);

    const filtered = entries.filter((e) => getKeyForPeriod(e.date, period) === targetKey);

    let indriveTotal = 0;
    let indriveCount = 0;
    let surplusTotal = 0;
    let surplusCount = 0;
    let totalExpenses = 0;
    const byCategory = { Carburant: 0, Repas: 0, Parking: 0, Imprévu: 0 };

    for (const item of filtered) {
      const amt = Number(item.amount) || 0;
      if (item.type === "indrive") {
        indriveTotal += amt;
        indriveCount += 1;
      } else if (item.type === "surplus") {
        surplusTotal += amt;
        surplusCount += 1;
      } else if (item.type === "expense") {
        totalExpenses += amt;
        const cat = EXPENSE_CATEGORIES.includes(item.category) ? item.category : "Imprévu";
        byCategory[cat] += amt;
      }
    }

    const totalCourses = indriveTotal + surplusTotal;
    const net = totalCourses - totalExpenses;
    const driverShare = (net * ratio) / 100;
    const ownerShare = net - driverShare;

    return {
      indriveTotal,
      indriveCount,
      surplusTotal,
      surplusCount,
      totalCourses,
      totalExpenses,
      byCategory,
      net,
      driverShare,
      ownerShare
    };
  }

  function renderKpis(summary, ratio) {
    const k = (n) => `${Math.round((n || 0) / 1000)}k`;

    if (elements.kpiTotalCourses) {
      elements.kpiTotalCourses.textContent = formatMoney(summary.totalCourses);
    }
    if (elements.kpiCoursesDetail) {
      elements.kpiCoursesDetail.textContent =
        `inDrive (${summary.indriveCount}): ${formatMoney(summary.indriveTotal)} • Surplus: ${formatMoney(summary.surplusTotal)}`;
    }
    if (elements.kpiSurplus) {
      elements.kpiSurplus.textContent = formatMoney(summary.surplusTotal);
    }
    if (elements.kpiSurplusCount) {
      elements.kpiSurplusCount.textContent = `${summary.surplusCount} course(s) hors inDrive`;
    }
    if (elements.kpiExpenses) {
      elements.kpiExpenses.textContent = `-${formatMoney(summary.totalExpenses)}`;
    }
    if (elements.kpiExpenseBreakdown) {
      elements.kpiExpenseBreakdown.textContent =
        `Carb ${k(summary.byCategory.Carburant)} · Repas ${k(summary.byCategory.Repas)} · Park ${k(summary.byCategory.Parking)} · Impr ${k(summary.byCategory.Imprévu)}`;
    }
    if (elements.kpiNet) {
      elements.kpiNet.textContent = formatMoney(summary.net);
    }
    if (elements.kpiDriverShare) {
      elements.kpiDriverShare.textContent =
        `Ma part (${ratio}%): ${formatMoney(summary.driverShare)} • Proprio (${100 - ratio}%): ${formatMoney(summary.ownerShare)}`;
    }
  }

  function renderCategories(byCategory) {
    if (!elements.categorySummary) return;
    elements.categorySummary.innerHTML = EXPENSE_CATEGORIES.map((cat) => {
      const val = byCategory[cat] || 0;
      return `
        <div class="cat-box">
          <span>${cat}</span>
          <strong>-${formatMoney(val)}</strong>
        </div>
      `;
    }).join("");
  }

  function renderChartSection(entries, period) {
    if (elements.chartTitle) {
      elements.chartTitle.textContent = PERIOD_LABELS[period] || "Jour";
    }
    if (!elements.chartCanvas || typeof Chart === "undefined") return;

    const grouped = new Map();
    for (const e of entries) {
      const key = getKeyForPeriod(e.date, period);
      if (!key) continue;
      if (!grouped.has(key)) grouped.set(key, { indrive: 0, surplus: 0, expenses: 0 });
      const b = grouped.get(key);
      const amt = Number(e.amount) || 0;
      if (e.type === "indrive") b.indrive += amt;
      else if (e.type === "surplus") b.surplus += amt;
      else if (e.type === "expense") b.expenses += amt;
    }

    const keys = Array.from(grouped.keys()).sort().slice(-8);
    const ctx = elements.chartCanvas.getContext("2d");
    if (chartInstance) chartInstance.destroy();

    chartInstance = new Chart(ctx, {
      type: "bar",
      data: {
        labels: keys,
        datasets: [
          { label: "inDrive", data: keys.map((k) => grouped.get(k).indrive), backgroundColor: "#3b82f6", borderRadius: 5 },
          { label: "Surplus", data: keys.map((k) => grouped.get(k).surplus), backgroundColor: "#38bdf8", borderRadius: 5 },
          { label: "Dépenses", data: keys.map((k) => grouped.get(k).expenses), backgroundColor: "#f87171", borderRadius: 5 },
          { label: "Net", data: keys.map((k) => grouped.get(k).indrive + grouped.get(k).surplus - grouped.get(k).expenses), backgroundColor: "#22c55e", borderRadius: 5 }
        ]
      },
      options: {
        responsive: true,
        plugins: { legend: { labels: { color: "#f1f5f9" } } },
        scales: {
          x: { ticks: { color: "#94a3b8" }, grid: { color: "#131c31" } },
          y: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(148,163,184,0.14)" } }
        }
      }
    });
  }

  function renderHistory(entries) {
    if (!elements.historyList) return;
    const sorted = [...entries]
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || (b.id || 0) - (a.id || 0))
      .slice(0, 30);

    if (sorted.length === 0) {
      elements.historyList.innerHTML = `<li class="history-meta">Aucune opération enregistrée.</li>`;
      return;
    }

    elements.historyList.innerHTML = sorted.map((item) => {
      let label = item.category || "Dépense";
      let cssClass = "expense";
      let sign = "-";

      if (item.type === "indrive") {
        label = "Course inDrive";
        cssClass = "net";
        sign = "+";
      } else if (item.type === "surplus") {
        label = "Surplus (hors app)";
        cssClass = "surplus";
        sign = "+";
      }

      return `
        <li class="history-item">
          <div>
            <div>${label}</div>
            <div class="history-meta">${item.date || ""}</div>
          </div>
          <div class="history-right ${cssClass}">
            <span>${sign}${formatMoney(item.amount)}</span>
            <button type="button" class="del-btn" data-id="${item.id}" title="Supprimer">×</button>
          </div>
        </li>
      `;
    }).join("");
  }

  function buildAllDaysReportData(entries, ratio) {
    const map = new Map();

    for (const item of entries) {
      const day = String(item.date || "").slice(0, 10);
      if (!day) continue;
      if (!map.has(day)) {
        map.set(day, { day, indrive: 0, surplus: 0, expenses: 0 });
      }
      const row = map.get(day);
      const amt = Number(item.amount) || 0;
      if (item.type === "indrive") row.indrive += amt;
      else if (item.type === "surplus") row.surplus += amt;
      else if (item.type === "expense") row.expenses += amt;
    }

    const days = Array.from(map.values()).sort((a, b) => a.day.localeCompare(b.day));
    let grandIndrive = 0;
    let grandSurplus = 0;
    let grandExpenses = 0;

    const rowsHtml = days.length
      ? days.map((d) => {
          const total = d.indrive + d.surplus;
          const net = total - d.expenses;
          const driver = (net * ratio) / 100;
          const owner = net - driver;
          grandIndrive += d.indrive;
          grandSurplus += d.surplus;
          grandExpenses += d.expenses;

          return `
            <tr>
              <td>${d.day}</td>
              <td>${formatMoney(d.indrive)}</td>
              <td>${formatMoney(d.surplus)}</td>
              <td><strong>${formatMoney(total)}</strong></td>
              <td>-${formatMoney(d.expenses)}</td>
              <td><strong>${formatMoney(net)}</strong></td>
              <td>${formatMoney(driver)}</td>
              <td>${formatMoney(owner)}</td>
            </tr>
          `;
        }).join("")
      : `<tr><td colspan="8">Aucune opération enregistrée.</td></tr>`;

    const grandTotal = grandIndrive + grandSurplus;
    const grandNet = grandTotal - grandExpenses;
    const grandDriver = (grandNet * ratio) / 100;
    const grandOwner = grandNet - grandDriver;

    return {
      daysCount: days.length,
      rowsHtml,
      grandIndrive,
      grandSurplus,
      grandTotal,
      grandExpenses,
      grandNet,
      grandDriver,
      grandOwner
    };
  }

  function handlePrintAllDays() {
    if (!elements.weeklyPdfReport) return;
    const entries = getEntries();
    const ratio = getRatio();
    const d = buildAllDaysReportData(entries, ratio);

    elements.weeklyPdfReport.innerHTML = `
      <h1>Récapitulatif de Tous les Jours</h1>
      <div class="pdf-meta">
        Jours enregistrés : ${d.daysCount} • Partage : ${ratio}% / ${100 - ratio}% • Date : ${getTodayISO()}
      </div>
      <table class="pdf-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>inDrive</th>
            <th>Surplus</th>
            <th>Total</th>
            <th>Dépenses</th>
            <th>Net</th>
            <th>Ma part (${ratio}%)</th>
            <th>Proprio (${100 - ratio}%)</th>
          </tr>
        </thead>
        <tbody>${d.rowsHtml}</tbody>
        <tfoot>
          <tr>
            <th>TOTAL (${d.daysCount}j)</th>
            <th>${formatMoney(d.grandIndrive)}</th>
            <th>${formatMoney(d.grandSurplus)}</th>
            <th>${formatMoney(d.grandTotal)}</th>
            <th>-${formatMoney(d.grandExpenses)}</th>
            <th>${formatMoney(d.grandNet)}</th>
            <th>${formatMoney(d.grandDriver)}</th>
            <th>${formatMoney(d.grandOwner)}</th>
          </tr>
        </tfoot>
      </table>
    `;

    window.print();
  }

  function render() {
    const entries = getEntries();
    const ratio = getRatio();

    if (elements.splitRatio) elements.splitRatio.value = ratio;
    if (elements.catPeriodLabel) {
      elements.catPeriodLabel.textContent = PERIOD_LABELS[currentPeriod] || "Jour";
    }

    const summary = computeSummary(entries, currentPeriod, ratio);
    renderKpis(summary, ratio);
    renderCategories(summary.byCategory);
    renderChartSection(entries, currentPeriod);
    renderHistory(entries);
    updateLiveBar();
  }

  function bindEvents() {
    [elements.indrive, elements.surplus, elements.carburant, elements.repas, elements.parking, elements.imprevu]
      .filter(Boolean)
      .forEach((input) => {
        input.addEventListener("input", updateLiveBar);
        input.addEventListener("change", updateLiveBar);
      });

    if (elements.date) {
      elements.date.addEventListener("change", render);
    }

    elements.tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        elements.tabs.forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        currentPeriod = tab.dataset.period || "day";
        render();
      });
    });

    if (elements.form) {
      elements.form.addEventListener("submit", (event) => {
        event.preventDefault();
        const dateVal = (elements.date && elements.date.value) || getTodayISO();
        const nowId = Date.now();
        const entries = getEntries();

        const itemsToAdd = [
          { type: "indrive", category: null, amount: parseAmount(elements.indrive) },
          { type: "surplus", category: null, amount: parseAmount(elements.surplus) },
          { type: "expense", category: "Carburant", amount: parseAmount(elements.carburant) },
          { type: "expense", category: "Repas", amount: parseAmount(elements.repas) },
          { type: "expense", category: "Parking", amount: parseAmount(elements.parking) },
          { type: "expense", category: "Imprévu", amount: parseAmount(elements.imprevu) }
        ].filter((row) => row.amount > 0);

        if (!itemsToAdd.length) return;

        itemsToAdd.forEach((row, idx) => {
          entries.push({
            id: nowId + idx,
            type: row.type,
            category: row.category,
            amount: row.amount,
            date: dateVal
          });
        });

        setEntries(entries);
        clearInputs();
        render();
      });
    }

    if (elements.splitRatio) {
      elements.splitRatio.addEventListener("change", () => {
        setRatio(elements.splitRatio.value);
        render();
      });
    }

    if (elements.historyList) {
      elements.historyList.addEventListener("click", (event) => {
        const btn = event.target.closest(".del-btn");
        if (!btn) return;
        const id = Number(btn.dataset.id);
        if (!id) return;
        setEntries(getEntries().filter((e) => e.id !== id));
        render();
      });
    }

    if (elements.clearAllBtn) {
      elements.clearAllBtn.addEventListener("click", () => {
        if (!confirm("Effacer tout l'historique ?")) return;
        setEntries([]);
        render();
      });
    }

    if (elements.exportPdfAllDaysBtn) {
      elements.exportPdfAllDaysBtn.addEventListener("click", handlePrintAllDays);
    }
  }

  if (elements.date && !elements.date.value) {
    elements.date.value = getTodayISO();
  }

  bindEvents();
  render();
});