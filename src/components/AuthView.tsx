/**
 * @file src/components/AuthView.tsx
 * Formal, accessible sign-in and sign-up interface for HireProof.
 * Supports password strength guidance, work-domain binding for HR, rate-limiting lockout,
 * and pre-configured sample sessions for judges.
 */

import React, { useState } from 'react';
import type { AccountType } from '../types';
import { evaluatePasswordStrength, type SignUpInput } from '../core/auth';
import { ShieldIcon, EyeIcon, EyeOffIcon, AlertCircleIcon, UserIcon, BuildingIcon } from './Icons';

interface AuthViewProps {
  onSignIn: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  onSignUp: (input: SignUpInput) => Promise<{ success: boolean; error?: string }>;
  onSignInAsSample: (accountType: AccountType) => void;
  onContinueAsVisitor: () => void;
  lockoutSeconds: number;
  initialMode?: 'signin' | 'signup';
  noticeMessage?: string;
}

export const AuthView: React.FC<AuthViewProps> = ({
  onSignIn,
  onSignUp,
  onSignInAsSample,
  onContinueAsVisitor,
  lockoutSeconds,
  initialMode = 'signin',
  noticeMessage,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);

  // Sign in form state
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPassword, setShowSignInPassword] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  // Sign up form state
  const [signUpName, setSignUpName] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);
  const [signUpAccountType, setSignUpAccountType] = useState<AccountType>('candidate');
  const [signUpError, setSignUpError] = useState<string | null>(null);
  const [isSigningUp, setIsSigningUp] = useState(false);

  const passwordStrength = evaluatePasswordStrength(signUpPassword);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignInError(null);
    if (!signInEmail || !signInPassword) {
      setSignInError('Please fill in both email and password.');
      return;
    }

    setIsSigningIn(true);
    try {
      const res = await onSignIn(signInEmail, signInPassword);
      if (!res.success) {
        setSignInError(res.error || "That email and password don't match.");
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignUpError(null);

    if (!signUpName.trim()) {
      setSignUpError('Please enter your full name.');
      return;
    }

    if (!signUpEmail.trim()) {
      setSignUpError('Please enter a valid email address.');
      return;
    }

    if (!passwordStrength.meetsMinimum) {
      setSignUpError('Your password must be at least 10 characters long.');
      return;
    }

    setIsSigningUp(true);
    try {
      const res = await onSignUp({
        fullName: signUpName.trim(),
        email: signUpEmail.trim(),
        password: signUpPassword,
        accountType: signUpAccountType,
      });

      if (!res.success) {
        setSignUpError(res.error || 'Unable to create account. Please check the details and try again.');
      }
    } finally {
      setIsSigningUp(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-brand-row">
            <ShieldIcon size={28} className="brand-shield" />
            <h2>HireProof</h2>
          </div>
          <p className="auth-subtitle">
            Transparent, cryptographically verified recruitment offer portal.
          </p>
        </div>

        {noticeMessage && (
          <div className="alert alert-info" role="status">
            {noticeMessage}
          </div>
        )}

        {/* Tab switch between Sign In and Sign Up */}
        <div className="auth-tabs" role="tablist" aria-label="Sign in or register">
          <button
            type="button"
            role="tab"
            id="tab-signin"
            aria-selected={mode === 'signin'}
            aria-controls="panel-signin"
            className={`auth-tab-btn ${mode === 'signin' ? 'active' : ''}`}
            onClick={() => {
              setMode('signin');
              setSignInError(null);
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            id="tab-signup"
            aria-selected={mode === 'signup'}
            aria-controls="panel-signup"
            className={`auth-tab-btn ${mode === 'signup' ? 'active' : ''}`}
            onClick={() => {
              setMode('signup');
              setSignUpError(null);
            }}
          >
            Create account
          </button>
        </div>

        {/* Sign In Panel */}
        {mode === 'signin' && (
          <section id="panel-signin" role="tabpanel" aria-labelledby="tab-signin">
            {lockoutSeconds > 0 && (
              <div className="alert alert-danger" role="alert" aria-live="assertive">
                <AlertCircleIcon size={18} />
                <span>
                  Too many unsuccessful attempts. Please wait{' '}
                  <strong>{lockoutSeconds} seconds</strong> before trying again.
                </span>
              </div>
            )}

            {signInError && lockoutSeconds <= 0 && (
              <div className="alert alert-danger" role="alert" aria-live="polite">
                <AlertCircleIcon size={18} />
                <span>{signInError}</span>
              </div>
            )}

            <form onSubmit={handleSignIn} className="auth-form" noValidate>
              <div className="form-group">
                <label htmlFor="signin-email">Email address</label>
                <input
                  id="signin-email"
                  type="email"
                  value={signInEmail}
                  onChange={(e) => setSignInEmail(e.target.value)}
                  autoComplete="email"
                  required
                  placeholder="name@example.com"
                  disabled={lockoutSeconds > 0 || isSigningIn}
                />
              </div>

              <div className="form-group">
                <label htmlFor="signin-password">Password</label>
                <div className="password-input-wrapper">
                  <input
                    id="signin-password"
                    type={showSignInPassword ? 'text' : 'password'}
                    value={signInPassword}
                    onChange={(e) => setSignInPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                    placeholder="Enter your password"
                    disabled={lockoutSeconds > 0 || isSigningIn}
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowSignInPassword(!showSignInPassword)}
                    aria-label={showSignInPassword ? 'Hide password' : 'Show password'}
                  >
                    {showSignInPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="btn-primary btn-block"
                disabled={lockoutSeconds > 0 || isSigningIn}
              >
                {isSigningIn ? 'Signing in...' : 'Sign in'}
              </button>
            </form>
          </section>
        )}

        {/* Sign Up Panel */}
        {mode === 'signup' && (
          <section id="panel-signup" role="tabpanel" aria-labelledby="tab-signup">
            {signUpError && (
              <div className="alert alert-danger" role="alert" aria-live="polite">
                <AlertCircleIcon size={18} />
                <span>{signUpError}</span>
              </div>
            )}

            <form onSubmit={handleSignUp} className="auth-form" noValidate>
              <div className="form-group">
                <label htmlFor="signup-name">Full name</label>
                <input
                  id="signup-name"
                  type="text"
                  value={signUpName}
                  onChange={(e) => setSignUpName(e.target.value)}
                  autoComplete="name"
                  required
                  placeholder="e.g. Aarav Sharma"
                  disabled={isSigningUp}
                />
              </div>

              <div className="form-group">
                <label>Account type</label>
                <div className="account-type-selector" role="radiogroup" aria-label="Account type">
                  <label
                    className={`account-type-option ${
                      signUpAccountType === 'candidate' ? 'selected' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name="accountType"
                      value="candidate"
                      checked={signUpAccountType === 'candidate'}
                      onChange={() => setSignUpAccountType('candidate')}
                    />
                    <UserIcon size={18} />
                    <div>
                      <strong>Candidate</strong>
                      <span className="account-type-desc">Upload and verify offer letters</span>
                    </div>
                  </label>

                  <label
                    className={`account-type-option ${signUpAccountType === 'hr' ? 'selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name="accountType"
                      value="hr"
                      checked={signUpAccountType === 'hr'}
                      onChange={() => setSignUpAccountType('hr')}
                    />
                    <BuildingIcon size={18} />
                    <div>
                      <strong>HR Verifier</strong>
                      <span className="account-type-desc">Corporate verifier representing an employer</span>
                    </div>
                  </label>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="signup-email">
                  {signUpAccountType === 'hr' ? 'Corporate work email' : 'Email address'}
                </label>
                <input
                  id="signup-email"
                  type="email"
                  value={signUpEmail}
                  onChange={(e) => setSignUpEmail(e.target.value)}
                  autoComplete="email"
                  required
                  placeholder={signUpAccountType === 'hr' ? 'name@company.com' : 'name@example.com'}
                  disabled={isSigningUp}
                  aria-describedby={signUpAccountType === 'hr' ? 'hr-email-hint' : undefined}
                />
                {signUpAccountType === 'hr' && (
                  <p id="hr-email-hint" className="field-hint">
                    HR verifier accounts require an official email address from a registered company (e.g. @google.com, @infosys.com). Free webmail addresses cannot be accepted.
                  </p>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="signup-password">Create password</label>
                <div className="password-input-wrapper">
                  <input
                    id="signup-password"
                    type={showSignUpPassword ? 'text' : 'password'}
                    value={signUpPassword}
                    onChange={(e) => setSignUpPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                    placeholder="Minimum 10 characters"
                    disabled={isSigningUp}
                    aria-describedby="password-guidance"
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowSignUpPassword(!showSignUpPassword)}
                    aria-label={showSignUpPassword ? 'Hide password' : 'Show password'}
                  >
                    {showSignUpPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                  </button>
                </div>

                {/* Password strength visual meter */}
                {signUpPassword.length > 0 && (
                  <div id="password-guidance" className="password-meter-box">
                    <div className="password-meter-bar-row">
                      {[1, 2, 3, 4].map((step) => (
                        <div
                          key={step}
                          className={`strength-segment ${
                            passwordStrength.score >= step
                              ? passwordStrength.score <= 1
                                ? 'weak'
                                : passwordStrength.score <= 2
                                ? 'fair'
                                : passwordStrength.score <= 3
                                ? 'good'
                                : 'strong'
                              : 'empty'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="password-strength-label-row">
                      <span>Strength: <strong>{passwordStrength.label}</strong></span>
                      {passwordStrength.feedback.length > 0 && (
                        <span className="strength-hint">
                          {passwordStrength.feedback[0]}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="btn-primary btn-block"
                disabled={isSigningUp || !passwordStrength.meetsMinimum}
              >
                {isSigningUp ? 'Creating account...' : 'Create account'}
              </button>
            </form>
          </section>
        )}

        {/* Sample sessions for judges and reviewers */}
        <div className="sample-sessions-divider">
          <span>Reviewer and evaluation access</span>
        </div>

        <div className="sample-sessions-box">
          <p className="sample-sessions-text">
            For evaluation, you can explore immediately without creating an account:
          </p>
          <div className="sample-buttons-grid">
            <button
              type="button"
              className="btn-secondary btn-sample"
              onClick={() => onSignInAsSample('candidate')}
            >
              <UserIcon size={16} />
              <span>Explore with a sample candidate account</span>
            </button>
            <button
              type="button"
              className="btn-secondary btn-sample"
              onClick={() => onSignInAsSample('hr')}
            >
              <BuildingIcon size={16} />
              <span>Explore with a sample HR account (Google)</span>
            </button>
          </div>
        </div>

        {/* Public Visitor Link */}
        <div className="public-visitor-footer">
          <button
            type="button"
            className="link-button"
            onClick={onContinueAsVisitor}
          >
            Browse the Public Transparency Ledger without signing in &rarr;
          </button>
        </div>
      </div>
    </div>
  );
};
