import { useState, useEffect, useMemo, useRef } from 'react';
import { Search, Trash2 } from 'lucide-react';
import { getBooks, deleteBook, borrowBook } from '../services/bookService';
import { getOwnerNames } from '../services/userService';
import { isContributedBy } from '../lib/members';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLoanPolicy } from '../hooks/useLoanPolicy';
import { computeDueDate, computeLoanStatus, todayIST } from '../lib/loanPolicy';
import { normPhone, toLatinDigits } from '../lib/digits';
import { Availability, Cover, DueStamp, Empty, Field, PageHeader, Spinner } from '../components/ui';
import { BTN_ICON, BTN_PRIMARY, BTN_SECONDARY, BTN_SMALL, INPUT, LINK, PAGE, loanText } from '../components/styles';

function BorrowModal({ book, policy, onConfirm, onCancel, loading }) {
  const today = todayIST();
  const [borrowDate, setBorrowDate] = useState(today);
  const dialog = useRef();

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="borrow-title"
      onCancel={(e) => { if (loading) e.preventDefault(); }}
      onClose={onCancel}
      className="m-auto w-[calc(100%-2rem)] max-w-md p-6 bg-surface text-ink border border-line-strong rounded-2xl shadow-[0_16px_48px_rgb(0_0_0/0.2)] backdrop:bg-black/50"
    >
      <div className="flex gap-5 mb-6">
        <Cover title={book.title} author={book.author} large />
        <div className="min-w-0">
          <h2 id="borrow-title" className="font-title text-xl leading-8 line-clamp-3">{book.title}</h2>
          <p className="text-[15px] text-soft">{book.author}</p>
          <p className="mt-4 mb-1 text-sm text-soft">Return by</p>
          {borrowDate && <DueStamp date={computeDueDate(new Date(borrowDate), policy)} />}
        </div>
      </div>

      <Field label="Borrowed on">
        <input type="date" value={borrowDate} max={today} onChange={(e) => setBorrowDate(e.target.value)} className={INPUT} />
      </Field>
      <p className="mt-3 text-sm text-muted">
        You can keep it for {policy.loanDays} days. After that a ₹{policy.fineAmount} fine applies.
      </p>

      <div className="grid grid-cols-2 gap-3 mt-6">
        <button onClick={onCancel} disabled={loading} className={BTN_SECONDARY}>Cancel</button>
        <button onClick={() => onConfirm(borrowDate)} disabled={loading || !borrowDate} className={BTN_PRIMARY}>
          {loading ? 'Borrowing…' : 'Borrow'}
        </button>
      </div>
    </dialog>
  );
}

function BookCard({ book, policy, isMine, isOwn, isAdmin, onBorrow, onDelete }) {
  const isAvailable = book.status === 'available';
  const loan = !isAvailable && book.borrowedAt ? computeLoanStatus(book, policy) : null;

  return (
    <li className="flex flex-col bg-surface border border-line rounded-xl overflow-hidden">
      <div className="relative flex justify-center py-5 bg-raised">
        <Cover title={book.title} author={book.author} large />
        {isAdmin && (
          <button
            onClick={() => onDelete(book)}
            aria-label={`Delete ${book.title}`}
            title="Delete"
            className={`absolute top-0 right-0 ${BTN_ICON} w-8! hover:text-danger!`}
          >
            <Trash2 size={18} strokeWidth={1.5} />
          </button>
        )}
      </div>

      <div className="flex flex-col flex-1 p-3 sm:p-4">
        <h2 className="font-title text-base leading-6 text-ink line-clamp-2">{book.title}</h2>
        <p className="text-sm text-soft truncate">{book.author}</p>
        <p className="mt-1 text-sm text-muted truncate tabular-nums">
          {book.bookNumber && `No. ${book.bookNumber}`}{book.bookNumber && book.contributor && ' · '}{book.contributor}
        </p>

        <div className="mt-auto pt-4">
          {isAvailable ? (
            <>
              <Availability status={book.status} />
              {isOwn
                ? <p className="mt-2 text-sm text-soft">Your book</p>
                : <button onClick={() => onBorrow(book)} className={`mt-2 w-full ${BTN_SMALL}`}>Borrow</button>}
            </>
          ) : (
            <>
              <p className="mb-2 text-sm text-soft truncate">{isMine ? 'With you' : `With ${book.borrowedByName || 'a member'}`}</p>
              {book.dueDate && <DueStamp date={book.dueDate} late={loan?.isOverdue} />}
              {loan && (loan.isOverdue || loan.daysLeft <= 10) && (
                <p className={`mt-2 text-sm ${loan.isOverdue ? 'text-danger' : 'text-soft'}`}>{loanText(loan)}</p>
              )}
            </>
          )}
        </div>
      </div>
    </li>
  );
}

