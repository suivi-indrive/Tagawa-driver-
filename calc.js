export function getTodayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + day;
}

export function formatAr(n) {
  return Math.round(Number(n) || 0).toLocaleString("fr-FR") + " Ar";
}

export function getExpenseLabel(cat) {
  if (cat === "repas") return "Repas";
  if (cat === "parking") return "Parking";
  if (cat === "imprevu") return "Imprévu";
  if (cat === "carburant") return "Carburant";
  return "Dépense";
}

export function formatDisplayDate(isoDay) {
  const parts = (isoDay || "").split("-");
  if (parts.length === 3) return parts[2] + "/" + parts[1] + "/" + parts[0];
  return isoDay;
}

export function computeDayTotals(dayList, partPercent = 60) {
  let indrive = 0;
  let surplus = 0;
  let depenses = 0;

  (dayList || []).forEach(function (item) {
    const amt = Number(item.amount) || 0;
    if (item.type === "indrive") indrive += amt;
    else if (item.type === "surplus") surplus += amt;
    else if (item.type === "depense") depenses += amt;
  });

  const net = indrive + surplus - depenses;
  const maPart = (net * partPercent) / 100;
  const proprietaire = net - maPart;

  return { indrive, surplus, depenses, net, maPart, proprietaire };
}

export function groupByDay(entries, partPercent = 60) {
  const byDayMap = {};
  (entries || []).forEach(function (item) {
    const d = item.day || getTodayISO();
    if (!byDayMap[d]) byDayMap[d] = [];
    byDayMap[d].push(item);
  });

  const sortedDays = Object.keys(byDayMap).sort().reverse();
  let totalBeneficeTousJours = 0;

  const days = sortedDays.map(function (d) {
    const totals = computeDayTotals(byDayMap[d], partPercent);
    totalBeneficeTousJours += totals.maPart;
    return { day: d, totals };
  });

  return { days, totalBeneficeTousJours };
}