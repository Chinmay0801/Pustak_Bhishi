import { useMemo, useState } from 'react';
import { addBook, updateBook } from '../services/bookService';
import { matchUserByName } from '../lib/members';
import { normPhone, toLatinDigits } from '../lib/digits';
import { useToast } from '../context/ToastContext';
import { Field } from './ui';
import { BTN_PRIMARY, BTN_SECONDARY, INPUT } from './styles';

const EMPTY_BOOK = { title: '', author: '', bookNumber: '', price: '', contributor: '' };

// Adds one book, or with `editing` changes that book. Admins type any owner
// (linked to a member by the owner's phone, else by name); a member passes
// `owner` and the book is theirs. A blank number gets the next free one.
export default function AddBookForm({ books, users = [], ownerPhones = new Map(), owner, editing, disabled, onAdded, onCancel }) {
  const showToast = useToast();
  const [book, setBook] = useState(() => editing
    ? Object.fromEntries(Object.keys(EMPTY_BOOK).map(k => [k, editing[k] ?? '']))
    : EMPTY_BOOK);
  const [saving, setSaving] = useState(false);

  const nextNumber = useMemo(() => {
    const numbers = books.map(b => Number(b.bookNumber)).filter(Number.isInteger);
    return String(Math.max(0, ...numbers) + 1);
  }, [books]);

  function memberFor(contributor) {
    const phone = ownerPhones.get(contributor);
    return (phone && users.find(u => normPhone(u.phoneNumber) === phone)) || matchUserByName(contributor, users);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const title = book.title.trim();
    if (!title) {
      showToast('Please enter the book title.', 'error');
      return;
    }
    const bookNumber = toLatinDigits(book.bookNumber.trim()) || nextNumber;
    if (books.some(b => b.bookNumber === bookNumber && b.id !== editing?.id)) {
      showToast(`Number ${bookNumber} is already used by another book. Please choose a different one.`, 'error');
      return;
    }

    const data = { title, author: book.author.trim(), bookNumber, price: toLatinDigits(book.price.trim()) };
    let ownerFields;
    if (owner) {
      ownerFields = { contributor: owner.name, contributorUid: owner.uid };
    } else {
      const contributor = book.contributor.trim();
      const member = contributor ? memberFor(contributor) : null;
      // On edit a changed owner must drop the old member link.
      ownerFields = member ? { contributor, contributorUid: member.uid } : { contributor, ...(editing && { contributorUid: null }) };
    }

    setSaving(true);
    try {
      if (editing) {
        await updateBook(editing, { ...data, ...ownerFields });
        showToast(`Saved "${title}"`);
      } else {
        await addBook({ ...data, ...ownerFields, status: 'available' });
        showToast(`Added "${title}" as number ${bookNumber}`);
        setBook(EMPTY_BOOK);
      }
      onAdded?.();
    } catch (err) {
      showToast('Failed to save the book: ' + err.message, 'error');
    }
    setSaving(false);
  }

  const set = (key) => (e) => setBook({ ...book, [key]: e.target.value });

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field label="Title">
        <input type="text" value={book.title} onChange={set('title')} required className={INPUT} />
      </Field>
      <Field label="Author">
        <input type="text" value={book.author} onChange={set('author')} className={INPUT} />
      </Field>
      {!owner && (
        <Field label="Owner">
          <input type="text" list="member-names" value={book.contributor} onChange={set('contributor')} className={INPUT} />
          <datalist id="member-names">
            {[...new Set([...users.map(u => u.displayName).filter(Boolean), ...ownerPhones.keys()])].map(n => <option key={n} value={n} />)}
          </datalist>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-4">
        <Field label="Book number">
          <input type="text" inputMode="numeric" value={book.bookNumber} onChange={set('bookNumber')} placeholder={`Next free: ${nextNumber}`} className={INPUT} />
        </Field>
        <Field label="Price (₹)">
          <input type="text" inputMode="numeric" value={book.price} onChange={set('price')} className={INPUT} />
        </Field>
      </div>
      <div className="flex gap-3">
        <button type="submit" disabled={saving || disabled} className={BTN_PRIMARY}>
          {saving ? 'Saving…' : editing ? 'Save changes' : 'Add book'}
        </button>
        {onCancel && <button type="button" onClick={onCancel} disabled={saving} className={BTN_SECONDARY}>Cancel</button>}
      </div>
    </form>
  );
}
