// js/firebase.js
// Arranque de Firebase para RDO APAIKA (OS 153667).
// - La configuración NO está escrita aquí: la genera scripts/generar-config.mjs
//   a partir de variables de entorno (Vercel o .env.local) en js/firebase-config.js.
// - Se usa Autenticación Anónima para que las reglas de Firestore exijan
//   request.auth != null (nadie fuera de la app puede leer/escribir la base).

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  addDoc as _addDoc,
  updateDoc as _updateDoc,
  deleteDoc as _deleteDoc,
  getDocs as _getDocs,
  query,
  where,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

// Fallo temprano y explícito si la configuración no llegó.
if (!firebaseConfig || !firebaseConfig.apiKey || !firebaseConfig.projectId) {
  throw new Error("Firebase config no cargada. Revisa las variables de entorno en Vercel (NEXT_PUBLIC_FIREBASE_*) y vuelve a desplegar.");
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
const auth = getAuth(app);

// Promesa que se resuelve cuando hay sesión anónima activa.
export const authLista = new Promise((resolve, reject) => {
  const off = onAuthStateChanged(auth, (user) => {
    if (user) { off(); resolve(user); }
  });
  signInAnonymously(auth).catch((err) => {
    console.error("[RDO] No se pudo iniciar sesión anónima. ¿Está habilitado el proveedor 'Anónimo' en Firebase Authentication?", err);
    reject(err);
  });
});

// Envolturas: toda operación espera a la sesión antes de tocar Firestore.
const conAuth = (fn) => async (...args) => { await authLista; return fn(...args); };
const addDoc = conAuth(_addDoc);
const updateDoc = conAuth(_updateDoc);
const deleteDoc = conAuth(_deleteDoc);
const getDocs = conAuth(_getDocs);

export { collection, doc, addDoc, updateDoc, deleteDoc, getDocs, query, where, orderBy, serverTimestamp };
