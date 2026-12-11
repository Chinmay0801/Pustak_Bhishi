// Shared class names and formatting, used by every page.
import { toDate } from '../lib/loanPolicy';

export const PAGE = 'w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8';
export const CARD = 'bg-surface border border-line rounded-xl p-4 sm:p-6';
export const LIST = 'bg-surface border border-line rounded-xl divide-y divide-line overflow-hidden';
// 16px text on phones: iOS zooms the page when a focused input is smaller.
export const INPUT = 'w-full h-11 px-3 bg-surface border border-line-strong rounded-lg text-base sm:text-[15px] text-ink placeholder:text-muted transition-colors hover:border-muted disabled:bg-raised disabled:text-muted disabled:border-line';

const BTN = 'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const SECONDARY = 'bg-surface text-ink border border-line-strong hover:bg-raised';
export const BTN_PRIMARY = `${BTN} h-11 px-4 text-[15px] bg-accent text-white hover:bg-accent-hover`;
export const BTN_SECONDARY = `${BTN} h-11 px-4 text-[15px] ${SECONDARY}`;
export const BTN_DANGER = `${BTN} h-11 px-4 text-[15px] bg-danger-fill text-white hover:opacity-90`;
export const BTN_SMALL = `${BTN} h-9 px-3 text-sm ${SECONDARY}`;
export const BTN_ICON = 'inline-flex items-center justify-center w-9 h-9 rounded-lg text-soft transition-colors hover:bg-raised hover:text-ink';
export const LINK = 'text-accent-ink font-medium underline-offset-4 hover:underline';

export const TABLE = 'w-full text-[15px] tabular-nums';
export const TH = 'px-4 py-3 text-left text-sm font-normal text-muted whitespace-nowrap';
export const TD = 'px-4 py-3';

export function fmtDate(value) {
  const d = toDate(value);
  return d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
}

const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

// `loan` carries the fields from computeLoanStatus.
export function loanText(loan) {
  if (loan.isOverdue) return `${days(loan.daysOverdue)} overdue`;
  if (loan.daysLeft === 0) return 'Due today';
  return `${days(loan.daysLeft)} left${loan.daysLeft <= 10 ? ', return soon' : ''}`;
}
