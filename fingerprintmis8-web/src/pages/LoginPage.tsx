import React, { useState } from 'react';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../firebase';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  const [resetError, setResetError] = useState('');
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [activeHelpTab, setActiveHelpTab] = useState<'login' | 'forgot' | 'account'>('login');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err: any) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    setResetMessage('');
    setResetLoading(true);

    try {
      // First, send the default Firebase reset email
      await sendPasswordResetEmail(auth, resetEmail);
      
      // Then call the custom Cloud Function to send a branded email
      const sendPasswordResetEmailFunction = httpsCallable(functions, 'sendPasswordResetEmail');
      
      // Get the reset link by checking the user's email
      // Firebase automatically handles the reset link internally
      // but we can also trigger a branded email through our function
      try {
        await sendPasswordResetEmailFunction({
          email: resetEmail,
          resetLink: `${window.location.origin}/auth/action?mode=resetPassword`
        });
      } catch (functionError) {
        // If custom function fails, the Firebase email already went through
        console.log('Custom email failed but Firebase email sent');
      }

      setResetMessage('✅ Password reset email sent! Check your inbox (and spam folder) to reset your password.');
      setResetEmail('');
      // Close modal after 4 seconds
      setTimeout(() => {
        setShowForgotPassword(false);
        setResetMessage('');
      }, 4000);
    } catch (err: any) {
      const errorMessage = err.message || 'Failed to send reset email. Please try again.';
      setResetError(errorMessage);
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div style={styles.container}>
      {/* Floating Help Button */}
      <button
        type="button"
        onClick={() => setShowHelpModal(true)}
        style={styles.floatingHelpBtn}
        title="Need help? Click me!"
      >
        <span style={styles.helpIcon}>❓</span>
      </button>

      {/* Floating Info Badges */}
      <div style={styles.floatingBadgesContainer}>
        <div style={styles.floatingBadge} title="Secure Login">
          🔒 Secure
        </div>
        <div style={styles.floatingBadge} title="24/7 Access">
          ⏰ 24/7
        </div>
      </div>

      <div style={styles.card}>
        <div style={styles.logoContainer}>
          <div style={styles.logo}>👆</div>
          <span
            style={styles.infoIcon}
            title="Fingerprint Attendance & Management Information System"
          >
            ℹ️
          </span>
        </div>
        <h1 style={styles.title}>Fingerprint MIS</h1>
        <p style={styles.subtitle}>Attendance Management System</p>

        <form onSubmit={handleLogin} style={styles.form}>
          {error && <div style={styles.errorBox}>{error}</div>}

          <div style={styles.formGroup}>
            <label style={styles.label}>
              Email Address
              <span style={styles.helpIconInline} title="Enter your registered email">
                ❔
              </span>
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="your@email.com"
              style={styles.input}
              required
            />
          </div>

          <div style={styles.formGroup}>
            <label style={styles.label}>
              Password
              <span style={styles.helpIconInline} title="Enter your password">
                ❔
              </span>
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              style={styles.input}
              required
            />
          </div>

          <button type="submit" disabled={loading} style={styles.submitBtn}>
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        {/* Forgot Password Link */}
        <div style={styles.forgotPasswordContainer}>
          <button
            type="button"
            onClick={() => setShowForgotPassword(true)}
            style={styles.forgotPasswordLink}
          >
            Forgot Password?
          </button>
        </div>
      </div>

      <p style={styles.footer}>© 2025 Fingerprint Attendance MIS. All rights reserved.</p>

      {/* Help Modal */}
      {showHelpModal && (
        <div style={styles.modalOverlay} onClick={() => setShowHelpModal(false)}>
          <div style={styles.helpModalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>📚 Help & Support</h2>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                style={styles.closeButton}
              >
                ✕
              </button>
            </div>

            {/* Help Tabs */}
            <div style={styles.helpTabs}>
              <button
                type="button"
                onClick={() => setActiveHelpTab('login')}
                style={{
                  ...styles.helpTab,
                  ...(activeHelpTab === 'login' ? styles.helpTabActive : {}),
                }}
              >
                🔐 Login Help
              </button>
              <button
                type="button"
                onClick={() => setActiveHelpTab('forgot')}
                style={{
                  ...styles.helpTab,
                  ...(activeHelpTab === 'forgot' ? styles.helpTabActive : {}),
                }}
              >
                🔑 Forgot Password
              </button>
              <button
                type="button"
                onClick={() => setActiveHelpTab('account')}
                style={{
                  ...styles.helpTab,
                  ...(activeHelpTab === 'account' ? styles.helpTabActive : {}),
                }}
              >
                👤 Your Account
              </button>
            </div>

            {/* Help Content */}
            <div style={styles.helpContent}>
              {activeHelpTab === 'login' && (
                <div>
                  <h3 style={styles.helpSubtitle}>How to Login</h3>
                  <ul style={styles.helpList}>
                    <li>📧 Enter your registered email address</li>
                    <li>🔒 Enter your password (case-sensitive)</li>
                    <li>💾 Click the "Login" button</li>
                    <li>✅ You'll be redirected to your dashboard</li>
                  </ul>
                  <p style={styles.helpNote}>
                    <strong>Note:</strong> Your login credentials were provided during registration.
                  </p>
                </div>
              )}
              {activeHelpTab === 'forgot' && (
                <div>
                  <h3 style={styles.helpSubtitle}>Reset Your Password</h3>
                  <ol style={styles.helpList}>
                    <li>Click on "Forgot Password?" link below the login form</li>
                    <li>Enter your registered email address</li>
                    <li>Check your email (including spam/junk folder)</li>
                    <li>Click the reset link in the email</li>
                    <li>Create a new password</li>
                    <li>Use your new password to login</li>
                  </ol>
                  <p style={styles.helpNote}>
                    <strong>Tip:</strong> If you don't receive an email within 5 minutes, check your spam folder.
                  </p>
                </div>
              )}
              {activeHelpTab === 'account' && (
                <div>
                  <h3 style={styles.helpSubtitle}>Account Information</h3>
                  <div style={styles.helpSection}>
                    <p>
                      <strong>👤 Who should login?</strong>
                    </p>
                    <ul style={styles.helpList}>
                      <li>Admins - System administrators</li>
                      <li>Instructors - Course/lecture management</li>
                      <li>Invigilators - Exam supervision & attendance</li>
                    </ul>
                  </div>
                  <div style={styles.helpSection}>
                    <p>
                      <strong>⚠️ Account Issues?</strong>
                    </p>
                    <ul style={styles.helpList}>
                      <li>Contact your administrator for account creation</li>
                      <li>Verify you're using the correct email</li>
                      <li>Check your internet connection</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowHelpModal(false)}
              style={styles.helpCloseBtn}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Forgot Password Modal */}
      {showForgotPassword && (
        <div style={styles.modalOverlay} onClick={() => setShowForgotPassword(false)}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>Reset Password</h2>
              <button
                type="button"
                onClick={() => setShowForgotPassword(false)}
                style={styles.closeButton}
              >
                ✕
              </button>
            </div>

            <p style={styles.modalDescription}>
              Enter your email address and we'll send you a link to reset your password.
            </p>

            <form onSubmit={handleForgotPassword} style={styles.form}>
              {resetError && <div style={styles.errorBox}>{resetError}</div>}
              {resetMessage && <div style={styles.successBox}>{resetMessage}</div>}

              <div style={styles.formGroup}>
                <label style={styles.label}>Email Address</label>
                <input
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="your@email.com"
                  style={styles.input}
                  required
                />
              </div>

              <button type="submit" disabled={resetLoading} style={styles.submitBtn}>
                {resetLoading ? 'Sending...' : 'Send Reset Email'}
              </button>

              <button
                type="button"
                onClick={() => setShowForgotPassword(false)}
                style={styles.cancelBtn}
              >
                Cancel
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  container: {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)',
    display: 'flex',
    flexDirection: 'column' as const,
    justifyContent: 'center',
    alignItems: 'center',
    padding: '20px',
    position: 'relative' as const,
  },
  floatingHelpBtn: {
    position: 'fixed' as const,
    bottom: '30px',
    right: '30px',
    width: '60px',
    height: '60px',
    borderRadius: '50%',
    background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
    border: 'none',
    cursor: 'pointer',
    boxShadow: '0 8px 20px rgba(245, 158, 11, 0.4)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
    transition: 'transform 0.2s ease, box-shadow 0.2s ease',
    animation: 'float 3s ease-in-out infinite',
  },
  helpIcon: {
    fontSize: '32px',
    lineHeight: '1',
  },
  floatingBadgesContainer: {
    position: 'fixed' as const,
    top: '20px',
    right: '20px',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '10px',
    zIndex: 100,
  },
  floatingBadge: {
    background: 'rgba(255, 255, 255, 0.95)',
    padding: '10px 16px',
    borderRadius: '20px',
    fontSize: '12px',
    fontWeight: '600',
    color: '#1f2937',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
    animation: 'slideInRight 0.5s ease-out',
  },
  logoContainer: {
    position: 'relative' as const,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'flex-start',
    marginBottom: '8px',
  },
  infoIcon: {
    position: 'absolute' as const,
    top: '0',
    right: '0',
    fontSize: '20px',
    cursor: 'help',
    opacity: 0.7,
    transition: 'opacity 0.2s ease',
  },
  card: {
    background: 'white',
    borderRadius: '12px',
    padding: '40px',
    width: '100%',
    maxWidth: '400px',
    boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)',
    textAlign: 'center' as const,
  },
  logo: {
    fontSize: '48px',
    marginBottom: '16px',
  },
  title: {
    fontSize: '28px',
    fontWeight: '700',
    color: '#1f2937',
    margin: '0 0 8px 0',
  },
  subtitle: {
    fontSize: '14px',
    color: '#6b7280',
    margin: '0 0 32px 0',
  },
  form: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '16px',
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column' as const,
    textAlign: 'left' as const,
  },
  label: {
    fontSize: '12px',
    fontWeight: '600',
    color: '#374151',
    marginBottom: '6px',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.5px',
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
  },
  helpIconInline: {
    fontSize: '14px',
    cursor: 'help',
    opacity: 0.6,
    transition: 'opacity 0.2s ease',
  },
  input: {
    padding: '12px',
    borderRadius: '6px',
    border: '1px solid #d1d5db',
    fontSize: '14px',
  },
  submitBtn: {
    padding: '12px',
    background: '#2563eb',
    color: 'white',
    border: 'none',
    borderRadius: '6px',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
    marginTop: '8px',
  },
  errorBox: {
    background: '#fee2e2',
    color: '#991b1b',
    padding: '12px',
    borderRadius: '6px',
    fontSize: '13px',
    marginBottom: '16px',
    borderLeft: '4px solid #dc2626',
  },
  successBox: {
    background: '#d1fae5',
    color: '#065f46',
    padding: '12px',
    borderRadius: '6px',
    fontSize: '13px',
    marginBottom: '16px',
    borderLeft: '4px solid #10b981',
  },
  forgotPasswordContainer: {
    marginTop: '16px',
    textAlign: 'center' as const,
  },
  forgotPasswordLink: {
    background: 'none',
    border: 'none',
    color: '#2563eb',
    fontSize: '13px',
    cursor: 'pointer',
    textDecoration: 'underline',
    fontWeight: '500',
    padding: '0',
  },
  modalOverlay: {
    position: 'fixed' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: 'rgba(0, 0, 0, 0.5)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  modalContent: {
    background: 'white',
    borderRadius: '12px',
    padding: '32px',
    maxWidth: '400px',
    width: '100%',
    boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)',
  },
  helpModalContent: {
    background: 'white',
    borderRadius: '12px',
    padding: '32px',
    maxWidth: '600px',
    width: '100%',
    maxHeight: '80vh',
    boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)',
    overflowY: 'auto' as const,
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '16px',
  },
  modalTitle: {
    fontSize: '20px',
    fontWeight: '700',
    color: '#1f2937',
    margin: 0,
  },
  closeButton: {
    background: 'none',
    border: 'none',
    fontSize: '24px',
    cursor: 'pointer',
    color: '#6b7280',
    padding: '0',
    width: '24px',
    height: '24px',
  },
  modalDescription: {
    fontSize: '14px',
    color: '#6b7280',
    marginBottom: '20px',
  },
  helpTabs: {
    display: 'flex',
    gap: '10px',
    marginBottom: '20px',
    borderBottom: '2px solid #e5e7eb',
  },
  helpTab: {
    background: 'none',
    border: 'none',
    padding: '12px 16px',
    fontSize: '13px',
    fontWeight: '600',
    color: '#6b7280',
    cursor: 'pointer',
    borderBottom: '3px solid transparent',
    marginBottom: '-2px',
    transition: 'all 0.2s ease',
  },
  helpTabActive: {
    color: '#2563eb',
    borderBottomColor: '#2563eb',
  },
  helpContent: {
    marginBottom: '20px',
  },
  helpSubtitle: {
    fontSize: '16px',
    fontWeight: '600',
    color: '#1f2937',
    marginTop: '0',
    marginBottom: '12px',
  },
  helpList: {
    listStyle: 'none',
    padding: '0',
    margin: '0 0 12px 0',
  },
  helpSection: {
    marginBottom: '16px',
  },
  helpNote: {
    background: '#f0f9ff',
    padding: '12px',
    borderRadius: '6px',
    fontSize: '13px',
    color: '#1e40af',
    borderLeft: '4px solid #3b82f6',
    margin: '0',
  },
  helpCloseBtn: {
    width: '100%',
    padding: '12px',
    background: '#2563eb',
    color: 'white',
    border: 'none',
    borderRadius: '6px',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  cancelBtn: {
    padding: '12px',
    background: '#f3f4f6',
    color: '#374151',
    border: '1px solid #d1d5db',
    borderRadius: '6px',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
    marginTop: '8px',
  },
  footer: {
    marginTop: '24px',
    fontSize: '12px',
    color: 'rgba(255, 255, 255, 0.8)',
  },
};
