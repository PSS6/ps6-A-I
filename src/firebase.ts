
import { initializeApp, getApps } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyCkOsbejpMESHbExLm0uYgb8oxa3wsr4ZI",
  authDomain: "ps6-ai.firebaseapp.com",
  projectId: "ps6-ai",
  storageBucket: "ps6-ai.firebasestorage.app",
  messagingSenderId: "952390035968",
  appId: "1:952390035968:web:e10c8b826ac54be88546e5",
  measurementId: "G-5QT8RTY91Q"
};

const app = getApps().length
  ? getApps()[0]
  : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

googleProvider.setCustomParameters({
  prompt: "select_account"
});

export default app;
