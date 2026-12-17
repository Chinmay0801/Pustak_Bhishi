import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { updatePassword, EmailAuthProvider, GoogleAuthProvider, linkWithCredential, reauthenticateWithPopup, deleteUser } from 'firebase/auth';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { updateUserProfile, deleteUserDoc } from '../../services/userService';
import { getPastTransactions, getActiveTransactions } from '../../services/bookService';
import { getGlobalSettings } from '../../services/settingsService';
import { useToast } from '../../context/ToastContext';
import { normPhone } from '../../lib/digits';
import { Cover, Empty, Field, SectionTitle, Spinner } from '../../components/ui';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, CARD, INPUT, LINK, fmtDate } from '../../components/styles';

const APP_VERSION = '1.0.0';

function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  return (
    <div className="inline-flex gap-1 p-1 bg-raised rounded-lg">
      {[['light', Sun, 'Light'], ['dark', Moon, 'Dark']].map(([id, Icon, label]) => (
        <button
          key={id}
          onClick={() => setTheme(id)}
          aria-pressed={theme === id}
          className={`inline-flex items-center gap-2 h-9 px-4 rounded-md border text-[15px] transition-colors ${theme === id ? 'bg-surface border-line-strong text-ink' : 'border-transparent text-soft hover:text-ink'}`}
        >
          <Icon size={18} strokeWidth={1.5} />
          {label}
        </button>
      ))}
    </div>
  );
}

