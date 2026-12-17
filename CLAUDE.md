# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

Pustak Bhishi is a React SPA (Vite) for managing a Marathi library of 800+ books, backed directly by Firebase (Auth + Firestore) with no custom backend server — all data access happens client-side through the Firebase JS SDK.

## Commands

```bash
npm run dev       # Start Vite dev server
npm run build     # Production build to dist/
npm run lint      # ESLint over the whole repo
npm run preview   # Preview a production build locally
npm test          # Vitest — pure logic in src/lib (fines, Excel parsing, member matching)
npm run test:rules # firestore.rules + services against the Firestore emulator (needs firebase CLI and Java 21+)
firebase deploy --only firestore:rules,firestore:indexes   # project: pustakbhishi-152e3 (.firebaserc)
```

## Architecture

**Data layer**: `src/firebase.js` initializes the Firebase app from `VITE_FIREBASE_*` env vars and exports `auth`/`db`. All Firestore access is centralized in `src/services/*.js` — pages never call Firestore directly:
- `bookService.js` — books & transactions collections (borrow/return, bulk delete, fine calculation). `getBooks()` is cached per tab for 5 minutes (each book is a billed read) and dropped after any book write; use `countBooks()` / targeted queries instead of loading all books for one number
- `userService.js` — `users` collection, first-admin bootstrap, and `ownerPhones/{10-digit phone}` = `{ names }` (admin-entered phones for Excel owner names; members may `get` one, only admins list/write)
- `settingsService.js` — `settings/global` doc for library-wide config, incl. loan policy (`loanDays`, `fineAmount`; `getLoanPolicy()` caches it)

Pure logic lives in `src/lib/` (`loanPolicy.js`, `excelImport.js`, `members.js`, `digits.js` — Marathi→English digits, `normPhone` = last 10 digits) with Vitest tests alongside. `firestore.rules` is the real access control — client-side `isAdmin` checks are UI only.

**Auth/profile flow**: `src/context/AuthContext.jsx` wraps the app and exposes `currentUser` (Firebase Auth user) and `userProfile` (the Firestore `users/{uid}` doc, which carries `isAdmin`, `displayName`, `phoneNumber`). `App.jsx`'s `PrivateRoute` gates on both: unauthenticated → `/login`; authenticated but missing `displayName`/`phoneNumber` → `/setup-profile`; `requireAdmin` routes check `userProfile.isAdmin`.

**Member onboarding**: anyone can create an account. A new signup lands on `SetupProfile.jsx` and enters their own name and phone. Only when no admin exists and the `settings/bootstrap` marker is absent does the first user become admin (`bootstrapFirstAdmin` writes the marker in the same batch; rules enforce it once). Any admin sign-in writes the marker if missing. Signup sends a verification email: Firebase drops an unverified password when the same email later signs in with Google. A failed profile read sets `profileError` (retry screen), never a null profile.

**Role-based page rendering**: Several pages branch entirely on `userProfile.isAdmin` rather than having separate routes — e.g. `Dashboard.jsx` renders `MemberDashboard` vs `AdminDashboard` from one exported component, and `Settings.jsx` (despite the name) is the general admin console, a shell over `src/pages/settings/{Profile,Books,Members,Config}Tab.jsx`; it loads shared admin data and backfills `books.contributorUid` from contributor names.

**Excel import (Marathi headers)**: Bulk book import (`src/pages/settings/BooksTab.jsx`, parsing in `src/lib/excelImport.js`) lazy-loads `xlsx` to parse an uploaded workbook, locates the header row heuristically (first row with multiple non-empty string cells), then matches columns by substring against both Marathi and English header variants (e.g. `नाव`/`name`/`title`, `लेखक`/`author`, `नंबर`/`number`, `किंमत`/`price`, `भिशी`/`owner`/`contributor`). Duplicate `bookNumber`s are skipped; contributors are linked to members by name (`linkContributors`). `Data/Book_Data_final.xlsx` (local only, gitignored: member names) is the legacy source workbook this format is derived from.

**Borrow/return & fines**: `borrowBook`/`returnBook` in `bookService.js` run as Firestore transactions over the book doc and its `transactions` doc (borrow fails if the book isn't available). Active-loan fines are computed at read time (`computeLoanStatus`): flat `fineAmount` once the due day is over in India time (`dayEnd` in `loanPolicy.js`, mirrored in `firestore.rules`). On return the fine is recorded as `fineAmount`; a member's own return leaves `finePaid: false` if overdue, admins pass `markFinePaid: true` or use `markFinePaid()` later (Transactions page). Admins enter loans from the old paper register (Settings → Books → Record a loan, `RecordLoanForm.jsx`) with real dates; a borrower not yet signed up is stored as `userId: null` + `borrowerPhone`, and `claimLoans` (run from `AuthContext` at login) hands those loans to the member whose profile phone matches. Profile phones are saved as 10 digits for that rule.

**Member linkage**: books carry `contributor` (name text) and `contributorUid`. A member sees their books immediately via `getBooksContributedBy` (uid, their name, or owner names stored under their phone in `ownerPhones`); admin page loads backfill `contributorUid` (`linkContributors`: phone first, then unique name match). Phone is required (10 digits) at signup.

**Adding books**: admins (Settings → Books) and members (My books → Contributed, owner fixed to themselves; rules `isOwnBookByMember`) use `src/components/AddBookForm.jsx`. A blank number gets the next free one. Book numbers are stored in English digits; `getBooks` converts older Marathi-digit numbers on read, and searches accept either.

**Styling**: Tailwind CSS v4 (via `@tailwindcss/postcss`), light and dark. Colors are CSS variables in `src/index.css` mapped to short classes (`bg-surface`, `text-soft`, `border-line`, `text-danger`); use those, not raw Tailwind colors. Shared class strings and date/loan text are in `src/components/styles.js`, shared pieces (book `Cover`, `DueStamp`, `Stats`, `Tabs`) in `src/components/ui.jsx`. Messages go through `useToast()`, icons come from `lucide-react`, fonts are Mukta and Tiro Devanagari Marathi (`font-title`, book titles only).

## Known open issues (`Data/Issues.txt`)

- Switching from Google sign-in to email/password for the same account throws `auth/invalid-credential` (accounts made before signup sent a verification email; they can add a password again in Settings).
- Catalog search can show duplicate-looking entries for books with the same name.
- Member list/profile should surface per-member borrow history and total donated books, not just contact info — not yet implemented.
