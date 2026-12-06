import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  linkWithPopup,
  linkWithPhoneNumber,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  getDocs,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { firebaseConfig, isFirebaseConfigured } from "/js/firebase-config.js";

let app = null;
let auth = null;
let db = null;

if (isFirebaseConfigured()) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  auth.useDeviceLanguage();
  db = getFirestore(app);
}

export { auth, db, isFirebaseConfigured, onAuthStateChanged };

export function friendlyAuthError(err) {
  const code = (err && err.code) || "";
  switch (code) {
    case "auth/popup-closed-by-user":
      return "Sign-in popup was closed before completing login.";
    case "auth/popup-blocked":
      return "Popup was blocked by your browser. Please allow popups for this site.";
    case "auth/unauthorized-domain":
      return "This domain is not authorized in Firebase Console (Authentication → Settings → Authorized domains).";
    case "auth/invalid-phone-number":
      return "Please enter a valid 10-digit Indian mobile number.";
    case "auth/invalid-verification-code":
      return "Invalid 6-digit OTP. Please check and try again.";
    case "auth/code-expired":
      return "OTP has expired. Please request a new OTP.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a few minutes before trying again.";
    case "auth/captcha-check-failed":
      return "reCAPTCHA verification failed. Please refresh and try again.";
    case "auth/credential-already-in-use":
      return "This phone number or Google account is already linked to another user.";
    case "auth/provider-already-linked":
      return "This sign-in method is already linked to your account.";
    case "auth/account-exists-with-different-credential":
      return "An account already exists with the same email using another sign-in method.";
    case "auth/requires-recent-login":
      return "For security, please sign out and sign in again before linking accounts.";
    default:
      return (err && err.message) || "Authentication failed. Please try again.";
  }
}

function resolveProvidersList(user, currentData, activeProvider) {
  const set = new Set();
  if (currentData && currentData.authProvider) {
    currentData.authProvider.split(",").map(s => s.trim()).filter(Boolean).forEach(p => set.add(p));
  }
  if (user && Array.isArray(user.providerData)) {
    user.providerData.forEach(pd => {
      if (pd.providerId === "google.com") set.add("google");
      if (pd.providerId === "phone") set.add("phone");
    });
  }
  if (activeProvider) set.add(activeProvider);
  return Array.from(set).join(",") || "unknown";
}

export async function syncUserProfile(user, activeProvider) {
  if (!db || !user) return null;
  const userRef = doc(db, "users", user.uid);
  const snap = await getDoc(userRef);

  if (!snap.exists()) {
    const profile = {
      uid: user.uid,
      fullName: user.displayName || (user.phoneNumber ? `User (${user.phoneNumber})` : "সংবাদ সারাদিন পাঠক"),
      email: user.email || "",
      phoneNumber: user.phoneNumber || "",
      photoURL: user.photoURL || "",
      authProvider: resolveProvidersList(user, null, activeProvider),
      emailVerified: Boolean(user.emailVerified),
      phoneVerified: Boolean(user.phoneNumber),
      role: "user",
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp()
    };
    await setDoc(userRef, profile);
    return profile;
  }

  const existing = snap.data();
  const updates = {
    fullName: user.displayName || existing.fullName || "",
    email: user.email || existing.email || "",
    phoneNumber: user.phoneNumber || existing.phoneNumber || "",
    photoURL: user.photoURL || existing.photoURL || "",
    authProvider: resolveProvidersList(user, existing, activeProvider),
    emailVerified: Boolean(user.emailVerified || existing.emailVerified),
    phoneVerified: Boolean(user.phoneNumber || existing.phoneVerified),
    lastLoginAt: serverTimestamp()
  };
  await updateDoc(userRef, updates);
  return { ...existing, ...updates };
}

export async function signInWithGoogle() {
  if (!auth) throw new Error("Firebase is not configured yet.");
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const result = await signInWithPopup(auth, provider);
  const profile = await syncUserProfile(result.user, "google");
  return { user: result.user, profile };
}

export function createRecaptcha(containerId, size = "invisible") {
  if (!auth) throw new Error("Firebase is not configured yet.");
  return new RecaptchaVerifier(auth, containerId, {
    size,
    callback: () => {},
    "expired-callback": () => {}
  });
}

export function validateIndianPhone(rawDigits) {
  const digits = String(rawDigits || "").replace(/\D/g, "");
  if (!/^[6-9]\d{9}$/.test(digits)) {
    throw new Error("Please enter a valid 10-digit Indian mobile number starting with 6-9.");
  }
  return "+91" + digits;
}

export async function sendPhoneOtp(rawDigits, recaptchaVerifier) {
  if (!auth) throw new Error("Firebase is not configured yet.");
  const fullPhone = validateIndianPhone(rawDigits);
  return await signInWithPhoneNumber(auth, fullPhone, recaptchaVerifier);
}

export async function verifyPhoneOtp(confirmationResult, otp) {
  const cleanOtp = String(otp || "").replace(/\D/g, "");
  if (!/^\d{6}$/.test(cleanOtp)) {
    throw new Error("Please enter a valid 6-digit OTP.");
  }
  const result = await confirmationResult.confirm(cleanOtp);
  const profile = await syncUserProfile(result.user, "phone");
  return { user: result.user, profile };
}

export async function linkGoogleToCurrentUser() {
  if (!auth || !auth.currentUser) throw new Error("Please sign in first.");
  const provider = new GoogleAuthProvider();
  const result = await linkWithPopup(auth.currentUser, provider);
  return await syncUserProfile(result.user, "google");
}

export async function sendLinkPhoneOtp(rawDigits, recaptchaVerifier) {
  if (!auth || !auth.currentUser) throw new Error("Please sign in first.");
  const fullPhone = validateIndianPhone(rawDigits);
  return await linkWithPhoneNumber(auth.currentUser, fullPhone, recaptchaVerifier);
}

export async function getUserProfile(uid) {
  if (!db || !uid) return null;
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}

export async function listRegisteredUsers() {
  if (!db) return [];
  const q = query(collection(db, "users"), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map(d => d.data());
}

export async function logoutFirebase() {
  if (!auth) return;
  await signOut(auth);
}
