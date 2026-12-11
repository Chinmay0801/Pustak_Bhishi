// Runs the real services against firestore.rules in the Firestore emulator.
// `npm run test:rules` (needs Java 21+); skipped by a plain `npm test`.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { initializeApp } from 'firebase/app';
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, updateDoc, getDocs, collection,
  runTransaction, writeBatch, serverTimestamp, Timestamp,
} from 'firebase/firestore';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const PROJECT = process.env.GCLOUD_PROJECT || 'demo-pustak';
const current = vi.hoisted(() => ({ db: null }));
vi.mock('../firebase', () => ({ get db() { return current.db; }, auth: { currentUser: null } }));

const dbs = {};
function dbAs(uid) {
  if (!dbs[uid]) {
    dbs[uid] = getFirestore(initializeApp({ projectId: PROJECT, apiKey: 'x' }, uid));
    const [host, port] = HOST.split(':');
    // 'owner' bypasses the rules (for seeding).
    connectFirestoreEmulator(dbs[uid], host, Number(port), { mockUserToken: uid === 'owner' ? 'owner' : { sub: uid } });
  }
  return dbs[uid];
}
const as = (uid) => { current.db = dbAs(uid); };
const seed = (path, data) => setDoc(doc(dbAs('owner'), path), data);
const read = async (path) => (await getDoc(doc(dbAs('owner'), path))).data();
const denied = (promise) => expect(promise).rejects.toMatchObject({ code: 'permission-denied' });
const daysFromNow = (n) => Timestamp.fromMillis(Date.now() + n * 864e5);

async function seedLoan({ due = daysFromNow(-5), linked = true } = {}) {
  await seed('books/b1', { title: 'T', status: 'borrowed', borrowedBy: 'member', dueDate: due, ...(linked && { currentTransactionId: 't1' }) });
  await seed('transactions/t1', { bookId: 'b1', userId: 'member', borrowedAt: daysFromNow(-95), dueDate: due, returnedAt: null, isReturned: false });
}

