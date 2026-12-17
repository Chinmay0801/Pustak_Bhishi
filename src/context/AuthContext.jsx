import { createContext, useContext, useEffect, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  GoogleAuthProvider,
  signInWithPopup,
  sendEmailVerification
} from "firebase/auth";
import { doc, setDoc, getDoc, updateDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { ensureBootstrapMarker } from "../services/userService";
import { claimLoans } from "../services/bookService";
import { normPhone } from "../lib/digits";

// Take over loans an admin recorded under this phone before the member joined.
// Older profiles kept the phone as typed; the rules compare 10 digits.
async function claimRecordedLoans(uid, profile) {
  const phone = normPhone(profile.phoneNumber);
  if (!phone || !profile.displayName) return profile;
  try {
    if (phone !== profile.phoneNumber) {
      await updateDoc(doc(db, "users", uid), { phoneNumber: phone });
      profile = { ...profile, phoneNumber: phone };
    }
    await claimLoans(uid, profile.displayName, phone);
  } catch (err) {
    console.error("Failed to claim recorded loans:", err);
  }
  return profile;
}

const AuthContext = createContext();

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  // A failed read is not "no profile": that would send existing members to setup.
  const [profileError, setProfileError] = useState(null);
  const [loading, setLoading] = useState(true);

  async function signup(email, password) {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    await setDoc(doc(db, "users", userCredential.user.uid), {
      email: userCredential.user.email,
      isAdmin: false,
    });
    // Firebase drops an unverified password when the same email later signs in
    // with Google; a verified one is kept and the two are linked.
    sendEmailVerification(userCredential.user).catch((err) =>
      console.error("Failed to send verification email:", err)
    );
    return userCredential;
  }

  function login(email, password) {
    return signInWithEmailAndPassword(auth, email, password);
  }

  async function loginWithGoogle() {
    const provider = new GoogleAuthProvider();
    // New Google users get their profile in SetupProfile.
    return signInWithPopup(auth, provider);
  }

  function logout() {
    return signOut(auth);
  }

  async function refreshProfile() {
    setProfileError(null);
    if (auth.currentUser) {
      try {
        const docRef = doc(db, "users", auth.currentUser.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const profile = await claimRecordedLoans(auth.currentUser.uid, docSnap.data());
          setUserProfile(profile);
          if (profile.isAdmin) {
            ensureBootstrapMarker(auth.currentUser.uid).catch((err) =>
              console.error("Failed to write bootstrap marker:", err)
            );
          }
        } else {
          setUserProfile(null);
        }
      } catch (error) {
        console.error("Error fetching user profile:", error);
        setProfileError(error);
      }
    } else {
      setUserProfile(null);
    }
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        await refreshProfile();
      } else {
        setUserProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const value = {
    currentUser,
    userProfile,
    profileError,
    login,
    signup,
    loginWithGoogle,
    logout,
    refreshProfile,
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
}
