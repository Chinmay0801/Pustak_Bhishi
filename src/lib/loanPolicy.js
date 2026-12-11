// Pure loan/fine logic shared by services, pages, and tests.
// The policy lives in settings/global (loanDays, fineAmount); these are the
// fallbacks used when that doc is missing or doesn't set them.
export const DEFAULT_LOAN_POLICY = { loanDays: 90, fineAmount: 20 };

const DAY_MS = 24 * 60 * 60 * 1000;

export function toDate(value) {
  if (!value) return null;
  return value.toDate ? value.toDate() : new Date(value);
}

export function normalizePolicy(settings) {
  const loanDays = Number(settings?.loanDays);
  const fineAmount = Number(settings?.fineAmount);
  return {
    loanDays: Number.isFinite(loanDays) && loanDays > 0 ? loanDays : DEFAULT_LOAN_POLICY.loanDays,
    fineAmount: Number.isFinite(fineAmount) && fineAmount >= 0 ? fineAmount : DEFAULT_LOAN_POLICY.fineAmount,
  };
}

// Last millisecond of the India calendar day containing `date`. The library runs
// on India time; firestore.rules (dayEnd) uses the same fixed offset.
const IST_MS = 5.5 * 60 * 60 * 1000;
export function dayEnd(date) {
  return new Date((Math.floor((date.getTime() + IST_MS) / DAY_MS) + 1) * DAY_MS - IST_MS - 1);
}

// Today's India date as yyyy-mm-dd, for date inputs.
export function todayIST(now = new Date()) {
  return new Date(now.getTime() + IST_MS).toISOString().split('T')[0];
}

export function computeDueDate(borrowDate, policy = DEFAULT_LOAN_POLICY) {
  return dayEnd(new Date(borrowDate.getTime() + policy.loanDays * DAY_MS));
}

// Returned by the end of the due day? (For returned loans.)
export function returnedOnTime(txn) {
  const returned = toDate(txn.returnedAt);
  const due = toDate(txn.dueDate);
  return !!returned && !!due && returned <= dayEnd(due);
}

// Loan status for a transaction (or a borrowed book doc) at `now`.
// Active loans: overdue once the due day is over, fine = policy.fineAmount (flat).
// Returned loans: owe whatever fine was recorded at return time and not yet paid.
export function computeLoanStatus(txn, policy = DEFAULT_LOAN_POLICY, now = new Date()) {
  if (txn.isReturned) {
    const fineDue = txn.finePaid ? 0 : Number(txn.fineAmount) || 0;
    return { daysBorrowed: 0, daysLeft: 0, daysOverdue: 0, isOverdue: false, fineDue };
  }

  const borrowed = toDate(txn.borrowedAt);
  if (!borrowed) {
    return { daysBorrowed: 0, daysLeft: policy.loanDays, daysOverdue: 0, isOverdue: false, fineDue: 0 };
  }

  // dayEnd again: loans saved before this rule have a dueDate of 5:30 am.
  const due = dayEnd(toDate(txn.dueDate) ?? computeDueDate(borrowed, policy));
  const daysBorrowed = Math.floor((now - borrowed) / DAY_MS);
  const isOverdue = now > due;
  return {
    daysBorrowed,
    daysLeft: isOverdue ? 0 : Math.floor((due - now) / DAY_MS),
    daysOverdue: isOverdue ? Math.ceil((now - due) / DAY_MS) : 0,
    isOverdue,
    fineDue: isOverdue ? policy.fineAmount : 0,
  };
}

// Fine to record on a transaction at the moment it is returned.
export function fineAtReturn(txn, policy = DEFAULT_LOAN_POLICY, now = new Date()) {
  return computeLoanStatus({ ...txn, isReturned: false }, policy, now).fineDue;
}
