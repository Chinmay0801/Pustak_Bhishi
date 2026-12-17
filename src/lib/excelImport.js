// Pure parsing for the Marathi/English book workbook. Takes the output of
// xlsx.utils.sheet_to_json(sheet, { header: 1 }) (array of row arrays).
import { normPhone, toLatinDigits } from './digits';
import { normName } from './members';

// Matched in this order, and a column taken by one field can't match a later
// one: "Owner phone" is the phone, not the owner; "Owner name" is the owner,
// not the title; "Phone number" is not the book number.
const COLUMN_MATCHERS = {
  phone: ['फोन', 'मोबाईल', 'मोबाइल', 'phone', 'mobile'],
  contributor: ['भिशी', 'owner', 'contributor'],
  title: ['नाव', 'name', 'title'],
  author: ['लेखक', 'author'],
  bookNumber: ['नंबर', 'number'],
  price: ['किंमत', 'price'],
};

// First row with more than one non-empty string cell is treated as the header.
export function findHeaderRow(rawData) {
  return rawData.findIndex(
    (row) => row && row.length > 1 && row.some((cell) => typeof cell === 'string' && cell.trim() !== '')
  );
}

export function mapColumns(headerRow) {
  const headers = headerRow.map((h) => (typeof h === 'string' ? h.toLowerCase().trim() : ''));
  const taken = new Set();
  const columns = {};
  for (const [field, needles] of Object.entries(COLUMN_MATCHERS)) {
    columns[field] = headers.findIndex((h, i) => !taken.has(i) && needles.some((n) => h.includes(n)));
    taken.add(columns[field]);
  }
  return columns;
}

function cell(row, idx) {
  if (idx === -1 || row[idx] === undefined || row[idx] === null || row[idx] === '') return '';
  return row[idx].toString().trim();
}

// What makes a book "the same book" on re-import: its number, or for a book
// without one, its title + author + owner.
function bookKey({ bookNumber, title, author, contributor }) {
  const number = toLatinDigits(bookNumber).trim();
  return number ? `#${number}` : [title, author, contributor].map(normName).join('|');
}

// Returns { books, skipped, ownerPhones }:
// - books: rows not already in existingBooks (or earlier in the same sheet),
// - skipped: how many rows were already there,
// - ownerPhones: Map of owner name → 10-digit phone, from every row with both
//   (also rows skipped as duplicates, so re-importing fills in phones).
export function parseBookRows(rawData, existingBooks = []) {
  const headerIndex = findHeaderRow(rawData);
  if (headerIndex === -1) throw new Error('Could not find any readable data in the Excel file.');

  const cols = mapColumns(rawData[headerIndex]);
  if (cols.title === -1) throw new Error('Could not find a title column (नाव / name / title).');

  const seen = new Set(existingBooks.map(bookKey));
  const books = [];
  const ownerPhones = new Map();
  let skipped = 0;

  for (const row of rawData.slice(headerIndex + 1)) {
    if (!row || row.length === 0 || !cell(row, cols.title)) continue;

    const book = {
      bookNumber: toLatinDigits(cell(row, cols.bookNumber)),
      title: cell(row, cols.title),
      author: cell(row, cols.author) || 'Unknown Author',
      price: toLatinDigits(cell(row, cols.price)),
      contributor: cell(row, cols.contributor),
    };

    const phone = normPhone(cell(row, cols.phone));
    if (phone && book.contributor && !ownerPhones.has(book.contributor)) ownerPhones.set(book.contributor, phone);

    const key = bookKey(book);
    if (seen.has(key)) {
      skipped++;
      continue;
    }
    seen.add(key);
    books.push(book);
  }

  return { books, skipped, ownerPhones };
}
