import {
  collection,
  addDoc,
  getDocs,
  getCountFromServer,
  doc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  where,
  serverTimestamp,
  writeBatch,
  runTransaction,
  Timestamp,
} from "firebase/firestore";
import { db } from "../firebase";
import { getLoanPolicy, SETTINGS_DOC } from "./settingsService";
import { computeDueDate, computeLoanStatus, fineAtReturn, normalizePolicy } from "../lib/loanPolicy";
import { matchUserByName, normName } from "../lib/members";
import { normPhone, toLatinDigits } from "../lib/digits";
import { getOwnerNames } from "./userService";

const BOOKS_COLLECTION = "books";
const TRANSACTIONS_COLLECTION = "transactions";
const BATCH_LIMIT = 500;

async function withLoanStatus(docs) {
  const policy = await getLoanPolicy();
  return docs.map((d) => {
    const data = { id: d.id, ...d.data() };
    return { ...data, ...computeLoanStatus(data, policy) };
  });
}

// The policy as it is right now. Writes must not use the session cache: the
// rules check the due date and fine against the live settings.
async function readPolicy(t) {
  return normalizePolicy((await t.get(doc(db, SETTINGS_DOC))).data());
}

// Every book is one billed read, so the full list is shared by all pages for a
// few minutes instead of being fetched on each visit.
// shortcut: other members' borrows show up after BOOKS_TTL_MS or a reload; borrowBook
// re-checks availability inside its transaction, so a stale list can't double-lend.
const BOOKS_TTL_MS = 5 * 60 * 1000;
let booksCache = null;

function dropBooksCache() {
  booksCache = null;
}

// Runs a write to books, then drops the cache (after, so a fetch made during
// the write can't keep the old list).
async function writesBooks(promise) {
  try {
    return await promise;
  } finally {
    dropBooksCache();
  }
}

// Add a new book
export async function addBook(bookData) {
  return writesBooks(addDoc(collection(db, BOOKS_COLLECTION), {
    ...bookData,
    createdAt: serverTimestamp(),
  }));
}

// Admin: change a book's details. An open loan keeps the new title too.
export async function updateBook(book, changes) {
  const batch = writeBatch(db);
  batch.update(doc(db, BOOKS_COLLECTION, book.id), changes);
  if (book.currentTransactionId && changes.title && changes.title !== book.title) {
    batch.update(doc(db, TRANSACTIONS_COLLECTION, book.currentTransactionId), { bookTitle: changes.title });
  }
  return writesBooks(batch.commit());
}

// Add many books with batched writes (Excel import). If a batch fails, the
// error says how many were already saved: those stay in the library.
export async function addBooksBulk(books, onProgress) {
  let done = 0;
  for (let i = 0; i < books.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    books.slice(i, i + BATCH_LIMIT).forEach((book) => {
      batch.set(doc(collection(db, BOOKS_COLLECTION)), { ...book, createdAt: serverTimestamp() });
    });
    try {
      await writesBooks(batch.commit());
    } catch (err) {
      throw new Error(`Saved ${done} of ${books.length} books, then failed: ${err.message}`, { cause: err });
    }
    done = Math.min(i + BATCH_LIMIT, books.length);
    onProgress?.(done, books.length);
  }
  return done;
}

// All books, newest first (cached for BOOKS_TTL_MS; don't mutate the result).
export function getBooks() {
  if (!booksCache || Date.now() - booksCache.at > BOOKS_TTL_MS) {
    const q = query(collection(db, BOOKS_COLLECTION), orderBy("createdAt", "desc"));
    const promise = getDocs(q)
      .then((snapshot) => snapshot.docs.map(toBook))
      .catch((err) => {
        if (booksCache?.promise === promise) dropBooksCache();
        throw err;
      });
    booksCache = { at: Date.now(), promise };
  }
  return booksCache.promise;
}

// Book numbers from older imports are in Marathi digits; show and compare them
// in English digits everywhere.
function toBook(d) {
  const data = d.data();
  return { id: d.id, ...data, bookNumber: toLatinDigits(data.bookNumber) };
}

