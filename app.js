
import { auth, db } from "./firebase.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

// ======================================
// CONFIGURATION CLOUDINARY
// ======================================

const CLOUD_NAME = "sphtn7f4";
const UPLOAD_PRESET = "wera_chat_photos";
const AUDIO_PRESET = "wera_chat_audio";

// ======================================
// ELEMENTS
// ======================================

const $ = id => document.getElementById(id);

const authScreen = $("authScreen");
const appScreen = $("appScreen");
const authForm = $("authForm");
const nameField = $("nameField");
const nameInput = $("name");
const emailInput = $("email");
const passwordInput = $("password");
const submitBtn = $("submitBtn");
const authMessage = $("authMessage");

let isRegister = false;
let currentUser = null;
let activeChatId = null;
let activeOtherUser = null;
let stopChats = null;
let stopMessages = null;
let presenceTimer = null;

// ======================================
// PRESENCE
// ======================================

async function updatePresence(isOnline) {
  if (!currentUser) return;

  try {
    await setDoc(
      doc(db, "users", currentUser.uid),
      {
        uid: currentUser.uid,
        name: currentUser.displayName || "Utilisateur",
        email: currentUser.email || "",
        online: isOnline,
        lastSeen: serverTimestamp()
      },
      { merge: true }
    );
  } catch (error) {
    console.error("Erreur de présence :", error);
  }
}

function startPresence() {
  if (presenceTimer) clearInterval(presenceTimer);

  updatePresence(true);

  presenceTimer = setInterval(() => {
    if (currentUser && document.visibilityState === "visible") {
      updatePresence(true);
    }
  }, 45000);
}

function stopPresence() {
  if (presenceTimer) {
    clearInterval(presenceTimer);
    presenceTimer = null;
  }
}

function presenceText(user) {
  if (!user) return "Présence inconnue";

  if (user.lastSeen && typeof user.lastSeen.toDate === "function") {
    const date = user.lastSeen.toDate();
    const difference = Date.now() - date.getTime();

    if (user.online === true && difference < 120000) {
      return "🟢 En ligne";
    }

    if (difference < 60000) return "Vu à l'instant";

    if (difference < 3600000) {
      return "Vu il y a " + Math.floor(difference / 60000) + " min";
    }

    return "Vu le " + date.toLocaleString("fr-FR");
  }

  return "Hors ligne";
}

// ======================================
// CONNEXION / INSCRIPTION
// ======================================

function setMode(register) {
  isRegister = register;

  $("loginTab").classList.toggle("active", !register);
  $("registerTab").classList.toggle("active", register);
  nameField.classList.toggle("hidden", !register);
  nameInput.required = register;

  submitBtn.textContent = register
    ? "Créer mon compte"
    : "Se connecter";

  authMessage.textContent = "";
}

$("loginTab").addEventListener("click", () => setMode(false));
$("registerTab").addEventListener("click", () => setMode(true));

authForm.addEventListener("submit", async event => {
  event.preventDefault();

  const email = emailInput.value.trim();
  const password = passwordInput.value;
  const name = nameInput.value.trim();

  if (isRegister && !name) {
    authMessage.textContent = "Entre ton nom.";
    return;
  }

  submitBtn.disabled = true;
  authMessage.textContent = "Chargement...";

  try {
    if (isRegister) {
      const result = await createUserWithEmailAndPassword(
        auth, email, password
      );

      await updateProfile(result.user, {
        displayName: name
      });

      await setDoc(
        doc(db, "users", result.user.uid),
        {
          uid: result.user.uid,
          name,
          email,
          phone: "",
          photoURL: "",
          bio: "Bienvenue sur Wera-Chat !",
          createdAt: serverTimestamp(),
          online: true,
          lastSeen: serverTimestamp()
        },
        { merge: true }
      );

      authMessage.textContent = "Compte créé !";

    } else {
      await signInWithEmailAndPassword(
        auth, email, password
      );

      authMessage.textContent = "Connexion réussie !";
    }

  } catch (error) {
    console.error(error);
    authMessage.textContent = "Erreur : " + error.message;

  } finally {
    submitBtn.disabled = false;
  }
});

// ======================================
// DECONNEXION
// ======================================

$("logoutBtn").addEventListener("click", async () => {
  try {
    stopPresence();
    await updatePresence(false);

    if (stopChats) stopChats();
    if (stopMessages) stopMessages();

    await signOut(auth);

  } catch (error) {
    alert("Erreur : " + error.message);
  }
});

// ======================================
// VISIBILITE
// ======================================

document.addEventListener("visibilitychange", () => {
  if (!currentUser) return;

  if (document.visibilityState === "visible") {
    updatePresence(true);
  }
});

