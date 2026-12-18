import { useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { Wordmark } from '../components/Navbar';
import { Field, Shelf } from '../components/ui';
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, LINK } from '../components/styles';

// Google blocks sign-in inside the browsers built into WhatsApp, Instagram and Facebook.
const IN_APP_BROWSER = /WhatsApp|Instagram|FBAN|FBAV|FB_IAB|Line\//i.test(navigator.userAgent);

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="w-[18px] h-[18px]">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24s.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLogin, setIsLogin] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login, signup, loginWithGoogle } = useAuth();
  const showToast = useToast();
  const navigate = useNavigate();

  async function handleGoogleLogin() {
    setError('');
    setLoading(true);
    try {
      await loginWithGoogle();
      navigate('/');
    } catch (err) {
      setError('Google login failed. Please try again.');
    }
    setLoading(false);
  }

  // Also gives a password to an account made with Google, so it can sign in
  // either way.
  async function handleResetPassword() {
    setError('');
    if (!email.trim()) {
      setError('Enter your email above first, then tap "Forgot password?" again.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      showToast(`If ${email.trim()} has an account, we sent it a link to set a password. Check spam too.`);
    } catch (err) {
      setError(err.code === 'auth/invalid-email' ? 'That email address is not valid.' : `Could not send the email (${err.code || err.message}).`);
    }
    setLoading(false);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await signup(email, password);
        showToast(`We sent a link to ${email}. Open it so your password keeps working if you later use Google.`);
      }
      navigate('/');
    } catch (err) {
      switch (err.code) {
        case 'auth/invalid-credential':
          setError('Wrong email or password. If you joined with Google, use "Continue with Google", or tap "Forgot password?" to set a password for this email.');
          break;
        case 'auth/user-not-found':
          setError('No account found. Please register first.');
          break;
        case 'auth/wrong-password':
          setError('Incorrect password. Try again.');
          break;
        case 'auth/email-already-in-use':
          setError('This email already has an account (maybe made with Google). Sign in, or tap "Forgot password?" on the sign-in page to set a password.');
          break;
        case 'auth/weak-password':
          setError('Password should be at least 6 characters.');
          break;
        case 'auth/invalid-email':
          setError('That email address is not valid.');
          break;
        case 'auth/operation-not-allowed':
          setError('Email sign-up is turned off for this library. Ask the admin to enable Email/Password in Firebase.');
          break;
        case 'auth/too-many-requests':
          setError('Too many tries. Wait a few minutes, or tap "Forgot password?".');
          break;
        default:
          setError(`Something went wrong (${err.code || err.message}). Please try again.`);
      }
    }

    setLoading(false);
  }

  return (
    <div className="flex-1 grid lg:grid-cols-2">
      <div className="flex flex-col justify-between gap-6 pt-6 lg:pt-10 bg-shelf-wall overflow-hidden">
        <div className="px-6 lg:px-10"><Wordmark /></div>
        <div className="hidden lg:block">
          <p className="px-10 mb-12 max-w-lg text-[32px] leading-10 font-medium text-ink">
            800+ Marathi books, lent and borrowed between members
          </p>
          <Shelf />
        </div>
        <div className="lg:hidden"><Shelf rows={1} /></div>
      </div>

      <div className="flex items-start lg:items-center justify-center px-6 py-10 bg-surface">
        <div className="w-full max-w-sm">
          <h1 className="mb-6 text-[28px] leading-9 font-medium text-ink">{isLogin ? 'Sign in' : 'Create an account'}</h1>

          {error && <p role="alert" className="mb-6 text-[15px] text-danger">{error}</p>}

          {IN_APP_BROWSER && (
            <p className="mb-4 text-[15px] text-soft">
              For Google sign-in, open this page in Chrome or Safari: tap ⋮ or ⋯ and choose "Open in browser". Email sign-in works here.
            </p>
          )}

          <button onClick={handleGoogleLogin} disabled={loading} className={`w-full ${BTN_SECONDARY}`}>
            <GoogleIcon />
            Continue with Google
          </button>

          <div className="flex items-center gap-3 my-6 text-sm text-muted before:flex-1 before:h-px before:bg-line after:flex-1 after:h-px after:bg-line">or use email</div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Field label="Email">
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT} />
            </Field>
            <Field label="Password">
              <input type="password" required minLength={6} autoComplete={isLogin ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} className={INPUT} />
            </Field>
            {isLogin && (
              <button type="button" onClick={handleResetPassword} disabled={loading} className={`${LINK} text-[15px]`}>
                Forgot password?
              </button>
            )}
            <button type="submit" disabled={loading} className={`w-full ${BTN_PRIMARY}`}>
              {loading ? 'Please wait…' : isLogin ? 'Sign in' : 'Create account'}
            </button>
          </form>

          <p className="mt-6 text-[15px] text-soft">
            {isLogin ? 'No account yet?' : 'Already have an account?'}{' '}
            <button
              onClick={() => {
                setIsLogin(!isLogin);
                setError('');
              }}
              className={LINK}
            >
              {isLogin ? 'Register' : 'Sign in'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