export default function ProfileTab({ isMarathi }) {
  const { currentUser, userProfile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const showToast = useToast();

  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [phoneNumber, setPhoneNumber] = useState(userProfile?.phoneNumber || '');
  const [language, setLanguage] = useState(userProfile?.language || 'english');
  const [savingProfile, setSavingProfile] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [changingPass, setChangingPass] = useState(false);
  const [linkPassword, setLinkPassword] = useState('');
  const [linkingPassword, setLinkingPassword] = useState(false);
  const [pastTransactions, setPastTransactions] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [libraryInfo, setLibraryInfo] = useState({ libraryName: '', contactNumber: '' });

  useEffect(() => {
    let cancelled = false;
    getPastTransactions(currentUser.uid)
      .then((data) => { if (!cancelled) setPastTransactions(data); })
      .catch((err) => console.error('Failed to load history', err))
      .finally(() => { if (!cancelled) setLoadingHistory(false); });
    return () => { cancelled = true; };
  }, [currentUser.uid]);

  // Library name / contact are shown to every user in the About card.
  useEffect(() => {
    getGlobalSettings()
      .then((settings) => { if (settings) setLibraryInfo((prev) => ({ ...prev, ...settings })); })
      .catch((err) => console.error('Failed to load library info', err));
  }, []);

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (!displayName.trim() || !normPhone(phoneNumber)) {
      showToast('Enter your name and a 10-digit mobile number.', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      await updateUserProfile(currentUser.uid, { displayName, phoneNumber: normPhone(phoneNumber), language });
      await refreshProfile();
      showToast('Profile saved');
    } catch (err) {
      showToast('Failed to save the profile: ' + err.message, 'error');
    }
    setSavingProfile(false);
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    if (!newPassword.trim()) return;
    setChangingPass(true);
    try {
      await updatePassword(currentUser, newPassword);
      showToast('Password updated');
      setNewPassword('');
    } catch (err) {
      if (err.code === 'auth/requires-recent-login') {
        showToast('For security, please log out, sign in again, then change your password.', 'error');
      } else {
        showToast('Failed to update the password: ' + err.message, 'error');
      }
    }
    setChangingPass(false);
  }

  async function handleLinkPassword(e) {
    e.preventDefault();
    if (!linkPassword.trim() || linkPassword.length < 6) {
      showToast('Password must be at least 6 characters.', 'error');
      return;
    }
    setLinkingPassword(true);
    try {
      const credential = EmailAuthProvider.credential(currentUser.email, linkPassword);
      await linkWithCredential(currentUser, credential);
      showToast('Password added. You can now sign in with Google or with your email and password.');
      setLinkPassword('');
    } catch (err) {
      if (err.code === 'auth/requires-recent-login') {
        showToast('For security, please log out, sign in again with Google, then try again.', 'error');
      } else {
        showToast('Failed to add the password: ' + err.message, 'error');
      }
    }
    setLinkingPassword(false);
  }

  async function handleDeleteAccount() {
    if (!window.confirm('This will permanently delete your Pustak Bhishi account and profile. This cannot be undone. Continue?')) return;
    setDeletingAccount(true);
    try {
      const [active, past] = await Promise.all([
        getActiveTransactions(currentUser.uid),
        getPastTransactions(currentUser.uid),
      ]);
      if (active.length > 0) {
        throw new Error(`You still have ${active.length} ${active.length === 1 ? 'book' : 'books'} on loan. Please return them before deleting your account.`);
      }
      const unpaid = past.reduce((sum, t) => sum + (t.fineDue || 0), 0);
      if (unpaid > 0) {
        throw new Error(`You have ₹${unpaid} in unpaid fines. Please pay the library admin before deleting your account.`);
      }

      // Firebase only deletes a login made in the last few minutes. Check that
      // before removing the profile, or a failure leaves a login with no profile.
      if (isGoogleUser) {
        await reauthenticateWithPopup(currentUser, new GoogleAuthProvider());
      } else if (Date.now() - Date.parse(currentUser.metadata.lastSignInTime) > 4 * 60 * 1000) {
        throw new Error('For security, please sign out, sign in again, then delete your account within a few minutes.');
      }

      await deleteUserDoc(currentUser.uid);
      await deleteUser(currentUser);
      navigate('/login');
    } catch (err) {
      showToast(err.code === 'auth/requires-recent-login'
        ? 'For security, please sign out, sign in again, then delete your account.'
        : 'Could not delete the account: ' + err.message, 'error');
      setDeletingAccount(false);
    }
  }

  const isGoogleUser = currentUser?.providerData?.some(p => p.providerId === 'google.com');

  const t = {
    personalInfo: isMarathi ? 'वैयक्तिक माहिती' : 'Personal details',
    displayName: isMarathi ? 'तुमचे नाव' : 'Name',
    phone: isMarathi ? 'फोन नंबर' : 'Phone number',
    language: isMarathi ? 'भाषा' : 'Language',
    email: isMarathi ? 'ईमेल' : 'Email',
    save: isMarathi ? 'सेव्ह करा' : 'Save profile',
    saving: isMarathi ? 'सेव्ह करत आहे…' : 'Saving…'
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <div className="space-y-6">
        <section className={CARD}>
          <SectionTitle>{t.personalInfo}</SectionTitle>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <Field label={t.displayName}>
              <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className={INPUT} />
            </Field>
            <Field label={t.phone}>
              <input type="tel" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} className={INPUT} />
            </Field>
            <Field label={t.language}>
              <select value={language} onChange={(e) => setLanguage(e.target.value)} className={INPUT}>
                <option value="english">English</option>
                <option value="marathi">मराठी (Marathi)</option>
              </select>
            </Field>
            <Field label={t.email}>
              <input type="email" disabled value={currentUser.email} className={INPUT} />
            </Field>
            <button type="submit" disabled={savingProfile} className={BTN_PRIMARY}>
              {savingProfile ? t.saving : t.save}
            </button>
          </form>
        </section>

        <section className={CARD}>
          <SectionTitle>Password</SectionTitle>
          {isGoogleUser ? (
            <form onSubmit={handleLinkPassword} className="space-y-4">
              <p className="text-[15px] text-soft">
                You sign in with Google. Add a password to also sign in with your email.
              </p>
              <Field label="New password, at least 6 characters">
                <input type="password" autoComplete="new-password" value={linkPassword} onChange={(e) => setLinkPassword(e.target.value)} minLength={6} className={INPUT} />
              </Field>
              <button type="submit" disabled={linkingPassword || !linkPassword} className={BTN_SECONDARY}>
                {linkingPassword ? 'Adding…' : 'Add password'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleChangePassword} className="space-y-4">
              <Field label="New password, at least 6 characters">
                <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={6} className={INPUT} />
              </Field>
              <button type="submit" disabled={changingPass || !newPassword} className={BTN_SECONDARY}>
                {changingPass ? 'Updating…' : 'Update password'}
              </button>
            </form>
          )}
        </section>
      </div>

      <div className="space-y-6">
        <section className={CARD}>
          <SectionTitle>Borrow history</SectionTitle>
          {loadingHistory ? (
            <Spinner />
          ) : pastTransactions.length === 0 ? (
            <Empty title="Books you return will show here" />
          ) : (
            <ul className="max-h-[420px] overflow-y-auto divide-y divide-line">
              {pastTransactions.map(txn => (
                <li key={txn.id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                  <Cover title={txn.bookTitle} />
                  <div className="min-w-0">
                    <p className="font-title text-base text-ink truncate">{txn.bookTitle}</p>
                    <p className="text-sm text-muted tabular-nums">{fmtDate(txn.borrowedAt)} to {fmtDate(txn.returnedAt)}</p>
                    {txn.fineDue > 0 && <p className="text-sm text-danger">₹{txn.fineDue} fine unpaid</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={CARD}>
          <SectionTitle>Appearance</SectionTitle>
          <ThemeSwitcher />
        </section>

        <section className={CARD}>
          <SectionTitle>About</SectionTitle>
          <div className="space-y-1 text-[15px] text-soft">
            <p>{libraryInfo.libraryName || 'Pustak Bhishi'}, version {APP_VERSION}</p>
            {libraryInfo.contactNumber && (
              <a
                href={`https://wa.me/${libraryInfo.contactNumber.replace(/\D/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className={LINK}
              >
                Message the library admin on WhatsApp
              </a>
            )}
          </div>
        </section>

        <section className={CARD}>
          <SectionTitle>Delete account</SectionTitle>
          <p className="mb-4 text-[15px] text-soft">
            This deletes your account and profile for good. Your borrow history stays on the library record. Return any borrowed books first.
          </p>
          <button onClick={handleDeleteAccount} disabled={deletingAccount} className={BTN_DANGER}>
            {deletingAccount ? 'Deleting…' : 'Delete my account'}
          </button>
        </section>
      </div>
    </div>
  );
}
