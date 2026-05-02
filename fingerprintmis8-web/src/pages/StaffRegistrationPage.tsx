import React, { useState, useEffect } from 'react';
import { auth, db } from '../firebase';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
} from 'firebase/auth';
import { collection, setDoc, doc, serverTimestamp } from 'firebase/firestore';
import '../styles/FormPages.css';

function generatePassword(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()';
  let password = '';
  for (let i = 0; i < 12; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
}

export default function StaffRegistrationPage() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    role: 'instructor',
  });

  const [registering, setRegistering] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [generatedPassword, setGeneratedPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [adminCredentials, setAdminCredentials] = useState<{ email: string; } | null>(null);
  const [adminPassword, setAdminPassword] = useState('');

  // Capture admin credentials when component mounts
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setAdminCredentials({ email: user.email || '' });
      }
    });
    return () => unsubscribe();
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim() || !formData.email.trim()) {
      setMessage({ type: 'error', text: 'Please fill in all fields' });
      return;
    }

    if (!formData.email.includes('@')) {
      setMessage({ type: 'error', text: 'Please enter a valid email' });
      return;
    }

    setRegistering(true);

    try {
      // Store current admin email
      const adminEmail = auth.currentUser?.email;

      // Verify admin password is provided
      if (!adminPassword.trim()) {
        setMessage({ type: 'error', text: 'Please enter your admin password to create staff accounts' });
        setRegistering(false);
        return;
      }

      // Generate temporary password
      const tempPassword = generatePassword();

      // Create Firebase Auth account (this will auto-sign in the new user)
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        formData.email,
        tempPassword
      );

      const uid = userCredential.user.uid;
      const collection_name = formData.role === 'instructor'
        ? 'instructors'
        : formData.role === 'invigilator'
        ? 'invigilators'
        : 'security';

      // Save to role-specific collection
      await setDoc(doc(db, collection_name, uid), {
        name: formData.name.trim(),
        email: formData.email.trim(),
        role: formData.role,
        defaultPassword: tempPassword,
        passwordSetTime: new Date().toISOString(),
        createdAt: serverTimestamp(),
      });

      // IMPORTANT: Sign the admin back in to remain in admin dashboard
      if (adminEmail) {
        await signInWithEmailAndPassword(auth, adminEmail, adminPassword);
      }

      setGeneratedPassword(tempPassword);
      setMessage({
        type: 'success',
        text: `✅ ${formData.role.charAt(0).toUpperCase() + formData.role.slice(1)} registered successfully!`,
      });

      // Reset form
      setFormData({ name: '', email: '', role: 'instructor' });
      setAdminPassword('');

      setTimeout(() => {
        setMessage({ type: '', text: '' });
        setGeneratedPassword('');
      }, 5000);
    } catch (error: any) {
      console.error('Registration error:', error);

      if (error.code === 'auth/email-already-in-use') {
        setMessage({ type: 'error', text: '❌ Email already registered' });
      } else if (error.code === 'auth/weak-password') {
        setMessage({ type: 'error', text: '❌ Password is too weak' });
      } else {
        setMessage({ type: 'error', text: `❌ Registration failed: ${error.message}` });
      }
    } finally {
      setRegistering(false);
    }
  };

  return (
    <div className="form-container">
      <div className="form-card">
        <div className="form-header">
          <h1>👤 Register Staff</h1>
          <p>Register instructors, invigilators, or security personnel</p>
        </div>

        {message.text && (
          <div className={`message message-${message.type}`}>
            {message.text}
          </div>
        )}

        {/* Generated Password Alert */}
        {generatedPassword && (
          <div style={{
            background: '#fef3c7',
            border: '1px solid #fcd34d',
            borderRadius: '8px',
            padding: '16px',
            marginBottom: '24px',
          }}>
            <p style={{ margin: 0, fontWeight: '600', color: '#92400e', fontSize: '14px' }}>
              ⚠️ Temporary Password Generated
            </p>
            <div style={{
              background: 'white',
              border: '1px solid #e5e7eb',
              borderRadius: '6px',
              padding: '12px',
              margin: '12px 0',
              fontFamily: 'monospace',
              fontSize: '13px',
              wordBreak: 'break-all',
              userSelect: 'all',
              color: '#111827',
            }}>
              {generatedPassword}
            </div>
            <p style={{ margin: '8px 0 0 0', fontSize: '12px', color: '#92400e' }}>
              Share this password with the staff member. They must change it on first login.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="form">
          {/* Name */}
          <div className="form-group">
            <label htmlFor="name">Full Name *</label>
            <input
              type="text"
              id="name"
              name="name"
              value={formData.name}
              onChange={handleInputChange}
              placeholder="Enter full name"
              required
            />
          </div>

          {/* Email */}
          <div className="form-group">
            <label htmlFor="email">Email Address *</label>
            <input
              type="email"
              id="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              placeholder="Enter email address"
              required
            />
          </div>

          {/* Role */}
          <div className="form-group">
            <label htmlFor="role">Role *</label>
            <select
              id="role"
              name="role"
              value={formData.role}
              onChange={handleInputChange}
            >
              <option value="instructor">👨‍🏫 Instructor</option>
              <option value="invigilator">👁️ Invigilator</option>
              <option value="security">🔒 Security Staff</option>
            </select>
          </div>

          {/* Admin Password for verification */}
          <div className="form-group">
            <label htmlFor="adminPassword">Your Admin Password *</label>
            <input
              type="password"
              id="adminPassword"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              placeholder="Enter your admin password to verify"
              required
            />
            <small style={{ color: '#666', marginTop: '4px', display: 'block' }}>
              Required to maintain your admin session after creating staff accounts
            </small>
          </div>

          {/* Submit */}
          <button
            type="submit"
            className="btn btn-primary"
            disabled={registering}
          >
            {registering ? 'Registering...' : '✅ Register Staff'}
          </button>
        </form>

        {/* Information Box */}
        <div style={{
          background: '#ecfdf5',
          border: '1px solid #d1fae5',
          borderRadius: '8px',
          padding: '16px',
          marginTop: '24px',
          fontSize: '13px',
          color: '#065f46',
        }}>
          <p style={{ margin: '0 0 12px 0', fontWeight: '600' }}>ℹ️ Registration Process</p>
          <ul style={{ margin: 0, paddingLeft: '20px' }}>
            <li>A temporary password will be automatically generated</li>
            <li>Share the password securely with the staff member</li>
            <li>Staff must change their password on first login</li>
            <li>They can then access their account from web or mobile</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
