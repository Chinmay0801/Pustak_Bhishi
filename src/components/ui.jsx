import { fmtDate, loanText } from './styles';

export function PageHeader({ title, sub, children }) {
  return (
    <div className="flex items-end justify-between flex-wrap gap-4 mb-6">
      <div>
        <h1 className="text-[28px] leading-9 font-medium text-ink">{title}</h1>
        {sub && <p className="text-[15px] text-soft tabular-nums">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function SectionTitle({ children }) {
  return <h2 className="text-lg leading-6 font-medium text-ink mb-4">{children}</h2>;
}

export function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block mb-1 text-sm text-soft">{label}</span>
      {children}
    </label>
  );
}

export function Stats({ items, loading }) {
  return (
    <dl className={`grid gap-px mb-8 overflow-hidden rounded-xl border border-line bg-line bg-clip-padding ${items.length === 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'}`}>
      {items.map(({ label, value, alert }) => (
        <div key={label} className="flex flex-col-reverse gap-1 p-4 sm:px-6 bg-surface">
          <dd className={`text-[28px] leading-8 font-medium tabular-nums ${alert && !loading ? 'text-danger' : 'text-ink'}`}>{loading ? '–' : value}</dd>
          <dt className="text-sm text-soft">{label}</dt>
        </div>
      ))}
    </dl>
  );
}

export function Tabs({ items, active, onChange }) {
  return (
    <div className="flex gap-6 mb-6 border-b border-line overflow-x-auto">
      {items.map(({ id, label, count }) => (
        <button
          key={id}
          onClick={() => onChange(id)}
          aria-current={active === id ? 'true' : undefined}
          className={`h-11 shrink-0 border-b-2 text-[15px] font-medium transition-colors -outline-offset-2 ${active === id ? 'border-accent-ink text-ink' : 'border-transparent text-muted hover:text-ink'}`}
        >
          {label}
          {count > 0 && <span className="ml-2 font-normal text-muted tabular-nums">{count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Spinner() {
  return (
    <div role="status" aria-label="Loading" className="flex justify-center py-16">
      <div className="w-6 h-6 rounded-full animate-spin border-2 border-line-strong border-t-accent-ink" />
    </div>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="px-4 py-12 text-center border border-dashed border-line-strong rounded-xl">
      <p className="text-[15px] text-ink">{title}</p>
      {children && <div className="mt-1 text-sm text-soft">{children}</div>}
    </div>
  );
}

const CLOTHS = ['#2f5547', '#6f2c34', '#2c3f5c', '#7a5722', '#4a5259', '#85432f'];

// The same title always gets the same cloth.
function clothFor(title = '') {
  let hash = 2166136261; // FNV-1a: spreads short, similar titles evenly
  for (const ch of title) hash = Math.imul(hash ^ ch.codePointAt(0), 16777619) >>> 0;
  return { '--cloth': CLOTHS[(hash >>> 16) % CLOTHS.length] };
}

// Decorative: the title is always written next to it.
export function Cover({ title, author, large }) {
  if (!large) return <div aria-hidden="true" style={clothFor(title)} className="cloth cloth-cover shrink-0 w-8 h-12" />;
  return (
    <div aria-hidden="true" style={clothFor(title)} className="cloth cloth-cover shrink-0 flex w-28 h-40 py-2 pr-2 pl-4 font-title text-center">
      <div className="flex flex-col justify-between w-full min-w-0 px-1 py-2 border border-current/35">
        <span className={`line-clamp-4 break-words ${title?.length > 18 ? 'text-[13px] leading-[18px]' : 'text-base leading-[22px]'}`}>{title}</span>
        <span className="text-[11px] leading-4 opacity-80 truncate">{author}</span>
      </div>
    </div>
  );
}

// The return date, stamped like a library slip. Red only when overdue.
export function DueStamp({ date, late, done }) {
  return (
    <span className={`inline-block -rotate-2 px-2 py-0.5 rounded-sm border-[1.5px] border-current text-sm leading-5 font-medium tabular-nums whitespace-nowrap ${done ? 'text-muted' : late ? 'text-danger' : 'text-accent-ink'}`}>
      {fmtDate(date)}
    </span>
  );
}

// A book the member has right now.
export function LoanCard({ txn, children }) {
  return (
    <div className="flex gap-4 p-4 bg-surface border border-line rounded-xl">
      <Cover title={txn.bookTitle} large />
      <div className="flex flex-col items-start flex-1 min-w-0">
        <p className="font-title text-lg leading-7 text-ink line-clamp-2">{txn.bookTitle}</p>
        <p className="text-sm text-muted">Borrowed {fmtDate(txn.borrowedAt)}</p>
        <div className="mt-3"><DueStamp date={txn.dueDate} late={txn.isOverdue} /></div>
        <p className={`mt-2 text-sm ${txn.isOverdue ? 'text-danger' : 'text-soft'}`}>
          {loanText(txn)}{txn.fineDue > 0 && `, ₹${txn.fineDue} fine`}
        </p>
        {children && <div className="mt-auto pt-3">{children}</div>}
      </div>
    </div>
  );
}

// Filled dot = on the shelf, ring = out on loan.
export function Availability({ status }) {
  const available = status === 'available';
  return (
    <span className="inline-flex items-center gap-2 text-sm text-soft whitespace-nowrap">
      <span className={`w-2 h-2 rounded-full border-[1.5px] ${available ? 'bg-accent-ink border-accent-ink' : 'border-muted'}`} />
      {available ? 'Available' : 'On loan'}
    </span>
  );
}

const SHELVES = [
  [['श्यामची आई', 44, 208], ['कोसला', 36, 184], ['व्यक्ती आणि वल्ली', 52, 224], ['ययाति', 40, 200], ['पानिपत', 60, 232], ['बनगरवाडी', 32, 176], ['माझी जन्मठेप', 48, 216], ['पार्टनर', 36, 188], ['गोष्टी माणसांच्या', 44, 204], ['दुनियादारी', 48, 220], ['रारंगढांग', 40, 192], ['एक होता कार्व्हर', 44, 212], ['थैलीभर गोष्टी', 40, 196], ['बटाट्याची चाळ', 48, 208]],
  [['एक होता कार्व्हर', 48, 220], ['थैलीभर गोष्टी', 36, 188], ['दुनियादारी', 56, 228], ['बटाट्याची चाळ', 44, 204], ['रारंगढांग', 32, 180], ['मुक्तांगणची गोष्ट', 48, 216], ['पार्टनर', 40, 196], ['माझी जन्मठेप', 52, 224], ['श्यामची आई', 36, 184], ['बनगरवाडी', 44, 208], ['ययाति', 48, 200], ['पानिपत', 60, 232], ['कोसला', 36, 188], ['गोष्टी माणसांच्या', 44, 212]],
];

// The login picture: books from the group's own list.
export function Shelf({ rows = 2 }) {
  return (
    <div aria-hidden="true" className="space-y-8 select-none">
      {SHELVES.slice(0, rows).map((books, i) => (
        <div key={i}>
          <div className="flex items-end gap-0.5 pl-6 overflow-hidden">
            {books.map(([title, width, height]) => (
              <div key={title} style={{ ...clothFor(title), width, height }} className="cloth cloth-spine shrink-0 flex items-center justify-center font-title text-lg">
                <span className="[writing-mode:vertical-rl] whitespace-nowrap">{title}</span>
              </div>
            ))}
          </div>
          <div className="h-3 bg-shelf-board" />
        </div>
      ))}
    </div>
  );
}
