import { useMemo, useState } from 'react';
import { addBook } from '../services/bookService';
import { matchUserByName } from '../lib/members';
import { toLatinDigits } from '../lib/digits';
import { useToast } from '../context/ToastContext';
import { Field } from './ui';
import { BTN_PRIMARY, INPUT } from './styles';

const EMPTY_BOOK = { title: '', author: '', bookNumber: '', price: '', contributor: '' };

// Adds one book. Admins type any owner (suggested from `users`); a member
// passes `owner` and the book is theirs. A blank number gets the next free one.
export default function AddBookForm({ books, users = [], owner, disabled, onAdded }) {
  const showToast = useToast();
  const [book, setBook] = useState(EMPTY_BOOK);
  const [saving, setSaving] = useState(false);

  const nextNumber = useMemo(() => {
    const numbers = books.map(b => Number(b.bookNumber)).filter(Number.isInteger);
    return String(Math.max(0, ...numbers) + 1);
  }, [books]);

  async function handleSubmit(e) {
    e.preventDefault();
    const title = book.title.trim();
    if (!title) {
      showToast('Please enter the book title.', 'error');
      return;
    }
    const bookNumber = toLatinDigits(book.bookNumber.trim()) || nextNumber;
    if (books.some(b => b.bookNumber === bookNumber)) {
      showToast(`Number ${bookNumber} is already used by another book. Please choose a different one.`, 'error');
      return;
    }

    const data = { title, author: book.author.trim(), bookNumber, price: toLatinDigits(book.price.trim()), status: 'available' };
    let ownerFields;
    if (owner) {
      ownerFields = { contributor: owner.name, contributorUid: owner.uid };
    } else {
      const contributor = book.contributor.trim();
      const member = contributor ? matchUserByName(contributor, users) : null;
      ownerFields = member ? { contributor, contributorUid: member.uid } : { contributor };
    }

    setSaving(true);
    try {
      await addBook({ ...data, ...ownerFields });
      showToast(`Added "${title}" as number ${bookNumber}`);
      setBook(EMPTY_BOOK);
      onAdded?.();
    } catch (err) {
      showToast('Failed to add the book: ' + err.message, 'error');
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
            {users.filter(u => u.displayName).map(u => <option key={u.uid} value={u.displayName} />)}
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
      <button type="submit" disabled={saving || disabled} className={BTN_PRIMARY}>
        {saving ? 'Adding…' : 'Add book'}
      </button>
    </form>
  );
}
