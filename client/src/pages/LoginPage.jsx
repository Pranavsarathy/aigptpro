import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, Lock, User } from 'lucide-react';
import { googleProvider, facebookProvider } from '../firebase';
import {
  registerWithEmail,
  loginWithEmail,
  loginWithProvider,
  sendPasswordReset,
  resendVerificationForCredentials,
  getFriendlyAuthError
} from '../services/authService';
import { useAuth } from '../context/AuthContext';
import EndlessDiveBackdrop from '../components/EndlessDiveBackdrop';
import '../index.css';

const LoginPage = () => {
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'forgot'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [needsVerification, setNeedsVerification] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const navigate = useNavigate();
  const { refreshProfile } = useAuth();

  const isLogin = mode === 'login';
  const isRegister = mode === 'register';
  const isForgot = mode === 'forgot';

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setInfoMessage('');
    setNeedsVerification(false);
  };

  const handleOAuthLogin = async (provider) => {
    if (isSubmitting) return;
    setError('');
    setInfoMessage('');
    setNeedsVerification(false);
    setIsSubmitting(true);

    try {
      await loginWithProvider(provider);
      await refreshProfile();
      navigate('/chat', { replace: true });
    } catch (err) {
      console.error('OAuth error:', err);
      setError(getFriendlyAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (isSubmitting) return;
    setError('');
    setInfoMessage('');
    setIsSubmitting(true);
    try {
      await resendVerificationForCredentials({ email, password });
      setInfoMessage(`Verification email resent to ${email.trim()}. Please check your inbox and spam folder.`);
      setNeedsVerification(false);
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError('');
    setInfoMessage('');
    setNeedsVerification(false);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (isForgot) {
      setIsSubmitting(true);
      try {
        await sendPasswordReset(trimmedEmail);
        setInfoMessage(`Password reset link sent to ${trimmedEmail}. Check your inbox to set a new password.`);
      } catch (err) {
        setError(getFriendlyAuthError(err));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (isRegister) {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }

      setIsSubmitting(true);
      try {
        await registerWithEmail({ fullName, email: trimmedEmail, password });
        setMode('login');
        setPassword('');
        setConfirmPassword('');
        setInfoMessage(`Account created! A verification link has been sent to ${trimmedEmail}. Please verify your email before signing in.`);
      } catch (err) {
        console.error('Registration error:', err);
        setError(getFriendlyAuthError(err));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Login flow
    setIsSubmitting(true);
    try {
      await loginWithEmail({ email: trimmedEmail, password });
      await refreshProfile();
      navigate('/chat', { replace: true });
    } catch (err) {
      console.error('Login error:', err);
      if (err.code === 'app/email-not-verified') {
        setNeedsVerification(true);
      }
      setError(getFriendlyAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <EndlessDiveBackdrop />
      <div className="login-container" style={{ position: 'relative', zIndex: 2 }}>
        <div className="login-box" style={{ background: 'rgba(13, 20, 32, 0.72)' }}>
          <div className="login-header">
            <img
              src="/logo.png"
              alt="lev ai Logo"
              style={{ width: 52, height: 52, borderRadius: 12, marginBottom: 12, objectFit: 'contain' }}
            />
            <h2>
              {isForgot ? 'Reset Password' : isLogin ? 'Welcome Back' : 'Create Account'}
            </h2>
            <p>
              {isForgot ? 'Enter your email to reset your password' : 'Your intelligent lev ai'}
            </p>
          </div>

          {error && <div className="error-message">{error}</div>}
          {infoMessage && (
            <div
              style={{
                background: 'rgba(34, 197, 94, 0.14)',
                border: '1px solid rgba(34, 197, 94, 0.35)',
                color: '#bbf7d0',
                padding: '0.75rem 1rem',
                borderRadius: '0.75rem',
                fontSize: '0.88rem',
                marginBottom: '1rem',
                textAlign: 'center'
              }}
            >
              {infoMessage}
            </div>
          )}
          {needsVerification && (
            <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
              <button
                type="button"
                className="skip-btn"
                style={{ marginTop: 0, textDecoration: 'underline', color: '#a5b4fc' }}
                onClick={handleResendVerification}
                disabled={isSubmitting}
              >
                Resend Verification Email
              </button>
            </div>
          )}

          {!isForgot && (
            <>
              <div className="oauth-buttons">
                <button
                  type="button"
                  className="oauth-btn google-btn"
                  onClick={() => handleOAuthLogin(googleProvider)}
                  disabled={isSubmitting}
                >
                  <img
                    src="https://www.svgrepo.com/show/475656/google-color.svg"
                    alt="Google Logo"
                    className="oauth-icon"
                  />
                  Continue with Google
                </button>

                <button
                  type="button"
                  className="oauth-btn facebook-btn"
                  onClick={() => handleOAuthLogin(facebookProvider)}
                  disabled={isSubmitting}
                >
                  <img
                    src="https://www.svgrepo.com/show/475647/facebook-color.svg"
                    alt="Facebook Logo"
                    className="oauth-icon"
                  />
                  Continue with Facebook
                </button>
              </div>

              <div className="divider">
                <span>or continue with email</span>
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="login-form">
            {isRegister && (
              <div className="input-group">
                <User size={18} className="input-icon" />
                <input
                  type="text"
                  placeholder="Full Name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  disabled={isSubmitting}
                />
              </div>
            )}

            <div className="input-group">
              <Mail size={18} className="input-icon" />
              <input
                type="email"
                placeholder="Email Address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isSubmitting}
              />
            </div>

            {!isForgot && (
              <div className="input-group">
                <Lock size={18} className="input-icon" />
                <input
                  type="password"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  disabled={isSubmitting}
                />
              </div>
            )}

            {isRegister && (
              <div className="input-group">
                <Lock size={18} className="input-icon" />
                <input
                  type="password"
                  placeholder="Confirm Password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                  disabled={isSubmitting}
                />
              </div>
            )}

            {isLogin && (
              <div style={{ textAlign: 'right', marginTop: '-0.25rem' }}>
                <span
                  onClick={() => !isSubmitting && switchMode('forgot')}
                  className="toggle-auth"
                  style={{ fontSize: '0.82rem' }}
                >
                  Forgot Password?
                </span>
              </div>
            )}

            <button type="submit" className="login-btn" disabled={isSubmitting}>
              {isSubmitting
                ? 'Please wait...'
                : isForgot
                ? 'Send Reset Link'
                : isLogin
                ? 'Sign In'
                : 'Sign Up'}
            </button>
          </form>

          <div className="login-footer">
            {isForgot ? (
              <p>
                Remembered your password?{' '}
                <span onClick={() => switchMode('login')} className="toggle-auth">
                  Back to Sign In
                </span>
              </p>
            ) : (
              <p>
                {isLogin ? "Don't have an account? " : 'Already have an account? '}
                <span
                  onClick={() => switchMode(isLogin ? 'register' : 'login')}
                  className="toggle-auth"
                >
                  {isLogin ? 'Sign Up' : 'Log In'}
                </span>
              </p>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default LoginPage;