// Number of books: one billed read per 1000 books instead of one per book.
export async function countBooks() {
  return (await getCountFromServer(collection(db, BOOKS_COLLECTION))).data().count;
}

// Books given by this member: linked to their uid, or not linked yet but
// carrying their name or an owner name the admin entered for their phone.
export async function getBooksContributedBy(user) {
  const ownerNames = await getOwnerNames(normPhone(user.phoneNumber));
  // Firestore's "in" takes at most 30 values.
  const names = [...new Set([user.displayName, ...ownerNames].filter(Boolean))].slice(0, 30);
  const books = collection(db, BOOKS_COLLECTION);
  const queries = [getDocs(query(books, where("contributorUid", "==", user.uid)))];
  if (names.length) queries.push(getDocs(query(books, where("contributor", "in", names))));
  const mine = new Set(names.map(normName));
  const byId = new Map();
  for (const snap of await Promise.all(queries)) {
    snap.docs.forEach((d) => byId.set(d.id, toBook(d)));
  }
  return [...byId.values()].filter((b) =>
    b.contributorUid ? b.contributorUid === user.uid : mine.has(normName(b.contributor)));
}

// Delete a book
export async function deleteBook(bookId) {
  return writesBooks(deleteDoc(doc(db, BOOKS_COLLECTION, bookId)));
}

// Bulk delete books (handles arrays > 500 by chunking)
export async function bulkDeleteBooks(bookIds) {
  for (let i = 0; i < bookIds.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    bookIds.slice(i, i + BATCH_LIMIT).forEach((id) => {
      batch.delete(doc(db, BOOKS_COLLECTION, id));
    });
    await writesBooks(batch.commit());
  }
}

// Set contributorUid on books whose owner is a member: by the phone the admin
// entered for that owner name, else by a unique name match. Returns the number
// of books linked. Admin only (rules).
export async function linkContributors(books, users, ownerPhones = new Map()) {
  const byPhone = new Map();
  for (const u of users) {
    const phone = normPhone(u.phoneNumber);
    // Two profiles with one phone: ambiguous, link neither.
    if (phone) byPhone.set(phone, byPhone.has(phone) ? null : u);
  }
  const updates = [];
  for (const book of books) {
    if (book.contributorUid || !book.contributor) continue;
    const phone = ownerPhones.get(book.contributor.trim());
    const user = (phone && byPhone.get(phone)) || matchUserByName(book.contributor, users);
    if (user) updates.push([book.id, user.uid]);
  }
  for (let i = 0; i < updates.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    updates.slice(i, i + BATCH_LIMIT).forEach(([id, uid]) => {
      batch.update(doc(db, BOOKS_COLLECTION, id), { contributorUid: uid });
    });
    await writesBooks(batch.commit());
  }
  return updates.length;
}

// Borrow a book. Runs as a Firestore transaction so two members can't borrow
// the same copy, and the book + transaction docs are written together.
// Admins recording a paper loan may pass dueDate, and userId null with the
// borrower's phone: the loan becomes theirs when they sign up (claimLoans).
export async function borrowBook(bookId, bookTitle, userId, userName, borrowDate = null, { dueDate = null, borrowerPhone = null } = {}) {
  const bDate = borrowDate ? new Date(borrowDate) : new Date();
  const borrowedAtTs = borrowDate ? Timestamp.fromDate(bDate) : serverTimestamp();

  const bookRef = doc(db, BOOKS_COLLECTION, bookId);
  const txnRef = doc(collection(db, TRANSACTIONS_COLLECTION));

  await writesBooks(runTransaction(db, async (t) => {
    const policy = await readPolicy(t);
    const dueDateTs = Timestamp.fromDate(dueDate ? new Date(dueDate) : computeDueDate(bDate, policy));
    const snap = await t.get(bookRef);
    if (!snap.exists()) throw new Error("This book no longer exists.");
    if ((snap.data().status ?? "available") !== "available") {
      throw new Error("Someone just borrowed this book. Refresh to see the latest status.");
    }

    t.update(bookRef, {
      status: "borrowed",
      borrowedBy: userId,
      borrowedByName: userName,
      borrowedAt: borrowedAtTs,
      dueDate: dueDateTs,
      currentTransactionId: txnRef.id,
    });
    t.set(txnRef, {
      bookId,
      bookTitle,
      userId,
      userName,
      borrowedAt: borrowedAtTs,
      dueDate: dueDateTs,
      returnedAt: null,
      isReturned: false,
      ...(borrowerPhone && { borrowerPhone }),
    });
  }));

  return txnRef;
}