// ======================================
// NAVIGATION
// ======================================

document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(item =>
      item.classList.remove("active")
    );

    document.querySelectorAll(".page").forEach(page =>
      page.classList.remove("active")
    );

    tab.classList.add("active");
    $(tab.dataset.page).classList.add("active");

    if (tab.dataset.page !== "chats") {
      closeConversation();
    }
  });
});

// ======================================
// RECHERCHE UTILISATEURS
// ======================================

function normalizePhone(value) {
  return String(value || "").replace(/\D/g, "");
}

$("searchBtn").addEventListener("click", searchUsers);

$("userSearch").addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    searchUsers();
  }
});

async function searchUsers() {
  if (!currentUser) return;

  const term = $("userSearch").value.trim().toLowerCase();
  const digits = normalizePhone(term);

  const results = $("searchResults");
  const message = $("searchMessage");

  results.replaceChildren();

  if (!term) {
    message.textContent = "Entre un nom, un e-mail ou un numéro.";
    return;
  }

  message.textContent = "Recherche en cours...";

  try {
    const snapshot = await getDocs(collection(db, "users"));

    const users = snapshot.docs
      .map(item => ({
        ...item.data(),
        uid: item.data().uid || item.id
      }))
      .filter(user => user.uid !== currentUser.uid)
      .filter(user => {
        const name = String(user.name || "").toLowerCase();
        const email = String(user.email || "").toLowerCase();
        const phone = normalizePhone(user.phone);

        return name.includes(term)
          || email.includes(term)
          || (digits.length >= 6 && phone.includes(digits));
      });

    message.textContent = users.length
      ? users.length + " membre(s) trouvé(s)."
      : "Aucun membre trouvé.";

    users.forEach(user => {
      const card = document.createElement("div");
      card.className = "user-result";

      const title = document.createElement("strong");
      title.textContent = user.name || "Utilisateur Wera";

      const email = document.createElement("p");
      email.textContent = user.email || "";

      const presence = document.createElement("p");
      presence.textContent = presenceText(user);

      const button = document.createElement("button");
      button.className = "main-btn";
      button.textContent = "Envoyer un message";
      button.addEventListener("click", () => openConversation(user));

      card.append(title, email, presence, button);
      results.appendChild(card);
    });

  } catch (error) {
    console.error(error);
    message.textContent = "Erreur de recherche : " + error.message;
  }
}

// ======================================
// OUVRIR UNE CONVERSATION
// ======================================

async function openConversation(otherUser) {
  if (!currentUser || !otherUser?.uid) return;

  activeOtherUser = otherUser;

  const members = [currentUser.uid, otherUser.uid].sort();
  activeChatId = members.join("__");

  $("chatHome").classList.add("hidden");
  $("conversation").classList.remove("hidden");

  $("conversationName").textContent =
    otherUser.name || "Utilisateur Wera";

  $("messages").replaceChildren();
  $("messageNotice").textContent = "Ouverture de la conversation...";

  try {
    const chatRef = doc(db, "chats", activeChatId);
    const chatSnapshot = await getDoc(chatRef);

    if (!chatSnapshot.exists()) {
      await setDoc(chatRef, {
        members,
        createdAt: serverTimestamp()
      });
    }

    listenMessages();

  } catch (error) {
    console.error(error);

    $("messageNotice").textContent =
      "Impossible d'ouvrir cette conversation : " + error.message;
  }
}

// ======================================
// AFFICHER TEXTES, PHOTOS ET VOCAUX
// ======================================

function listenMessages() {
  if (stopMessages) stopMessages();

  const messagesRef = collection(
    db, "chats", activeChatId, "messages"
  );

  const messagesQuery = query(
    messagesRef,
    orderBy("createdAt", "asc")
  );

  stopMessages = onSnapshot(
    messagesQuery,

    snapshot => {
      const area = $("messages");
      area.replaceChildren();

      snapshot.forEach(item => {
        const data = item.data();

        const bubble = document.createElement("div");

        bubble.className =
          data.senderId === currentUser.uid
            ? "message-bubble mine"
            : "message-bubble theirs";

        // PHOTO
        if (data.type === "image" && data.imageUrl) {
          const picture = document.createElement("img");

          picture.src = data.imageUrl;
          picture.alt = "Photo envoyée dans Wera-Chat";
          picture.loading = "lazy";
          picture.style.maxWidth = "220px";
          picture.style.width = "100%";
          picture.style.borderRadius = "12px";
          picture.style.display = "block";

          bubble.appendChild(picture);

          if (data.text) {
            const caption = document.createElement("p");
            caption.textContent = data.text;
            bubble.appendChild(caption);
          }

        // VOCAL
        } else if (data.type === "audio" && data.audioUrl) {
          const label = document.createElement("p");
          label.textContent = "🎤 Message vocal";

          const audio = document.createElement("audio");

          audio.controls = true;
          audio.preload = "metadata";
          audio.src = data.audioUrl;
          audio.style.width = "100%";

          bubble.append(label, audio);

        // TEXTE
        } else {
          const text = document.createElement("p");
          text.textContent = data.text || "";
          bubble.appendChild(text);
        }

        // EXPEDITEUR
        const sender = document.createElement("small");

        sender.textContent =
          data.senderId === currentUser.uid
            ? "Moi"
            : (activeOtherUser?.name || "Membre");

        bubble.appendChild(sender);
        area.appendChild(bubble);
      });

      area.scrollTop = area.scrollHeight;
      $("messageNotice").textContent = "";
    },

    error => {
      console.error("Erreur de lecture :", error);

      $("messageNotice").textContent =
        "Erreur de lecture : " + error.message;
    }
  );
}

