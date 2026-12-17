# 📚 Pustak Bhishi — Comprehensive Study Guide & Interview Prep

> **Purpose**: This document gives you total mastery of every architectural decision, every code pattern, and every feature in your Pustak Bhishi project — plus 110 interview questions with model answers so you can defend every line on your resume.

---

## Table of Contents

1. [Project Overview — The 30-Second Pitch](#1-project-overview)
2. [Tech Stack Deep-Dive](#2-tech-stack-deep-dive)
3. [Architecture & File Structure](#3-architecture--file-structure)
4. [Firebase Integration (Auth + Firestore)](#4-firebase-integration)
5. [Authentication & RBAC System](#5-authentication--rbac)
6. [Firestore Data Model & Collections](#6-firestore-data-model)
7. [Service Layer Pattern](#7-service-layer)
8. [Page-by-Page Breakdown](#8-page-by-page-breakdown)
9. [Key Algorithms & Logic](#9-key-algorithms--logic)
10. [Deployment & DevOps (Vercel + Firebase CLI)](#10-deployment--devops)
11. [CSS Architecture & Theming](#11-css-architecture--theming)
12. [Testing](#12-testing)
13. [Interview Questions — Technical Deep Dives (110)](#13-interview-questions)
14. [Weaknesses & How To Defend Them](#14-weaknesses--defenses)
15. [Quick Revision Cheat Sheet](#15-cheat-sheet)

---

## 1. Project Overview

### The 30-Second Pitch

> "Pustak Bhishi is a full-stack Library Management Application I built for a real Marathi book-sharing community of 19+ members managing 800+ books. It uses **React 19** with **Vite**, **Tailwind CSS v4**, and **Firebase** (Auth + Firestore). There is no custom server: the browser talks to Firestore directly, and **Firestore Security Rules** are the real access control. Borrowing and returning run as **Firestore transactions**, so two members can never take the same book. I deployed it on **Vercel** and it's live in production. Admins can bulk-import books from Excel, manage members, and track overdue fines, while members can browse the catalog, borrow/return books, and view their history."

### What Makes This Project Stand Out (for resume)

| Talking Point | Why It Impresses |
|---|---|
| **Real users** (19+ members, 800+ books) | Not a toy project — production data |
| **Marathi metadata** from Excel | Handling Unicode/i18n in real-world data |
| **Security Rules as the real RBAC** | Admin checks, loan rules and fines are enforced on the server, not just hidden in the UI |
| **Atomic borrow/return (`runTransaction`)** | No double-lending under concurrency — tested with two simultaneous borrows |
| **Bulk Excel import with progress bar** | Client-side file parsing (SheetJS), batched writes |
| **Firestore batched writes (500-doc chunking)** | Shows awareness of Firestore write limits |
| **Fine calculation at read-time, verified at write-time** | Computed on fetch; the rules recompute the fine on return so a client can't dodge it |
| **Read-cost awareness** | Session cache + count queries keep 800-book reads under the free quota |
| **Tests** | Vitest unit tests for pure logic + emulator tests that run the real services against the real rules |
| **Dark/Light theming via CSS custom properties** | System-preference detection + `localStorage` persistence |
| **Mobile-first responsive** | Bottom tab bar on phones, top nav on desktop |
| **Deployed on Vercel** | CI/CD, SPA routing config (`vercel.json`) |
| **Admin bootstrap flow** | First user becomes admin automatically — enforced once by the rules |

---

## 2. Tech Stack Deep-Dive

### Frontend

| Technology | Version | Role |
|---|---|---|
| **React** | 19.2.4 | UI library (functional components + hooks) |
| **Vite** | 8.0.1 | Build tool & dev server (HMR, ESM-native) |
| **React Router** | 7.13.2 (v7) | Client-side routing with `<Routes>`, `<Route>`, `useNavigate`, `useLocation` |
| **Tailwind CSS** | 4.2.2 (v4) | Utility-first CSS via PostCSS plugin |
| **lucide-react** | 1.x | Line icons |
| **@fontsource** | — | Self-hosted Mukta (UI) and Tiro Devanagari Marathi (book titles) |

### Backend / BaaS

| Technology | Role |
|---|---|
| **Firebase Auth** | Email/password + Google OAuth sign-in |
| **Cloud Firestore** | NoSQL document database |
| **Firestore Security Rules** (`firestore.rules`) | Server-side access control and data validation |

### Tooling

| Technology | Role |
|---|---|
| **SheetJS (xlsx) 0.20.3** | Client-side Excel parsing + XLSX export. Installed from SheetJS's own CDN: the npm copy stopped at 0.18.5, which has known security bugs |
| **Vitest** | Unit tests + rules tests |
| **Firebase CLI + Emulator** | Deploy rules/indexes, run the Firestore emulator for tests |
| **PostCSS** | Tailwind's CSS processing pipeline |
| **ESLint** | Linting (react-hooks + react-refresh plugins) |
| **Vercel** | Static hosting with SPA fallback routing |

### Why These Choices? (Interview Ready)

- **Vite over CRA**: CRA is deprecated. Vite gives instant HMR, native ESM support, and smaller bundles.
- **Tailwind v4 over v3**: Uses the new PostCSS plugin approach (`@tailwindcss/postcss`), `@import "tailwindcss"` syntax — no more `@tailwind base/components/utilities`, and no `tailwind.config.js` (theme lives in CSS via `@theme`).
- **Firestore over SQL**: Schema-flexible NoSQL fits a book catalog where fields can be Marathi/English and vary per record. No migration headaches.
- **Firebase Auth over custom JWT**: Saves building login/signup/OAuth infrastructure from scratch. Battle-tested security.
- **SheetJS client-side over server-side**: No backend server needed — everything runs in the browser. The admin uploads Excel directly.
- **Vercel over Netlify/Firebase Hosting**: Vercel has zero-config Vite support + instant rollbacks + excellent DX.

---

## 3. Architecture & File Structure

```
Pustak_Bhishi/
├── src/
│   ├── main.jsx              ← React entry point (providers wrapped, fonts imported)
│   ├── App.jsx               ← Router + PrivateRoute + lazy-loaded pages
│   ├── firebase.js           ← Firebase init (auth + db exports)
│   ├── index.css             ← CSS variables (light/dark) + Tailwind @theme mapping
│   ├── context/
│   │   ├── AuthContext.jsx   ← Auth state, login/signup/logout, userProfile, profileError
│   │   ├── ThemeContext.jsx  ← Dark/light mode + localStorage
│   │   └── ToastContext.jsx  ← App-wide toast messages (useToast)
│   ├── hooks/
│   │   └── useLoanPolicy.js  ← Loan days + fine amount for the UI
│   ├── lib/                  ← Pure logic, no Firebase — unit-tested
│   │   ├── loanPolicy.js     ← Due dates (India time), overdue, fines
│   │   ├── excelImport.js    ← Marathi/English header detection + row parsing
│   │   └── members.js        ← Name normalising, book ↔ member matching
│   ├── services/             ← The only code that talks to Firestore
│   │   ├── bookService.js    ← Books + transactions: borrow/return transactions, cache
│   │   ├── userService.js    ← Profiles, roles, first-admin bootstrap
│   │   ├── settingsService.js← Library config + cached loan policy
│   │   └── firestoreRules.test.js ← Services vs real rules in the emulator
│   ├── components/
│   │   ├── Navbar.jsx        ← Desktop top nav + mobile bottom tab bar
│   │   ├── ui.jsx            ← Shared pieces: Cover, DueStamp, Stats, Tabs, LoanCard…
│   │   └── styles.js         ← Shared class strings + date/loan text helpers
│   └── pages/
│       ├── Login.jsx         ← Email/password + Google OAuth
│       ├── SetupProfile.jsx  ← Name + phone on first sign-in; first user → admin
│       ├── Dashboard.jsx     ← Member view (my loans) / Admin view (stats)
│       ├── Catalog.jsx       ← Book grid with live search/filter + borrow dialog
│       ├── MyBooks.jsx       ← On loan / History / Contributed tabs
│       ├── Transactions.jsx  ← Admin-only: all loans, fines, CSV export
│       ├── Settings.jsx      ← Shell: loads admin data, renders the tabs below
│       └── settings/
│           ├── ProfileTab.jsx  ← Profile, password, history, delete account
│           ├── BooksTab.jsx    ← Add book, Excel import, returns, bulk delete
│           ├── MembersTab.jsx  ← Member cards, roles, password reset
│           └── ConfigTab.jsx   ← Loan days, fine, contact, Excel export
├── Data/                     ← Local only (gitignored): legacy Excel with member names
├── firestore.rules           ← Security rules (the real access control)
├── firestore.indexes.json    ← Composite indexes, deployed with the Firebase CLI
├── firebase.json / .firebaserc ← Firebase CLI config + project id
├── vercel.json               ← SPA fallback routing for Vercel
├── postcss.config.js         ← PostCSS with @tailwindcss/postcss
├── vite.config.js            ← Vite + React plugin
└── .env                      ← Firebase credentials (VITE_-prefixed, gitignored)
```

### Architectural Pattern

```mermaid
graph TD
    A["React Pages"] --> B["Service Layer<br/>(bookService, userService, settingsService)"]
    A --> L["Pure logic (src/lib)<br/>loanPolicy, excelImport, members"]
    B --> L
    B --> C["Firebase SDK<br/>(Firestore + Auth)"]
    C --> R["Firestore Security Rules<br/>(server-side checks)"]
    A --> D["React Context<br/>(Auth, Theme, Toast)"]
    D --> C
    A --> E["Components<br/>(Navbar, ui.jsx)"]
    E --> D
```

> **Key pattern**: Pages never call Firestore directly — they go through the **service layer** (`services/*.js`). Rules that don't need Firebase (dates, fines, Excel parsing) live in `src/lib` as pure functions, so they're easy to unit-test. Client-side `isAdmin` checks only decide what the UI shows; **`firestore.rules` decides what is allowed**.

---

## 4. Firebase Integration

### Initialization — [firebase.js](src/firebase.js)

```javascript
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  // ... all from .env
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
```

> [!IMPORTANT]
> **Interview point**: `import.meta.env.VITE_*` is Vite's way of exposing environment variables (only `VITE_`-prefixed vars are exposed to client code). This is different from CRA's `REACT_APP_*` prefix.

### Security Consideration

Firebase API keys are **not secret** — they identify the project but don't grant access. Security comes from **Firestore Security Rules** (server-side). The API key is safe to ship in the client bundle. Because there is no backend server, **every rule that matters must be in `firestore.rules`** — anyone can open the browser console and call the Firestore SDK with their own token.

### What the rules enforce — [firestore.rules](firestore.rules)

| Collection | Rule (summary) |
|---|---|
| `users/{uid}` | Read: own profile or admin. Create/update own profile, but **never set `isAdmin`** (except the one-time bootstrap). Admins can change anyone. |
| `settings/global` | Any signed-in user reads; only admins write. |
| `settings/bootstrap` | Created once, never updated or deleted. Marks "this library has an admin". |
| `books/{id}` | Any signed-in user reads. Admins create/delete/update. A member may only **borrow** (book was available, the same write creates the matching open loan, due date within the policy) or **return their own** book (the same write closes the loan). |
| `transactions/{id}` | Read: own or admin. A member's return must record **exactly the fine the server computes** (flat fine if `request.time` is past the due day, else 0), `returnedAt == request.time`, and release the book in the same write. |

The rules use `getAfter()` / `existsAfter()` to look at the state **after** the whole batch or transaction, which is how "the book and its loan must change together" is enforced.

---

## 5. Authentication & RBAC

### Auth Flow — [AuthContext.jsx](src/context/AuthContext.jsx)

```mermaid
sequenceDiagram
    participant User
    participant Login Page
    participant Firebase Auth
    participant Firestore
    participant AuthContext

    User->>Login Page: Enter email/password OR click Google
    Login Page->>Firebase Auth: signInWithEmailAndPassword() OR signInWithPopup()
    Firebase Auth-->>AuthContext: onAuthStateChanged(user)
    AuthContext->>Firestore: getDoc("users/{uid}")
    Firestore-->>AuthContext: userProfile { isAdmin, displayName, phone... } or an error
    AuthContext-->>App: { currentUser, userProfile, profileError }
```

### Key Implementation Details

1. **`onAuthStateChanged` listener** in `useEffect` subscribes to auth state changes. Returns an unsubscribe function for cleanup.

2. **userProfile** is fetched from Firestore (`users` collection) after auth, giving us custom fields like `isAdmin`, `displayName`, `phoneNumber`, `language`.

3. **`profileError`** is separate from "no profile". If the read fails (network, quota), the app shows a "Could not load your profile — Try again" screen. It must not set the profile to `null`, because `null` means "new user" and would send an existing member to the setup page.

4. **`loading` state** prevents flash of unauthenticated content — children render only when `!loading`.

5. **`refreshProfile()`** can be called after profile updates to sync the context without a full page reload.

6. **Signup sends a verification email** (`sendEmailVerification`). Firebase removes an **unverified** password when the same email later signs in with Google; a verified one is kept and the two sign-in methods are linked.

### Login Methods — [Login.jsx](src/pages/Login.jsx)

| Method | Implementation |
|---|---|
| **Email/Password** | `signInWithEmailAndPassword(auth, email, password)` / `createUserWithEmailAndPassword` + `sendEmailVerification` |
| **Google OAuth** | `signInWithPopup(auth, new GoogleAuthProvider())` |

> [!TIP]
> **Error messages per error code**: `auth/invalid-credential` tells the user to try "Continue with Google" if they registered that way. (Firebase's email enumeration protection, on by default for new projects, makes `fetchSignInMethodsForEmail` return nothing, so the app can't look up which method an email uses.)

### Route Protection — [App.jsx](src/App.jsx)

```jsx
function PrivateRoute({ children, requireAdmin }) {
  const { currentUser, userProfile, profileError, refreshProfile } = useAuth();

  if (!currentUser) return <Navigate to="/login" />;

  // A failed read is not "new user": show a retry screen
  if (profileError) return <RetryScreen onRetry={refreshProfile} />;

  // Force profile completion before anything else
  if (!isProfileComplete && location.pathname !== '/setup-profile')
    return <Navigate to="/setup-profile" />;

  // Admin-only gates (UI only — the rules are the real check)
  if (requireAdmin && !userProfile?.isAdmin) return <Navigate to="/" />;

  return children;
}
```

### RBAC Summary

| Feature | Admin | Member |
|---|---|---|
| Dashboard view | Stats + overdue list + quick links | My books on loan + fine alert |
| Browse catalog | ✅ + delete buttons | ✅ + borrow buttons |
| Borrow books | ✅ | ✅ (rules: only an available book, due within the policy) |
| Return books | Any loan, can mark fine paid | Only own loans; fine recorded, stays unpaid until an admin collects it |
| View transactions | All users' transactions | Only own |
| Add books | ✅ any owner | ✅ own books only (rules: available, owned by them) |
| Bulk import from Excel | ✅ | ❌ |
| Manage members | ✅ | ❌ |
| Bulk delete books | ✅ | ❌ |
| Global settings (loan days, fine) | ✅ | ❌ (read only) |
| Settings page tabs | Profile + Books + Members + Library | Profile only |
| Navbar | Shows "Transactions" + "Settings" | Shows "My books" + "My profile" |

---

## 6. Firestore Data Model

### Collections

```mermaid
erDiagram
    BOOKS {
        string bookNumber
        string title
        string author
        string contributor "owner name (from Excel)"
        string contributorUid "linked member, once known"
        string price
        string status "available | borrowed"
        string borrowedBy "userId"
        string borrowedByName
        timestamp borrowedAt
        timestamp dueDate
        string currentTransactionId
        timestamp createdAt
    }

    TRANSACTIONS {
        string bookId
        string bookTitle
        string userId
        string userName
        timestamp borrowedAt
        timestamp dueDate
        timestamp returnedAt
        boolean isReturned
        number fineAmount "recorded at return"
        boolean finePaid
        timestamp finePaidAt
    }

    USERS {
        string email
        string displayName
        string phoneNumber
        string language "english | marathi"
        boolean isAdmin
    }

    SETTINGS_GLOBAL {
        string libraryName
        string contactNumber
        number loanDays "default 90"
        number fineAmount "default 20"
    }

    OWNER_PHONES {
        string id "10-digit phone"
        array names "owner names from the books"
    }

    SETTINGS_BOOTSTRAP {
        string by
        timestamp at
    }

    BOOKS ||--o{ TRANSACTIONS : "bookId"
    USERS ||--o{ TRANSACTIONS : "userId"
    BOOKS ||--o| TRANSACTIONS : "currentTransactionId"
```

### Key Design Decisions

1. **Denormalization**: The transaction stores `bookTitle` and `userName`, and the book stores `borrowedByName`. This is intentional NoSQL denormalization — listing transactions or the catalog needs no extra reads to show names.

2. **Status on book document**: Instead of computing "is this borrowed?" by querying transactions, the `status` field on the book itself is updated. This makes catalog queries fast. `currentTransactionId` links the book to its open loan so the rules can check both change together.

3. **Fine calculation at read-time, recorded at return**: `computeLoanStatus()` in [loanPolicy.js](src/lib/loanPolicy.js) computes `daysLeft`, `isOverdue`, and `fineDue` every time transactions are fetched, so active loans never hold a stale fine. On return, the fine at that moment is **recorded** as `fineAmount`, and `finePaid` tracks whether an admin collected it.

4. **Settings as a single document**: `settings/global` is one document, not a collection. This is the Firestore pattern for "global config" — cheap to read, easy to update with `setDoc(..., { merge: true })`.

5. **Bootstrap marker**: `settings/bootstrap` exists once the library has an admin. The rules allow a user to make themselves admin **only in the same batch that creates this marker**, and the marker can never be deleted — so the "first user becomes admin" path works exactly once.

6. **`contributorUid` over name matching**: Excel only has owner names. When an owner joins, the admin console backfills `contributorUid` on their books (`linkContributors`), and from then on the uid is authoritative; the name is only a fallback.

---

## 7. Service Layer

### [bookService.js](src/services/bookService.js) — The Heart of the App

| Function | Purpose | Key Firestore Operations |
|---|---|---|
| `addBook(data)` | Add a book | `addDoc` + `serverTimestamp()` |
| `addBooksBulk(books, onProgress)` | Excel import | `writeBatch` per 500 books; on failure says how many were saved |
| `getBooks()` | All books, newest first, **cached 5 min per tab** | `getDocs` + `orderBy("createdAt", "desc")` |
| `countBooks()` | Number of books for the admin overview | `getCountFromServer` (1 read per 1000 docs) |
| `getBooksContributedBy(user)` | A member's donated books | `where("contributorUid", "==", uid)` + `where("contributor", "==", name)` |
| `deleteBook(id)` | Delete one book | `deleteDoc` |
| `bulkDeleteBooks(ids)` | Batch delete (500-chunked) | `writeBatch` → `batch.delete()` → `batch.commit()` |
| `linkContributors(books, users)` | Backfill `contributorUid` from names | `writeBatch` updates |
| `borrowBook(bookId, ..., borrowDate)` | Borrow flow | **`runTransaction`**: read book, check available, update book + create loan |
| `returnBook(bookId, txnId, { markFinePaid })` | Return flow | **`runTransaction`**: read loan + book + policy, record fine, release book |
| `markFinePaid(txnId)` | Admin collected a fine | `updateDoc` |
| `getActiveTransactions(userId?)` | Unreturned loans | `where("isReturned","==",false)` (+ `userId`) + loan status |
| `getPastTransactions(userId)` | Returned loans for a user | `where("isReturned","==",true)` + `orderBy("returnedAt")` |
| `getAllTransactions()` | Admin: everything | `orderBy("borrowedAt")` + loan status |

#### Batched Writes — 500-Document Chunking

```javascript
export async function bulkDeleteBooks(bookIds) {
  for (let i = 0; i < bookIds.length; i += BATCH_LIMIT) {   // BATCH_LIMIT = 500
    const batch = writeBatch(db);
    bookIds.slice(i, i + BATCH_LIMIT).forEach((id) => batch.delete(doc(db, "books", id)));
    await writesBooks(batch.commit());   // drops the books cache after the write
  }
}
```

> [!IMPORTANT]
> **Interview point**: Firestore limits batched writes to **500 operations per batch**. This code chunks the array to respect that limit. Always mention you know about this constraint.

#### Borrow Flow — Atomic Transaction

```javascript
export async function borrowBook(bookId, bookTitle, userId, userName, borrowDate = null) {
  const bookRef = doc(db, "books", bookId);
  const txnRef = doc(collection(db, "transactions"));   // id chosen up front

  await writesBooks(runTransaction(db, async (t) => {
    const policy = await readPolicy(t);                  // live loan days, not the cache
    const dueDateTs = Timestamp.fromDate(computeDueDate(bDate, policy));
    const snap = await t.get(bookRef);
    if (!snap.exists()) throw new Error("This book no longer exists.");
    if ((snap.data().status ?? "available") !== "available")
      throw new Error("Someone just borrowed this book. Refresh to see the latest status.");

    t.update(bookRef, { status: "borrowed", borrowedBy: userId, dueDate: dueDateTs,
                        currentTransactionId: txnRef.id, ... });
    t.set(txnRef, { bookId, userId, dueDate: dueDateTs, isReturned: false, ... });
  }));
  return txnRef;
}
```

> **Why a transaction?** It reads the book and writes both documents as one unit. If two members borrow at the same moment, Firestore makes one of them retry; on the retry it sees `borrowed` and throws. Both writes succeed or neither does, so a book can never be "borrowed" with no loan record.

#### The Books Cache

```javascript
// shortcut: other members' borrows show up after BOOKS_TTL_MS or a reload; borrowBook
// re-checks availability inside its transaction, so a stale list can't double-lend.
const BOOKS_TTL_MS = 5 * 60 * 1000;
```

Every book is one billed Firestore read. Without the cache, one member opening Catalog then My Books cost ~1,600 reads; the free Spark plan allows 50,000 a day. Each write goes through `writesBooks()`, which drops the cache **after** the write finishes (so a fetch made during the write can't keep the old list).

### [userService.js](src/services/userService.js)

| Function | Purpose |
|---|---|
| `getAllUsers()` | Admin: list all registered users |
| `updateUserProfile(uid, data)` | `setDoc` merge + sync Firebase Auth `displayName`. Strips `isAdmin` so it can never change a role |
| `updateUserRole(uid, isAdmin)` | Toggle admin flag (admin only, by rules) |
| `deleteUserDoc(uid)` | Delete Firestore profile (the client SDK can't delete *another* user's login) |
| `canBootstrapAdmin()` | True only if no `settings/bootstrap` marker and no admin exists |
| `bootstrapFirstAdmin(uid, profile)` | One batch: profile with `isAdmin: true` + create the marker |
| `ensureBootstrapMarker(uid)` | Any admin sign-in writes the marker if missing |

### [settingsService.js](src/services/settingsService.js)

Simple CRUD for a single document (`settings/global`):
- `initializeGlobalSettings()` — creates defaults if document doesn't exist
- `getGlobalSettings()` — read
- `updateGlobalSettings(data)` — `setDoc` with `{ merge: true }`, then clears the policy cache
- `getLoanPolicy()` — loan days + fine, **cached for the session** for display. Borrow/return don't use the cache: they read the live policy inside their transaction, because the rules check against the live value.

---

## 8. Page-by-Page Breakdown

### 8.1 Login — [Login.jsx](src/pages/Login.jsx)

**Features**:
- Toggle between Sign in / Register modes
- Google OAuth button
- Per-error-code messages
- Verification email + toast on signup
- Split layout on desktop: a drawn bookshelf of Marathi titles (`<Shelf />`) beside the form
- Loading states on buttons

**React Concepts Used**: `useState` for form state, `useNavigate` for redirect, `useAuth()` and `useToast()` custom hooks.

---

### 8.2 SetupProfile — [SetupProfile.jsx](src/pages/SetupProfile.jsx)

**Purpose**: Forces first-time users to enter their name and phone before using the app. **Anyone can sign up** — there is no pre-approved member list.

```mermaid
flowchart TD
    A["User signs in<br/>(no complete profile)"] --> B{"canBootstrapAdmin()<br/>check succeeded?"}
    B -->|"Check failed"| C["Show error + retry<br/>(never offer admin)"]
    B -->|"No admin yet"| D["Set up the library<br/>name + phone → bootstrapFirstAdmin"]
    B -->|"Library has an admin"| E["Finish your profile<br/>name + phone → updateUserProfile"]
```

> [!IMPORTANT]
> **Interview point**: The first user on a fresh database becomes admin. If the check *fails* (network error), the page shows an error and a retry button — it never treats a failure as "no admin yet", which would offer admin to anyone hitting an error. The rules also enforce it: a self-grant of `isAdmin` is only accepted in the batch that creates the one-time `settings/bootstrap` marker.

---

### 8.3 Dashboard — [Dashboard.jsx](src/pages/Dashboard.jsx)

**Two completely different views** based on `userProfile.isAdmin`:

#### Member Dashboard
- Header: "You have N books", with the loan period and fine from the live policy
- Fine alert box (red) if any book is overdue
- Grid of `LoanCard`s: cloth cover, borrowed date, due-date stamp, days left / overdue
- Button: "Browse the catalog"

#### Admin Dashboard
- 4 stats: Total books (`countBooks()` — one count query, not 800 reads), On loan, Overdue (red), Fines pending (red)
- "Overdue books" list with one-click "Return and clear fine"
- "Go to" links: Catalog, All members, Settings, Export

**React Pattern**: Conditional rendering via `{userProfile?.isAdmin ? <AdminDashboard /> : <MemberDashboard />}`

---

### 8.4 Catalog — [Catalog.jsx](src/pages/Catalog.jsx)

**The main member page. Features**:

1. **Search & Filter Bar**: Text search + status filter + owner filter, applied **live** as you type
2. **Header**: "X books, Y available, Z on loan"
3. **Responsive Grid**: 2-col mobile → 3-col tablet → 4/5-col desktop
4. **BookCard component**:
   - Cloth-bound `Cover` with title and author (colour from a title hash)
   - Book number + owner
   - Availability dot (filled = on the shelf, ring = on loan)
   - On loan: "With you" / "With [name]", due-date stamp, days-left warning when ≤ 10 days or overdue
   - Admin: delete button overlay
5. **BorrowModal**: native `<dialog>` with a date picker (max = today in India), the computed return date, and the fine warning
6. **Toast notifications** for success/error feedback

#### Filtering — derived, not stored

```javascript
const filteredBooks = useMemo(() => {
  const q = searchQuery.trim().toLowerCase();
  return books.filter(book => {
    const matchSearch = !q || [book.title, book.author, book.contributor, book.bookNumber]
      .filter(Boolean).some(f => String(f).toLowerCase().includes(q));
    const matchStatus = statusFilter === 'all' || book.status === statusFilter;
    const matchDonor = donorFilter === 'all' || book.contributor?.trim().toLowerCase() === donorFilter.toLowerCase();
    return matchSearch && matchStatus && matchDonor;
  });
}, [books, searchQuery, statusFilter, donorFilter]);
```

> **Interview point**: An earlier version kept `filteredBooks` as separate state and reset it whenever books reloaded — so after borrowing, the list showed all books while the dropdown still said "Available". Deriving it with `useMemo` makes that impossible: the list is always a function of the data and the filters. `String(f)` guards against book numbers stored as numbers.

---

### 8.5 MyBooks — [MyBooks.jsx](src/pages/MyBooks.jsx)

**Three tabs**:
1. **On loan**: Active loans with a "Return book" button
2. **History**: Past returns with "On time" / "Late" and any unpaid fine
3. **Contributed**: Books this member gave (`getBooksContributedBy` — two small queries, not the whole catalog)

**Lazy Loading**: History is only fetched the first time the user opens that tab, and re-fetched after a return.

```javascript
useEffect(() => {
  if (activeTab !== 'history' || historyLoaded) return;
  let cancelled = false;
  getPastTransactions(currentUser.uid)
    .then((data) => { if (!cancelled) setHistory(data); })
    .finally(() => { if (!cancelled) setHistoryLoaded(true); });
  return () => { cancelled = true; };
}, [activeTab, historyLoaded, currentUser.uid]);
```

A member returning their own overdue book gets a toast: "A ₹20 fine is due, please pay the library admin." The fine is recorded as unpaid until an admin marks it collected.

---

### 8.6 Transactions — [Transactions.jsx](src/pages/Transactions.jsx) (Admin Only)

**Features**:
- Route is `requireAdmin`, plus a guard: `if (!userProfile?.isAdmin) return <Navigate to="/" />`
- Stats: On loan, Overdue, Fines pending, Returned
- Search + status filter (On loan / Overdue / Returned / Returned late / Fine unpaid)
- **Desktop**: data table; **Mobile**: card list
- **CSV Export**: Client-side CSV generation using `Blob` + `URL.createObjectURL` + programmatic click
- Actions: "Mark returned" / "Return and clear fine" for active loans, "Mark fine paid" for returned loans with an unpaid fine

#### CSV Export Implementation

```javascript
function exportCSV(transactions) {
  const headers = ['Book Title', 'Member', 'Borrowed On', ...];
  const rows = transactions.map(txn => [...].join(','));
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  // Trigger download, then URL.revokeObjectURL(url)
}
```

---

### 8.7 Settings — [Settings.jsx](src/pages/Settings.jsx) + `pages/settings/*Tab.jsx`

`Settings.jsx` is a ~100-line **shell**: it reads `?tab=` from the URL, loads the shared admin data once (users, books, transactions), backfills `contributorUid`, and renders one tab component. If loading fails it shows an error with "Try again" — never an empty library, because the Excel import would then see "no existing books" and add every book again.

#### Profile tab — [ProfileTab.jsx](src/pages/settings/ProfileTab.jsx) (all users)
- Edit display name, phone, language preference (English/Marathi)
- Theme switcher (Light/Dark)
- Password: change it, or add one for Google-only users (`linkWithCredential`)
- Borrow history
- About section with WhatsApp contact link
- **Delete account**: refused while books are on loan **or fines are unpaid**; Google users confirm with a sign-in popup, password users must have signed in within the last few minutes — checked *before* anything is deleted

#### Books tab — [BooksTab.jsx](src/pages/settings/BooksTab.jsx) (admin)
- **Add a book**: form with duplicate-number check; owner field suggests member names
- **Import from Excel**: the crown jewel feature
  - Lazy-loads SheetJS (`await import('xlsx')`) only when a file is picked
  - Parsing in [excelImport.js](src/lib/excelImport.js): auto-detects the header row and Marathi/English columns
  - Saves in batches of 500 with a `<progress>` bar
  - Skips duplicate book numbers; links owners who are already members
  - If a batch fails: "Saved 500 of 800 books… upload the same file again to add the rest"
- **Books on loan**: process returns
- **Delete books**: searchable table with checkboxes + bulk delete

#### Members tab — [MembersTab.jsx](src/pages/settings/MembersTab.jsx) (admin)
- One card per member: books given, times lent, on loan now, fine due; what they're reading; their books others have
- Actions: Reset password, Make/Remove admin, Remove

#### Library tab — [ConfigTab.jsx](src/pages/settings/ConfigTab.jsx) (admin)
- Library name, **loan period (days)**, **overdue fine (₹)**, admin WhatsApp number
- Export every loan, return and fine to `.xlsx`

---

## 9. Key Algorithms & Logic

### 9.1 Due Dates & Fines — [loanPolicy.js](src/lib/loanPolicy.js)

```javascript
// Last millisecond of the India calendar day containing `date`.
const IST_MS = 5.5 * 60 * 60 * 1000;
export function dayEnd(date) {
  return new Date((Math.floor((date.getTime() + IST_MS) / DAY_MS) + 1) * DAY_MS - IST_MS - 1);
}

export function computeDueDate(borrowDate, policy) {
  return dayEnd(new Date(borrowDate.getTime() + policy.loanDays * DAY_MS));
}

export function computeLoanStatus(txn, policy, now = new Date()) {
  if (txn.isReturned) {
    const fineDue = txn.finePaid ? 0 : Number(txn.fineAmount) || 0;   // recorded, maybe unpaid
    return { daysBorrowed: 0, daysLeft: 0, daysOverdue: 0, isOverdue: false, fineDue };
  }
  const due = dayEnd(toDate(txn.dueDate) ?? computeDueDate(borrowed, policy));
  const isOverdue = now > due;
  return { ..., isOverdue, fineDue: isOverdue ? policy.fineAmount : 0 };   // flat fine
}
```

**Why end of day, India time?** A book due "on 5 March" should be returnable all of 5 March. The server runs in UTC, so midnight is computed with a fixed +5:30 offset. `firestore.rules` has its own `dayEnd()` doing the same maths, so the client and the server agree on whether a return is late.

**Why read-time?** If you stored the fine on active loans, you'd need a nightly job to update them. Computing it on read means it's always accurate with zero background jobs. On return, the fine at that moment is recorded, and the rules recompute it to make sure the client recorded the right amount.

### 9.2 Excel Import — Header Detection for Marathi — [excelImport.js](src/lib/excelImport.js)

```javascript
const COLUMN_MATCHERS = {
  title: ['नाव', 'name', 'title'],
  author: ['लेखक', 'author'],
  bookNumber: ['नंबर', 'number'],
  price: ['किंमत', 'price'],
  contributor: ['भिशी', 'owner', 'contributor'],
};

// First row with more than one non-empty string cell is the header.
export function findHeaderRow(rawData) { ... }
```

The parser looks for **both Marathi and English** header variants by substring, so `पुस्तकाचे नाव` matches `नाव`. It's a pure function, so it has unit tests with real Marathi headers.

### 9.3 Firestore Timestamp Handling

The codebase handles **two timestamp formats** gracefully:

```javascript
export function toDate(value) {
  if (!value) return null;
  return value.toDate ? value.toDate() : new Date(value);
}
```

- Firestore `Timestamp` objects have a `.toDate()` method
- JSON-serialized timestamps are plain strings
- This pattern handles both without crashing

### 9.4 Deterministic Book Covers — [ui.jsx](src/components/ui.jsx)

```javascript
const CLOTHS = ['#2f5547', '#6f2c34', '#2c3f5c', '#7a5722', '#4a5259', '#85432f'];

function clothFor(title = '') {
  let hash = 2166136261; // FNV-1a: spreads short, similar titles evenly
  for (const ch of title) hash = Math.imul(hash ^ ch.codePointAt(0), 16777619) >>> 0;
  return { '--cloth': CLOTHS[(hash >>> 16) % CLOTHS.length] };
}
```

Same title → same cloth colour, with no stored field. `for...of` with `codePointAt` walks Unicode characters correctly, which matters for Devanagari.

### 9.5 SPA Routing on Vercel

```json
// vercel.json
{
  "routes": [
    { "handle": "filesystem" },
    { "src": "/(.*)", "dest": "/index.html" }
  ]
}
```

**Why needed?** In a SPA, all routes (like `/books`, `/settings`) must fall back to `index.html` so React Router can handle them. Without this, direct URL access or refresh on `/books` returns 404.

---

## 10. Deployment & DevOps

### Vercel Deployment (the website)

- **Build command**: `vite build` (outputs to `dist/`)
- **SPA fallback**: `vercel.json` catches all routes
- **Environment variables**: Set in Vercel dashboard (not committed)
- **Deploys**: every push to `main` deploys production; other branches get preview URLs

### Firebase CLI (the database rules)

```bash
firebase deploy --only firestore:rules,firestore:indexes   # project in .firebaserc
```

Rules and indexes are code in the repo, deployed separately from the website. **Order matters**: when a change removes access to something (like the old invite list), deploying rules first breaks old pages that still use it, until the website is deployed too. Plan rules + website deploys together.

### Environment Variables

All Firebase config vars are `VITE_`-prefixed so Vite exposes them:
```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

---

## 11. CSS Architecture & Theming

### Design System — [index.css](src/index.css)

Uses **CSS custom properties** for theming, mapped to Tailwind colour names with `@theme inline`:

```css
:root {
  --surface: #ffffff;
  --ink: #171717;
  --accent: #1f5b45;
  --danger: #b42318;
  /* ... */
}

.dark {
  color-scheme: dark;
  --surface: #19191b;
  --ink: #ededed;
  /* ... */
}

@theme inline {
  --color-surface: var(--surface);   /* → bg-surface, text-surface… */
  --color-ink: var(--ink);           /* → text-ink */
  --font-title: "Tiro Devanagari Marathi", Georgia, serif;
}
```

> **Interview point**: Components use short semantic classes (`bg-surface`, `text-soft`, `border-line`, `text-danger`) instead of raw colours like `bg-white dark:bg-zinc-900`. Switching theme only changes the variables, so no component needs `dark:` variants for colour.

### Theme Toggle — [ThemeContext.jsx](src/context/ThemeContext.jsx)

1. **Initial theme**: `localStorage` first; otherwise light if the system prefers light, else dark
2. **Toggle**: Adds/removes `.dark` class on `<html>`
3. **Persistence**: Saves to `localStorage` under key `pb-theme`

### Tailwind v4 Setup

```css
@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));
```

> **Interview point**: This is Tailwind v4 syntax — no more `@tailwind base;` directives and no `tailwind.config.js`. The `@custom-variant dark` line makes `dark:` utilities follow the `.dark` class instead of `prefers-color-scheme`.

### Shared styles — [styles.js](src/components/styles.js)

Class strings used everywhere (`PAGE`, `CARD`, `INPUT`, `BTN_PRIMARY`…) plus `fmtDate()` and `loanText()`. Inputs use 16px text on phones because iOS zooms the page when a focused input is smaller.

---

## 12. Testing

| Command | What it runs |
|---|---|
| `npm test` | Vitest unit tests for `src/lib`: due dates around midnight IST, fines, Excel header detection with Marathi headers, member name matching |
| `npm run test:rules` | Starts the Firestore emulator (needs Java 21+) and runs [firestoreRules.test.js](src/services/firestoreRules.test.js): the **real services** against the **real rules** |

The rules tests sign in as different users (`mockUserToken`) and check, among others:
- A member borrows and returns; an admin returns for a member and collects the fine
- A late return records exactly the configured fine (also after the admin changes it)
- No fine later on the due day itself
- A member can't mark a book borrowed without a loan record, or with a far-off due date
- A member can't return "half" (book without loan) or dodge a fine
- A stranger can't read other profiles
- Only the very first user can become admin
- **Two members borrowing the same book at once: exactly one gets it**
- Anyone can create their own profile, but not as admin

The red `PERMISSION_DENIED` lines in the test output are expected — they're the writes the tests *want* refused.

---

## 13. Interview Questions

### Section A: Project Overview & Motivation (10 Questions)

---

**Q1: Walk me through your Pustak Bhishi project in 60 seconds.**

> "Pustak Bhishi is a full-stack Library Management Application I built for a real Marathi book-sharing community. It manages 800+ books with Marathi metadata support. The frontend is React 19 with Vite and Tailwind CSS v4. The backend is entirely Firebase — Auth for authentication and Firestore for the database, with Security Rules as the real access control since there's no server of my own. Borrowing and returning are Firestore transactions, so the same book can't be lent twice. Admins can bulk-import books from Excel files with Marathi headers, manage members, track overdue fines, and export data. Members can browse the catalog, borrow and return books, and view their history. It's deployed on Vercel and currently live in production."

---

**Q2: Why did you build this project? What problem does it solve?**

> "This was built for a real community — a group of women who share Marathi books through a 'bhishi' (a rotational contributing pool). Before this app, they tracked everything manually on paper and WhatsApp. The app digitized their catalog, automated borrow/return tracking, calculates fines automatically, and lets the admin import their existing 800-book Excel spreadsheet directly."

---

**Q3: What was the most challenging part of building this?**

> "Two things. First, the Excel import: the legacy spreadsheet had Marathi headers like `पुस्तकाचे नाव` and `लेखकाचे नाव`, so I wrote header detection that works with both Marathi and English column names, skips duplicate book numbers, saves in 500-book batches with a progress bar, and reports partial failures — all client-side. Second, security without a server: since the browser talks to Firestore directly, I had to move every important rule — who can borrow, that the book and loan change together, what fine a late return owes — into Firestore Security Rules, and test them in the emulator."

---

**Q4: How many users does this app serve currently?**

> "19+ active members plus an admin. The catalog has 800+ books. It's a real production deployment — members use it to borrow and return books."

---

**Q5: Why did you choose Firebase over building your own backend?**

> "For this project's scale — ~20 users, ~800 documents — Firebase is perfect. I get authentication and a database without maintaining a server. Security Rules let me enforce access on the server side without writing an API. If the app needed complex server-side logic like email notifications or payment processing, I'd add Cloud Functions."

---

**Q6: If you were to rebuild this project from scratch, what would you do differently?**

> "I'd start with Security Rules and their tests on day one instead of adding them later — retrofitting them meant changing how borrow and return write data. I'd also design for Firestore's billing from the start: every document read costs, so loading all 800 books on every page was a real risk on the free plan, which I fixed later with a cache and count queries. And I'd add Cloud Functions for things a client can't do safely, like deleting another user's login."

---

**Q7: How did you handle the requirement for Marathi language support?**

> "At three levels. First, the Excel import detects Marathi column headers like `नंबर`, `पुस्तकाचे नाव`, `लेखकाचे नाव` using substring matching. Second, the UI has a language preference (English/Marathi) stored in the user's profile, and the Navbar and Settings labels switch accordingly. Third, typography: book titles use the Tiro Devanagari Marathi font, self-hosted with @fontsource."

---

**Q8: What security measures have you implemented?**

> "The main one is Firestore Security Rules: profiles are readable only by their owner and admins; only admins can add or delete books; a member can only borrow an available book and must create the matching loan in the same write; a late return must record exactly the fine the server computes; and nobody can make themselves admin except the very first user, once. On top of that: Firebase Auth for passwords and sessions, `PrivateRoute` for routing, a verification email on signup, re-authentication before account deletion, and the Excel library upgraded to a version without known vulnerabilities. The rules are covered by emulator tests."

---

**Q9: Is this app currently deployed? How can I access it?**

> "Yes, it's live on Vercel. The `vercel.json` file configures SPA routing so all paths fall back to `index.html` for React Router to handle. Environment variables for Firebase are set in the Vercel dashboard. The Firestore rules and indexes are deployed separately with the Firebase CLI."

---

**Q10: What's the difference between your admin and member experience?**

> "They see completely different dashboards. Members see their borrowed books, due dates and fine alerts, and can browse/borrow from the catalog. Admins see aggregate stats (total books, on loan, overdue, pending fines), a list of overdue books with one-click return, and links to catalog, members and settings. The Settings page shows 4 tabs for admins vs just the profile for members."

---

### Section B: React & Frontend (20 Questions)

---

**Q11: Explain the component hierarchy of your app.**

> "`main.jsx` wraps everything in providers inside `StrictMode`: `ThemeProvider` → `BrowserRouter` → `AuthProvider` → `App`. `App` adds a `ToastProvider`, the `Navbar`, and `Routes` with 7 routes inside a `Suspense` boundary, because every page is loaded with `React.lazy`. Each route except login is wrapped in `PrivateRoute`."

---

**Q12: Why did you use React Context instead of Redux or Zustand?**

> "The app has only three pieces of global state: auth (user + profile), theme (dark/light), and the current toast message. Context is perfect for this — no need for the boilerplate of Redux. Server data is fetched per page through the service layer. If the app grew to need complex shared state, I'd consider Zustand or a data-fetching library like TanStack Query."

---

**Q13: How does your `PrivateRoute` component work?**

> "It checks four things in order: (1) Is there a `currentUser`? If not → `/login`. (2) Did the profile fail to load? Then show a retry screen. (3) Is the profile complete (`displayName` and `phoneNumber`)? If not → `/setup-profile`. (4) If `requireAdmin` is true, is the user an admin? If not → `/`. Only then does it render `children`. Step 2 matters: without it, a network blip looks like 'no profile' and sends an existing member to the setup page."

---

**Q14: Why do you have `{!loading && children}` in AuthContext instead of a loading spinner?**

> "Firebase's `onAuthStateChanged` is asynchronous — there's a brief moment on page load where `currentUser` is null even if the user is logged in. Without the `loading` gate, `PrivateRoute` would flash a redirect to `/login` before auth state resolves. The loading flag prevents this."

---

**Q15: Explain the `useMemo` usage in your Catalog page.**

> "Two uses. The owner dropdown: unique contributor names extracted from all books, deduplicated case-insensitively, recomputed only when `books` changes. And the filtered list itself: `filteredBooks` is a `useMemo` of the books, the search text and both filters — so filtering 800 books happens only when one of those changes, not on every render."

---

**Q16: How do you handle search and filtering in the Catalog?**

> "`searchQuery`, `statusFilter`, and `donorFilter` are state, and the filtered list is derived from them with `useMemo`, so results update live as you type. The search checks `title`, `author`, `contributor`, and `bookNumber`, converting each with `String()` first because a book number may be stored as a number."

---

**Q17: Why don't you keep `filteredBooks` as its own state?**

> "I used to, and it caused a real bug: after a borrow, the books reloaded and an effect reset `filteredBooks` to all books — while the dropdown still said 'Available'. Two pieces of state that must agree will eventually disagree. Deriving the filtered list from `books` + filters with `useMemo` removes the second source of truth, and deleted an effect and a function along the way."

---

**Q18: How does your toast notification system work?**

> "A `ToastContext` provides a `showToast(message, type)` function through a `useToast()` hook, so any page can show a message without managing its own state. It's wrapped in `useCallback` so the function identity is stable. A `useRef` holds the timer: each new toast clears the previous timeout. Successes disappear after 4 seconds, errors after 8 because they often carry instructions. Errors use `role="alert"`, successes `role="status"`, so screen readers announce them."

---

**Q19: Explain the BorrowModal component.**

> "It uses the native `<dialog>` element with `showModal()`, which gives a real modal for free: focus is trapped, Escape closes it, and the backdrop is styled with `::backdrop`. While the borrow is saving, I cancel the Escape key so the user can't close it mid-write. It has a date input (max = today in India time) and shows the return date computed by `computeDueDate()` with the current loan policy, plus the fine that applies after that."

---

**Q20: How do you handle tab navigation in MyBooks and Settings?**

> "`activeTab` state determines which tab content renders. A shared `Tabs` component renders the buttons with `aria-current` on the active one. In Settings, the tab can also be set via URL query parameter (`?tab=members`), read with `useLocation` and `URLSearchParams`."

---

**Q21: Why do you lazy-load the History tab in MyBooks?**

> "Most users open MyBooks to see their current borrows. Loading all past transactions on mount would mean an extra Firestore query — and extra billed reads — that might not be needed. History is fetched only the first time the user opens that tab, and the effect uses a `cancelled` flag so a late response can't update an unmounted component."

---

**Q22: How does the theme toggle work end-to-end?**

> "The `ThemeContext` manages a `theme` state ('light' or 'dark'). On change, it toggles the `.dark` class on `document.documentElement` and saves to `localStorage`. CSS custom properties change under `.dark`, and Tailwind classes like `bg-surface` point at those variables. On first load it checks `localStorage`, then the `prefers-color-scheme` media query."

---

**Q23: Explain your mobile vs desktop navigation approach.**

> "One sticky header on all screens with the wordmark, theme toggle and log-out button. On desktop (`md:` and up) the page links sit in the header. On phones those links move to a fixed bottom tab bar with icons (`md:hidden`), padded with `env(safe-area-inset-bottom)` for iPhones with a home indicator. Admins see 'Transactions' and 'Settings' where members see 'My books' and 'My profile'. The active link is marked with `aria-current="page"` and styled with Tailwind's `aria-[current]:` variant."

---

**Q24: How do you generate the book covers?**

> "Each book gets a cloth-bound cover drawn in CSS with its title and author. The colour comes from hashing the title with FNV-1a and picking one of six cloth colours. The hash is deterministic — same title, same colour — so nothing is stored. I iterate with `for...of` and `codePointAt` so Devanagari characters are hashed correctly."

---

**Q25: What React hooks do you use and where?**

| Hook | Usage |
|---|---|
| `useState` | Every page — form inputs, loading states, fetched data |
| `useEffect` | Data fetching on mount, auth state listener, theme class, lazy history |
| `useContext` (via `useAuth`, `useTheme`, `useToast`) | Global auth/theme/toast |
| `useMemo` | Catalog: owner list + filtered books; Transactions: filtered list + stats |
| `useCallback` | Stable `showToast`, admin data loaders |
| `useRef` | `<dialog>` element in BorrowModal, toast timer |
| `useNavigate` | Redirect after login/logout/profile setup |
| `useLocation` | Active nav link, Settings tab from query params |
| `useLoanPolicy` (custom) | Loan days + fine for display |
| `lazy` + `Suspense` | Route-level code splitting |

---

**Q26: How does the responsive grid work in the Catalog?**

> "Tailwind classes: `grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5`. This gives 2 columns on mobile, 3 on small screens, 4 on large, and 5 on extra large. Each `BookCard` uses `flex-col` internally, with the borrow button pushed to the bottom by `mt-auto`."

---

**Q27: How do you handle error states in the application?**

> "Several layers: (1) Try/catch in async handlers with a toast for the user. (2) A failed profile read shows a retry screen instead of being treated as a new user. (3) The admin Settings shows 'Could not load the library data' with a retry, never an empty library — otherwise the Excel import would see no existing books and import duplicates. (4) MyBooks explains Firestore's missing-index error. (5) Login has per-error-code messages. (6) SetupProfile treats a failed admin check as an error, never as 'no admin yet'."

---

**Q28: Why do you use `window.confirm()` for destructive actions?**

> "Quick implementation for MVP. In production, I'd use a custom modal component for a better UX. But `window.confirm` guarantees the user explicitly acknowledges destructive actions like deleting books, returning books, or deleting accounts."

---

**Q29: How does the Marathi/English language switch work?**

> "The user's language preference is stored in their Firestore profile as `language: 'english' | 'marathi'`. Components read `userProfile.language` and pick labels with `isMarathi ? 'पुस्तके' : 'Catalog'`; the Profile tab groups its labels in a small translation object `t`. It's deliberately simple — no i18n library for a handful of labels."

---

**Q30: Explain how the `PrivateRoute` enforces profile completion.**

> "After authentication, `PrivateRoute` checks if `userProfile.displayName && userProfile.phoneNumber` are truthy. If not, it redirects to `/setup-profile`. The SetupProfile page itself is also wrapped in `PrivateRoute` but is exempted from the profile-complete check via `location.pathname !== '/setup-profile'`."

---

### Section C: Firebase & Backend (20 Questions)

---

**Q31: Explain your Firestore data model.**

> "Three collections plus two singleton documents. `books` stores the catalog with status tracking and a link to the open loan. `transactions` logs every borrow/return, including the fine recorded at return. `users` stores profile data and the admin flag. `settings/global` holds library config — loan days, fine amount, contact. `settings/bootstrap` is a one-time marker that the library has an admin."

---

**Q32: Why did you choose Firestore over Realtime Database?**

> "Firestore supports complex queries (compound where, orderBy), has automatic indexing, scales better, and has a more structured document model. Realtime Database is better for simple data syncing but harder to query."

---

**Q33: How do Firestore compound queries work in your transaction fetching?**

> "For a member's active loans I query `where('userId', '==', uid)`, `where('isReturned', '==', false)` and `orderBy('borrowedAt', 'desc')`. That needs a composite index. The indexes are defined in `firestore.indexes.json` in the repo and deployed with `firebase deploy --only firestore:indexes`, so a new environment gets them automatically instead of someone clicking the link in the error message."

---

**Q34: Explain the difference between `serverTimestamp()` and `Timestamp.fromDate()`.**

> "`serverTimestamp()` is a sentinel that tells Firestore to use the server's clock when the write happens — prevents clock skew from the client. `Timestamp.fromDate(date)` uses a date the client chose. I use `serverTimestamp()` for `createdAt` and `returnedAt` — and the rules require `returnedAt == request.time`, so a member can't backdate a return. I use `Timestamp.fromDate()` for the borrow date picked in the dialog."

---

**Q35: How do Firestore batched writes work and why do you chunk at 500?**

> "A `writeBatch` groups multiple write operations into a single atomic commit — all succeed or all fail. Firestore limits each batch to 500 operations. `bulkDeleteBooks` and the Excel import's `addBooksBulk` chunk their arrays into groups of 500, create a batch per chunk, and commit them sequentially. Each batch is atomic, but the import as a whole isn't — so if a later batch fails, the error says how many books were already saved."

---

**Q36: What are Firestore Security Rules and how do you use them?**

> "They're server-side access control for Firestore, evaluated on every read and write — they can't be bypassed from the client. Since my app has no backend, they're my real backend logic. For example, a member's borrow is allowed only if the book was available, the new status is 'borrowed' by them, only loan fields changed, and the same write creates a matching open transaction with a due date within the loan policy. I check that last part with `getAfter()`, which reads the document as it will be after the whole write."

---

**Q37: How does Firebase Auth work with your Firestore user profiles?**

> "Firebase Auth handles authentication (login/signup/session). But it only stores basic info (email, uid). My app creates a parallel document in the `users` Firestore collection for custom fields like `displayName`, `phoneNumber`, `isAdmin`, and `language`. The `AuthContext` fetches this profile after auth state confirms."

---

**Q38: How does Google OAuth integration work?**

> "I use `signInWithPopup(auth, new GoogleAuthProvider())`. Firebase handles the OAuth flow entirely. A new Google user has no profile yet, so they land on SetupProfile and enter their name and phone. Google-only users can add a password in Settings with `linkWithCredential()`. One subtle thing: if someone registers with email/password and later uses Google with the same unverified email, Firebase drops the password. That's why signup sends a verification email."

---

**Q39: Why do you use `setDoc` with `merge: true` instead of `updateDoc`?**

> "`updateDoc` fails if the document doesn't exist. `setDoc` with `merge: true` creates the document if it doesn't exist and merges fields if it does. I use this for `updateUserProfile` because a new Google OAuth user might not have a Firestore profile doc yet."

---

**Q40: Show me an interesting rule from your `firestore.rules`.**

> "The first-admin bootstrap:
> ```
> function bootstrapping() {
>   let marker = /databases/$(database)/documents/settings/bootstrap;
>   return !exists(marker) && existsAfter(marker);
> }
> match /users/{uid} {
>   allow create: if request.auth.uid == uid
>     && (request.resource.data.get('isAdmin', false) == false || bootstrapping());
> }
> match /settings/bootstrap {
>   allow update, delete: if false;
> }
> ```
> A user can only give themselves `isAdmin` in the same batch that creates the marker, and the marker can never be removed — so it works exactly once, even though the request comes from an untrusted client."

---

**Q41: How do you handle the limitation that the client SDK can't delete other users' Auth accounts?**

> "A member deleting their own account works fully: the app deletes their profile and then calls `deleteUser()` on their own login. Firebase requires a recent sign-in for that, so the app re-authenticates first — a Google popup, or for password users a check that they signed in within the last few minutes — *before* deleting anything, so it can't stop halfway. When an admin removes a member, only the Firestore profile can be deleted from the client; the login remains. Fully removing it needs the Admin SDK's `auth().deleteUser(uid)` in a Cloud Function."

---

**Q42: What happens if the borrow/return flow fails midway?**

> "Nothing is half-done. Both run inside `runTransaction`: the book update and the transaction document are written together or not at all. And the rules enforce it too — a write that changes the book without the matching loan record, or closes the loan without releasing the book, is refused."

---

**Q43: How does your fine calculation work?**

> "For active loans, fines are calculated at read-time: `computeLoanStatus()` checks whether now is past the end of the due day in India time, and if so the fine is the library's flat `fineAmount` (₹20 by default, set by the admin). At return, the fine at that moment is recorded on the transaction. When a member returns their own book, the rules recompute the fine with the server's clock and refuse the write unless it matches — so the client can't record ₹0 for a late book."

---

**Q44: Why didn't you use Firestore's real-time listeners (`onSnapshot`)?**

> "I used `getDocs` (one-time reads) because the data changes rarely — books are borrowed/returned a few times a day. A listener on the books collection would re-download changed books for every open tab. Instead I fetch on page load and after actions, and the book list is cached for 5 minutes. Stale data is safe because the borrow transaction re-checks availability on the server."

---

**Q45: How do you handle Firestore Timestamps in the UI?**

> "I use a helper: `toDate(value)` returns `value.toDate()` for a Firestore Timestamp or `new Date(value)` otherwise. Then `fmtDate()` formats with `toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })`. Due dates render as a slightly rotated 'stamp', like a library slip."

---

**Q46: What Firestore read/write patterns does your app use?**

> - `getDocs(query(...))` — Batch reads with filtering
> - `getDoc(doc(db, ...))` — Single document reads (user profile, settings)
> - `getCountFromServer(collection(...))` — Count without reading every document
> - `addDoc(collection(...), data)` — Auto-ID document creation (books)
> - `updateDoc(doc(...), data)` — Partial update (mark fine paid, toggle admin)
> - `setDoc(doc(...), data, { merge: true })` — Create-or-merge (profile, settings)
> - `deleteDoc(doc(...))` — Single delete
> - `writeBatch(db)` — Bulk atomic operations (import, bulk delete, admin bootstrap)
> - `runTransaction(db, ...)` — Read-then-write atomically (borrow, return)

---

**Q47: How do you handle the VITE_ prefix for environment variables?**

> "Vite only exposes environment variables prefixed with `VITE_` to the client bundle via `import.meta.env`. This is a security measure — server-only secrets without the prefix aren't bundled. All my Firebase config vars use `VITE_FIREBASE_*` naming."

---

**Q48: What indexes does your Firestore database need?**

> "Three composite indexes, all on `transactions`, defined in `firestore.indexes.json`:
> 1. `isReturned` + `borrowedAt` (admin: all active loans)
> 2. `isReturned` + `userId` + `borrowedAt` (a member's active loans)
> 3. `userId` + `isReturned` + `returnedAt` (a member's history)
>
> Firebase auto-creates single-field indexes — so the 'contributed books' queries on `contributorUid` and `contributor` need nothing extra."

---

**Q49: How do new members join, and why did you remove the pre-approved member list?**

> "Anyone can create an account, then enters their own name and phone on the setup page. Originally the admin pre-registered members in a `pendingInvites` list and new users picked their name from it. I removed it because it caused more problems than it solved: every signed-in user had to be able to read the list, members got stuck when it failed to load, and an audit found that the claim rule could be abused to delete other people's invites. Owners from the Excel sheet are still linked to their books: when someone signs up with a matching name, the admin console links their books by uid."

---

**Q50: How does `linkWithCredential` work for Google users?**

> "If a user signed in with Google (no password), they can add email/password login via Settings. The code creates an `EmailAuthProvider.credential(email, password)` and calls `linkWithCredential(currentUser, credential)`. This links the password method to their existing Google account, so they can sign in either way."

---

### Section D: Specific Feature Deep-Dives (15 Questions)

---

**Q51: Walk me through the Excel import flow step by step.**

> 1. Admin picks a file in the "Import from Excel" box
> 2. SheetJS is loaded on demand: `const xlsx = await import('xlsx')` — the 490 KB library only downloads when needed
> 3. `xlsx.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' })` parses the workbook
> 4. `sheet_to_json(worksheet, { header: 1 })` gives a raw 2D array
> 5. `parseBookRows()`: find the header row, match Marathi/English column names, skip empty rows and duplicate book numbers
> 6. Owners who are already members get `contributorUid` set
> 7. `addBooksBulk()` saves in batches of 500 and updates the progress bar after each batch
> 8. Show a summary; on a failed batch, say how many were saved and reload so a re-upload skips them

---

**Q52: How does the admin bootstrap work on first deployment?**

> "When a user reaches SetupProfile, `canBootstrapAdmin()` checks for the `settings/bootstrap` marker and, if it's missing, whether any user has `isAdmin == true` (a `limit(1)` query the rules allow only while the marker is absent). If there's no admin, the page offers 'Set up the library', and `bootstrapFirstAdmin()` writes the profile with `isAdmin: true` and the marker in one batch. The rules accept that self-grant only together with creating the marker, and any admin sign-in writes the marker if it's missing. If the check *fails*, the page shows an error — it never treats a failure as 'no admin yet'."

---

**Q53: How does bulk deletion work?**

> "Admin selects books via checkboxes (stored in `selectedIds` state). The header checkbox toggles the whole filtered list. The confirm message warns how many of them are on loan. `executeBulkDelete()` calls `bulkDeleteBooks(selectedIds)`, which chunks the IDs into groups of 500 and uses `writeBatch` for each chunk. After completion, it reloads the admin data."

---

**Q54: How does the CSV/XLSX export work?**

> "Two export formats: CSV in the Transactions page (manual string concatenation + Blob download), and XLSX in the Library settings tab (SheetJS: `xlsx.utils.json_to_sheet()` → `xlsx.utils.book_new()` → `xlsx.writeFile()`). Both generate files client-side without any server. The XLSX includes the fine recorded and the fine still outstanding."

---

**Q55: How does the 'Contributed' tab determine which books belong to a user?**

> "By phone first. The Excel sheet only has owner names, so the admin enters each owner's phone once in Members → Book owners; it's stored as `ownerPhones/{10-digit phone}` = `{ names }`. Keying by phone lets a member read the entry for their own number without being able to list everyone's. Signup requires a 10-digit number, normalized with `normPhone` (last 10 digits, so '+91 98765 43210' and '09876543210' match). `getBooksContributedBy(user)` then runs two small queries: books whose `contributorUid` is the member's uid, and books whose `contributor` is their name or one of the owner names under their phone. The results are merged by id and filtered with `isContributedBy()`, which trusts the uid when a book has one and falls back to a case- and space-insensitive name match. So a book linked to a different member with the same name isn't shown. Before, this tab downloaded all 800 books just to filter them."

---

**Q56: How does the overdue warning system work visually?**

> "`loanText()` turns the loan status into words: 'N days left', 'N days left, return soon' when 10 or fewer days remain, 'Due today', or 'N days overdue'. The due-date stamp is green normally and red only when overdue, and the Catalog card shows the text only when it matters (≤ 10 days or overdue). The same `LoanCard` component is used on the Dashboard and in My Books."

---

**Q57: How does the account deletion feature protect against data loss?**

> "In order, before anything is deleted: (1) refuse if the member has books on loan; (2) refuse if returned loans have unpaid fines; (3) re-authenticate — a Google popup, or for password users require a sign-in within the last few minutes. Only then does it delete the profile and the login. The earlier version deleted the profile first, and `deleteUser()` then often failed with `auth/requires-recent-login`, leaving a login with no profile."

---

**Q58: How does the Settings page use URL query parameters?**

> "`new URLSearchParams(location.search).get('tab')` reads `?tab=members` from the URL. The admin Dashboard's 'All members' link goes to `/settings?tab=members`, opening Settings directly on the Members tab."

---

**Q58b: Why are book numbers stored in English digits?**

> "The legacy sheet numbers books in Marathi digits (१, २…), which are hard to type on a laptop keyboard. `toLatinDigits()` maps ०-९ to 0-9 on import and when adding a book, `getBooks` converts older numbers on read, and every search converts the query too — so typing `12` or `१२` finds the same book."

---

**Q59: How does the duplicate book number check work during import?**

> "`parseBookRows(rawData, existingBookNumbers)` starts a `Set` with every existing book number converted to a string. For each row, if its number is already in the Set, it counts it as skipped; otherwise it adds it, so duplicates *within* the same file are caught too. Rows without a number can't be checked, which is the one gap — re-importing a file adds those twice."

---

**Q60: How does the progress bar during Excel import work?**

> "`addBooksBulk(books, onProgress)` calls `onProgress(done, total)` after each 500-book batch, and the page sets `importProgress` to `Math.round(done / total * 100)`. It's rendered with the native `<progress>` element, which is accessible out of the box."

---

**Q61: How does the borrow date picker work?**

> "The dialog's date input defaults to today in India time (`todayIST()`), and `max` is today so users can't pick a future date. The return date below it is recomputed from the picked date with `computeDueDate(date, policy)` on every render — cheap enough not to need memoizing. The rules still cap the due date, so a hand-crafted request can't set a far-future one."

---

**Q62: Explain the member card in the admin Members tab.**

> "Each card shows name, phone, email, and an Admin label. Four numbers: books given, times their books were lent, books on loan now (of total loans), and fine due. Then 'Reading now' with each book's owner, and 'Their books on loan' with who has them. Actions: Reset password, Make/Remove admin, Remove. Everything is computed from the users, books and transactions that the Settings shell loaded once."

---

**Q63: How does the 'About' section show admin contact?**

> "The `contactNumber` from `settings/global` is formatted into a WhatsApp link: `https://wa.me/${contactNumber.replace(/\D/g, '')}`. The `.replace(/\D/g, '')` strips non-digit characters (spaces, dashes) from the phone number."

---

**Q64: How does the password reset for members work?**

> "Admin clicks 'Reset password' → `sendPasswordResetEmail(auth, email)`. Firebase sends an email with a password reset link directly. The admin doesn't need to know or set the new password."

---

**Q65: How do you handle the 'returned on time' vs 'returned late' distinction?**

> "`returnedOnTime(txn)` compares `returnedAt` with the end of the due day (`dayEnd(dueDate)`), so returning any time on the due date counts as on time. The Transactions page shows 'Fine unpaid' first if a recorded fine hasn't been collected, then 'Returned' or 'Returned late'. For active loans it uses `isOverdue` from `computeLoanStatus`."

---

### Section E: Deployment, Performance & Production (10 Questions)

---

**Q66: How does your Vercel deployment work?**

> "Vercel auto-detects Vite and runs `vite build`. The output goes to `dist/`. The `vercel.json` configures SPA routing: first try the filesystem (for static assets like JS/CSS), then fall back all routes to `index.html` for React Router. Pushing to `main` deploys production."

---

**Q67: What happens when a user directly navigates to `/books` on Vercel?**

> "Without `vercel.json`, Vercel would return 404 because there's no physical `books/index.html`. The SPA fallback rule `{ src: '/(.*)', dest: '/index.html' }` catches this and serves `index.html`, where React Router picks up the URL and renders the Catalog component."

---

**Q68: How would you optimize performance for 800+ books?**

> "What's already done: the book list is fetched once and cached for 5 minutes, the admin overview uses a count query, 'My books' queries only the member's own books, and pages and SheetJS are code-split. Next steps if it grew: (1) **Pagination** with Firestore cursors (`startAfter(lastDoc)`, `limit(50)`). (2) **Virtual scrolling** with `react-window` so only visible cards render."

---

**Q69: What's the estimated Firestore cost for this app?**

> "Firestore bills per document read, so the catalog is the expensive part: loading all books is ~800 reads. Before the fix, one member opening Catalog then My Books cost ~1,600 reads — the free Spark plan's 50,000 reads a day would run out after about 30 such visits, and then every page fails until the daily reset. Now the list is cached per tab for 5 minutes, the admin's book count is a single count query (1 read per 1,000 documents), and My Books queries only the member's own books. The Excel import is 800 writes, but that's a one-time admin action."

---

**Q70: How do you handle environment variables between local and production?**

> "Locally: `.env` file in project root with `VITE_FIREBASE_*` vars. In production: Environment variables set in Vercel's dashboard (Project → Settings → Environment Variables). The `.env` file is in `.gitignore` so credentials aren't committed."

---

**Q71: What would you do if the app needed to support 10,000 books?**

> "Three changes: (1) Server-side pagination with Firestore cursors — the 5-minute cache stops being enough when the full list is 10,000 reads. (2) Prefix search on the server (`where('title', '>=', q)`) instead of loading everything and filtering in memory. (3) Algolia or Typesense via Firebase Extensions for real full-text search, since Firestore can't do 'contains'."

---

**Q72: How would you add offline support?**

> "Firestore has built-in offline caching. In the modular SDK I'd initialize with `initializeFirestore(app, { localCache: persistentLocalCache() })` (the older `enableIndexedDbPersistence` is deprecated). The SDK caches documents in IndexedDB and syncs when back online. In the UI I'd show an offline indicator and disable borrow/return, since those are transactions and need the server."

---

**Q73: What monitoring or error tracking do you have?**

> "Currently, `console.error` plus user-facing toasts. For production, I'd add: (1) Sentry or Firebase Crashlytics for error tracking. (2) Firebase usage alerts on reads/writes, since cost scales with reads. (3) Vercel's built-in Web Analytics for performance monitoring."

---

**Q74: How does the build output look?**

> "Vite produces a `dist/` folder with hashed filenames for cache-busting. Every page is a separate chunk because the routes use `React.lazy`, and SheetJS (~490 KB) is its own chunk that only downloads when an admin imports or exports Excel. Members never download it."

---

**Q75: How would you implement CI/CD beyond Vercel?**

> "Vercel already deploys every push. I'd add a GitHub Actions workflow that runs `npm run lint`, `npm test`, and `npm run test:rules` (the emulator needs Java, which the Actions runners have) on every pull request, and deploys `firestore.rules` with the Firebase CLI only after the rules tests pass."

---

### Section F: JavaScript & General Concepts (15 Questions)

---

**Q76: What's the difference between `addDoc` and `setDoc`?**

> "`addDoc` auto-generates a unique document ID. `setDoc` requires you to specify the document ID. I use `addDoc` for single books, `setDoc` for the settings document and user profiles (keyed by `uid`). For borrowing, I create the ID up front with `doc(collection(db, 'transactions'))`, because the book has to store `currentTransactionId` in the same transaction."

---

**Q77: Explain the spread operator usage in your loan status code.**

> "`withLoanStatus` returns `{ ...data, ...computeLoanStatus(data, policy) }` — a new object with all the transaction's fields plus the computed ones like `isOverdue` and `fineDue`. It's immutable: the original data object is never modified."

---

**Q78: What's `import.meta.env` and how is it different from `process.env`?**

> "`import.meta.env` is Vite's way of exposing environment variables. `process.env` is Node.js's. Vite replaces `import.meta.env.VITE_*` at build time with the actual values. In the rules tests, which run in Node, I read `process.env.FIRESTORE_EMULATOR_HOST`, which the Firebase CLI sets when it starts the emulator."

---

**Q79: Explain `async/await` vs `.then()` in your code.**

> "I use `async/await` in most places for readability (login, fetch functions, borrow/return). I use `.then()` in `useEffect` when I don't want to make the effect itself async (e.g., `getLoanPolicy().then(setPolicy)` in `useLoanPolicy`). Both handle Promises — `async/await` is syntactic sugar over `.then()`."

---

**Q80: How does `Array.prototype.some()` work in your search logic?**

> "`[book.title, book.author, ...].filter(Boolean).some(f => String(f).toLowerCase().includes(q))`. It checks if **at least one** field contains the search query. `some()` short-circuits — returns `true` on the first match without checking remaining fields."

---

**Q81: What's the purpose of `?.` in `userProfile?.isAdmin`?**

> "Optional chaining. If `userProfile` is null/undefined (not loaded yet, or a new user), `userProfile?.isAdmin` returns `undefined` instead of throwing a TypeError. Same for `book.contributor?.trim()` on books with no owner."

---

**Q82: Explain the hash function for cover colours.**

> "It's FNV-1a: start from an offset basis (2166136261), and for each character XOR it in and multiply by the FNV prime (16777619). `Math.imul` does a true 32-bit multiply, and `>>> 0` keeps the result unsigned. I use the high bits (`hash >>> 16`) to pick a colour, because they're better mixed than the low bits for short strings."

---

**Q83: What's `URL.createObjectURL` and why do you revoke it?**

> "`URL.createObjectURL(blob)` creates a temporary in-memory URL pointing to the Blob data. After the download link is clicked, `URL.revokeObjectURL(url)` frees the memory. Without revoking, you'd have a memory leak."

---

**Q84: How do you read the uploaded file in your Excel import?**

> "`await file.arrayBuffer()` — the modern `Blob` API returns a Promise of the file's bytes, so there's no need for the callback-based `FileReader`. I wrap the result in a `Uint8Array` and pass it to SheetJS with `{ type: 'array' }`."

---

**Q85: What's the difference between `getDocs` and `onSnapshot`?**

> "`getDocs` is a one-time read — returns the current data and stops. `onSnapshot` sets up a real-time listener that fires every time the data changes. I use `getDocs` because my data updates infrequently and I re-fetch after mutations explicitly."

---

**Q86: Explain `writeBatch` vs `runTransaction` in Firestore.**

> "`writeBatch` groups writes into one atomic commit, but it can't read first. `runTransaction` reads and writes atomically: if a document it read changes before it commits, Firestore runs the function again with fresh data. I use a batch for the Excel import and the admin bootstrap (no reads needed), and transactions for borrow and return, where I must read the book's status before writing."

---

**Q87: What's `serverTimestamp()` and when would you NOT use it?**

> "It's a Firestore sentinel that resolves to the server's timestamp when written. I wouldn't use it when the timestamp needs to be a specific user-selected value — like the borrow date picked in the dialog, where I use `Timestamp.fromDate(new Date(borrowDate))`."

---

**Q88: How does `signInWithPopup` differ from `signInWithRedirect`?**

> "Popup opens a new browser window for OAuth. Redirect navigates the current page to Google's consent screen and back. Popup is smoother UX on desktop but can be blocked by popup blockers. Redirect works better on mobile. I chose popup for simplicity — and `reauthenticateWithPopup` reuses the same flow before account deletion."

---

**Q89: Explain the `cleanup` pattern in your useEffect.**

> "In AuthContext: `return unsubscribe;` — the `onAuthStateChanged` listener returns an unsubscribe function. React calls this when the component unmounts, preventing memory leaks from the Firebase listener. In data-fetching effects I return `() => { cancelled = true; }` so a slow response can't set state on a component that's gone."

---

**Q90: What is `{ merge: true }` doing in `setDoc`?**

> "Without `merge`, `setDoc` replaces the entire document. With `merge: true`, it only updates the specified fields and leaves existing fields untouched. Example: updating just `displayName` without overwriting `isAdmin`."

---

### Section G: System Design & Architecture (10 Questions)

---

**Q91: If you added a notification system, how would you design it?**

> "I'd use Firestore's `onSnapshot` for real-time notifications. Create a `notifications` collection with documents like `{ userId, message, read, createdAt }`, readable only by that user in the rules. On the client, a listener filtered by `userId` drives a badge on the Navbar. For push notifications, I'd add Firebase Cloud Messaging (FCM)."

---

**Q92: How would you add book reviews/ratings?**

> "New `reviews` subcollection under each book: `books/{bookId}/reviews/{reviewId}`. Each review has `userId`, `rating` (1-5), `comment`, `createdAt`. Rules: a user can only write a review with their own `userId`. I'd aggregate the average rating into the book document using a Cloud Function triggered on review writes."

---

**Q93: How would you implement search across 10,000 Marathi books?**

> "Firestore's native querying doesn't support full-text search. Options: (1) Algolia with Firebase Extensions for instant, fuzzy search. (2) Typesense as a self-hosted alternative. (3) For simple prefix matching: `where('title', '>=', query)` + `where('title', '<=', query + '\uf8ff')` — but this only does prefix, not contains."

---

**Q94: How would you add image uploads for book covers?**

> "Firebase Storage for storing images, with Storage rules so only admins upload. On upload, generate a download URL and store it in the book document. Consider Cloud Functions to auto-generate thumbnails. The current CSS cloth covers would stay as the fallback for books without a photo."

---

**Q95: If the user count grew to 10,000, what architectural changes would you make?**

> "1. Firebase Auth custom claims for the admin role, so rules don't spend a `get()` on the user document for every request. 2. Cloud Functions for admin-only operations like deleting a user's login. 3. Pagination on all lists. 4. App Check to stop scripted abuse. 5. Rate limiting on write-heavy paths. 6. Budget alerts, since Firestore cost grows with reads."

---

**Q96: How did you make the borrow/return flow atomic?**

> "With `runTransaction`:
> ```javascript
> await runTransaction(db, async (t) => {
>   const snap = await t.get(bookRef);
>   if (snap.data().status !== 'available') throw new Error('Someone just borrowed this book.');
>   t.update(bookRef, { status: 'borrowed', currentTransactionId: txnRef.id, ... });
>   t.set(txnRef, { bookId, userId, isReturned: false, ... });
> });
> ```
> And I made it a server-side guarantee too: the rules refuse a borrow unless the same write creates the matching loan, so even a client that skips the transaction can't break consistency."

---

**Q97: How would you add email notifications for overdue books?**

> "A scheduled Cloud Function (cron): run daily, query active transactions with `dueDate` before today, and send emails via SendGrid or Firebase's Trigger Email extension. Store a `remindedAt` field to avoid duplicate emails."

---

**Q98: How would you implement multi-tenancy (multiple libraries)?**

> "Firestore subcollections: `libraries/{libraryId}/books/{bookId}`, with each library's own settings and admin list. Rules check membership of the library in the path. Users get a `libraryIds` array for cross-library access. Subcollections keep queries and rules simpler than a `libraryId` field on every document."

---

**Q99: What's your testing strategy?**

> "Already in place: (1) **Unit tests** (Vitest) for the pure logic in `src/lib` — due dates around midnight in India time, fines, Excel parsing with Marathi headers, name matching. (2) **Rules tests**: the real services run against the real `firestore.rules` in the Firestore emulator, signed in as different users, including two members borrowing the same book at once. Next I'd add component tests with React Testing Library and one Playwright E2E test for login → borrow → return."

---

**Q100: Design a backup/recovery strategy for the Firestore data.**

> "1. **Scheduled exports**: Firestore managed export to Cloud Storage, daily, via a scheduled Cloud Function. 2. **Admin Excel export**: already implemented — every loan, return and fine to `.xlsx`. 3. **Point-in-time recovery**: Firestore PITR (up to 7 days, on the Blaze plan). 4. **Rules in git**: `firestore.rules` and `firestore.indexes.json` are versioned, so the database's configuration can be redeployed anytime."

---

### Section H: Behavioral & Scenario Questions (5 Questions)

---

**Q101: A user reports they borrowed a book but it still shows as available. How would you debug?**

> "1. Was the borrow actually saved? Check the book document in the Firebase console for `status: 'borrowed'` and its `currentTransactionId`. 2. If it's saved, it's display staleness: the book list is cached for up to 5 minutes per tab, so another member's screen can lag — a reload fixes it, and the borrow transaction prevents anyone else from taking the book. 3. If it's not saved, look for the toast error: 'Someone just borrowed this book' means they lost a race; a permission error means a rule refused it."

---

**Q102: The Excel import is taking too long for 800 books. How would you speed it up?**

> "It's already batched: `addBooksBulk` writes 500 books per `writeBatch`, so 800 books is two commits instead of 800 round-trips. If it were still slow, the next step would be committing batches in parallel with `Promise.all` within rate limits — at the cost of less clear progress and partial-failure reporting."

---

**Q103: A member accidentally borrows the wrong book. What happens?**

> "They can return it themselves straight away from My books → 'Return book'. Since it's not overdue, the fine is ₹0 and the rules accept the return. An admin can also mark it returned from the Transactions page."

---

**Q104: An interviewer asks: 'Your client-side API key is exposed. Isn't that insecure?'**

> "Firebase API keys are not secret — they're project identifiers, like a URL. They don't grant write access by themselves. Security comes from: (1) Firebase Auth (only authenticated users can interact). (2) Firestore Security Rules (server-side, can't be bypassed) — in my app they check every borrow, return and role change. (3) App Check (optional, verifies requests come from your app). The API key being visible in client code is by design."

---

**Q105: An interviewer asks: 'Show me the live demo.' What do you do?**

> "Open the Vercel deployment URL. Show: (1) Login page with Google OAuth. (2) Catalog with 800+ books, search by Marathi title. (3) Borrow flow with the dialog and return date. (4) My Books with due dates. (5) Admin dashboard with stats and overdue list. (6) Settings → Import from Excel. (7) Dark/light mode toggle. (8) Mobile view with the bottom tab bar."

---

### Section I: Concurrency, Security Hardening & Audit (5 Questions)

---

**Q106: What happens if two members try to borrow the same book at the same moment?**

> "Exactly one gets it. `borrowBook` runs in a Firestore transaction: it reads the book, checks it's `available`, then writes. Firestore transactions use optimistic concurrency — if the book changes between the read and the commit, the transaction runs again with fresh data. The second member's retry sees `borrowed` and gets 'Someone just borrowed this book'. Independently, the rules refuse any member borrow unless the stored status is `available`. I have an emulator test that fires two borrows with `Promise.allSettled` and asserts exactly one succeeds."

---

**Q107: Why recompute the fine in the rules if the client already computes it?**

> "Because the client is untrusted. A member could open the console and write `fineAmount: 0` on a late return. The rules compute 'is `request.time` past the end of the due day in India time?' with their own `dayEnd()` and accept only the matching amount, `returnedAt == request.time`, and `finePaid == (fine == 0)`. The client and server use the same formula, so honest clients never notice — except a phone with a badly wrong clock right around a due date, which gets a permission error."

---

**Q108: You cache the book list for 5 minutes. Isn't stale data dangerous?**

> "For display, a short delay is acceptable; for correctness it can't hurt, because every write is checked on the server. The worst case is that a member sees 'Available' for a book someone borrowed 2 minutes ago, clicks Borrow, and the transaction tells them it's gone. I marked it in the code as a deliberate shortcut with its limit. The cache is dropped after this tab's own writes — *after* the write finishes, so a fetch during the write can't store the old list."

---

**Q109: You audited your own codebase. What did you find and fix?**

> "The biggest ones: (1) every page visit read all 800 books, which could exhaust the free daily quota — fixed with a cache, count queries and targeted queries. (2) Google sign-in silently removed members' passwords because their email wasn't verified — fixed with a verification email on signup. (3) Account deletion could delete the profile and then fail to delete the login — fixed by re-authenticating first. (4) A rule let any member delete names from the invite list — I removed the invite system entirely and made signup open. (5) Catalog filters reset after a borrow — fixed by deriving the list with `useMemo`. Plus a vulnerable SheetJS version, member names committed to git, and about 450 lines of dead code."

---

**Q110: How do you deploy a change that touches both the rules and the website?**

> "Carefully, because they deploy separately: rules with the Firebase CLI, the site with Vercel. When I removed the invite collections, I deployed the rules first, and for a few minutes the still-live old site's setup page failed with 'Missing or insufficient permissions' because it read invites. The lesson: if new rules *remove* access the old site needs, deploy the website first, or ship rules that allow both versions for a while."

---

## 14. Weaknesses & How To Defend Them

| Weakness | Defense |
|---|---|
| **No pagination** | "800 books fit in memory fine, and the list is cached to keep reads down. At scale, I'd add cursor-based pagination with `startAfter()` and `limit()`." |
| **Catalog can lag up to 5 minutes for other members' borrows** | "A deliberate trade-off for read cost. Borrowing is still checked in a transaction, so it can never double-lend." |
| **Admin can't delete another member's login** | "The client SDK can't do it. It needs the Admin SDK in a Cloud Function, which I'd add." |
| **A wrong phone clock can block a member's return** | "The rules recompute the fine with the server clock. Rare in practice; the fix would be a friendlier error message pointing at the date/time setting." |
| **`window.confirm` instead of custom modals** | "Quick MVP choice. The borrow flow already uses a native `<dialog>`; I'd reuse that pattern for confirmations." |
| **Re-importing a file duplicates books without a number** | "Duplicates are detected by book number. Rows without one have no key to compare on; I'd require numbers or match on title + author." |
| **Name-based contributor matching** | "Only a fallback now — books get `contributorUid` once the owner joins, and the uid is authoritative." |
| **No input validation library** | "Firestore has no injection risk, React escapes output, and the rules validate what matters (status, dates, fines, roles). I'd add Zod for nicer form errors." |

---

## 15. Cheat Sheet

### Quick Recall: Technologies

```
React 19 + Vite 8 + React Router 7 + Tailwind CSS 4 + lucide-react
Firebase Auth + Cloud Firestore + Security Rules + SheetJS (xlsx 0.20.3)
Vitest (unit) + Firestore emulator (rules tests)
Deployed on Vercel with SPA fallback routing; rules via Firebase CLI
```

### Quick Recall: Collections

```
books              → 800+ documents (title, author, status, borrowedBy, currentTransactionId...)
transactions       → borrow/return log (bookId, userId, dueDate, isReturned, fineAmount, finePaid...)
users              → profiles (email, displayName, phoneNumber, isAdmin, language)
settings/global    → loanDays, fineAmount, libraryName, contactNumber
settings/bootstrap → one-time "library has an admin" marker
ownerPhones/{phone} → owner names for that phone (admin-entered)
```

### Quick Recall: Key Numbers

```
800+ books · 19+ members · 90-day loan (default) · ₹20 flat fine (default)
500 Firestore batch limit · 5-minute books cache · 6 VITE_ environment variables
7 routes · 3 services · 3 contexts · 3 composite indexes
26 unit tests · 14 rules tests
```

### Quick Recall: Key Design Patterns

```
Service Layer      → Pages never call Firestore directly
Pure lib/          → Dates, fines, Excel parsing — unit-tested, no Firebase
Security Rules     → The real RBAC and validation (no backend server)
runTransaction     → Atomic borrow/return, safe under concurrency
Context API        → Auth + Theme + Toast global state
PrivateRoute       → Route guard: login → profile error → profile complete → admin
Read-time fines    → Computed on fetch; recorded on return; verified by rules
Derived state      → Catalog filter list via useMemo, not stored
Read-cost control  → Books cache, count query, targeted queries
CSS Variables      → Dark/light theme without re-renders
Denormalization    → bookTitle/userName in transactions, borrowedByName on books
```

### Quick Recall: Resume Bullet Points Explained

| Resume Claim | Where It Lives in Code |
|---|---|
| "800+ books with Marathi metadata" | `Catalog.jsx` renders books; `lib/excelImport.js` detects Marathi headers |
| "Deployed on Vercel" | `vercel.json` for SPA routing |
| "Role-based access (Admin/User)" | `firestore.rules` (enforced) + `PrivateRoute` in `App.jsx` (UI) |
| "Real-time borrow/return tracking" | `borrowBook()` / `returnBook()` transactions in `bookService.js` |
| "Admin dashboard" | `AdminDashboard` in `Dashboard.jsx` |
| "Bulk Excel import" | `handleFileUpload()` in `pages/settings/BooksTab.jsx` + `addBooksBulk()` |
| "Batch deletion" | `bulkDeleteBooks()` in `bookService.js` with `writeBatch` |
| "Tested" | `src/lib/*.test.js` + `src/services/firestoreRules.test.js` |

---

> [!TIP]
> **Final advice**: Before any interview, open the live demo and practice a 2-minute walkthrough. Show login → catalog → borrow → admin dashboard → Excel import → dark mode. Then be ready to open `firestore.rules` and explain one rule — that's what shows you understand security without a backend.
