// Rows for the backup workbook. The Books sheet uses the import's column
// names, so the file can be uploaded again (nothing is added twice).
import { toDate } from './loanPolicy';

const day = (value) => toDate(value)?.toLocaleDateString('en-IN') ?? '';
const byNumber = (a, b) => (Number(a.bookNumber) || Infinity) - (Number(b.bookNumber) || Infinity);

export function bookRows(books, ownerPhones = new Map()) {
  return [
    ['Number', 'Title', 'Author', 'Price', 'Owner', 'Owner phone', 'Status', 'With', 'Due'],
    ...[...books].sort(byNumber).map((b) => [
      b.bookNumber ?? '',
      b.title ?? '',
      b.author ?? '',
      b.price ?? '',
      b.contributor ?? '',
      ownerPhones.get(b.contributor?.trim()) ?? '',
      b.status === 'borrowed' ? 'On loan' : 'Available',
      b.status === 'borrowed' ? b.borrowedByName ?? '' : '',
      b.status === 'borrowed' ? day(b.dueDate) : '',
    ]),
  ];
}

export function loanRows(txns) {
  return [
    ['Book', 'Member', 'Borrowed', 'Due', 'Returned', 'Status', 'Fine recorded (₹)', 'Fine outstanding (₹)'],
    ...txns.map((t) => [
      t.bookTitle ?? '',
      t.userName ?? '',
      day(t.borrowedAt),
      day(t.dueDate),
      t.isReturned ? day(t.returnedAt) : '',
      t.isReturned ? 'Returned' : t.isOverdue ? 'Overdue' : 'On loan',
      t.fineAmount ?? '',
      t.fineDue || 0,
    ]),
  ];
}
