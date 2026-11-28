
import { auth, db } from "./firebase.js";

import {
  collection,
  getDocs,
  addDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";

// ======================================
// ELEMENTS
// ======================================

const $ = id => document.getElementById(id);

const memberSearch = $("groupMemberSearch");
const memberResults = $("groupMemberResults");
const selectedInfo = $("selectedMembersInfo");
const groupMessage = $("groupMessage");
const createButton = $("createGroupBtn");
const groupNameInput = $("groupNameInput");
const groupList = $("groupList");
const groupConversation = $("groupConversation");
const groupMessages = $("groupMessages");
const groupMessageForm = $("groupMessageForm");
const groupBackBtn = $("groupBackBtn");
const groupConversationName = $("groupConversationName");
const groupMessageInput = $("groupMessageInput");
const groupChatNotice = $("groupChatNotice");

let currentUser = null;
let selectedMembers = new Map();
let stopGroups = null;
let stopGroupMessages = null;
let activeGroupId = null;

// ======================================
// VERIFICATION HTML
// ======================================

if (
  !memberSearch ||
  !memberResults ||
  !selectedInfo ||
  !groupMessage ||
  !createButton ||
  !groupNameInput ||
  !groupList ||
  !groupConversation ||
  !groupMessages ||
  !groupMessageForm ||
  !groupBackBtn ||
  !groupConversationName ||
  !groupMessageInput ||
  !groupChatNotice
) {
  console.error("Un élément HTML de la page Groupes est manquant.");
} else {

// ======================================
// MESSAGE
// ======================================

function showError(error) {
  console.error(error);
  groupMessage.textContent = "Erreur : " + error.message;
}

function updateSelectedInfo() {
  selectedInfo.textContent =
    selectedMembers.size + " membre(s) sélectionné(s).";
}

// ======================================
// RECHERCHE DES MEMBRES
// ======================================

memberSearch.addEventListener("input", async () => {
  if (!currentUser) {
    memberResults.textContent = "Connecte-toi pour rechercher.";
    return;
  }

  const term = memberSearch.value.trim().toLowerCase();
  memberResults.replaceChildren();

  if (term.length < 2) {
    memberResults.textContent = "Écris au moins 2 caractères.";
    return;
  }

  memberResults.textContent = "Recherche en cours...";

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

        return name.includes(term) || email.includes(term);
      });

    memberResults.replaceChildren();

    if (users.length === 0) {
      memberResults.textContent = "Aucun membre trouvé.";
      return;
    }

    users.forEach(user => {
      const row = document.createElement("div");
      row.className = "group-member-option";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = selectedMembers.has(user.uid);

      const label = document.createElement("label");
      label.textContent = user.name || user.email || "Membre";

      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          selectedMembers.set(user.uid, {
            uid: user.uid,
            name: user.name || "Membre"
          });
        } else {
          selectedMembers.delete(user.uid);
        }

        updateSelectedInfo();
      });

      row.append(checkbox, label);
      memberResults.appendChild(row);
    });

  } catch (error) {
    console.error(error);
    memberResults.textContent =
      "Erreur de recherche : " + error.message;
  }
});

// ======================================
// CREATION D'UN GROUPE
// ======================================

createButton.addEventListener("click", async () => {
  if (!currentUser) {
    groupMessage.textContent = "Connecte-toi d'abord.";
    return;
  }

  const name = groupNameInput.value.trim();

  if (!name) {
    groupMessage.textContent = "Entre le nom du groupe.";
    return;
  }

  if (selectedMembers.size < 1) {
    groupMessage.textContent = "Sélectionne au moins un membre.";
    return;
  }

  createButton.disabled = true;
  groupMessage.textContent = "Création en cours...";

  try {
    const members = [
      currentUser.uid,
      ...selectedMembers.keys()
    ];

    await addDoc(collection(db, "groups"), {
      name,
      members: [...new Set(members)],
      createdBy: currentUser.uid,
      createdByName: currentUser.displayName || "Membre",
      createdAt: serverTimestamp()
    });

    groupNameInput.value = "";
    memberSearch.value = "";
    memberResults.replaceChildren();
    selectedMembers.clear();
    updateSelectedInfo();

    groupMessage.textContent = "Groupe créé avec succès ! 💚";

  } catch (error) {
    showError(error);
  } finally {
    createButton.disabled = false;
  }
});

// ======================================
// LISTE DES GROUPES
// ======================================

