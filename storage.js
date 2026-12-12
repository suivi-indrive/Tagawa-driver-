function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportEntriesJSON(entries) {
  const payload = JSON.stringify(entries, null, 2);
  downloadFile(payload, `indrive-suivi-${todayISO()}.json`, "application/json;charset=utf-8");
}

function exportEntriesCSV(entries) {
  const header = "id;date;type;categorie;montant_ar";
  const rows = entries.map((e) => {
    const typeLabel = e.type === "indrive" ? "inDrive" : e.type === "surplus" ? "Surplus" : "Depense";
    const cat = e.category || "";
    return `${e.id};${e.date};${typeLabel};${cat};${e.amount}`;
  });
  const csv = "\uFEFF" + [header, ...rows].join("\n");
  downloadFile(csv, `indrive-suivi-${todayISO()}.csv`, "text/csv;charset=utf-8");
}
function todayISO() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}