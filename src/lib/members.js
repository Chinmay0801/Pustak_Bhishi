// Linking books to members. Books carry `contributor` (display text, from
// Excel) and, once linked, `contributorUid`. The uid is authoritative; the
// name match is only a fallback for books not linked yet.

export function normName(name) {
  return (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

// ownerNames: other spellings the admin saved under this member's phone.
export function isContributedBy(book, user, ownerNames = []) {
  if (!user) return false;
  if (book.contributorUid) return book.contributorUid === user.uid;
  const owner = normName(book.contributor);
  return !!owner && [user.displayName, ...ownerNames].some((n) => normName(n) === owner);
}

// Unique user whose displayName matches `name`; null if none or ambiguous.
export function matchUserByName(name, users) {
  const n = normName(name);
  if (!n) return null;
  const hits = users.filter((u) => normName(u.displayName) === n);
  return hits.length === 1 ? hits[0] : null;
}

// The name to show for one person known by several spellings: English
// (Latin letters) over Marathi, then a capitalised one ("Mansi Dhotre" over
// "manasi dhotre").
export function preferredName(names) {
  const score = (n) => (/[A-Za-z]/.test(n) ? 2 : 0) + (/^[A-Z]/.test(n) ? 1 : 0);
  return [...names].sort((a, b) => score(b) - score(a))[0];
}