export default function Catalog() {
  const [books, setBooks] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [donorFilter, setDonorFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [borrowTarget, setBorrowTarget] = useState(null);
  const [borrowLoading, setBorrowLoading] = useState(false);
  const showToast = useToast();
  const { currentUser, userProfile } = useAuth();
  const policy = useLoanPolicy();

  async function fetchBooks() {
    try {
      setLoading(true);
      setBooks(await getBooks());
    } catch (err) {
      console.error('Failed to load books:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { fetchBooks(); }, []);

  // Members can't borrow their own books; owner names saved under their phone count too.
  const [ownerNames, setOwnerNames] = useState([]);
  const phone = normPhone(userProfile?.phoneNumber);
  useEffect(() => {
    if (phone) getOwnerNames(phone).then(setOwnerNames).catch(() => {});
  }, [phone]);
  const me = currentUser && { uid: currentUser.uid, displayName: userProfile?.displayName };

  const donors = useMemo(() => {
    const names = books.map(b => b.contributor?.trim()).filter(Boolean);
    const seen = new Set();
    const unique = [];
    names.forEach(n => { if (!seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); unique.push(n); } });
    return ['all', ...unique];
  }, [books]);

  const filteredBooks = useMemo(() => {
    // Marathi digits count as English ones, so "१२" and "12" both find book 12.
    const q = toLatinDigits(searchQuery.trim().toLowerCase());
    return books.filter(book => {
      const matchSearch = !q || [book.title, book.author, book.contributor, book.bookNumber]
        .filter(Boolean).some(f => toLatinDigits(f).toLowerCase().includes(q));
      const matchStatus = statusFilter === 'all' || book.status === statusFilter;
      const matchDonor = donorFilter === 'all' || book.contributor?.trim().toLowerCase() === donorFilter.toLowerCase();
      return matchSearch && matchStatus && matchDonor;
    });
  }, [books, searchQuery, statusFilter, donorFilter]);

  function handleResetFilters() {
    setSearchQuery('');
    setStatusFilter('all');
    setDonorFilter('all');
  }

  async function handleDelete(book) {
    if (!window.confirm(`Delete "${book.title}" from the library?`)) return;
    try { await deleteBook(book.id); fetchBooks(); }
    catch (err) { showToast('Failed to delete: ' + err.message, 'error'); }
  }

  async function handleConfirmBorrow(borrowDate) {
    if (!borrowTarget) return;
    setBorrowLoading(true);
    try {
      const borrowerName = userProfile?.displayName || currentUser.email;
      await borrowBook(borrowTarget.id, borrowTarget.title, currentUser.uid, borrowerName, borrowDate);
      showToast(`You borrowed "${borrowTarget.title}"`);
      setBorrowTarget(null);
      fetchBooks();
    } catch (err) {
      showToast('Failed to borrow: ' + err.message, 'error');
      setBorrowTarget(null);
      fetchBooks();
    } finally {
      setBorrowLoading(false);
    }
  }

  // Stats
  const available = books.filter(b => b.status === 'available').length;
  const borrowed = books.filter(b => b.status === 'borrowed').length;

  return (
    <div className={PAGE}>
      {borrowTarget && (
        <BorrowModal book={borrowTarget} policy={policy} onConfirm={handleConfirmBorrow} onCancel={() => setBorrowTarget(null)} loading={borrowLoading} />
      )}

      <PageHeader title="Catalog" sub={loading ? 'Loading books' : `${books.length} books, ${available} available, ${borrowed} on loan`} />

      <form
        onSubmit={(e) => e.preventDefault()}
        className="grid grid-cols-2 md:flex gap-3 mb-6"
      >
        <div className="relative col-span-2 md:flex-1">
          <Search size={18} strokeWidth={1.5} className="absolute left-3 top-[13px] text-muted pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            aria-label="Search books"
            placeholder="Title, author, owner or number"
            className={`${INPUT} pl-10`}
          />
        </div>
        <select aria-label="Status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={`${INPUT} md:w-40`}>
          <option value="all">All statuses</option>
          <option value="available">Available</option>
          <option value="borrowed">On loan</option>
        </select>
        <select aria-label="Owner" value={donorFilter} onChange={e => setDonorFilter(e.target.value)} className={`${INPUT} md:w-48`}>
          {donors.map(n => <option key={n} value={n}>{n === 'all' ? 'All owners' : n}</option>)}
        </select>
        <button type="button" onClick={handleResetFilters} className={`col-span-2 md:col-span-1 ${BTN_SECONDARY}`}>Reset</button>
      </form>

      {!loading && filteredBooks.length !== books.length && (
        <p className="mb-4 text-sm text-muted tabular-nums">Showing {filteredBooks.length} of {books.length} books</p>
      )}

      {loading ? (
        <Spinner />
      ) : filteredBooks.length === 0 ? (
        <Empty title="No books match your search">
          <button onClick={handleResetFilters} className={LINK}>Clear filters</button>
        </Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filteredBooks.map(book => (
            <BookCard
              key={book.id}
              book={book}
              policy={policy}
              isMine={book.borrowedBy === currentUser?.uid}
              isOwn={isContributedBy(book, me, ownerNames)}
              isAdmin={userProfile?.isAdmin}
              onBorrow={setBorrowTarget}
              onDelete={handleDelete}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
