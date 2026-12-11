import { useState, useEffect, useMemo, useCallback } from 'react';
import { Navigate } from 'react-router-dom';
import { Download, Search } from 'lucide-react';
import { getAllTransactions, returnBook, markFinePaid } from '../services/bookService';
import { returnedOnTime } from '../lib/loanPolicy';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DueStamp, Empty, PageHeader, Spinner, Stats } from '../components/ui';
import { BTN_SECONDARY, BTN_SMALL, INPUT, LIST, PAGE, TABLE, TD, TH, fmtDate } from '../components/styles';

function getStatus(txn) {
  if (txn.isReturned) {
    if (txn.fineDue > 0) return 'fine-due';
    return returnedOnTime(txn) ? 'on-time' : 'late';
  }
  if (txn.isOverdue) return 'overdue';
  return 'active';
}

const STATUS_LABEL = {
  'on-time': 'Returned',
  'late': 'Returned late',
  'overdue': 'Overdue',
  'fine-due': 'Fine unpaid',
  'active': 'On loan',
};

function Status({ txn }) {
  const status = getStatus(txn);
  return (
    <span className={`text-sm whitespace-nowrap ${status === 'overdue' || status === 'fine-due' ? 'text-danger' : 'text-soft'}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

function Action({ txn, onReturn, onFinePaid }) {
  if (!txn.isReturned)
    return <button onClick={() => onReturn(txn)} className={BTN_SMALL}>{txn.isOverdue ? 'Return and clear fine' : 'Mark returned'}</button>;
  if (txn.fineDue > 0)
    return <button onClick={() => onFinePaid(txn)} className={BTN_SMALL}>Mark fine paid</button>;
  return null;
}

function exportCSV(transactions) {
  const headers = ['Book Title', 'Member', 'Borrowed On', 'Due Date', 'Returned On', 'Status', 'Fine (₹)'];
  const rows = transactions.map(txn => {
    const status = getStatus(txn);
    return [
      `"${txn.bookTitle || ''}"`,
      `"${txn.userName || txn.userId || ''}"`,
      fmtDate(txn.borrowedAt),
      fmtDate(txn.dueDate),
      fmtDate(txn.returnedAt),
      STATUS_LABEL[status],
      txn.fineDue || 0,
    ].join(',');
  });
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `transactions_${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Transactions() {
  const { userProfile } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const showToast = useToast();

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getAllTransactions();
      setTransactions(data);
    } catch (err) {
      showToast('Failed to load transactions: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  async function handleReturn(txn) {
    if (!window.confirm(`Mark "${txn.bookTitle}" as returned by ${txn.userName}?${txn.fineDue > 0 ? ` The ₹${txn.fineDue} fine will be marked as paid.` : ''}`)) return;
    try {
      await returnBook(txn.bookId, txn.id, { markFinePaid: true });
      showToast(txn.fineDue > 0 ? 'Book returned and fine marked as paid' : 'Book marked as returned');
      fetchAll();
    } catch (err) {
      showToast('Failed: ' + err.message, 'error');
    }
  }

  async function handleMarkFinePaid(txn) {
    if (!window.confirm(`Mark ₹${txn.fineDue} fine as collected from ${txn.userName}?`)) return;
    try {
      await markFinePaid(txn.id);
      showToast('Fine marked as paid');
      fetchAll();
    } catch (err) {
      showToast('Failed: ' + err.message, 'error');
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter(txn => {
      const status = getStatus(txn);
      const matchSearch = !q || [txn.bookTitle, txn.userName, txn.userId]
        .filter(Boolean).some(f => f.toLowerCase().includes(q));
      const matchStatus = statusFilter === 'all' || status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [transactions, search, statusFilter]);

  // Summary stats
  const stats = useMemo(() => {
    const active = transactions.filter(t => !t.isReturned).length;
    const overdue = transactions.filter(t => t.isOverdue && !t.isReturned).length;
    const fines = transactions.reduce((s, t) => s + (t.fineDue || 0), 0);
    const returned = transactions.filter(t => t.isReturned).length;
    return { active, overdue, fines, returned };
  }, [transactions]);

  if (!userProfile?.isAdmin) return <Navigate to="/" />;

  return (
    <div className={PAGE}>
      <PageHeader title="Transactions">
        <button onClick={() => exportCSV(filtered)} disabled={loading} className={BTN_SECONDARY}>
          <Download size={18} strokeWidth={1.5} />
          Export CSV
        </button>
      </PageHeader>

      <Stats
        loading={loading}
        items={[
          { label: 'On loan', value: stats.active },
          { label: 'Overdue', value: stats.overdue, alert: stats.overdue > 0 },
          { label: 'Fines pending', value: `₹${stats.fines}`, alert: stats.fines > 0 },
          { label: 'Returned', value: stats.returned },
        ]}
      />

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search size={18} strokeWidth={1.5} className="absolute left-3 top-[13px] text-muted pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            aria-label="Search transactions"
            placeholder="Book or member"
            className={`${INPUT} pl-10`}
          />
        </div>
        <select aria-label="Status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={`${INPUT} sm:w-52`}>
          <option value="all">All statuses</option>
          <option value="active">On loan</option>
          <option value="overdue">Overdue</option>
          <option value="on-time">Returned on time</option>
          <option value="late">Returned late</option>
          <option value="fine-due">Fine unpaid</option>
        </select>
      </div>

      {loading ? (
        <Spinner />
      ) : filtered.length === 0 ? (
        <Empty title="No transactions found" />
      ) : (
        <>
          <div className="hidden lg:block overflow-x-auto bg-surface border border-line rounded-xl">
            <table className={TABLE}>
              <thead>
                <tr className="border-b border-line">
                  {['Book', 'Member', 'Borrowed', 'Due', 'Returned', 'Status'].map(h => <th key={h} className={TH}>{h}</th>)}
                  <th className={`${TH} text-right`}>Fine</th>
                  <th className={TH}><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map(txn => (
                  <tr key={txn.id} className="h-15 transition-colors hover:bg-raised">
                    <td className={`${TD} font-title text-base text-ink max-w-52 truncate`} title={txn.bookTitle}>{txn.bookTitle}</td>
                    <td className={`${TD} text-soft`}>{txn.userName || txn.userId}</td>
                    <td className={`${TD} text-soft whitespace-nowrap`}>{fmtDate(txn.borrowedAt)}</td>
                    <td className={TD}><DueStamp date={txn.dueDate} late={txn.isOverdue} done={txn.isReturned} /></td>
                    <td className={`${TD} text-soft whitespace-nowrap`}>{fmtDate(txn.returnedAt)}</td>
                    <td className={TD}><Status txn={txn} /></td>
                    <td className={`${TD} text-right ${txn.fineDue > 0 ? 'text-danger' : 'text-muted'}`}>{txn.fineDue > 0 ? `₹${txn.fineDue}` : '—'}</td>
                    <td className="px-4 py-2 text-right"><Action txn={txn} onReturn={handleReturn} onFinePaid={handleMarkFinePaid} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className={`lg:hidden ${LIST}`}>
            {filtered.map(txn => (
              <li key={txn.id} className="p-4 tabular-nums">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-title text-base text-ink truncate">{txn.bookTitle}</p>
                  <Status txn={txn} />
                </div>
                <p className="text-sm text-soft">
                  {txn.userName || txn.userId}{txn.fineDue > 0 && <span className="text-danger"> · ₹{txn.fineDue} fine</span>}
                </p>
                <p className="text-sm text-muted">
                  Borrowed {fmtDate(txn.borrowedAt)}{txn.returnedAt && `, returned ${fmtDate(txn.returnedAt)}`}
                </p>
                <div className="flex items-center justify-between gap-3 mt-3">
                  <DueStamp date={txn.dueDate} late={txn.isOverdue} done={txn.isReturned} />
                  <Action txn={txn} onReturn={handleReturn} onFinePaid={handleMarkFinePaid} />
                </div>
              </li>
            ))}
          </ul>

          <p className="mt-4 text-sm text-muted text-right tabular-nums">{filtered.length} of {transactions.length} records</p>
        </>
      )}
    </div>
  );
}
