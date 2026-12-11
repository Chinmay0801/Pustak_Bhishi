import { useState } from 'react';
import { X } from 'lucide-react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { updateUserRole, deleteUserDoc, addPendingInvite, deletePendingInvite } from '../../services/userService';
import { isContributedBy } from '../../lib/members';
import { useToast } from '../../context/ToastContext';
import { Field, SectionTitle, Spinner } from '../../components/ui';
import { BTN_ICON, BTN_PRIMARY, BTN_SMALL, CARD, INPUT } from '../../components/styles';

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

export default function MembersTab({ admin }) {
  const { currentUser } = useAuth();
  const { users, books, txns, invites, loading, reload } = admin;
  const showToast = useToast();
  const [newInviteName, setNewInviteName] = useState('');
  const [newInvitePhone, setNewInvitePhone] = useState('');
  const [busy, setBusy] = useState(false);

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

  async function handleAddInvite(e) {
    e.preventDefault();
    if (!newInviteName.trim() || !newInvitePhone.trim()) return;
    setBusy(true);
    try {
      await addPendingInvite(newInviteName.trim(), newInvitePhone.trim());
      setNewInviteName('');
      setNewInvitePhone('');
      await reload();
    } catch (err) {
      showToast('Failed to add the name: ' + err.message, 'error');
    }
    setBusy(false);
  }

  async function handleDeleteInvite(invite) {
    if (!window.confirm(`Remove ${invite.name} from the list?`)) return;
    setBusy(true);
    try {
      await deletePendingInvite(invite.id);
      await reload();
    } catch (err) {
      showToast('Failed to remove the name: ' + err.message, 'error');
    }
    setBusy(false);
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
        <SectionTitle>Not signed up yet</SectionTitle>
        <p className="-mt-3 mb-4 text-[15px] text-soft">New members pick their name from this list when they first sign in</p>
        <form onSubmit={handleAddInvite} className="grid md:grid-cols-[1fr_1fr_auto] md:items-end gap-4 mb-6">
          <Field label="Full name">
            <input type="text" value={newInviteName} onChange={(e) => setNewInviteName(e.target.value)} className={INPUT} required />
          </Field>
          <Field label="Phone number">
            <input type="tel" value={newInvitePhone} onChange={(e) => setNewInvitePhone(e.target.value)} className={INPUT} required />
          </Field>
          <button type="submit" disabled={busy || loading} className={BTN_PRIMARY}>Add name</button>
        </form>
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8">
          {invites.map(invite => (
            <li key={invite.id} className="flex items-center justify-between gap-3 py-2 border-t border-line">
              <div className="min-w-0">
                <p className="text-[15px] text-ink truncate">{invite.name}</p>
                <p className="text-sm text-muted tabular-nums">{invite.phone || 'No phone'}</p>
              </div>
              <button onClick={() => handleDeleteInvite(invite)} disabled={busy} aria-label={`Remove ${invite.name}`} title="Remove" className={BTN_ICON}>
                <X size={18} strokeWidth={1.5} />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
