import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { getActiveTransactions, getPastTransactions, returnBook, getBooksContributedBy, getBooks } from '../services/bookService';
import AddBookForm from '../components/AddBookForm';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { returnedOnTime } from '../lib/loanPolicy';
import { Availability, Cover, Empty, LoanCard, PageHeader, SectionTitle, Spinner, Stats, Tabs } from '../components/ui';
import { BTN_SMALL, CARD, LINK, LIST, PAGE, fmtDate } from '../components/styles';

function ActiveTab({ transactions, onReturn, loading }) {
  if (loading) return <Spinner />;
  if (transactions.length === 0)
    return (
      <Empty title="No books on loan">
        <Link to="/books" className={LINK}>Browse the catalog</Link>
      </Empty>
    );

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {transactions.map(txn => (
        <LoanCard key={txn.id} txn={txn}>
          <button onClick={() => onReturn(txn)} className={BTN_SMALL}>Return book</button>
        </LoanCard>
      ))}
    </div>
  );
}

function HistoryTab({ history, loading }) {
  if (loading) return <Spinner />;
  if (history.length === 0) return <Empty title="Books you return will show here" />;

  return (
    <ul className={LIST}>
      {history.map(txn => {
        const onTime = returnedOnTime(txn);
        return (
          <li key={txn.id} className="flex items-center gap-4 p-4 sm:px-6">
            <Cover title={txn.bookTitle} />
            <div className="flex-1 min-w-0">
              <p className="font-title text-base text-ink truncate">{txn.bookTitle}</p>
              <p className="text-sm text-muted tabular-nums">{fmtDate(txn.borrowedAt)} to {fmtDate(txn.returnedAt)}</p>
              {txn.fineDue > 0 && <p className="text-sm text-danger">₹{txn.fineDue} fine unpaid, please pay the library admin</p>}
            </div>
            <span className={`shrink-0 text-sm ${onTime ? 'text-soft' : 'text-danger'}`}>{onTime ? 'On time' : 'Late'}</span>
          </li>
        );
      })}
    </ul>
  );
}

function ContributedTab({ books, loading, allBooks, owner, onAdded }) {
  if (loading) return <Spinner />;

  const addForm = (
    <section className={`${CARD} mb-6`}>
      <SectionTitle>Add a book you are giving</SectionTitle>
      {allBooks ? <AddBookForm books={allBooks} owner={owner} onAdded={onAdded} /> : <Spinner />}
    </section>
  );
  if (books.length === 0) return <>{addForm}<Empty title="Books you give to the library will show here" /></>;

  return (
    <>
      {addForm}
      <ul className={LIST}>
        {books.map(book => (
          <li key={book.id} className="flex items-center gap-4 p-4 sm:px-6">
            <Cover title={book.title} />
            <div className="flex-1 min-w-0">
              <p className="font-title text-base text-ink truncate">{book.title}</p>
              <p className="text-sm text-muted truncate">{book.author}{book.bookNumber && ` · No. ${book.bookNumber}`}</p>
            </div>
            <div className="shrink-0 max-w-[40%] text-right">
              <Availability status={book.status} />
              {book.status === 'borrowed' && book.borrowedByName && <p className="text-sm text-muted truncate">{book.borrowedByName}</p>}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function MyBooks() {
  const [activeTab, setActiveTab] = useState('active');
  const [transactions, setTransactions] = useState([]);
  const [history, setHistory] = useState([]);
  const [donatedBooks, setDonatedBooks] = useState([]);
  // The whole catalog, only for the add-book form (number check + next number).
  const [allBooks, setAllBooks] = useState(null);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState(null);
  const showToast = useToast();
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const { currentUser, userProfile } = useAuth();

  const fetchActive = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [data, donated] = await Promise.all([
        getActiveTransactions(currentUser.uid),
        getBooksContributedBy({ uid: currentUser.uid, displayName: userProfile?.displayName, phoneNumber: userProfile?.phoneNumber }),
      ]);
      setTransactions(data);
      setDonatedBooks(donated);
    } catch (err) {
      console.error('Failed to load my books:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [currentUser.uid, userProfile?.displayName, userProfile?.phoneNumber]);

  useEffect(() => {
    fetchActive();
  }, [fetchActive]);

  useEffect(() => {
    if (activeTab !== 'contributed' || allBooks) return;
    let cancelled = false;
    getBooks()
      .then((list) => { if (!cancelled) setAllBooks(list); })
      .catch((err) => showToast('Could not load the catalog: ' + err.message, 'error'));
    return () => { cancelled = true; };
  }, [activeTab, allBooks, showToast]);

  function handleBookAdded() {
    setAllBooks(null); // reloads with the new book's number taken
    fetchActive();
  }

  // Lazy-load history on first visit to the tab (and after a return)
  useEffect(() => {
    if (activeTab !== 'history' || historyLoaded) return;
    let cancelled = false;
    setHistoryLoading(true);
    getPastTransactions(currentUser.uid)
      .then((data) => { if (!cancelled) setHistory(data); })
      .catch((err) => console.error('Failed to load history:', err))
      .finally(() => {
        if (!cancelled) {
          setHistoryLoading(false);
          setHistoryLoaded(true);
        }
      });
    return () => { cancelled = true; };
  }, [activeTab, historyLoaded, currentUser.uid]);

  async function handleReturn(txn) {
    if (!window.confirm(`Return "${txn.bookTitle}"?`)) return;
    try {
      const fine = await returnBook(txn.bookId, txn.id);
      showToast(fine > 0
        ? `"${txn.bookTitle}" returned. A ₹${fine} fine is due, please pay the library admin.`
        : `"${txn.bookTitle}" returned`);
      // Refresh active list + clear history cache so it re-loads
      setHistory([]);
      setHistoryLoaded(false);
      fetchActive();
    } catch (err) {
      showToast('Failed to return: ' + err.message, 'error');
    }
  }

  // Stats
  const overdueCount = transactions.filter(t => t.isOverdue).length;
  const totalFine = transactions.reduce((s, t) => s + (t.fineDue || 0), 0);

  return (
    <div className={PAGE}>
      <PageHeader title="My books" />

      <Stats
        loading={loading}
        items={[
          { label: 'On loan', value: transactions.length },
          { label: 'Overdue', value: overdueCount, alert: overdueCount > 0 },
          { label: 'Fine due', value: `₹${totalFine}`, alert: totalFine > 0 },
        ]}
      />

      {error && (
        <div role="alert" className="mb-6 p-4 bg-surface border border-danger rounded-xl">
          <p className="font-medium text-danger">Could not load your books</p>
          <p className="text-[15px] text-soft">If the message below has a link, the library admin needs to open it and choose Create index.</p>
          <p className="mt-2 text-sm text-muted break-all">{error}</p>
        </div>
      )}

      <Tabs
        active={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'active', label: 'On loan', count: transactions.length },
          { id: 'history', label: 'History', count: history.length },
          { id: 'contributed', label: 'Contributed', count: donatedBooks.length },
        ]}
      />

      {activeTab === 'active' && <ActiveTab transactions={transactions} onReturn={handleReturn} loading={loading} />}
      {activeTab === 'history' && <HistoryTab history={history} loading={historyLoading} />}
      {activeTab === 'contributed' && (
        <ContributedTab
          books={donatedBooks}
          loading={loading}
          allBooks={allBooks}
          owner={{ name: userProfile?.displayName, uid: currentUser.uid }}
          onAdded={handleBookAdded}
        />
      )}
    </div>
  );
}