// ======================================
// ENVOYER UN MESSAGE TEXTE
// ======================================

$("messageForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!activeChatId || !currentUser) return;

  const input = $("messageInput");
  const text = input.value.trim();

  if (!text) return;

  const sendButton = event.submitter;
  if (sendButton) sendButton.disabled = true;

  try {
    await addDoc(
      collection(db, "chats", activeChatId, "messages"),
      {
        text,
        type: "text",
        senderId: currentUser.uid,
        createdAt: serverTimestamp()
      }
    );

    input.value = "";

  } catch (error) {
    console.error(error);

    $("messageNotice").textContent =
      "Message non envoyé : " + error.message;

  } finally {
    if (sendButton) sendButton.disabled = false;
  }
});

// ======================================
// ENVOYER UNE PHOTO
// ======================================

const photoInput = $("photoInput");
const photoNotice = $("photoNotice");

photoInput.addEventListener("change", async () => {
  if (!currentUser || !activeChatId) {
    photoNotice.textContent = "Ouvre d'abord une conversation.";
    photoInput.value = "";
    return;
  }

  const file = photoInput.files[0];
  if (!file) return;

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp"
  ];

  if (!allowedTypes.includes(file.type)) {
    photoNotice.textContent =
      "Choisis une image JPG, PNG ou WebP.";
    photoInput.value = "";
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    photoNotice.textContent =
      "La photo doit faire 5 Mo maximum.";
    photoInput.value = "";
    return;
  }

  photoInput.disabled = true;
  photoNotice.textContent = "Envoi de la photo en cours...";

  try {
    const formData = new FormData();

    formData.append("file", file);
    formData.append("upload_preset", UPLOAD_PRESET);
    formData.append("folder", "wera-chat/photos");

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
      {
        method: "POST",
        body: formData
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error?.message || "Cloudinary a refusé la photo."
      );
    }

    await addDoc(
      collection(db, "chats", activeChatId, "messages"),
      {
        type: "image",
        imageUrl: result.secure_url,
        text: "",
        senderId: currentUser.uid,
        createdAt: serverTimestamp()
      }
    );

    photoNotice.textContent = "Photo envoyée avec succès !";

  } catch (error) {
    console.error(error);

    photoNotice.textContent =
      "Échec de l'envoi : " + error.message;

  } finally {
    photoInput.disabled = false;
    photoInput.value = "";
  }
});

// ======================================
// FERMER LA CONVERSATION
// ======================================

function closeConversation() {
  if (stopMessages) {
    stopMessages();
    stopMessages = null;
  }

  activeChatId = null;
  activeOtherUser = null;

  $("conversation").classList.add("hidden");
  $("chatHome").classList.remove("hidden");
}

$("backBtn").addEventListener("click", closeConversation);

// ======================================
// LISTE DES CONVERSATIONS
// ======================================

