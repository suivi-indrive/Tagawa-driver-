export const DEFAULT_PART_PERCENT = 40;

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function nowTimeHM() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, "0");
  const m = String(now.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

export function formatAriary(amount) {
  const n = Math.round(Number(amount) || 0);
  const sign = n < 0 ? "-" : "";
  const absStr = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${sign}${absStr} Ar`;
}

export function normalizePartPercent(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_PART_PERCENT;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function computeDaySummary(entries, partPercent = DEFAULT_PART_PERCENT) {
  const pct = normalizePartPercent(partPercent);
  let indrive = 0;
  let surplus = 0;
  let depenses = 0;

  for (const item of entries || []) {
    const amt = Number(item.amount) || 0;
    if (item.type === "indrive") {
      indrive += amt;
    } else if (item.type === "surplus") {
      surplus += amt;
    } else if (item.type === "depense") {
      depenses += amt;
    }
  }

  const net = indrive + surplus - depenses;
  const maPart = Math.round((net * pct) / 100);
  const proprioPart = net - maPart;

  return {
    indrive,
    surplus,
    depenses,
    net,
    maPart,
    proprioPart,
    partPercent: pct
  };
}

export function computeAllDaysSummary(entriesByDate, partPercent = DEFAULT_PART_PERCENT) {
  const pct = normalizePartPercent(partPercent);
  const dates = Object.keys(entriesByDate || {}).sort((a, b) => b.localeCompare(a));
  const dailyList = [];
  let totalMaPart = 0;

  for (const dateKey of dates) {
    const daySummary = computeDaySummary(entriesByDate[dateKey], pct);
    totalMaPart += daySummary.maPart;
    dailyList.push({
      date: dateKey,
      ...daySummary
    });
  }

  return {
    dailyList,
    totalMaPart
  };
}