describe.skipIf(!HOST)('firestore.rules', () => {
  let books, users;

  beforeEach(async () => {
    await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
    books = await import('./bookService');
    users = await import('./userService');
    await seed('settings/bootstrap', { by: 'admin' });
    await seed('settings/global', { loanDays: 90, fineAmount: 20 });
    await seed('users/admin', { isAdmin: true, displayName: 'Admin', phoneNumber: '1' });
    await seed('users/member', { isAdmin: false, displayName: 'Member', phoneNumber: '2' });
    await seed('books/b1', { title: 'T', status: 'available' });
    as('member');
  });

  it('member borrows and returns on time', async () => {
    const { id } = await books.borrowBook('b1', 'T', 'member', 'Member');
    expect(await read('books/b1')).toMatchObject({ status: 'borrowed', currentTransactionId: id });
    expect(await books.returnBook('b1', id)).toBe(0);
    expect(await read('books/b1')).toMatchObject({ status: 'available', borrowedBy: null });
    expect(await read(`transactions/${id}`)).toMatchObject({ isReturned: true, finePaid: true });
  });

  it('admin borrows, and returns for a member with the fine collected', async () => {
    as('admin');
    const { id } = await books.borrowBook('b1', 'T', 'admin', 'Admin');
    await books.returnBook('b1', id);
    await seedLoan();
    expect(await books.returnBook('b1', 't1', { markFinePaid: true })).toBe(20);
    expect(await read('transactions/t1')).toMatchObject({ fineAmount: 20, finePaid: true });
  });

  it.each([[20, false], [0, true], [50, false]])('member returns late with the fine set to %i', async (fineAmount, finePaid) => {
    await books.getActiveTransactions('member'); // fills the session cache with the old fine
    await seed('settings/global', { loanDays: 90, fineAmount });
    await seedLoan();
    expect(await books.returnBook('b1', 't1')).toBe(fineAmount);
    expect(await read('transactions/t1')).toMatchObject({ fineAmount, finePaid });
  });

  it('borrow follows a loan period changed since the page opened', async () => {
    await seed('settings/global', { loanDays: 7, fineAmount: 20 });
    await books.borrowBook('b1', 'T', 'member', 'Member');
    expect((await read('books/b1')).dueDate.toMillis()).toBeLessThan(daysFromNow(8).toMillis());
  });

  it('no fine later on the due day itself', async () => {
    // Start of today in India: already past, but today is still the due day.
    const ist = 5.5 * 36e5;
    const due = Timestamp.fromMillis(Math.floor((Date.now() + ist) / 864e5) * 864e5 - ist);
    await seedLoan({ due });
    expect(await books.returnBook('b1', 't1')).toBe(0);
  });

  it('returns older loans with no currentTransactionId, and deleted books', async () => {
    await seedLoan({ linked: false });
    await books.returnBook('b1', 't1');
    expect((await read('books/b1')).status).toBe('available');
    await seed('transactions/t2', { bookId: 'gone', userId: 'member', borrowedAt: daysFromNow(-1), dueDate: daysFromNow(5), isReturned: false });
    await books.returnBook('gone', 't2');
  });

  it('refuses borrowing without a loan record or with a far due date', async () => {
    const db = dbAs('member');
    const borrow = (due) => ({ status: 'borrowed', borrowedBy: 'member', dueDate: due, currentTransactionId: 'x' });
    await denied(updateDoc(doc(db, 'books/b1'), borrow(daysFromNow(30))));
    const batch = writeBatch(db);
    batch.update(doc(db, 'books/b1'), borrow(daysFromNow(3650)));
    batch.set(doc(db, 'transactions/x'), { bookId: 'b1', userId: 'member', dueDate: daysFromNow(3650), isReturned: false });
    await denied(batch.commit());
  });

  it('refuses half returns and a dodged fine', async () => {
    await seedLoan();
    const db = dbAs('member');
    const free = { status: 'available', borrowedBy: null, currentTransactionId: null };
    const close = { isReturned: true, returnedAt: serverTimestamp(), fineAmount: 20, finePaid: false };
    await denied(updateDoc(doc(db, 'books/b1'), free));
    await denied(updateDoc(doc(db, 'transactions/t1'), close));
    await denied(runTransaction(db, async (t) => {
      t.update(doc(db, 'books/b1'), free);
      t.update(doc(db, 'transactions/t1'), { ...close, fineAmount: 0, finePaid: true });
    }));
  });

  it('a stranger cannot read profiles or invite phones', async () => {
    await seed('inviteContacts/i1', { phone: '98' });
    const db = dbAs('stranger');
    await denied(getDoc(doc(db, 'users/member')));
    await denied(getDocs(collection(db, 'users')));
    await denied(getDoc(doc(db, 'inviteContacts/i1')));
    await denied(getDocs(collection(db, 'inviteContacts')));
    expect((await getDoc(doc(db, 'users/stranger'))).exists()).toBe(false); // own profile: allowed
    as('admin');
    expect(await users.getAllUsers()).toHaveLength(2);
  });

  it('only the very first user can become admin', async () => {
    as('stranger');
    expect(await users.canBootstrapAdmin()).toBe(false);
    await denied(setDoc(doc(dbAs('stranger'), 'users/stranger'), { isAdmin: true }));
    await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
    await seed('users/admin', { isAdmin: true });
    expect(await users.canBootstrapAdmin()).toBe(false); // an admin exists, marker not written yet
    await seed('users/admin', { isAdmin: false });
    expect(await users.canBootstrapAdmin()).toBe(true);
    await users.bootstrapFirstAdmin('stranger', { displayName: 'S' });
    expect((await read('users/stranger')).isAdmin).toBe(true);
  });

  it('invite phones stay admin-only, old ones are moved, and claiming cleans up', async () => {
    await seed('pendingInvites/old', { name: 'Old', phone: '111' });
    as('admin');
    await users.addPendingInvite('New', '222');
    await users.addPendingInvite('No phone');
    const invites = await users.getInvitesWithPhones();
    expect(Object.fromEntries(invites.map((i) => [i.name, i.phone]))).toEqual({ Old: '111', New: '222', 'No phone': '' });

    as('stranger');
    expect((await users.getPendingInvites()).every((i) => !('phone' in i))).toBe(true);
    await users.claimInvite('stranger', 'old', { phoneNumber: '333' });
    expect(await read('users/stranger')).toMatchObject({ displayName: 'Old', phoneNumber: '333' });
    expect(await read('pendingInvites/old')).toBeUndefined();
    expect(await read('inviteContacts/old')).toBeUndefined();

    as('admin');
    for (const i of await users.getInvitesWithPhones()) await users.deletePendingInvite(i.id);
    expect((await getDocs(collection(dbAs('owner'), 'inviteContacts'))).size).toBe(0);
  });
});