function listenChats() {
  if (stopChats) stopChats();

  const chatsQuery = query(
    collection(db, "chats"),
    where("members", "array-contains", currentUser.uid)
  );

  stopChats = onSnapshot(
    chatsQuery,

    async snapshot => {
      const list = $("chatList");
      list.replaceChildren();

      if (snapshot.empty) {
        const empty = document.createElement("p");
        empty.className = "empty";
        empty.textContent = "Aucune conversation pour le moment.";
        list.appendChild(empty);
        return;
      }

      for (const item of snapshot.docs) {
        const data = item.data();

        const otherId = (data.members || []).find(
          id => id !== currentUser.uid
        );

        if (!otherId) continue;

        try {
          const userSnapshot = await getDoc(
            doc(db, "users", otherId)
          );

          const other = userSnapshot.exists()
            ? userSnapshot.data()
            : { uid: otherId, name: "Utilisateur" };

          const row = document.createElement("div");
          row.className = "user-result";

          const title = document.createElement("strong");
          title.textContent = other.name || "Utilisateur Wera";

          const presence = document.createElement("p");
          presence.textContent = presenceText(other);

          const button = document.createElement("button");
          button.className = "main-btn";
          button.textContent = "Ouvrir la discussion";

          button.addEventListener("click", () => {
            openConversation({
              ...other,
              uid: other.uid || otherId
            });
          });

          row.append(title, presence, button);
          list.appendChild(row);

        } catch (error) {
          console.error(error);
        }
      }
    },

    error => {
      console.error(error);

      $("chatList").textContent =
        "Erreur de chargement des conversations : " + error.message;
    }
  );
}

// ======================================
// ETAT DU COMPTE
// ======================================

onAuthStateChanged(auth, user => {
  currentUser = user;

  if (user) {
    authScreen.classList.add("hidden");
    appScreen.classList.remove("hidden");

    $("welcomeTitle").textContent =
      "Bonjour " + (user.displayName || "Bienvenue") + " 👋";

    startPresence();
    listenChats();

  } else {
    stopPresence();

    if (stopChats) stopChats();
    if (stopMessages) stopMessages();

    stopChats = null;
    stopMessages = null;

    authScreen.classList.remove("hidden");
    appScreen.classList.add("hidden");

    closeConversation();
  }
});

console.log("Wera-Chat : messagerie, photos et présence activées");

// ======================================
// MESSAGES VOCAUX
// ======================================

const startRecordingBtn = $("startRecordingBtn");
const stopRecordingBtn = $("stopRecordingBtn");
const sendVoiceBtn = $("sendVoiceBtn");
const cancelVoiceBtn = $("cancelVoiceBtn");
const voicePreview = $("voicePreview");
const voiceTimer = $("voiceTimer");
const voiceNotice = $("voiceNotice");

let mediaRecorder = null;
let audioStream = null;
let audioChunks = [];
let recordedAudio = null;
let audioObjectUrl = null;
let recordingInterval = null;
let recordingSeconds = 0;
let cancelRecording = false;

function showVoiceTime() {
  const minutes = String(
    Math.floor(recordingSeconds / 60)
  ).padStart(2, "0");

  const seconds = String(
    recordingSeconds % 60
  ).padStart(2, "0");

  voiceTimer.textContent = "Durée : " + minutes + ":" + seconds;
}

function releaseMicrophone() {
  if (audioStream) {
    audioStream.getTracks().forEach(track => track.stop());
    audioStream = null;
  }
}

function resetVoiceRecording() {
  if (recordingInterval) {
    clearInterval(recordingInterval);
    recordingInterval = null;
  }

  releaseMicrophone();

  if (audioObjectUrl) {
    URL.revokeObjectURL(audioObjectUrl);
    audioObjectUrl = null;
  }

  mediaRecorder = null;
  audioChunks = [];
  recordedAudio = null;
  recordingSeconds = 0;
  cancelRecording = false;

  voicePreview.pause();
  voicePreview.removeAttribute("src");
  voicePreview.classList.add("hidden");

  startRecordingBtn.disabled = false;
  stopRecordingBtn.disabled = true;
  sendVoiceBtn.disabled = true;
  cancelVoiceBtn.disabled = true;

  showVoiceTime();
}

// COMMENCER L'ENREGISTREMENT

