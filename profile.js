import { auth, db } from "./firebase.js";

import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

import {
  onAuthStateChanged,
  updateProfile
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";

// ======================================
// ELEMENTS DU PROFIL
// ======================================

const profileName = document.getElementById("profileName");
const profilePhone = document.getElementById("profilePhone");
const profileBio = document.getElementById("profileBio");

const profileDisplayName = document.getElementById("profileDisplayName");
const profileDisplayEmail = document.getElementById("profileDisplayEmail");
const profileAvatar = document.getElementById("profileAvatar");

const saveProfileBtn = document.getElementById("saveProfileBtn");
const profileMessage = document.getElementById("profileMessage");

let currentUser = null;

// ======================================
// MESSAGE
// ======================================

function showProfileMessage(message, color = "") {
  if (!profileMessage) return;

  profileMessage.textContent = message;
  profileMessage.style.color = color;
}

// ======================================
// AFFICHAGE
// ======================================

function updateProfileDisplay(name, email) {
  if (profileDisplayName) {
    profileDisplayName.textContent =
      name || "Utilisateur Wera-Chat";
  }

  if (profileDisplayEmail) {
    profileDisplayEmail.textContent = email || "";
  }

  if (profileAvatar) {
    const initial = name?.trim()
      ? name.trim().charAt(0).toUpperCase()
      : "W";

    profileAvatar.textContent = initial;
  }
}

// ======================================
// CHARGEMENT DU PROFIL
// ======================================

async function loadProfile(user) {
  currentUser = user;

  if (!user) return;

  showProfileMessage("Chargement du profil...");

  try {
    const userRef = doc(db, "users", user.uid);
    const snapshot = await getDoc(userRef);

    let data;

    if (snapshot.exists()) {
      data = snapshot.data();
    } else {
      data = {
        uid: user.uid,
        name: user.displayName || "",
        email: user.email || "",
        phone: "",
        bio: "",
        photoURL: user.photoURL || "",
        createdAt: serverTimestamp(),
        lastSeen: serverTimestamp(),
        online: true
      };

      await setDoc(userRef, data);
    }

    if (profileName) {
      profileName.value = data.name || user.displayName || "";
    }

    if (profilePhone) {
      profilePhone.value = data.phone || "";
    }

    if (profileBio) {
      profileBio.value = data.bio || "";
    }

    updateProfileDisplay(
      profileName?.value || user.displayName || "",
      user.email
    );

    showProfileMessage("");

  } catch (error) {
    console.error("Erreur chargement profil :", error);

    showProfileMessage(
      "Impossible de charger le profil.",
      "#d93025"
    );
  }
}

// ======================================
// ENREGISTRER LE PROFIL
// ======================================

if (saveProfileBtn) {
  saveProfileBtn.addEventListener("click", async () => {
    if (!currentUser) {
      showProfileMessage(
        "Connecte-toi pour modifier ton profil.",
        "#d93025"
      );
      return;
    }

    const name = profileName?.value.trim() || "";
    const phone = profilePhone?.value.trim() || "";
    const bio = profileBio?.value.trim() || "";

    if (!name) {
      showProfileMessage(
        "Entre ton nom avant d'enregistrer.",
        "#d93025"
      );
      return;
    }

    saveProfileBtn.disabled = true;
    saveProfileBtn.textContent = "Enregistrement...";

    try {
      const userRef = doc(db, "users", currentUser.uid);

      await updateDoc(userRef, {
        name,
        phone,
        bio,
        updatedAt: serverTimestamp()
      });

      // Synchroniser également le nom dans Firebase Auth
      await updateProfile(currentUser, {
        displayName: name
      });

      updateProfileDisplay(name, currentUser.email);

      showProfileMessage(
        "Profil enregistré avec succès !",
        "#16803c"
      );

    } catch (error) {
      console.error("Erreur enregistrement profil :", error);

      showProfileMessage(
        "Erreur d'enregistrement : " + error.message,
        "#d93025"
      );

    } finally {
      saveProfileBtn.disabled = false;
      saveProfileBtn.textContent = "Enregistrer mon profil";
    }
  });
}

// ======================================
// UTILISATEUR CONNECTÉ
// ======================================

onAuthStateChanged(auth, user => {
  if (user) {
    loadProfile(user);
  } else {
    currentUser = null;

    if (profileName) profileName.value = "";
    if (profilePhone) profilePhone.value = "";
    if (profileBio) profileBio.value = "";

    updateProfileDisplay("", "");

    showProfileMessage("");
  }
});

console.log("Wera-Chat : profil activé");