
import { auth, db } from "./firebase.js";

import {
  collection,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  Timestamp,
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";

// ======================================
// ELEMENTS
// ======================================

const statusInput = document.getElementById("statusInput");
const publishStatusBtn = document.getElementById("publishStatusBtn");
const statusMessage = document.getElementById("statusMessage");
const statusList = document.getElementById("statusList");

let currentUser = null;
let unsubscribeStatuses = null;

// ======================================
// MESSAGE
// ======================================

function message(text, color = "") {
  if (!statusMessage) return;

  statusMessage.textContent = text;
  statusMessage.style.color = color;
}

// ======================================
// DATE
// ======================================

function formatDate(date) {
  if (!date) return "À l'instant";

  return date.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

// ======================================
// PUBLIER UN STATUT
// ======================================

if (publishStatusBtn) {
  publishStatusBtn.addEventListener("click", async () => {
    if (!currentUser) {
      message("Connecte-toi avant de publier.", "#d93025");
      return;
    }

    if (!statusInput) return;

    const text = statusInput.value.trim();

    if (!text) {
      message("Écris quelque chose avant de publier.", "#d93025");
      return;
    }

    if (text.length > 500) {
      message("Ton statut ne doit pas dépasser 500 caractères.", "#d93025");
      return;
    }

    publishStatusBtn.disabled = true;
    publishStatusBtn.textContent = "Publication...";

    try {
      const userRef = doc(db, "users", currentUser.uid);
      const userSnap = await getDoc(userRef);
      const userData = userSnap.exists() ? userSnap.data() : {};

      const expiration = new Date();
      expiration.setHours(expiration.getHours() + 24);

      await addDoc(collection(db, "statuses"), {
        userId: currentUser.uid,
        userName: userData.name || currentUser.displayName || "Utilisateur",
        text,
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromDate(expiration)
      });

      statusInput.value = "";
      message("Statut publié avec succès ! 💚", "#16803c");

    } catch (error) {
      console.error("Erreur statut :", error);

      message(
        "Impossible de publier : " + error.message,
        "#d93025"
      );

    } finally {
      publishStatusBtn.disabled = false;
      publishStatusBtn.textContent = "Publier mon statut";
    }
  });
}

// ======================================
// AFFICHER LES STATUTS
// ======================================

function listenStatuses() {
  if (!statusList) return;

  if (unsubscribeStatuses) {
    unsubscribeStatuses();
    unsubscribeStatuses = null;
  }

  const statusesQuery = query(
    collection(db, "statuses"),
    orderBy("createdAt", "desc")
  );

  unsubscribeStatuses = onSnapshot(
    statusesQuery,

    snapshot => {
      statusList.replaceChildren();

      const now = Date.now();
      let count = 0;

      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        const expiry = data.expiresAt?.toDate?.();

        if (expiry && expiry.getTime() <= now) return;

        count++;

        const card = document.createElement("div");
        card.className = "status-card";

        const title = document.createElement("strong");
        title.textContent = data.userName || "Utilisateur Wera-Chat";

        const date = document.createElement("small");
        date.textContent = formatDate(data.createdAt?.toDate?.());

        const content = document.createElement("p");
        content.textContent = data.text || "";

        card.append(title, date, content);
        statusList.appendChild(card);
      });

      if (count === 0) {
        const empty = document.createElement("p");
        empty.className = "empty";
        empty.textContent = "Aucun statut disponible pour le moment.";
        statusList.appendChild(empty);
      }
    },

    error => {
      console.error("Erreur lecture statuts :", error);

      statusList.replaceChildren();

      const errorMessage = document.createElement("p");
      errorMessage.className = "empty";
      errorMessage.textContent = "Impossible de charger les statuts.";

      statusList.appendChild(errorMessage);
    }
  );
}

// ======================================
// CONNEXION
// ======================================

onAuthStateChanged(auth, user => {
  currentUser = user;

  if (user) {
    listenStatuses();
  } else {
    if (unsubscribeStatuses) {
      unsubscribeStatuses();
      unsubscribeStatuses = null;
    }

    if (statusList) {
      statusList.replaceChildren();
    }
  }
});

console.log("Wera-Chat : statuts activés");
