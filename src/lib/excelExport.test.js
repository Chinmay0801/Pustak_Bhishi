import { describe, it, expect } from 'vitest';
import { bookRows } from './excelExport';
import { parseBookRows } from './excelImport';

const books = [
  { bookNumber: '12', title: 'मृत्युंजय', author: 'शिवाजी सावंत', price: '300', contributor: 'Neha Gogate', status: 'borrowed', borrowedByName: 'Aditi' },
  { bookNumber: '3', title: 'श्यामची आई', author: 'साने गुरुजी', price: '', contributor: 'Aditi Soman', status: 'available' },
];

describe('bookRows', () => {
  it('reads back through the importer: same books, owner phones, nothing added twice', () => {
    const rows = bookRows(books, new Map([['Neha Gogate', '9123456789']]));
    expect(rows.slice(1).map((r) => r[0])).toEqual(['3', '12']);

    const fresh = parseBookRows(rows, []);
    expect(fresh.books.map((b) => [b.bookNumber, b.title, b.author, b.contributor])).toEqual([
      ['3', 'श्यामची आई', 'साने गुरुजी', 'Aditi Soman'],
      ['12', 'मृत्युंजय', 'शिवाजी सावंत', 'Neha Gogate'],
    ]);
    expect(fresh.ownerPhones.get('Neha Gogate')).toBe('9123456789');
    expect(parseBookRows(rows, books).books).toEqual([]);
  });
});
