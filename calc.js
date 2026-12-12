function computePeriodSummary(entries, period, ratio) {
  const filtered = entries.filter((e) => isInCurrentPeriod(e.date, period));

  let indriveTotal = 0;
  let indriveCount = 0;
  let surplusTotal = 0;
  let surplusCount = 0;
  let totalExpenses = 0;
  const byCategory = { Carburant: 0, Repas: 0, Parking: 0, Imprévu: 0 };

  for (const item of filtered) {
    if (item.type === "indrive") {
      indriveTotal += item.amount;
      indriveCount += 1;
    } else if (item.type === "surplus") {
      surplusTotal += item.amount;
      surplusCount += 1;
    } else {
      totalExpenses += item.amount;
      const cat = CATEGORIES.includes(item.category) ? item.category : "Imprévu";
      byCategory[cat] += item.amount;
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