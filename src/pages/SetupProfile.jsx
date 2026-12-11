import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { updateUserProfile, getPendingInvites, claimInvite, canBootstrapAdmin, bootstrapFirstAdmin } from '../services/userService';
import { Field, Spinner } from '../components/ui';
import { BTN_PRIMARY, BTN_SECONDARY, CARD, INPUT, LINK } from '../components/styles';

export default function SetupProfile() {
  const { currentUser, userProfile, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [pendingInvites, setPendingInvites] = useState([]);
  const [selectedInviteId, setSelectedInviteId] = useState('');
  const [fetchingInvites, setFetchingInvites] = useState(true);
  const [inviteFetchFailed, setInviteFetchFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isNewUser, setIsNewUser] = useState(false);
  const [canBootstrap, setCanBootstrap] = useState(false);

  // Manual bootstrap state
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');

  // Protect the route - only for authenticated users who actually need to finish setup
  useEffect(() => {
    if (!currentUser) {
      navigate('/login');
    } else if (userProfile?.displayName && userProfile?.phoneNumber) {
      // Profile is already complete, send them to the catalog
      navigate('/');
    }
  }, [currentUser, userProfile, navigate]);

  function loadInvites() {
    setFetchingInvites(true);
    setInviteFetchFailed(false);
    Promise.all([getPendingInvites(), canBootstrapAdmin()])
      .then(([invites, bootstrap]) => {
        setPendingInvites(invites);
        setCanBootstrap(bootstrap);
        // Nothing to claim: go straight to the self-registration form.
        if (!bootstrap && invites.length === 0) setIsNewUser(true);
      })
      .catch((err) => {
        // Distinct from "no invites exist yet" — a failed fetch must never be
        // treated as "you're the first user", or every visitor who hits a
        // transient/permissions error would get silently bootstrapped as admin.
        setInviteFetchFailed(true);
        setError('Could not load the member list: ' + err.message);
      })
      .finally(() => setFetchingInvites(false));
  }

  useEffect(() => {
    loadInvites();
  }, []);

  async function handleCompleteSetup(e) {
    if (e) e.preventDefault();
    setLoading(true);
    setError('');

    try {
      if (isNewUser) {
        if (!manualName.trim() || !manualPhone.trim()) {
           throw new Error("Name and phone are required.");
        }
        await updateUserProfile(currentUser.uid, {
          displayName: manualName.trim(),
          phoneNumber: manualPhone.trim(),
          language: 'english'
        });
      } else {
        if (!selectedInviteId) {
          throw new Error('Please select your name from the list.');
        }

        const invite = pendingInvites.find(inv => inv.id === selectedInviteId);
        if (!invite) throw new Error("Invalid selection");

        if (!manualPhone.trim()) {
          throw new Error('Please enter your phone number.');
        }
        await claimInvite(currentUser.uid, invite.id, {
          language: 'english',
          phoneNumber: manualPhone.trim(),
        });
      }

      await refreshProfile();
      navigate('/');
    } catch (err) {
      setError('Failed to save your profile: ' + err.message);
      setLoading(false);
    }
  }

  async function handleManualBootstrap(e) {
    e.preventDefault();
    if (!manualName.trim() || !manualPhone.trim()) {
      setError('Name and phone are required.');
      return;
    }
    setLoading(true);
    setError('');

    try {
      // First user becomes admin. Rules allow this only once, in the same
      // batch that creates the settings/bootstrap marker.
      await bootstrapFirstAdmin(currentUser.uid, {
        displayName: manualName.trim(),
        phoneNumber: manualPhone.trim(),
        language: 'english',
        email: currentUser.email,
      });
      await refreshProfile();
      navigate('/');
    } catch (err) {
      setError('Failed to set up the library: ' + err.message);
      setLoading(false);
    }
  }

  // Prevent UI flashing if the redirect hooks are computing
  if (!currentUser || (userProfile?.displayName && userProfile?.phoneNumber)) {
    return null;
  }

  const phoneField = (
    <Field label="Phone number">
      <input type="tel" required autoComplete="tel" value={manualPhone} onChange={(e) => setManualPhone(e.target.value)} className={INPUT} />
    </Field>
  );
  const nameField = (
    <Field label="Full name">
      <input type="text" required autoComplete="name" value={manualName} onChange={(e) => setManualName(e.target.value)} className={INPUT} />
    </Field>
  );
  const errorText = error && <p role="alert" className="text-[15px] text-danger">{error}</p>;
  const canSubmit = isNewUser ? manualName && manualPhone : selectedInviteId;

  return (
    <div className="w-full max-w-lg mx-auto px-4 py-10 sm:py-16">
      <h1 className="text-[28px] leading-9 font-medium text-ink">{canBootstrap ? 'Set up the library' : 'Finish your profile'}</h1>
      <p className="mt-1 mb-6 text-[15px] text-soft">
        {canBootstrap
          ? 'There is no admin yet, so you will be the first one'
          : 'The library uses your name and phone number to keep track of loans'}
      </p>

      <div className={CARD}>
        {fetchingInvites ? (
          <Spinner />
        ) : inviteFetchFailed ? (
          <div className="space-y-4">
            {errorText}
            <button onClick={loadInvites} className={BTN_SECONDARY}>Try again</button>
          </div>
        ) : canBootstrap ? (
          <form onSubmit={handleManualBootstrap} className="space-y-4">
            {errorText}
            {nameField}
            {phoneField}
            <button type="submit" disabled={loading} className={`w-full ${BTN_PRIMARY}`}>
              {loading ? 'Saving…' : 'Create admin profile'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleCompleteSetup} className="space-y-4">
            {errorText}

            {isNewUser ? (
              <>
                {nameField}
                {phoneField}
              </>
            ) : (
              <>
                <fieldset>
                  <legend className="mb-2 text-sm text-soft">Select your name</legend>
                  <div className="max-h-72 overflow-y-auto border border-line rounded-lg divide-y divide-line">
                    {pendingInvites.map(invite => (
                      <label key={invite.id} className="flex items-center gap-3 min-h-11 px-3 py-2 text-[15px] text-ink cursor-pointer transition-colors hover:bg-raised has-checked:bg-accent/10">
                        <input
                          type="radio"
                          name="profileSelection"
                          value={invite.id}
                          checked={selectedInviteId === invite.id}
                          onChange={(e) => setSelectedInviteId(e.target.value)}
                        />
                        {invite.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {selectedInviteId && phoneField}
              </>
            )}

            <button type="submit" disabled={loading || !canSubmit} className={`w-full ${BTN_PRIMARY}`}>
              {loading ? 'Saving…' : isNewUser ? 'Create profile' : 'Continue'}
            </button>

            {(!isNewUser || pendingInvites.length > 0) && (
              <button type="button" onClick={() => setIsNewUser(!isNewUser)} className={`text-[15px] ${LINK}`}>
                {isNewUser ? 'Back to the name list' : 'My name is not on the list'}
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