function listenGroups() {
  if (stopGroups) stopGroups();

  const groupsQuery = query(
    collection(db, "groups"),
    where("members", "array-contains", currentUser.uid)
  );

  stopGroups = onSnapshot(groupsQuery, snapshot => {
    groupList.replaceChildren();

    if (snapshot.empty) {
      groupList.textContent = "Aucun groupe pour le moment.";
      return;
    }

    snapshot.forEach(item => {
      const data = item.data();

      const row = document.createElement("div");
      row.className = "group-row";

      const title = document.createElement("strong");
      title.textContent = "👥 " + (data.name || "Groupe");

      const details = document.createElement("p");
      details.textContent =
        (data.members || []).length + " membre(s)";

      const button = document.createElement("button");
      button.className = "main-btn";
      button.textContent = "Ouvrir le groupe";

      button.addEventListener("click", () => {
        openGroup(item.id, data);
      });

      row.append(title, details, button);
      groupList.appendChild(row);
    });
  }, error => {
    console.error(error);
    groupList.textContent =
      "Erreur de chargement : " + error.message;
  });
}

// ======================================
// OUVRIR UN GROUPE
// ======================================

function openGroup(groupId, data) {
  if (stopGroupMessages) {
    stopGroupMessages();
    stopGroupMessages = null;
  }

  activeGroupId = groupId;

  groupList.classList.add("hidden");
  groupConversation.classList.remove("hidden");

  groupConversationName.textContent = data.name || "Groupe";
  groupMessages.replaceChildren();
  groupChatNotice.textContent = "";

  listenGroupMessages();
}

// ======================================
// RECEVOIR LES MESSAGES
// ======================================

function listenGroupMessages() {
  if (stopGroupMessages) stopGroupMessages();

  const messagesRef = collection(
    db,
    "groups",
    activeGroupId,
    "messages"
  );

  const messagesQuery = query(
    messagesRef,
    orderBy("createdAt", "asc")
  );

  stopGroupMessages = onSnapshot(messagesQuery, snapshot => {
    groupMessages.replaceChildren();

    snapshot.forEach(item => {
      const data = item.data();

      const bubble = document.createElement("div");

      bubble.className =
        data.senderId === currentUser.uid
          ? "message-bubble mine"
          : "message-bubble theirs";

      const messageText = document.createElement("p");
      messageText.textContent = data.text || "";

      const sender = document.createElement("small");
      sender.textContent =
        data.senderId === currentUser.uid
          ? "Moi"
          : (data.senderName || "Membre");

      bubble.append(messageText, sender);
      groupMessages.appendChild(bubble);
    });

    groupMessages.scrollTop = groupMessages.scrollHeight;
    groupChatNotice.textContent = "";

  }, error => {
    console.error(error);
    groupChatNotice.textContent =
      "Erreur : " + error.message;
  });
}

// ======================================
// ENVOYER UN MESSAGE
// ======================================

groupMessageForm.addEventListener("submit", async event => {
  event.preventDefault();

  if (!activeGroupId || !currentUser) return;

  const text = groupMessageInput.value.trim();

  if (!text) return;

  const groupIdToSend = activeGroupId;
  const button = event.submitter;

  if (button) button.disabled = true;

  try {
    await addDoc(
      collection(db, "groups", groupIdToSend, "messages"),
      {
        text,
        senderId: currentUser.uid,
        senderName: currentUser.displayName || "Membre",
        createdAt: serverTimestamp()
      }
    );

    groupMessageInput.value = "";

  } catch (error) {
    console.error(error);
    groupChatNotice.textContent =
      "Message non envoyé : " + error.message;
  } finally {
    if (button) button.disabled = false;
  }
});

// ======================================
// RETOUR AUX GROUPES
// ======================================

groupBackBtn.addEventListener("click", () => {
  if (stopGroupMessages) {
    stopGroupMessages();
    stopGroupMessages = null;
  }

  activeGroupId = null;

  groupConversation.classList.add("hidden");
  groupList.classList.remove("hidden");
  groupChatNotice.textContent = "";
});

// ======================================
// CONNEXION
// ======================================

onAuthStateChanged(auth, user => {
  currentUser = user;

  if (user) {
    listenGroups();
  } else {
    if (stopGroups) stopGroups();
    if (stopGroupMessages) stopGroupMessages();

    stopGroups = null;
    stopGroupMessages = null;
    activeGroupId = null;

    groupList.replaceChildren();
    groupMessages.replaceChildren();

    groupConversation.classList.add("hidden");
    groupList.classList.remove("hidden");
  }
});

console.log("Wera-Chat : groupes activés");

}