// A member takes over the open loans an admin recorded under their phone
// before they signed up. Returns how many were claimed.
export async function claimLoans(uid, userName, phone) {
  const q = query(
    collection(db, TRANSACTIONS_COLLECTION),
    where("borrowerPhone", "==", phone),
    where("userId", "==", null),
    where("isReturned", "==", false)
  );
  const snap = await getDocs(q);
  for (const d of snap.docs) {
    const batch = writeBatch(db);
    batch.update(d.ref, { userId: uid, userName });
    batch.update(doc(db, BOOKS_COLLECTION, d.data().bookId), { borrowedBy: uid, borrowedByName: userName });
    await writesBooks(batch.commit());
  }
  return snap.size;
}

// Return a book. The fine owed at this moment is recorded on the transaction.
// Only an admin may pass markFinePaid (they collected the cash); a member's own
// return leaves any fine outstanding until an admin marks it paid. Resolves to
// the fine recorded.
export async function returnBook(bookId, transactionId, { markFinePaid = false } = {}) {
  const bookRef = doc(db, BOOKS_COLLECTION, bookId);
  const txnRef = doc(db, TRANSACTIONS_COLLECTION, transactionId);

  return writesBooks(runTransaction(db, async (t) => {
    const [policy, txnSnap, bookSnap] = await Promise.all([readPolicy(t), t.get(txnRef), t.get(bookRef)]);
    if (!txnSnap.exists()) throw new Error("Borrow record not found.");
    const txn = txnSnap.data();
    if (txn.isReturned) throw new Error("This book has already been returned.");

    const fineAmount = fineAtReturn(txn, policy);

    // The book may have been deleted while on loan — still close the record.
    if (bookSnap.exists() && bookSnap.data().borrowedBy === txn.userId) {
      t.update(bookRef, {
        status: "available",
        borrowedBy: null,
        borrowedByName: null,
        borrowedAt: null,
        dueDate: null,
        currentTransactionId: null,
      });
    }
    t.update(txnRef, {
      isReturned: true,
      returnedAt: serverTimestamp(),
      fineAmount,
      finePaid: fineAmount === 0 || markFinePaid,
    });
    return fineAmount;
  }));
}

// Admin: record that an outstanding fine on a returned book was collected.
export async function markFinePaid(transactionId) {
  return updateDoc(doc(db, TRANSACTIONS_COLLECTION, transactionId), {
    finePaid: true,
    finePaidAt: serverTimestamp(),
  });
}

// Get active transactions (for a specific user or all if userId is omitted)
export async function getActiveTransactions(userId = null) {
  const filters = [where("isReturned", "==", false)];
  if (userId) filters.unshift(where("userId", "==", userId));
  const q = query(collection(db, TRANSACTIONS_COLLECTION), ...filters, orderBy("borrowedAt", "desc"));
  const snapshot = await getDocs(q);
  return withLoanStatus(snapshot.docs);
}

// Get historic past transactions for a specific user
export async function getPastTransactions(userId) {
  const q = query(
    collection(db, TRANSACTIONS_COLLECTION),
    where("userId", "==", userId),
    where("isReturned", "==", true),
    orderBy("returnedAt", "desc")
  );
  const snapshot = await getDocs(q);
  return withLoanStatus(snapshot.docs);
}

// Get ALL transactions (returned and active) for Admin Export
export async function getAllTransactions() {
  const q = query(collection(db, TRANSACTIONS_COLLECTION), orderBy("borrowedAt", "desc"));
  const snapshot = await getDocs(q);
  return withLoanStatus(snapshot.docs);
}
