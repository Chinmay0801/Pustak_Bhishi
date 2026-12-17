import { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getAllUsers, getOwnerPhones } from '../services/userService';
import { getAllTransactions, getBooks, linkContributors } from '../services/bookService';
import { initializeGlobalSettings } from '../services/settingsService';
import ProfileTab from './settings/ProfileTab';
import BooksTab from './settings/BooksTab';
import MembersTab from './settings/MembersTab';
import ConfigTab from './settings/ConfigTab';
import { Empty, PageHeader, Tabs } from '../components/ui';
import { BTN_SECONDARY, PAGE } from '../components/styles';

const ADMIN_TABS = ['books', 'members', 'config'];

// Users, books, transactions and owner phones shared by the admin tabs.
async function fetchAdminData() {
  await initializeGlobalSettings();
  const [users, books, txns, ownerPhones] = await Promise.all([
    getAllUsers(),
    getBooks(),
    getAllTransactions(),
    getOwnerPhones(),
  ]);
  // Backfill contributorUid for books whose owner has since joined.
  const linked = await linkContributors(books, users, ownerPhones).catch((err) => {
    console.error('Failed to link contributors', err);
    return 0;
  });
  return { users, books: linked > 0 ? await getBooks() : books, txns, ownerPhones };
}

function useAdminData(enabled) {
  const [data, setData] = useState({ users: [], books: [], txns: [], ownerPhones: new Map() });
  const [loaded, setLoaded] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [error, setError] = useState(null);

  const apply = useCallback((promise) => promise
    .then((d) => { setData(d); setError(null); })
    .catch((err) => { console.error("Failed to load admin data", err); setError(err.message); })
    .finally(() => { setLoaded(true); setReloading(false); }), []);

  useEffect(() => {
    if (enabled && !loaded) apply(fetchAdminData());
  }, [enabled, loaded, apply]);

  const reload = useCallback(() => {
    setReloading(true);
    return apply(fetchAdminData());
  }, [apply]);

  return { ...data, loading: !loaded || reloading, error, reload };
}

export default function Settings() {
  const { currentUser, userProfile } = useAuth();
  const location = useLocation();

  const defaultTab = new URLSearchParams(location.search).get('tab') || 'profile';
  const [activeTab, setActiveTab] = useState(defaultTab);
  useEffect(() => { setActiveTab(defaultTab); }, [defaultTab]);

  const isAdmin = !!userProfile?.isAdmin;
  const admin = useAdminData(isAdmin && ADMIN_TABS.includes(activeTab));

  // Missing data must not look like an empty library: the Excel import would
  // find no duplicates and add every book again.
  const adminReady = isAdmin && (admin.loading || !admin.error);

  const isMarathi = userProfile?.language === 'marathi';
  const TABS = [
    { id: 'profile', label: isMarathi ? 'प्रोफाइल' : 'Profile' },
    { id: 'books', label: isMarathi ? 'पुस्तके' : 'Books' },
    { id: 'members', label: isMarathi ? 'सभासद' : 'Members' },
    { id: 'config', label: isMarathi ? 'सेटिंग्ज' : 'Library' },
  ];
  const title = isAdmin ? (isMarathi ? 'सेटिंग्ज' : 'Settings') : (isMarathi ? 'माझे खाते' : 'My profile');

  return (
    <div className={PAGE}>
      <PageHeader title={title} sub={currentUser.email} />

      {isAdmin && <Tabs items={TABS} active={activeTab} onChange={setActiveTab} />}

      {activeTab === 'profile' && <ProfileTab isMarathi={isMarathi} />}
      {isAdmin && !adminReady && ADMIN_TABS.includes(activeTab) && (
        <Empty title="Could not load the library data">
          <p className="mb-4">{admin.error}</p>
          <button onClick={admin.reload} className={BTN_SECONDARY}>Try again</button>
        </Empty>
      )}
      {activeTab === 'books' && adminReady && <BooksTab admin={admin} />}
      {activeTab === 'members' && adminReady && <MembersTab admin={admin} />}
      {activeTab === 'config' && adminReady && <ConfigTab admin={admin} />}
    </div>
  );
}
