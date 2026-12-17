import { useCallback, useState } from 'react';
import { Upload } from 'lucide-react';
import { setOwnerPhones } from '../../services/userService';
import { addBooksBulk, returnBook, bulkDeleteBooks } from '../../services/bookService';
import { parseBookRows } from '../../lib/excelImport';
import { matchUserByName } from '../../lib/members';
import { useToast } from '../../context/ToastContext';
import AddBookForm from '../../components/AddBookForm';
import RecordLoanForm from './RecordLoanForm';
import { toLatinDigits } from '../../lib/digits';
import { Availability, Cover, DueStamp, Empty, Field, SectionTitle, Spinner } from '../../components/ui';
import { BTN_DANGER, BTN_PRIMARY, BTN_SMALL, CARD, INPUT, TABLE, TD, TH } from '../../components/styles';

function withContributorUid(book, users) {
  const user = book.contributor ? matchUserByName(book.contributor, users) : null;
  return user ? { ...book, contributorUid: user.uid } : book;
}

export default function BooksTab({ admin }) {
  const { books, txns, users, ownerPhones, loading, reload } = admin;
  const showToast = useToast();

  const [importMessage, setImportMessage] = useState('');
  const [importProgress, setImportProgress] = useState(0);
  const [importLoading, setImportLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [editing, setEditing] = useState(null);
  // Stable, so it scrolls once per book opened (the section is keyed by book).
  const scrollIntoView = useCallback((el) => el?.scrollIntoView({ behavior: 'smooth', block: 'center' }), []);

  async function handleFileUpload(e) {
    const file = e.target.files[0];
    e.target.value = null; // reset input
    if (!file) return;

    setImportLoading(true);
    setImportMessage('Reading the Excel file…');
    setImportProgress(0);

    try {
      const xlsx = await import('xlsx');
      const workbook = xlsx.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawData = xlsx.utils.sheet_to_json(worksheet, { header: 1 });

      const { books: parsed, skipped, ownerPhones: sheetPhones } = parseBookRows(rawData, books);
      const toAdd = parsed.map(b => withContributorUid({ ...b, status: 'available' }, users));

      // Phones first: they also link books already in the library.
      const phonesSaved = sheetPhones.size ? await setOwnerPhones(sheetPhones, ownerPhones) : 0;

      if (toAdd.length) {
        setImportMessage(`Adding ${toAdd.length} books…`);
        try {
          await addBooksBulk(toAdd, (done, total) => setImportProgress(Math.round((done / total) * 100)));
        } catch (err) {
          // Books saved before the failure stay; the reload lets a re-upload skip them.
          await reload();
          throw new Error(`${err.message}. Upload the same file again to add the rest`);
        }
      }

      setImportMessage([
        `Added ${toAdd.length} new ${toAdd.length === 1 ? 'book' : 'books'}.`,
        skipped > 0 && `${skipped} were already in the library.`,
        phonesSaved > 0 && `Saved phone numbers for ${phonesSaved} ${phonesSaved === 1 ? 'owner' : 'owners'}.`,
      ].filter(Boolean).join(' '));
      await reload();
    } catch (err) {
      setImportMessage('The import failed: ' + err.message);
    }
    setImportLoading(false);
  }

  async function handleAdminReturn(transaction) {
    const fineNote = transaction.fineDue > 0 ? ` The ₹${transaction.fineDue} fine will be marked as paid.` : '';
    if (!window.confirm(`Mark "${transaction.bookTitle}" as returned?${fineNote}`)) return;
    try {
      await returnBook(transaction.bookId, transaction.id, { markFinePaid: true });
      showToast('Book marked as returned');
      reload();
    } catch (err) {
      showToast('Failed to return the book: ' + err.message, 'error');
    }
  }

  function toggleSelection(id) {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  }

  async function executeBulkDelete() {
    if (selectedIds.length === 0) return;
    const onLoan = books.filter(b => selectedIds.includes(b.id) && b.status === 'borrowed').length;
    const loanNote = onLoan > 0 ? `\n\n${onLoan} of them are on loan. Those loans stay open until you mark them returned on the Transactions page.` : '';
    if (!window.confirm(`Delete ${selectedIds.length} ${selectedIds.length === 1 ? 'book' : 'books'} for good? This cannot be undone.${loanNote}`)) return;

    setBulkDeleting(true);
    try {
      await bulkDeleteBooks(selectedIds);
      showToast(`Deleted ${selectedIds.length} ${selectedIds.length === 1 ? 'book' : 'books'}`);
      setSelectedIds([]);
      reload();
    } catch (err) {
      showToast('Failed to delete the books: ' + err.message, 'error');
    } finally {
      setBulkDeleting(false);
    }
  }

  const activeBorrows = txns.filter(t => !t.isReturned);
  const query = toLatinDigits(searchQuery.trim().toLowerCase());
  const filteredLibraryBooks = books.filter(book =>
    query === '' || [book.title, book.author, book.bookNumber]
      .filter(Boolean)
      .some(field => toLatinDigits(field).toLowerCase().includes(query))
  );
  const allSelected = selectedIds.length === filteredLibraryBooks.length && filteredLibraryBooks.length > 0;


  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <section className={CARD}>
          <SectionTitle>Add a book</SectionTitle>
          <AddBookForm books={books} users={users} ownerPhones={ownerPhones} disabled={loading} onAdded={reload} />
        </section>

        <section className={CARD}>
          <SectionTitle>Import from Excel</SectionTitle>
          <p className="mb-4 text-[15px] text-soft">
            Add many books at once from an .xlsx file. You can upload the same sheet again after adding rows: books already in the library are skipped. An optional phone column (फोन / मोबाईल / Phone) links each owner's books to the member with that number.
          </p>
          <label className={`flex flex-col items-center gap-2 p-8 text-[15px] font-medium text-ink border border-dashed border-line-strong rounded-lg transition-colors has-focus-visible:outline-2 has-focus-visible:outline-accent-ink ${importLoading || loading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-raised'}`}>
            <Upload size={18} strokeWidth={1.5} className="text-muted" />
            Choose a file
            <input type="file" accept=".xlsx, .xls" onChange={handleFileUpload} disabled={importLoading || loading} className="sr-only" />
          </label>
          {importLoading && importProgress > 0 && (
            <progress value={importProgress} max="100" aria-label="Import progress" className="block w-full h-2 mt-4 accent-accent" />
          )}
          {importMessage && <p role="status" className="mt-4 text-[15px] text-soft">{importMessage}</p>}
        </section>
      </div>

      <section className={CARD}>
        <SectionTitle>Record a loan</SectionTitle>
        <p className="-mt-3 mb-4 text-[15px] text-soft">
          Enter who has which book from the paper register. Someone who hasn't signed up yet sees the loan in their account once they join with this phone.
        </p>
        <RecordLoanForm books={books} users={users} ownerPhones={ownerPhones} onRecorded={reload} />
      </section>

      <section className={CARD}>
        <SectionTitle>Books on loan</SectionTitle>
        {loading ? (
          <Spinner />
        ) : activeBorrows.length === 0 ? (
          <Empty title="No books are on loan" />
        ) : (
          <ul className="divide-y divide-line">
            {activeBorrows.map(txn => (
              <li key={txn.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3 first:pt-0 last:pb-0">
                <Cover title={txn.bookTitle} />
                <div className="flex-1 min-w-40">
                  <p className="font-title text-base text-ink line-clamp-1">{txn.bookTitle}</p>
                  <p className="text-sm text-soft truncate">
                    {txn.userName || txn.userId}{!txn.userId && ' (not joined yet)'}{txn.fineDue > 0 && <span className="text-danger tabular-nums"> · ₹{txn.fineDue} fine</span>}
                  </p>
                </div>
                <DueStamp date={txn.dueDate} late={txn.isOverdue} />
                <button onClick={() => handleAdminReturn(txn)} className={BTN_SMALL}>Mark returned</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing && (
        <section key={editing.id} ref={scrollIntoView} className={CARD}>
          <SectionTitle>Edit book {editing.bookNumber}</SectionTitle>
          <AddBookForm
            books={books}
            users={users}
            ownerPhones={ownerPhones}
            editing={editing}
            onAdded={() => { setEditing(null); reload(); }}
            onCancel={() => setEditing(null)}
          />
        </section>
      )}

      <section className={CARD}>
        <SectionTitle>All books</SectionTitle>
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <input
            type="search"
            aria-label="Find books"
            placeholder="Title, author or number"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`${INPUT} sm:flex-1`}
          />
          <button onClick={executeBulkDelete} disabled={selectedIds.length === 0 || bulkDeleting} className={BTN_DANGER}>
            {bulkDeleting ? 'Deleting…' : `Delete selected (${selectedIds.length})`}
          </button>
        </div>

        {loading ? (
          <Spinner />
        ) : filteredLibraryBooks.length === 0 ? (
          <Empty title="No books found" />
        ) : (
          <div className="max-h-[600px] overflow-y-auto border border-line rounded-lg">
            <table className={`${TABLE} table-fixed`}>
              <thead className="sticky top-0 z-10 bg-raised">
                <tr>
                  <th className={`${TH} w-12`}>
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={allSelected}
                      onChange={() => setSelectedIds(allSelected ? [] : filteredLibraryBooks.map(b => b.id))}
                      className="block"
                    />
                  </th>
                  <th className={`${TH} w-16 sm:w-24`}>No.</th>
                  <th className={TH}>Title</th>
                  <th className={`${TH} hidden md:table-cell w-48`}>Owner</th>
                  <th className={`${TH} w-32`}>Status</th>
                  <th className={`${TH} w-20`}><span className="sr-only">Edit</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredLibraryBooks.map(book => (
                  <tr
                    key={book.id}
                    onClick={() => toggleSelection(book.id)}
                    className={`cursor-pointer transition-colors ${selectedIds.includes(book.id) ? 'bg-accent/10' : 'hover:bg-raised'}`}
                  >
                    <td className={TD} onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${book.title}`}
                        checked={selectedIds.includes(book.id)}
                        onChange={() => toggleSelection(book.id)}
                        className="block"
                      />
                    </td>
                    <td className={`${TD} text-muted`}>{book.bookNumber || '—'}</td>
                    <td className={`${TD} font-title text-base text-ink truncate`}>{book.title}</td>
                    <td className={`${TD} hidden md:table-cell text-soft truncate`}>{book.contributor || '—'}</td>
                    <td className={TD}><Availability status={book.status} /></td>
                    <td className={TD} onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => setEditing(book)}
                        aria-label={`Edit ${book.title}`}
                        className={BTN_SMALL}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
