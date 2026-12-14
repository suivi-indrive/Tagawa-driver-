import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./auth.js";

export function subscribeEntries(onData, onError) {
  return onSnapshot(
    collection(db, "entries"),
    function (snapshot) {
      const list = [];
      snapshot.forEach(function (d) {
        list.push(Object.assign({ id: d.id }, d.data()));
      });
      list.sort(function (a, b) {
        return (a.createdAt || 0) - (b.createdAt || 0);
      });
      onData(list);
    },
    function (err) {
      if (onError) onError(err);
    }
  );
}

export function subscribeDriverPart(onPercent) {
  return onSnapshot(doc(db, "settings", "driver_part"), function (snap) {
    if (snap.exists() && typeof snap.data().percent === "number") {
      onPercent(snap.data().percent);
    }
  });
}

export function addEntryDoc(entry) {
  return addDoc(collection(db, "entries"), entry);
}

export function deleteEntryDoc(id) {
  return deleteDoc(doc(db, "entries", id));
}

export function saveDriverPartDoc(percent) {
  return setDoc(doc(db, "settings", "driver_part"), { percent }, { merge: true });
}