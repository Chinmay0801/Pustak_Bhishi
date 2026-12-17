import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { updateUserProfile, canBootstrapAdmin, bootstrapFirstAdmin } from '../services/userService';
import { Field, Spinner } from '../components/ui';
import { normPhone } from '../lib/digits';
import { BTN_PRIMARY, BTN_SECONDARY, CARD, INPUT } from '../components/styles';

export default function SetupProfile() {
  const { currentUser, userProfile, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [checkFailed, setCheckFailed] = useState(false);
  const [canBootstrap, setCanBootstrap] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');

  // Only for signed-in users who still need to finish setup
  useEffect(() => {
    if (!currentUser) {
      navigate('/login');
    } else if (userProfile?.displayName && userProfile?.phoneNumber) {
      navigate('/');
    }
  }, [currentUser, userProfile, navigate]);

  function checkBootstrap() {
    return canBootstrapAdmin()
      .then(setCanBootstrap)
      .catch((err) => {
        // A failed check must never be read as "you're the first user": every
        // visitor hitting an error would be offered admin.
        setCheckFailed(true);
        setError('Could not reach the library: ' + err.message);
      })
      .finally(() => setChecking(false));
  }

  function retryCheck() {
    setChecking(true);
    setCheckFailed(false);
    setError('');
    checkBootstrap();
  }

  useEffect(() => {
    checkBootstrap();
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) {
      setError('Name and phone are required.');
      return;
    }
    if (!normPhone(phone)) {
      setError('Enter a 10-digit mobile number. It links the books you gave to your account.');
      return;
    }
    setLoading(true);
    setError('');
    const profile = { displayName: name.trim(), phoneNumber: normPhone(phone), language: 'english' };
    try {
      if (canBootstrap) {
        // First user becomes admin. Rules allow this only once, in the same
        // batch that creates the settings/bootstrap marker.
        await bootstrapFirstAdmin(currentUser.uid, { ...profile, email: currentUser.email });
      } else {
        await updateUserProfile(currentUser.uid, { ...profile, email: currentUser.email });
      }
      await refreshProfile();
      navigate('/');
    } catch (err) {
      setError('Failed to save your profile: ' + err.message);
      setLoading(false);
    }
  }

  if (!currentUser || (userProfile?.displayName && userProfile?.phoneNumber)) {
    return null;
  }

  const errorText = error && <p role="alert" className="text-[15px] text-danger">{error}</p>;

  return (
    <div className="w-full max-w-lg mx-auto px-4 py-10 sm:py-16">
      <h1 className="text-[28px] leading-9 font-medium text-ink">{canBootstrap ? 'Set up the library' : 'Finish your profile'}</h1>
      <p className="mt-1 mb-6 text-[15px] text-soft">
        {canBootstrap
          ? 'There is no admin yet, so you will be the first one'
          : 'The library uses your name and phone number to keep track of loans'}
      </p>

      <div className={CARD}>
        {checking ? (
          <Spinner />
        ) : checkFailed ? (
          <div className="space-y-4">
            {errorText}
            <button onClick={retryCheck} className={BTN_SECONDARY}>Try again</button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorText}
            <Field label="Full name">
              <input type="text" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
            </Field>
            <Field label="Mobile number (links the books you gave)">
              <input type="tel" required autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={INPUT} />
            </Field>
            <button type="submit" disabled={loading || !name || !phone} className={`w-full ${BTN_PRIMARY}`}>
              {loading ? 'Saving…' : canBootstrap ? 'Create admin profile' : 'Create profile'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
