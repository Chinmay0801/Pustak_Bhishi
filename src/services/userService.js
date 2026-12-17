import { collection, doc, updateDoc, setDoc, getDoc, getDocs, deleteDoc, query, where, limit, writeBatch, serverTimestamp, arrayUnion, arrayRemove } from "firebase/firestore";
import { updateProfile } from "firebase/auth";
import { db, auth } from "../firebase";

const USERS_COLLECTION = "users";
const BOOTSTRAP_DOC = "settings/bootstrap";

async function syncAuthDisplayName(uid, displayName) {
  if (displayName && auth.currentUser && auth.currentUser.uid === uid) {
    await updateProfile(auth.currentUser, { displayName });
  }
}

// Get all users (Admin only)
export async function getAllUsers() {
  const q = query(collection(db, USERS_COLLECTION));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() }));
}

// Update User Profile (Firestore + Firebase Auth). Never changes isAdmin —
// roles go through updateUserRole / bootstrapFirstAdmin.
export async function updateUserProfile(uid, data) {
  // eslint-disable-next-line no-unused-vars
  const { isAdmin, ...profile } = data;
  const userRef = doc(db, USERS_COLLECTION, uid);
  await setDoc(userRef, profile, { merge: true });
  await syncAuthDisplayName(uid, profile.displayName);
}

// Update User Role (Admin only)
export async function updateUserRole(uid, isAdmin) {
  const userRef = doc(db, USERS_COLLECTION, uid);
  return updateDoc(userRef, { isAdmin });
}

// Delete User Document (Admin only - note this does not delete the Auth record due to client SDK limits, requires Cloud Functions for full deletion)
export async function deleteUserDoc(uid) {
  const userRef = doc(db, USERS_COLLECTION, uid);
  return deleteDoc(userRef);
}

// --- FIRST-ADMIN BOOTSTRAP ---
// The settings/bootstrap marker records that the library already has an
// admin. Rules only allow a self-grant of isAdmin in the same batch that
// creates this marker, so the bootstrap path works exactly once.

export async function canBootstrapAdmin() {
  const marker = await getDoc(doc(db, BOOTSTRAP_DOC));
  if (marker.exists()) return false;
  const admins = await getDocs(query(collection(db, USERS_COLLECTION), where("isAdmin", "==", true), limit(1)));
  return admins.empty;
}

export async function bootstrapFirstAdmin(uid, profile) {
  const batch = writeBatch(db);
  batch.set(doc(db, USERS_COLLECTION, uid), { ...profile, isAdmin: true }, { merge: true });
  batch.set(doc(db, BOOTSTRAP_DOC), { by: uid, at: serverTimestamp() });
  await batch.commit();
  await syncAuthDisplayName(uid, profile.displayName);
}

// Called when an admin signs in, so libraries that had admins before the
// marker existed get it written and the bootstrap path closes.
export async function ensureBootstrapMarker(uid) {
  const ref = doc(db, BOOTSTRAP_DOC);
  const snap = await getDoc(ref);
  if (!snap.exists()) await setDoc(ref, { by: uid, at: serverTimestamp() });
}

// --- BOOK OWNERS' PHONES ---
// The Excel sheet names book owners but has no phones. Admins enter each
// owner's phone once; ownerPhones/{10-digit phone} = { names: [owner names] }.
// Keyed by phone so a member can read the entry for their own number without
// being able to list everyone's.
const OWNER_PHONES = "ownerPhones";

// Admin: Map of owner name → phone.
export async function getOwnerPhones() {
  const snap = await getDocs(collection(db, OWNER_PHONES));
  const byName = new Map();
  snap.docs.forEach((d) => (d.data().names || []).forEach((name) => byName.set(name, d.id)));
  return byName;
}

// Admin: give an owner name a phone ('' removes it). Phones are normalized.
export async function setOwnerPhone(name, phone, oldPhone) {
  if (phone === oldPhone) return;
  const batch = writeBatch(db);
  if (oldPhone) batch.set(doc(db, OWNER_PHONES, oldPhone), { names: arrayRemove(name) }, { merge: true });
  if (phone) batch.set(doc(db, OWNER_PHONES, phone), { names: arrayUnion(name) }, { merge: true });
  await batch.commit();
}

// Admin: save many owner phones at once (Excel import). `phones` and
// `current` are Maps of owner name → phone; only changes are written.
// Returns how many owners got a new phone.
export async function setOwnerPhones(phones, current) {
  const changed = [...phones].filter(([name, phone]) => current.get(name) !== phone);
  // Each change is at most two writes; stay under the 500-write batch limit.
  for (let i = 0; i < changed.length; i += 200) {
    const batch = writeBatch(db);
    for (const [name, phone] of changed.slice(i, i + 200)) {
      const old = current.get(name);
      if (old) batch.set(doc(db, OWNER_PHONES, old), { names: arrayRemove(name) }, { merge: true });
      batch.set(doc(db, OWNER_PHONES, phone), { names: arrayUnion(name) }, { merge: true });
    }
    await batch.commit();
  }
  return changed.length;
}

// Owner names entered for this (normalized) phone.
export async function getOwnerNames(phone) {
  if (!phone) return [];
  const snap = await getDoc(doc(db, OWNER_PHONES, phone));
  return snap.exists() ? snap.data().names || [] : [];
}
