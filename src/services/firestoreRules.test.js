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

  it('a member cannot borrow a book they own', async () => {
    await seed('books/b1', { title: 'T', status: 'available', contributorUid: 'member' });
    await denied(books.borrowBook('b1', 'T', 'member', 'Member'));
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

  it('a stranger cannot read other profiles', async () => {
    const db = dbAs('stranger');
    await denied(getDoc(doc(db, 'users/member')));
    await denied(getDocs(collection(db, 'users')));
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

  it('two members borrowing the same book at once: exactly one gets it', async () => {
    await seed('users/member2', { isAdmin: false, displayName: 'Member 2', phoneNumber: '3' });
    const results = await Promise.allSettled([
      books.borrowBook('b1', 'T', 'member', 'Member'),
      books.borrowBook('b1', 'T', 'member', 'Member'),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    // Even a hand-written write can't take a book that is out.
    const db = dbAs('member2');
    const batch = writeBatch(db);
    batch.update(doc(db, 'books/b1'), { status: 'borrowed', borrowedBy: 'member2', dueDate: daysFromNow(5), currentTransactionId: 'y' });
    batch.set(doc(db, 'transactions/y'), { bookId: 'b1', userId: 'member2', dueDate: daysFromNow(5), isReturned: false });
    await denied(batch.commit());
  });

  it('a member can add their own book, but not for someone else or already on loan', async () => {
    const db = dbAs('member');
    const own = { title: 'Mine', author: 'A', bookNumber: '900', price: '', contributor: 'Member', contributorUid: 'member', status: 'available' };
    await books.addBook(own);
    expect((await getDocs(collection(dbAs('owner'), 'books'))).docs.some((d) => d.data().title === 'Mine')).toBe(true);
    await denied(books.addBook({ ...own, contributorUid: 'admin' }));
    await denied(books.addBook({ ...own, status: 'borrowed' }));
    await denied(books.addBook({ ...own, borrowedBy: 'member' }));
    await denied(setDoc(doc(db, 'books/x'), { ...own, createdAt: serverTimestamp(), title: '' }));
  });

  it('owner phones: admin writes, a member reads one number but cannot list them all', async () => {
    as('admin');
    await users.setOwnerPhone('Sujata Bhave', '9876543210', '');
    as('member');
    expect(await users.getOwnerNames('9876543210')).toEqual(['Sujata Bhave']);
    await denied(getDocs(collection(dbAs('member'), 'ownerPhones')));
    await denied(users.setOwnerPhone('Member', '1111111111', ''));
  });

  it("a member signing up with an owner's phone sees that owner's books, and the admin links them", async () => {
    await seed('books/s1', { title: 'S', contributor: 'Sujata Bhave', status: 'available', bookNumber: '१२' });
    await seed('ownerPhones/9876543210', { names: ['Sujata Bhave'] });
    await seed('users/sujata', { displayName: 'Sujata', phoneNumber: '+91 98765 43210' });
    as('sujata');
    const mine = await books.getBooksContributedBy({ uid: 'sujata', displayName: 'Sujata', phoneNumber: '+91 98765 43210' });
    expect(mine.map((b) => [b.id, b.bookNumber])).toEqual([['s1', '12']]);

    as('admin');
    const all = await users.getAllUsers();
    expect(await books.linkContributors([{ id: 's1', contributor: 'Sujata Bhave' }], all, await users.getOwnerPhones())).toBe(1);
    expect((await read('books/s1')).contributorUid).toBe('sujata');
  });

  it('admin records a paper loan for someone not yet joined; only they can claim it', async () => {
    as('member');
    await denied(books.borrowBook('b1', 'T', null, 'Neha', null, { borrowerPhone: '9123456789' }));
    as('admin');
    const due = new Date(Date.now() - 3 * 864e5);
    await books.borrowBook('b1', 'T', null, 'Neha', '2026-01-01', { dueDate: due, borrowerPhone: '9123456789' });
    expect(await read('books/b1')).toMatchObject({ status: 'borrowed', borrowedBy: null, borrowedByName: 'Neha' });

    as('member');
    await denied(books.claimLoans('member', 'Member', '9123456789'));

    await seed('users/neha', { displayName: 'Neha', phoneNumber: '9123456789' });
    as('neha');
    expect(await books.claimLoans('neha', 'Neha', '9123456789')).toBe(1);
    expect(await read('books/b1')).toMatchObject({ borrowedBy: 'neha' });
    const [loan] = await books.getActiveTransactions('neha');
    expect(loan).toMatchObject({ userName: 'Neha', isOverdue: true });
    expect(await books.returnBook('b1', loan.id)).toBe(20);
  });

  it('anyone signed in can create their own plain profile, but not as admin', async () => {
    as('newbie');
    await users.updateUserProfile('newbie', { displayName: 'New', phoneNumber: '4', isAdmin: true });
    expect(await read('users/newbie')).toEqual({ displayName: 'New', phoneNumber: '4' });
    await denied(updateDoc(doc(dbAs('newbie'), 'users/newbie'), { isAdmin: true }));
  });
});