startRecordingBtn.addEventListener("click", async () => {
  if (!currentUser || !activeChatId) {
    voiceNotice.textContent = "Ouvre d'abord une conversation.";
    return;
  }

  if (!navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia) {
    voiceNotice.textContent =
      "Le microphone nécessite un navigateur compatible et une connexion HTTPS.";
    return;
  }

  if (!window.MediaRecorder) {
    voiceNotice.textContent =
      "L'enregistrement vocal n'est pas disponible sur ce navigateur.";
    return;
  }

  try {
    voiceNotice.textContent =
      "Demande d'autorisation du microphone...";

    audioStream = await navigator.mediaDevices.getUserMedia({
      audio: true
    });

    audioChunks = [];
    recordedAudio = null;
    recordingSeconds = 0;
    cancelRecording = false;

    let options = {};

    if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
      options.mimeType = "audio/webm;codecs=opus";
    } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
      options.mimeType = "audio/mp4";
    } else if (MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")) {
      options.mimeType = "audio/ogg;codecs=opus";
    }

    mediaRecorder = new MediaRecorder(audioStream, options);

    mediaRecorder.addEventListener("dataavailable", event => {
      if (event.data && event.data.size > 0) {
        audioChunks.push(event.data);
      }
    });

    mediaRecorder.addEventListener("stop", () => {
      if (recordingInterval) {
        clearInterval(recordingInterval);
        recordingInterval = null;
      }

      releaseMicrophone();

      if (cancelRecording) {
        resetVoiceRecording();
        voiceNotice.textContent = "Enregistrement annulé.";
        return;
      }

      const mimeType = mediaRecorder?.mimeType || "audio/webm";

      recordedAudio = new Blob(audioChunks, {
        type: mimeType
      });

      if (!recordedAudio.size) {
        resetVoiceRecording();
        voiceNotice.textContent =
          "Aucun son enregistré. Réessaie.";
        return;
      }

      audioObjectUrl = URL.createObjectURL(recordedAudio);
      voicePreview.src = audioObjectUrl;
      voicePreview.classList.remove("hidden");

      startRecordingBtn.disabled = false;
      stopRecordingBtn.disabled = true;
      sendVoiceBtn.disabled = false;
      cancelVoiceBtn.disabled = false;

      voiceNotice.textContent =
        "Vocal prêt. Tu peux l'écouter ou l'envoyer.";
    });

    mediaRecorder.start();

    startRecordingBtn.disabled = true;
    stopRecordingBtn.disabled = false;
    sendVoiceBtn.disabled = true;
    cancelVoiceBtn.disabled = false;

    voiceNotice.textContent = "🔴 Enregistrement en cours...";

    showVoiceTime();

    recordingInterval = setInterval(() => {
      recordingSeconds++;
      showVoiceTime();

      if (recordingSeconds >= 60 &&
          mediaRecorder?.state === "recording") {
        mediaRecorder.stop();
        voiceNotice.textContent =
          "Durée maximale de 60 secondes atteinte.";
      }
    }, 1000);

  } catch (error) {
    console.error("Erreur microphone :", error);

    releaseMicrophone();

    voiceNotice.textContent =
      "Impossible d'utiliser le microphone : " + error.message;
  }
});

// ARRETER L'ENREGISTREMENT

stopRecordingBtn.addEventListener("click", () => {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
    voiceNotice.textContent = "Préparation du vocal...";
  }
});

// ANNULER LE VOCAL

cancelVoiceBtn.addEventListener("click", () => {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    cancelRecording = true;
    mediaRecorder.stop();
    voiceNotice.textContent = "Annulation...";
    return;
  }

  resetVoiceRecording();
  voiceNotice.textContent = "Vocal supprimé.";
});

// ENVOYER LE VOCAL

sendVoiceBtn.addEventListener("click", async () => {
  if (!recordedAudio || !currentUser || !activeChatId) {
    voiceNotice.textContent =
      "Enregistre d'abord un message vocal.";
    return;
  }

  const chatIdToSend = activeChatId;
  const userIdToSend = currentUser.uid;

  if (recordedAudio.size > 10 * 1024 * 1024) {
    voiceNotice.textContent = "Le vocal dépasse 10 Mo.";
    return;
  }

  sendVoiceBtn.disabled = true;
  cancelVoiceBtn.disabled = true;

  voiceNotice.textContent = "Envoi du message vocal...";

  try {
    let extension = "webm";

    if (recordedAudio.type.includes("mp4")) {
      extension = "m4a";
    } else if (recordedAudio.type.includes("ogg")) {
      extension = "ogg";
    } else if (recordedAudio.type.includes("wav")) {
      extension = "wav";
    }

    const formData = new FormData();

    formData.append(
      "file",
      recordedAudio,
      "wera-vocal." + extension
    );

    formData.append("upload_preset", AUDIO_PRESET);
    formData.append("folder", "wera-chat/audio");

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/video/upload`,
      {
        method: "POST",
        body: formData
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error?.message || "Cloudinary a refusé le vocal."
      );
    }

    await addDoc(
      collection(db, "chats", chatIdToSend, "messages"),
      {
        type: "audio",
        audioUrl: result.secure_url,
        text: "",
        senderId: userIdToSend,
        createdAt: serverTimestamp()
      }
    );

    resetVoiceRecording();

    voiceNotice.textContent = "🎉 Message vocal envoyé !";

  } catch (error) {
    console.error("Erreur envoi vocal :", error);

    voiceNotice.textContent =
      "Échec de l'envoi : " + error.message;

    sendVoiceBtn.disabled = false;
    cancelVoiceBtn.disabled = false;
  }
});

console.log("Wera-Chat : messages vocaux activés");
