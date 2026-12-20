import { useState } from 'react';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signInAnonymously,
  signOut,
  EmailAuthProvider,
  linkWithCredential,
  linkWithPopup,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from './firebase';
import './Login.css';

const initialStats = {
  wins: 0,
  losses: 0,
  draws: 0,
  totalGamesPlayed: 0,
  elo: 1200,
  level: 1,
};

const SHOWCASE_FEATURES = [
  {
    icon: '⚡',
    title: 'Free Stockfish 19 Review',
    detail: 'Accuracy %, interactive eval graph & mistake retries — 100% free.',
  },
  {
    icon: '🌐',
    title: 'Instant Online Rooms',
    detail: 'Share a private link for live multiplayer with built-in match chat.',
  },
  {
    icon: '🧩',
    title: 'Daily Tactics',
    detail: 'Sharpen your vision every day and climb the global ELO rankings.',
  },
];

const friendlyError = (error) => ({
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/user-not-found': 'No account was found with this email.',
  'auth/wrong-password': 'Incorrect email or password.',
  'auth/invalid-credential': 'Incorrect email or password.',
  'auth/email-already-in-use': 'This email is already registered. Try signing in.',
  'auth/weak-password': 'Your password must be at least 6 characters.',
  'auth/popup-closed-by-user': 'Google sign-in was cancelled.',
  'auth/popup-blocked': 'Your browser blocked the Google sign-in popup.',
  'auth/network-request-failed': 'Network error. Please check your connection.',
  'auth/too-many-requests': 'Too many attempts. Please try again later.',
  'auth/operation-not-allowed': 'This sign-in method is disabled in Firebase Console.',
  'auth/credential-already-in-use': 'This email or Google account already belongs to another account.',
  'auth/account-exists-with-different-credential': 'An account already exists with this email using another sign-in method.',
  'auth/provider-already-linked': 'This sign-in method is already linked to your account.',
  'auth/requires-recent-login': 'Please sign in again and retry this operation.',
}[error?.code] || error?.message || 'Something went wrong. Please try again.');

function validateEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export default function Login({
  onLogin,
  onGuestContinue,
  authLoading = false,
  appError = '',
}) {
  // 'signin' | 'signup' | 'forgot'
  const [authMode, setAuthMode] = useState('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({});
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isRegister = authMode === 'signup';
  const isForgot = authMode === 'forgot';
  const isBusy = Boolean(loading) || authLoading;

  const fieldErrors = {
    name:
      isRegister && touched.name && name.trim().length < 2
        ? 'Enter at least 2 characters.'
        : '',
    email:
      touched.email && !validateEmail(email)
        ? 'Enter a valid email address.'
        : '',
    password:
      !isForgot && touched.password && password.length < 6
        ? 'Password must be at least 6 characters.'
        : '',
  };

  const switchMode = (nextMode) => {
    setAuthMode(nextMode);
    setError('');
    setNotice('');
    setTouched({});
    setShowPassword(false);
    if (nextMode !== 'signup') {
      setPassword('');
    }
  };

  const finishAuth = (firebaseUser, preferredName = '') =>
    onLogin({
      uid: firebaseUser.uid,
      email: firebaseUser.email || '',
      displayName: firebaseUser.displayName || preferredName || '',
    });

  const saveUpgradedProfile = async (firebaseUser, preferredName = '') => {
    const userRef = doc(db, 'users', firebaseUser.uid);
    const existingProfile = await getDoc(userRef);

    const resolvedName =
      preferredName || firebaseUser.displayName || 'Chess Player';

    const profileData = {
      name: resolvedName,
      email: firebaseUser.email || '',
      accountUpgradedAt: serverTimestamp(),
    };

    if (!existingProfile.exists()) {
      Object.assign(profileData, {
        ...initialStats,
        joinedAt: serverTimestamp(),
      });
    }

    await setDoc(userRef, profileData, { merge: true });
    finishAuth(firebaseUser, resolvedName);
  };

  const handleGuestContinue = async () => {
    if (isBusy) return;

    setError('');
    setNotice('');
    setLoading('guest');

    try {
      let firebaseUser = auth.currentUser;

      if (firebaseUser && !firebaseUser.isAnonymous) {
        await signOut(auth);
        firebaseUser = null;
      }

      if (!firebaseUser) {
        const result = await signInAnonymously(auth);
        firebaseUser = result.user;
      }

      if (!firebaseUser || !firebaseUser.isAnonymous) {
        throw new Error('Could not establish a guest identity.');
      }

      if (typeof onGuestContinue === 'function') {
        await onGuestContinue(firebaseUser);
      }
    } catch (err) {
      console.error('Guest authentication failed:', err);
      setError(friendlyError(err));
    } finally {
      setLoading('');
    }
  };

  const handleGoogle = async () => {
    if (isBusy) return;

    setError('');
    setNotice('');
    setLoading('google');

    try {
      const currentUser = auth.currentUser;
      let result;

      if (currentUser?.isAnonymous) {
        result = await linkWithPopup(currentUser, googleProvider);
        await saveUpgradedProfile(
          result.user,
          result.user.displayName || 'Chess Player'
        );
        setNotice('Your guest account has been upgraded!');
      } else {
        result = await signInWithPopup(auth, googleProvider);
        finishAuth(result.user, result.user.displayName || 'Chess Player');
      }
    } catch (err) {
      console.error('Google authentication failed:', err);
      setError(friendlyError(err));
    } finally {
      setLoading('');
    }
  };

  const handleFormSubmit = async (event) => {
    event.preventDefault();
    if (isBusy) return;

    setError('');
    setNotice('');
    setTouched({ name: true, email: true, password: true });

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    if (isForgot) {
      if (!validateEmail(cleanEmail)) {
        setError('Please enter a valid email address.');
        return;
      }
      setLoading('reset');
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        setNotice(
          'If an account exists for this email, a password reset link has been sent.'
        );
      } catch (err) {
        setError(friendlyError(err));
      } finally {
        setLoading('');
      }
      return;
    }

    if (isRegister && cleanName.length < 2) {
      setError('Please enter your name (at least 2 characters).');
      return;
    }

    if (!validateEmail(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setError('Your password must be at least 6 characters.');
      return;
    }

    setLoading('email');

    try {
      if (isRegister) {
        const currentUser = auth.currentUser;

        if (currentUser?.isAnonymous) {
          const credential = EmailAuthProvider.credential(cleanEmail, password);
          const result = await linkWithCredential(currentUser, credential);
          await updateProfile(result.user, { displayName: cleanName });
          await saveUpgradedProfile(result.user, cleanName);
          setNotice('Your guest account has been upgraded!');
        } else {
          const result = await createUserWithEmailAndPassword(
            auth,
            cleanEmail,
            password
          );
          await updateProfile(result.user, { displayName: cleanName });
          await setDoc(
            doc(db, 'users', result.user.uid),
            {
              name: cleanName,
              email: cleanEmail,
              ...initialStats,
              joinedAt: serverTimestamp(),
            },
            { merge: true }
          );
          finishAuth(result.user, cleanName);
        }
      } else {
        const result = await signInWithEmailAndPassword(
          auth,
          cleanEmail,
          password
        );
        finishAuth(result.user);
      }
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading('');
    }
  };

  return (
    <main className="chess-login auth-pro">
      {/* LEFT CINEMATIC SHOWCASE */}
      <section className="chess-showcase">
        <div className="showcase-image" aria-hidden="true" />
        <div className="showcase-shade" />
        <div className="showcase-motif" aria-hidden="true">
          <span className="motif-piece motif-1">♔</span>
          <span className="motif-piece motif-2">♞</span>
          <span className="motif-piece motif-3">♛</span>
          <span className="motif-piece motif-4">♜</span>
        </div>

        <header className="showcase-top">
          <a
            className="brand"
            href="#login"
            onClick={(event) => event.preventDefault()}
            aria-label="Chess Master"
          >
            <span className="brand-icon">♔</span>
            <span>
              CHESS<span className="brand-gold">MASTER</span>
            </span>
          </a>
          <span className="showcase-tier-pill">PRO ARENA · 100% FREE</span>
        </header>

        <div className="showcase-content">
          <span className="eyebrow">
            <span className="eyebrow-line" /> PLAY BEYOND LIMITS
          </span>

          <h1>
            Every move
            <br />
            tells a <span>story.</span>
          </h1>

          <p className="showcase-lead">
            Grandmaster-grade Stockfish 19 analysis, instant private rooms, and
            daily tactical training — without paywalls.
          </p>

          <div className="showcase-features">
            {SHOWCASE_FEATURES.map((feature) => (
              <div className="showcase-feature-card" key={feature.title}>
                <span className="showcase-feature-icon" aria-hidden="true">
                  {feature.icon}
                </span>
                <div>
                  <strong>{feature.title}</strong>
                  <p>{feature.detail}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="showcase-mini-badge">
            <div className="login-mini-board" aria-hidden="true">
              {['♜', '♞', '♝', '♛', '♟', '♟', '♟', '♟'].map((piece, idx) => (
                <span
                  key={idx}
                  className={(Math.floor(idx / 4) + idx) % 2 ? 'sq-light' : 'sq-dark'}
                >
                  {piece}
                </span>
              ))}
            </div>
            <div>
              <strong>THINK AHEAD.</strong>
              <span>PLAY WITH PURPOSE.</span>
            </div>
          </div>
        </div>

        <footer className="showcase-footer">
          <span>STOCKFISH 19 LITE ENGINE</span>
          <span>♙ BUILT FOR EVERY PLAYER</span>
        </footer>
      </section>

      {/* RIGHT COMPACT AUTH PANEL */}
      <section className="login-panel">
        <div className="mobile-brand">
          <span>♔</span> CHESS<span className="brand-gold">MASTER</span>
        </div>

        <div className="login-card" key={authMode}>
          <div className="login-heading">
            <div className="login-heading-top">
              <div className="welcome-mark" aria-hidden="true">
                {isForgot ? '🔑' : '♔'}
              </div>
              {!isForgot && (
                <div className="auth-mode-tabs" role="tablist" aria-label="Authentication mode">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === 'signin'}
                    className={authMode === 'signin' ? 'active' : ''}
                    onClick={() => switchMode('signin')}
                    disabled={isBusy}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === 'signup'}
                    className={authMode === 'signup' ? 'active' : ''}
                    onClick={() => switchMode('signup')}
                    disabled={isBusy}
                  >
                    Sign Up
                  </button>
                </div>
              )}
            </div>

            <h2>
              {isForgot
                ? 'Reset password'
                : isRegister
                  ? 'Create an account'
                  : 'Make your move.'}
            </h2>

            <p>
              {isForgot
                ? 'Enter your email and we will send a secure reset link.'
                : isRegister
                  ? 'Claim your rating, match history, and free Stockfish reviews.'
                  : 'Sign in to continue your chess journey.'}
            </p>
          </div>

          {(error || appError) && (
            <div className="form-message error-message" role="alert">
              <span>!</span>
              <span>{error || appError}</span>
            </div>
          )}

          {notice && (
            <div className="form-message success-message" role="status">
              <span>✓</span>
              <span>{notice}</span>
            </div>
          )}

          {!isForgot && (
            <>
              <button
                type="button"
                className="google-button"
                onClick={handleGoogle}
                disabled={isBusy}
              >
                {loading === 'google' ? (
                  <span className="spinner dark-spinner" />
                ) : (
                  <svg viewBox="0 0 48 48" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 37.97 46.98 31.77 46.98 24.55Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.9 23.9 0 0 0 0 21.56l7.98-6.19Z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
                    />
                  </svg>
                )}
                <span>
                  {loading === 'google'
                    ? 'Connecting to Google...'
                    : 'Continue with Google'}
                </span>
              </button>

              <div className="form-divider">
                <span />
                <p>OR WITH EMAIL</p>
                <span />
              </div>
            </>
          )}

          <form onSubmit={handleFormSubmit} noValidate>
            {isRegister && (
              <div className="field-group">
                <label className="field-label" htmlFor="chess-name">
                  Display name
                </label>
                <div className={`input-wrap ${fieldErrors.name ? 'input-invalid' : ''}`}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 21c0-4 3-7 8-7s8 3 8 7" />
                  </svg>
                  <input
                    id="chess-name"
                    type="text"
                    placeholder="Grandmaster name"
                    autoComplete="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
                    disabled={isBusy}
                    required
                    minLength={2}
                  />
                </div>
                {fieldErrors.name && (
                  <span className="field-error" role="alert">{fieldErrors.name}</span>
                )}
              </div>
            )}

            <div className="field-group">
              <label className="field-label" htmlFor="chess-email">
                Email address
              </label>
              <div className={`input-wrap ${fieldErrors.email ? 'input-invalid' : ''}`}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="m4 7 8 6 8-6" />
                </svg>
                <input
                  id="chess-email"
                  type="email"
                  placeholder="you@example.com"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
                  disabled={isBusy}
                  required
                />
              </div>
              {fieldErrors.email && (
                <span className="field-error" role="alert">{fieldErrors.email}</span>
              )}
            </div>

            {!isForgot && (
              <div className="field-group">
                <div className="password-label-row">
                  <label className="field-label" htmlFor="chess-password">
                    Password
                  </label>
                  {authMode === 'signin' && (
                    <button
                      type="button"
                      className="forgot-link"
                      onClick={() => switchMode('forgot')}
                      disabled={isBusy}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className={`input-wrap ${fieldErrors.password ? 'input-invalid' : ''}`}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="4" y="10" width="16" height="11" rx="2" />
                    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                  </svg>
                  <input
                    id="chess-password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder={
                      isRegister ? 'At least 6 characters' : 'Enter your password'
                    }
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
                    disabled={isBusy}
                    minLength={6}
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    disabled={isBusy}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                {fieldErrors.password && (
                  <span className="field-error" role="alert">{fieldErrors.password}</span>
                )}
              </div>
            )}

            <button type="submit" className="submit-button" disabled={isBusy}>
              {loading === 'email' || loading === 'reset' || authLoading ? (
                <>
                  <span className="spinner" />
                  {isForgot
                    ? 'Sending reset link...'
                    : isRegister
                      ? 'Creating account...'
                      : 'Signing in...'}
                </>
              ) : (
                <>
                  {isForgot
                    ? 'Send Reset Link'
                    : isRegister
                      ? 'Create Account'
                      : 'Sign In'}
                  <span className="button-arrow">→</span>
                </>
              )}
            </button>
          </form>

          {isForgot ? (
            <p className="switch-mode">
              Remembered your password?{' '}
              <button
                type="button"
                onClick={() => switchMode('signin')}
                disabled={isBusy}
              >
                Back to Sign In
              </button>
            </p>
          ) : (
            <>
              <div className="form-divider guest-divider">
                <span />
                <p>OR PLAY INSTANTLY</p>
                <span />
              </div>

              <button
                type="button"
                className="guest-button"
                onClick={handleGuestContinue}
                disabled={isBusy}
              >
                <span className="guest-piece" aria-hidden="true">♟</span>
                <span>
                  {loading === 'guest'
                    ? 'Starting Guest Session...'
                    : 'Continue as Guest'}
                </span>
                <span className="guest-arrow" aria-hidden="true">→</span>
              </button>
            </>
          )}
        </div>

        <footer className="login-footer">
          <span>© {new Date().getFullYear()} CHESS MASTER</span>
          <span>SECURE FIREBASE AUTH ♟</span>
        </footer>
      </section>
    </main>
  );
}
