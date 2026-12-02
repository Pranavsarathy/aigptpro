import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut
} from "firebase/auth";
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
  collection,
  getDocs,
  query,
  orderBy,
  limit
} from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "../firebase";

const USERS_COLLECTION = "users";

const AUTH_ERROR_MESSAGES = {
  "auth/email-already-in-use": "This email address is already registered. Please sign in instead.",
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/weak-password": "Password must be at least 6 characters long.",
  "auth/user-not-found": "No account found with this email address.",
  "auth/wrong-password": "Incorrect password. Please try again.",
  "auth/invalid-credential": "Incorrect email or password. Please check your credentials.",
  "auth/too-many-requests": "Too many attempts. Please wait a few minutes or reset your password.",
  "auth/network-request-failed": "Network error. Please check your internet connection and try again.",
  "auth/popup-closed-by-user": "Sign-in popup was closed before completing authentication.",
  "auth/popup-blocked": "Sign-in popup was blocked by your browser. Please allow popups and try again.",
  "auth/user-disabled": "This account has been suspended. Please contact an administrator.",
  "auth/account-exists-with-different-credential": "An account already exists with this email using another sign-in method.",
  "auth/operation-not-allowed": "This sign-in method is not enabled in Firebase Authentication Console."
};

export function getFriendlyAuthError(err) {
  if (!err) return "Authentication failed. Please try again.";
  if (err.code && AUTH_ERROR_MESSAGES[err.code]) {
    return AUTH_ERROR_MESSAGES[err.code];
  }
  return err.message || "Authentication failed. Please try again.";
}

function ensureConfigured() {
  if (!isFirebaseConfigured || !auth || !db) {
    throw new Error("Firebase is not configured. Check your VITE_FIREBASE_* environment variables.");
  }
}

export async function syncUserProfile(user, { fullName, authProvider, isNewUser = false } = {}) {
  ensureConfigured();
  const userRef = doc(db, USERS_COLLECTION, user.uid);
  const provider = authProvider || user.providerData?.[0]?.providerId || "password";
  const resolvedName = (fullName || user.displayName || user.email?.split("@")[0] || "User").trim().slice(0, 120);
  const resolvedPhoto = user.photoURL || "";

  if (isNewUser) {
    const newProfile = {
      uid: user.uid,
      fullName: resolvedName,
      email: user.email || "",
      photoURL: resolvedPhoto,
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
      authProvider: provider,
      status: user.emailVerified ? "active" : "pending_verification",
      emailVerified: Boolean(user.emailVerified),
      role: "user"
    };
    await setDoc(userRef, newProfile);
    return newProfile;
  }

  const snap = await getDoc(userRef);
  if (!snap.exists()) {
    const fallbackProfile = {
      uid: user.uid,
      fullName: resolvedName,
      email: user.email || "",
      photoURL: resolvedPhoto,
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
      authProvider: provider,
      status: user.emailVerified ? "active" : "pending_verification",
      emailVerified: Boolean(user.emailVerified),
      role: "user"
    };
    await setDoc(userRef, fallbackProfile);
    return fallbackProfile;
  }

  const existing = snap.data();
  if (existing.status === "suspended") {
    await signOut(auth);
    throw new Error("Your account has been suspended. Please contact an administrator.");
  }

  const nextStatus =
    user.emailVerified && existing.status === "pending_verification"
      ? "active"
      : existing.status || (user.emailVerified ? "active" : "pending_verification");

  const updates = {
    lastLoginAt: serverTimestamp(),
    emailVerified: Boolean(user.emailVerified),
    authProvider: provider,
    status: nextStatus
  };

  if (resolvedPhoto && resolvedPhoto !== existing.photoURL) {
    updates.photoURL = resolvedPhoto;
  }
  if (fullName && fullName !== existing.fullName) {
    updates.fullName = resolvedName;
  }

  await updateDoc(userRef, updates);
  return { ...existing, ...updates };
}

export async function registerWithEmail({ fullName, email, password }) {
  ensureConfigured();
  const cleanName = fullName.trim();
  const cleanEmail = email.trim();

  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  const user = cred.user;

  if (cleanName) {
    await updateProfile(user, { displayName: cleanName });
  }

  await sendEmailVerification(user);
  await syncUserProfile(user, {
    fullName: cleanName,
    authProvider: "password",
    isNewUser: true
  });

  // Require email verification before entering protected dashboard
  await signOut(auth);
  return { email: cleanEmail };
}

export async function loginWithEmail({ email, password }) {
  ensureConfigured();
  const cleanEmail = email.trim();
  const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
  const user = cred.user;

  await user.reload();

  if (!user.emailVerified) {
    await signOut(auth);
    const err = new Error("Please verify your email address before signing in. Check your inbox for the verification link.");
    err.code = "app/email-not-verified";
    throw err;
  }

  const profile = await syncUserProfile(user, { authProvider: "password", isNewUser: false });
  return { user, profile };
}

export async function resendVerificationForCredentials({ email, password }) {
  ensureConfigured();
  if (!email || !password) {
    throw new Error("Enter your email and password first so we can resend the verification email.");
  }
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  try {
    await sendEmailVerification(cred.user);
  } finally {
    await signOut(auth);
  }
}

export async function loginWithProvider(provider) {
  ensureConfigured();
  const result = await signInWithPopup(auth, provider);
  const user = result.user;
  const providerId = result.providerId || user.providerData?.[0]?.providerId || "google.com";
  const profile = await syncUserProfile(user, { authProvider: providerId, isNewUser: false });
  return { user, profile };
}

export async function sendPasswordReset(email) {
  ensureConfigured();
  const cleanEmail = email.trim();
  if (!cleanEmail) {
    throw new Error("Please enter your registered email address.");
  }
  await sendPasswordResetEmail(auth, cleanEmail);
}

export async function logoutUser() {
  if (auth) {
    await signOut(auth);
  }
  localStorage.removeItem("token");
  localStorage.removeItem("userId");
}

export async function fetchUserProfile(uid) {
  ensureConfigured();
  const snap = await getDoc(doc(db, USERS_COLLECTION, uid));
  return snap.exists() ? snap.data() : null;
}

// Admin-only Firestore reads & status updates (protected by firestore.rules)
export async function adminListUsers(maxCount = 100) {
  ensureConfigured();
  const q = query(
    collection(db, USERS_COLLECTION),
    orderBy("createdAt", "desc"),
    limit(maxCount)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function adminUpdateUserStatus(uid, status) {
  ensureConfigured();
  await updateDoc(doc(db, USERS_COLLECTION, uid), {
    status
  });
}
