import React, { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClerkProvider, useAuth, useUser } from '@clerk/clerk-react';
import { claimGuestThreads } from '../../lib/api';
import { setTokenGetter } from '../../lib/identity';

/**
 * Email login with Clerk. Pages read useSmartAuth(): { user, signedIn, loading, getToken, signOut, configured }.
 * Every backend call carries the Clerk session token (lib/identity), so the server knows whose history
 * to load and save. Right after a sign-in, this device's guest conversations move into the account.
 *
 * Without VITE_CLERK_PUBLISHABLE_KEY the app still runs, guest-only.
 */
export const CLERK_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || '';

const AuthContext = createContext({
  user: null, signedIn: false, loading: false, configured: false, getToken: async () => null, signOut: async () => {},
});

// sage & lime, to match the public pages
const appearance = {
  variables: {
    colorPrimary: '#18301F', colorText: '#112117', colorTextSecondary: '#577459', colorBackground: '#F5F7EF',
    colorInputBackground: '#FFFFFF', colorInputText: '#112117', borderRadius: '14px',
    fontFamily: 'Inter, system-ui, sans-serif',
  },
  elements: {
    card: { boxShadow: 'none', border: '1px solid rgba(255,255,255,0.9)' },
    formButtonPrimary: { backgroundColor: '#D7EE4E', color: '#0B1610', borderRadius: '999px', boxShadow: 'none' },
  },
};

function ClerkBridge({ children }) {
  const { isLoaded, isSignedIn, getToken, signOut } = useAuth();
  const { user } = useUser();
  const claimed = useRef(null);

  // every API call asks for a fresh token (Clerk tokens live ~60 s)
  useEffect(() => {
    setTokenGetter(isSignedIn ? () => getToken() : null);
    return () => setTokenGetter(null);
  }, [isSignedIn, getToken]);

  // first sign-in on this device: guest conversations become the user's
  useEffect(() => {
    if (!isSignedIn || !user?.id || claimed.current === user.id) return;
    claimed.current = user.id;
    claimGuestThreads().catch(() => { /* nothing to move, or offline */ });
  }, [isSignedIn, user?.id]);

  const value = useMemo(() => ({
    configured: true,
    loading: !isLoaded,
    signedIn: Boolean(isSignedIn),
    user: isSignedIn && user ? {
      id: user.id,
      firstName: user.firstName || user.primaryEmailAddress?.emailAddress?.split('@')[0] || 'Traveller',
      email: user.primaryEmailAddress?.emailAddress || '',
      imageUrl: user.imageUrl,
      primaryEmailAddress: { emailAddress: user.primaryEmailAddress?.emailAddress || '' },
    } : null,
    getToken: async () => (isSignedIn ? getToken() : null),
    signOut: () => signOut(),
  }), [isLoaded, isSignedIn, user, getToken, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

const GUEST = { user: null, signedIn: false, loading: false, configured: false, getToken: async () => null, signOut: async () => {} };

/* must sit inside <BrowserRouter>: Clerk navigates with the app's router, no full page reloads */
export const SmartAuthProvider = ({ children }) => {
  const navigate = useNavigate();
  if (!CLERK_KEY) return <AuthContext.Provider value={GUEST}>{children}</AuthContext.Provider>;
  return (
    <ClerkProvider publishableKey={CLERK_KEY} appearance={appearance} afterSignOutUrl="/"
      routerPush={(to) => navigate(to)} routerReplace={(to) => navigate(to, { replace: true })}>
      <ClerkBridge>{children}</ClerkBridge>
    </ClerkProvider>
  );
};

export const useSmartAuth = () => useContext(AuthContext);
