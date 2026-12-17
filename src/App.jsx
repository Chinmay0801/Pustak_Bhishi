import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import Navbar from './components/Navbar';
import { Empty, Spinner } from './components/ui';
import { BTN_SECONDARY } from './components/styles';

// Route-level code splitting: each page (and heavy deps like xlsx) loads on demand.
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Catalog = lazy(() => import('./pages/Catalog'));
const Login = lazy(() => import('./pages/Login'));
const MyBooks = lazy(() => import('./pages/MyBooks'));
const Settings = lazy(() => import('./pages/Settings'));
const SetupProfile = lazy(() => import('./pages/SetupProfile'));
const Transactions = lazy(() => import('./pages/Transactions'));

// Protected Route Component
function PrivateRoute({ children, requireAdmin }) {
  const { currentUser, userProfile, profileError, refreshProfile } = useAuth();
  const location = useLocation();

  if (!currentUser) {
    return <Navigate to="/login" />;
  }

  if (profileError) {
    return (
      <div className="w-full max-w-lg mx-auto px-4 py-10">
        <Empty title="Could not load your profile">
          <p className="mb-4">Check your connection and try again.</p>
          <button onClick={refreshProfile} className={BTN_SECONDARY}>Try again</button>
        </Empty>
      </div>
    );
  }

  const isProfileComplete = userProfile?.displayName && userProfile?.phoneNumber;
  if (!isProfileComplete && location.pathname !== '/setup-profile') {
    return <Navigate to="/setup-profile" />;
  }

  if (requireAdmin && !userProfile?.isAdmin) {
    return <Navigate to="/" />;
  }

  return children;
}

function App() {
  const { currentUser } = useAuth();

  return (
    <ToastProvider>
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className={`flex-1 flex flex-col ${currentUser ? 'pb-16 md:pb-0' : ''}`}>
        <Suspense fallback={<Spinner />}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route 
            path="/" 
            element={
              <PrivateRoute>
                <Dashboard />
              </PrivateRoute>
            } 
          />
          <Route 
            path="/books" 
            element={
              <PrivateRoute>
                <Catalog />
              </PrivateRoute>
            } 
          />
          <Route 
            path="/my-books" 
            element={
              <PrivateRoute>
                <MyBooks />
              </PrivateRoute>
            } 
          />
          <Route 
            path="/settings" 
            element={
              <PrivateRoute>
                <Settings />
              </PrivateRoute>
            } 
          />
          <Route 
            path="/setup-profile" 
            element={
              <PrivateRoute>
                <SetupProfile />
              </PrivateRoute>
            } 
          />
          <Route 
            path="/transactions" 
            element={
              <PrivateRoute requireAdmin={true}>
                <Transactions />
              </PrivateRoute>
            } 
          />
        </Routes>
        </Suspense>
      </main>
    </div>
    </ToastProvider>
  );
}

export default App;
