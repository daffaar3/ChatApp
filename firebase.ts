import { initializeApp } from "firebase/app";
import {
  getFirestore,
  collection,
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  onSnapshot,
  CollectionReference,
  DocumentData,
} from "firebase/firestore";
import {
  initializeAuth,
  getReactNativePersistence,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  uploadString,
} from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyCwLM4lm2q8oUb2nZ2XMA7Sh-16YjlHgAY",
  authDomain: "chatapp-e67b2.firebaseapp.com",
  projectId: "chatapp-d99fb",
  storageBucket: "chatapp-d99fb.firebasestorage.app",
  messagingSenderId: "501244849672",
  appId: "1:238245739222:android:1d82ec5313d4608e18e777"
};

const app = initializeApp(firebaseConfig);
const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage),
});
const db = getFirestore(app);
const storage = getStorage(app);

export const messagesCollection =
  collection(db, "messages") as CollectionReference<DocumentData>;

export {
  auth,
  db,
  storage,
  collection,
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  onSnapshot,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  ref,
  uploadBytes,
  getDownloadURL,
  uploadString,
};
