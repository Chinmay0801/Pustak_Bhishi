import { useMemo, useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { updateUserRole, deleteUserDoc, setOwnerPhone } from '../../services/userService';
import { isContributedBy } from '../../lib/members';
import { normPhone } from '../../lib/digits';
import { useToast } from '../../context/ToastContext';
import { SectionTitle, Spinner } from '../../components/ui';
import { BTN_SMALL, CARD, INPUT } from '../../components/styles';

function MemberCard({ user, books, txns, isSelf, onResetPassword, onToggleAdmin, onDelete }) {
  const donated = books.filter(b => isContributedBy(b, user));
  const donatedOut = donated.filter(b => b.status === 'borrowed');
  const myTxns = txns.filter(t => t.userId === user.uid);
  const active = myTxns.filter(t => !t.isReturned);
  const finesDue = myTxns.reduce((s, t) => s + (t.fineDue || 0), 0);
  const timesLent = txns.filter(t => donated.some(b => b.id === t.bookId)).length;

  return (
    <article className={`flex flex-col ${CARD}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[17px] leading-6 font-medium text-ink truncate">{user.displayName || 'No name'}</h3>
        {user.isAdmin && <span className="text-sm text-accent-ink">Admin</span>}
      </div>
      <p className="text-sm text-muted truncate">{user.phoneNumber || 'No phone'} · {user.email}</p>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 my-4">
        {[
          ['Books given', donated.length],
          ['Times lent', timesLent],
          ['On loan now', `${active.length} of ${myTxns.length}`],
          ['Fine due', `₹${finesDue}`, finesDue > 0],
        ].map(([label, value, alert]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className={`text-lg leading-6 font-medium tabular-nums ${alert ? 'text-danger' : 'text-ink'}`}>{value}</dd>
          </div>
        ))}
      </dl>

      {active.length > 0 && (
        <div className="mb-4 text-sm text-soft">
          <p className="text-muted">Reading now</p>
          {active.map(t => (
            <p key={t.id}>
              <span className="font-title text-ink">{t.bookTitle}</span>, from {books.find(b => b.id === t.bookId)?.contributor || 'the library'}
              {t.isOverdue && <span className="text-danger">, overdue</span>}
            </p>
          ))}
        </div>
      )}

      {donatedOut.length > 0 && (
        <div className="mb-4 text-sm text-soft">
          <p className="text-muted">Their books on loan</p>
          {donatedOut.map(b => (
            <p key={b.id}><span className="font-title text-ink">{b.title}</span>, with {b.borrowedByName || 'a member'}</p>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 mt-auto">
        <button onClick={() => onResetPassword(user.email)} className={BTN_SMALL}>Reset password</button>
        {!isSelf && (
          <>
            <button onClick={() => onToggleAdmin(user)} className={BTN_SMALL}>{user.isAdmin ? 'Remove admin' : 'Make admin'}</button>
            <button onClick={() => onDelete(user.uid, user.email)} className={`${BTN_SMALL} text-danger!`}>Remove</button>
          </>
        )}
      </div>
    </article>
  );
}

// One owner name from the books, with the phone that links their books to
// the member who signs up with that number.
function OwnerRow({ name, count, phone, member, onSave }) {
  const [value, setValue] = useState(phone);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    await onSave(name, value, phone);
    setSaving(false);
  }

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 border-t border-line first:border-t-0">
      <div className="flex-1 min-w-40">
        <p className="text-[15px] text-ink truncate">{name}</p>
        <p className="text-sm text-muted">
          {count} {count === 1 ? 'book' : 'books'} · {member ? `linked to ${member.displayName || member.email}` : 'not linked yet'}
        </p>
      </div>
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="tel"
          aria-label={`Phone number of ${name}`}
          placeholder="Phone number"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className={`${INPUT} w-44`}
        />
        <button type="submit" disabled={saving || normPhone(value) === phone} className={BTN_SMALL + ' h-11!'}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </form>
    </li>
  );
}

export default function MembersTab({ admin }) {
  const { currentUser } = useAuth();
  const { users, books, txns, ownerPhones, loading, reload } = admin;
  const showToast = useToast();

  // Each owner name on the books, unlinked ones first.
  const owners = useMemo(() => {
    const byName = new Map();
    for (const b of books) {
      const name = b.contributor?.trim();
      if (!name) continue;
      const o = byName.get(name) ?? { name, count: 0, member: null };
      o.count++;
      if (b.contributorUid) o.member ??= users.find(u => u.uid === b.contributorUid) ?? null;
      byName.set(name, o);
    }
    return [...byName.values()].sort((a, b) => (!!a.member - !!b.member) || a.name.localeCompare(b.name));
  }, [books, users]);

  async function handleSaveOwnerPhone(name, value, oldPhone) {
    const phone = normPhone(value);
    if (value.trim() && !phone) {
      showToast('Enter a 10-digit phone number, or leave it empty.', 'error');
      return;
    }
    try {
      await setOwnerPhone(name, phone, oldPhone);
      showToast(phone ? `Saved. ${name}'s books show for the member with this number.` : `Removed the phone of ${name}`);
      await reload();
    } catch (err) {
      showToast('Failed to save the phone: ' + err.message, 'error');
    }
  }

  async function handleResetPassword(email) {
    if (!window.confirm(`Send a password reset email to ${email}?`)) return;
    try {
      await sendPasswordResetEmail(auth, email);
      showToast(`Password reset email sent to ${email}`);
    } catch (err) {
      showToast('Failed to send the email: ' + err.message, 'error');
    }
  }

  async function handleToggleAdmin(user) {
    if (!window.confirm(user.isAdmin ? `Remove admin rights from ${user.displayName || user.email}?` : `Make ${user.displayName || user.email} an admin?`)) return;
    try {
      await updateUserRole(user.uid, !user.isAdmin);
      reload();
    } catch (err) {
      showToast('Failed to change the role: ' + err.message, 'error');
    }
  }

  async function handleDeleteMember(uid, email) {
    if (!window.confirm(`Delete the profile of ${email} for good? This cannot be undone.`)) return;
    try {
      await deleteUserDoc(uid);
      reload();
    } catch (err) {
      showToast('Failed to remove the member: ' + err.message, 'error');
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <SectionTitle>Members</SectionTitle>
        {loading ? (
          <Spinner />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {users.map(user => (
              <MemberCard
                key={user.uid}
                user={user}
                books={books}
                txns={txns}
                isSelf={user.uid === currentUser.uid}
                onResetPassword={handleResetPassword}
                onToggleAdmin={handleToggleAdmin}
                onDelete={handleDeleteMember}
              />
            ))}
          </div>
        )}
      </section>

      <section className={CARD}>
        <SectionTitle>Book owners</SectionTitle>
        <p className="-mt-3 mb-4 text-[15px] text-soft">
          Add each owner's phone number. When a member signs up with that number, these books show as theirs.
        </p>
        {loading ? (
          <Spinner />
        ) : (
          <ul>
            {owners.map(o => (
              <OwnerRow key={o.name} {...o} phone={ownerPhones.get(o.name) ?? ''} onSave={handleSaveOwnerPhone} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
