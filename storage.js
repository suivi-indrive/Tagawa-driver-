import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  setDoc,
  onSnapshot,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./auth.js";
import { DEFAULT_PART_PERCENT, normalizePartPercent } from "./calc.js";

const ENTRIES_COLLECTION = "entries";
const SETTINGS_COLLECTION = "settings";
const DRIVER_PART_DOC = "driver_part";

export function subscribeEntries(onData, onError) {
  const q = query(collection(db, ENTRIES_COLLECTION), orderBy("createdAt", "desc"));

  return onSnapshot(
    q,
    function (snapshot) {
      const entriesByDate = {};
      snapshot.forEach(function (docSnap) {
        const data = docSnap.data() || {};
        const dateKey = String(data.date || "").trim();
        if (!dateKey) return;

        if (!entriesByDate[dateKey]) {
          entriesByDate[dateKey] = [];
        }

        entriesByDate[dateKey].push({
          id: docSnap.id,
          date: dateKey,
          type: data.type || "indrive",
          category: data.category || "",
          label: data.label || "",
          amount: Number(data.amount) || 0,
          time: data.time || "--:--",
          createdAt: Number(data.createdAt) || 0
        });
      });

      for (const dateKey of Object.keys(entriesByDate)) {
        entriesByDate[dateKey].sort(function (a, b) {
          return (b.createdAt || 0) - (a.createdAt || 0);
        });
      }

      if (typeof onData === "function") {
        onData(entriesByDate);
      }
    },
    function (error) {
      if (typeof onError === "function") {
        onError(error);
      }
    }
  );
}

export function subscribeDriverPart(onPartChange, onError) {
  const ref = doc(db, SETTINGS_COLLECTION, DRIVER_PART_DOC);

  return onSnapshot(
    ref,
    function (snap) {
      if (snap.exists()) {
        const data = snap.data() || {};
        if (typeof onPartChange === "function") {
          onPartChange(normalizePartPercent(data.percent));
        }
      } else if (typeof onPartChange === "function") {
        onPartChange(DEFAULT_PART_PERCENT);
      }
    },
    function (error) {
      if (typeof onError === "function") {
        onError(error);
      }
    }
  );
}

export async function addEntry(entry) {
  const payload = {
    date: String(entry.date || "").trim(),
    type: String(entry.type || "indrive").trim(),
    category: String(entry.category || "").trim(),
    label: String(entry.label || "").trim(),
    amount: Math.round(Number(entry.amount) || 0),
    time: String(entry.time || "--:--").trim(),
    createdAt: Number(entry.createdAt) || Date.now()
  };

  return addDoc(collection(db, ENTRIES_COLLECTION), payload);
}

export async function deleteEntryById(entryId) {
  if (!entryId) return;
  return deleteDoc(doc(db, ENTRIES_COLLECTION, String(entryId)));
}

export async function saveDriverPart(percent) {
  const pct = normalizePartPercent(percent);
  const ref = doc(db, SETTINGS_COLLECTION, DRIVER_PART_DOC);
  return setDoc(
    ref,
    {
      percent: pct,
      updatedAt: Date.now()
    },
    { merge: true }
  );
}