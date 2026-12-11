import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, FileSpreadsheet, Library, Settings, UsersRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getActiveTransactions, getBooks, returnBook } from '../services/bookService';
import { useLoanPolicy } from '../hooks/useLoanPolicy';
import { Cover, DueStamp, Empty, LoanCard, PageHeader, SectionTitle, Spinner, Stats } from '../components/ui';
import { BTN_PRIMARY, BTN_SMALL, LIST, PAGE } from '../components/styles';

function MemberDashboard() {
  const { currentUser } = useAuth();
  const [activeBorrows, setActiveBorrows] = useState([]);
  const [loading, setLoading] = useState(true);
  const policy = useLoanPolicy();

  useEffect(() => {
    async function fetchMyBooks() {
      try {
        const data = await getActiveTransactions(currentUser.uid);
        setActiveBorrows(data);
      } catch (err) {
        console.error("Failed to load active borrows", err);
      } finally {
        setLoading(false);
      }
    }
    fetchMyBooks();
  }, [currentUser.uid]);

  const totalFines = activeBorrows.reduce((sum, txn) => sum + (txn.fineDue || 0), 0);
  const overdue = activeBorrows.filter(b => b.isOverdue);
  const count = activeBorrows.length;

  return (
    <>
      <PageHeader
        title={loading ? 'Your books' : count === 0 ? 'You have no books on loan' : `You have ${count} ${count === 1 ? 'book' : 'books'}`}
        sub={`Books are due after ${policy.loanDays} days, then a ₹${policy.fineAmount} fine applies`}
      >
        <Link to="/books" className={BTN_PRIMARY}>Browse the catalog</Link>
      </PageHeader>

      {totalFines > 0 && (
        <div className="mb-6 p-4 bg-surface border border-danger rounded-xl">
          <p className="text-lg font-medium text-danger tabular-nums">₹{totalFines} fine due</p>
          <p className="text-[15px] text-soft">
            {overdue.length === 1 ? `${overdue[0].bookTitle} is overdue` : `${overdue.length} books are overdue`}
          </p>
        </div>
      )}

      {loading ? (
        <Spinner />
      ) : count === 0 ? (
        <Empty title="Books you borrow will show here, with their return dates" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {activeBorrows.map(txn => <LoanCard key={txn.id} txn={txn} />)}
        </div>
      )}
    </>
  );
}

const ADMIN_LINKS = [
  { to: '/books', icon: Library, label: 'Catalog' },
  { to: '/settings?tab=members', icon: UsersRound, label: 'All members' },
  { to: '/settings', icon: Settings, label: 'Settings' },
  { to: '/settings?tab=config', icon: FileSpreadsheet, label: 'Export' },
];

function AdminDashboard() {
  const showToast = useToast();
  const [stats, setStats] = useState({ books: 0, borrowed: 0, overdue: 0, fines: 0 });
  const [attentionList, setAttentionList] = useState([]);
  const [loading, setLoading] = useState(true);

  async function fetchDashboardData() {
    try {
      setLoading(true);
      const [allBooks, allTransactions] = await Promise.all([
        getBooks(),
        getActiveTransactions() // Admin query fetches everything
      ]);

      const overdueTxns = allTransactions.filter(t => t.isOverdue);
      const totalFines = overdueTxns.reduce((sum, t) => sum + t.fineDue, 0);

      setStats({
        books: allBooks.length,
        borrowed: allTransactions.length,
        overdue: overdueTxns.length,
        fines: totalFines
      });

      setAttentionList(overdueTxns);
    } catch (err) {
      console.error("Admin dashboard error", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchDashboardData();
  }, []);

  async function handleMarkPaid(transaction) {
    if (!window.confirm(`Mark "${transaction.bookTitle}" as returned and the ₹${transaction.fineDue} fine as paid for ${transaction.userName}?`)) return;
    try {
      await returnBook(transaction.bookId, transaction.id, { markFinePaid: true });
      showToast('Book returned and fine marked as paid');
      fetchDashboardData();
    } catch (err) {
      showToast('Failed to process the return: ' + err.message, 'error');
    }
  }

  return (
    <>
      <PageHeader title="Overview" />

      <Stats
        loading={loading}
        items={[
          { label: 'Total books', value: stats.books },
          { label: 'On loan', value: stats.borrowed },
          { label: 'Overdue', value: stats.overdue, alert: stats.overdue > 0 },
          { label: 'Fines pending', value: `₹${stats.fines}`, alert: stats.fines > 0 },
        ]}
      />

      <div className="grid gap-8 lg:grid-cols-3 lg:items-start">
        <section className="lg:col-span-2">
          <SectionTitle>Overdue books</SectionTitle>
          {loading ? (
            <Spinner />
          ) : attentionList.length === 0 ? (
            <Empty title="No overdue books or fines" />
          ) : (
            <ul className={LIST}>
              {attentionList.map(txn => (
                <li key={txn.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:px-6">
                  <Cover title={txn.bookTitle} />
                  <div className="flex-1 min-w-40">
                    <p className="font-title text-base text-ink line-clamp-1">{txn.bookTitle}</p>
                    <p className="text-sm text-soft truncate">
                      {txn.userName || txn.userId} · <span className="text-danger tabular-nums">₹{txn.fineDue} fine</span>
                    </p>
                  </div>
                  <DueStamp date={txn.dueDate} late />
                  <button onClick={() => handleMarkPaid(txn)} className={BTN_SMALL}>Return and clear fine</button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <SectionTitle>Go to</SectionTitle>
          <ul className={LIST}>
            {ADMIN_LINKS.map(({ to, icon: Icon, label }) => (
              <li key={to}>
                <Link to={to} className="flex items-center gap-3 h-12 px-4 text-[15px] text-ink transition-colors -outline-offset-2 hover:bg-raised">
                  <Icon size={18} strokeWidth={1.5} className="text-muted" />
                  <span className="flex-1">{label}</span>
                  <ChevronRight size={18} strokeWidth={1.5} className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

export default function Dashboard() {
  const { userProfile } = useAuth();

  return <div className={PAGE}>{userProfile?.isAdmin ? <AdminDashboard /> : <MemberDashboard />}</div>;
}
