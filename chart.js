let chartInstance = null;

function renderChart(entries, period, chartTitleEl) {
  const labelMap = { day: "Jour", week: "Semaine", month: "Mois" };
  chartTitleEl.textContent = labelMap[period];

  const grouped = new Map();
  for (const e of entries) {
    const key = getPeriodKey(e.date, period);
    if (!grouped.has(key)) grouped.set(key, { indrive: 0, surplus: 0, expenses: 0 });
    const bucket = grouped.get(key);
    if (e.type === "indrive") bucket.indrive += e.amount;
    else if (e.type === "surplus") bucket.surplus += e.amount;
    else bucket.expenses += e.amount;
  }

  const keys = Array.from(grouped.keys()).sort().slice(-8);
  const ctx = document.getElementById("evolutionChart").getContext("2d");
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