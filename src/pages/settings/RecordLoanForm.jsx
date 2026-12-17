import { useMemo, useState } from 'react';
import { borrowBook } from '../../services/bookService';
import { useLoanPolicy } from '../../hooks/useLoanPolicy';
import { computeDueDate, dayEnd, todayIST } from '../../lib/loanPolicy';
import { matchUserByName, preferredName } from '../../lib/members';
import { normPhone, toLatinDigits } from '../../lib/digits';
import { useToast } from '../../context/ToastContext';
import { Field } from '../../components/ui';
import { BTN_PRIMARY, INPUT, fmtDate } from '../../components/styles';

const EMPTY = { book: '', name: '', phone: '', borrowedOn: '', dueOn: '' };
const bookLabel = (b) => `${b.bookNumber} · ${b.title}`;

// Admin: enter a loan from the paper register, with its real dates. A borrower
// who has not signed up yet is kept by phone and gets the loan when they join.
export default function RecordLoanForm({ books, users, ownerPhones, onRecorded }) {
  const showToast = useToast();
  const policy = useLoanPolicy();
  const [form, setForm] = useState({ ...EMPTY, borrowedOn: todayIST() });
  const [saving, setSaving] = useState(false);

  // One entry per person: members, then book owners who have not joined yet.
  // Spellings saved under one phone are one person, shown by the English name.
  const people = useMemo(() => {
    const list = users.filter(u => u.displayName).map(u => ({ name: u.displayName, phone: normPhone(u.phoneNumber) }));
    const known = new Set(list.map(p => p.phone).filter(Boolean));
    const namesByPhone = new Map();
    for (const [name, phone] of ownerPhones) {
      if (!known.has(phone)) namesByPhone.set(phone, [...(namesByPhone.get(phone) ?? []), name]);
    }
    for (const [phone, names] of namesByPhone) list.push({ name: preferredName(names), phone });
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [users, ownerPhones]);

  const available = books.filter(b => b.status !== 'borrowed');
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  function setName(e) {
    const name = e.target.value;
    const person = people.find(p => p.name === name);
    setForm({ ...form, name, phone: person?.phone ?? form.phone });
  }

  function findBook(text) {
    const number = toLatinDigits(text.split(' · ')[0].trim());
    return books.find(b => b.bookNumber === number || bookLabel(b) === text);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const book = findBook(form.book);
    const name = form.name.trim();
    const phone = normPhone(form.phone);
    if (!book) return showToast('Pick a book from the list, or type its number.', 'error');
    if (book.status === 'borrowed') {
      return showToast(`"${book.title}" is already with ${book.borrowedByName || 'someone'}. Mark it returned first.`, 'error');
    }
    if (!name) return showToast('Enter who has the book.', 'error');
    if (form.phone.trim() && !phone) return showToast('Enter a 10-digit phone number, or leave it empty.', 'error');

    const member = (phone && users.find(u => normPhone(u.phoneNumber) === phone)) || matchUserByName(name, users);
    const dueDate = form.dueOn ? dayEnd(new Date(form.dueOn)) : null;

    setSaving(true);
    try {
      await borrowBook(book.id, book.title, member?.uid ?? null, member?.displayName || name, form.borrowedOn, {
        dueDate,
        borrowerPhone: member ? null : phone || null,
      });
      showToast(member || phone
        ? `Recorded: "${book.title}" is with ${member?.displayName || name}`
        : `Recorded. ${name} has no phone here, so it won't show in their account.`);
      setForm({ ...EMPTY, borrowedOn: form.borrowedOn });
      onRecorded?.();
    } catch (err) {
      showToast('Failed to record the loan: ' + err.message, 'error');
    }
    setSaving(false);
  }

  const defaultDue = form.borrowedOn ? fmtDate(computeDueDate(new Date(form.borrowedOn), policy)) : '';

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field label="Book">
        <input type="text" list="loan-books" value={form.book} onChange={set('book')} placeholder="Number or title" required className={INPUT} />
        <datalist id="loan-books">
          {available.map(b => <option key={b.id} value={bookLabel(b)} />)}
        </datalist>
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Who has it">
          <input type="text" list="loan-people" value={form.name} onChange={setName} required className={INPUT} />
          <datalist id="loan-people">
            {people.map(p => <option key={p.name} value={p.name} />)}
          </datalist>
        </Field>
        <Field label="Their phone">
          <input type="tel" value={form.phone} onChange={set('phone')} className={INPUT} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Borrowed on">
          <input type="date" value={form.borrowedOn} max={todayIST()} onChange={set('borrowedOn')} required className={INPUT} />
        </Field>
        <Field label="Due on">
          <input type="date" value={form.dueOn} onChange={set('dueOn')} className={INPUT} />
        </Field>
      </div>
      {!form.dueOn && defaultDue && <p className="text-sm text-muted">Leave "Due on" empty for {defaultDue} ({policy.loanDays} days).</p>}
      <button type="submit" disabled={saving} className={BTN_PRIMARY}>
        {saving ? 'Saving…' : 'Record loan'}
      </button>
    </form>
  );
}
