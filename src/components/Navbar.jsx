import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeftRight, BookOpen, House, Library, LogOut, Moon, Settings, Sun, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { BTN_ICON } from './styles';

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2 text-lg leading-none font-semibold text-ink">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="w-6 h-6 fill-accent-ink">
        <rect x="3" y="4" width="5" height="16" rx="1" />
        <rect x="9.5" y="7" width="4" height="13" rx="1" />
        <rect x="15" y="4.5" width="5" height="16" rx="1" transform="rotate(-9 17.5 12.5)" />
      </svg>
      Pustak Bhishi
    </span>
  );
}

export default function Navbar() {
  const { currentUser, userProfile, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  if (!currentUser) return null;

  async function handleLogout() {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      console.error('Failed to log out', error);
    }
  }

  const isAdmin = userProfile?.isAdmin;
  const isMarathi = userProfile?.language === 'marathi';
  const links = [
    { to: '/', icon: House, label: isMarathi ? 'मुख्य पृष्ठ' : 'Home' },
    { to: '/books', icon: Library, label: isMarathi ? 'पुस्तके' : 'Catalog' },
    isAdmin
      ? { to: '/transactions', icon: ArrowLeftRight, label: isMarathi ? 'व्यवहार' : 'Transactions' }
      : { to: '/my-books', icon: BookOpen, label: isMarathi ? 'माझी पुस्तके' : 'My books' },
    isAdmin
      ? { to: '/settings', icon: Settings, label: isMarathi ? 'सेटिंग्ज' : 'Settings' }
      : { to: '/settings', icon: UserRound, label: isMarathi ? 'माझे खाते' : 'My profile' },
  ];
  const current = (to) => (location.pathname === to ? 'page' : undefined);
  const logoutLabel = isMarathi ? 'बाहेर पडा' : 'Log out';
  const themeLabel = isDark ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-surface border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link to="/" className="flex"><Wordmark /></Link>
            <nav aria-label="Main" className="hidden md:flex items-center gap-1">
              {links.map(({ to, label }) => (
                <Link key={to} to={to} aria-current={current(to)} className="h-9 px-3 inline-flex items-center rounded-lg text-[15px] text-soft transition-colors hover:text-ink aria-[current]:bg-raised aria-[current]:text-ink">
                  {label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-1">
            <span className="hidden md:inline mr-2 text-[15px] text-soft truncate max-w-56">
              {userProfile?.displayName || currentUser.email}{isAdmin && <span className="text-muted"> · Admin</span>}
            </span>
            <button onClick={toggleTheme} title={themeLabel} aria-label={themeLabel} className={BTN_ICON}>
              {isDark ? <Sun size={18} strokeWidth={1.5} /> : <Moon size={18} strokeWidth={1.5} />}
            </button>
            <button onClick={handleLogout} title={logoutLabel} aria-label={logoutLabel} className={BTN_ICON}>
              <LogOut size={18} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </header>

      <nav aria-label="Main" className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-line pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-4 h-16">
          {links.map(({ to, icon: Icon, label }) => (
            <Link key={to} to={to} aria-current={current(to)} className="flex flex-col items-center justify-center gap-1 text-xs text-muted transition-colors -outline-offset-2 aria-[current]:text-accent-ink aria-[current]:font-medium">
              <Icon size={20} strokeWidth={1.5} />
              {label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
