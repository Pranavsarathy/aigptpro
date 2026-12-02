import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { auth, isFirebaseConfigured } from "../firebase";
import { fetchUserProfile, logoutUser } from "../services/authService";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);

  const loadUserDetails = useCallback(async (user) => {
    try {
      const [tokenResult, profile] = await Promise.all([
        user.getIdTokenResult().catch(() => null),
        fetchUserProfile(user.uid).catch(() => null)
      ]);

      if (profile?.status === "suspended") {
        await signOut(auth);
        setCurrentUser(null);
        setUserProfile(null);
        setIsAdmin(false);
        return;
      }

      setUserProfile(profile);
      const claimAdmin = tokenResult?.claims?.admin === true;
      const roleAdmin = profile?.role === "admin";
      setIsAdmin(Boolean(claimAdmin || roleAdmin));

      localStorage.setItem("userId", user.uid);
    } catch (err) {
      console.error("Failed to restore user profile:", err);
    }
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setCurrentUser(null);
        setUserProfile(null);
        setIsAdmin(false);
        localStorage.removeItem("token");
        localStorage.removeItem("userId");
        setAuthLoading(false);
        return;
      }

      // Enforce email verification for email/password accounts
      const usesPassword = user.providerData?.some((p) => p.providerId === "password");
      if (usesPassword && !user.emailVerified) {
        setCurrentUser(null);
        setUserProfile(null);
        setIsAdmin(false);
        setAuthLoading(false);
        return;
      }

      setCurrentUser(user);
      await loadUserDetails(user);
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, [loadUserDetails]);

  const logout = useCallback(async () => {
    await logoutUser();
    setCurrentUser(null);
    setUserProfile(null);
    setIsAdmin(false);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (auth?.currentUser) {
      await loadUserDetails(auth.currentUser);
    }
  }, [loadUserDetails]);

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        userProfile,
        isAdmin,
        authLoading,
        logout,
        refreshProfile
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
