
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js";

import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";

import { getFirestore } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

import { getStorage } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-storage.js";

// Configuration officielle de Wera-Chat
const firebaseConfig = {
  apiKey: "AIzaSyClRlQiyJCFAkpDXCLIieFAVI1N1E9YXps",
  authDomain: "wera-chat-d5246.firebaseapp.com",
  projectId: "wera-chat-d5246",
  storageBucket: "wera-chat-d5246.firebasestorage.app",
  messagingSenderId: "798316981499",
  appId: "1:798316981499:web:d543481dd1d26ab6bc945e",
  measurementId: "G-YQHLE14LSZ"
};

// Démarrage de Firebase
const app = initializeApp(firebaseConfig);

// Services de Wera-Chat
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export default app;
