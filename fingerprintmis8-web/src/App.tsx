import React, { useState, useEffect } from 'react';
import { auth, db } from './firebase';
import { signOut, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import './App.css';
import LoginPage from './pages/LoginPage';
import AdminDashboard from './pages/AdminDashboard';
import InstructorDashboard from './pages/InstructorDashboard';
import InvigilatorDashboard from './pages/InvigilatorDashboard';

type UserRole = 'admin' | 'instructor' | 'invigilator' | null;

function App() {
  const [user, setUser] = useState<any>(null);
  const [role, setRole] = useState<UserRole>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        setError('');
        try {
          // Check role-specific collections in order: admins, instructors, invigilators, security
          const collections = ['admins', 'instructors', 'invigilators', 'security'];
          let userRole: UserRole = null;
          
          for (const collection of collections) {
            try {
              const userDoc = await getDoc(doc(db, collection, currentUser.uid));
              if (userDoc.exists()) {
                // Map collection name to role
                if (collection === 'admins') {
                  userRole = 'admin';
                } else if (collection === 'instructors') {
                  userRole = 'instructor';
                } else if (collection === 'invigilators') {
                  userRole = 'invigilator';
                }
                console.log(`User ${currentUser.uid} found in ${collection} collection with role: ${userRole}`);
                break;
              }
            } catch (err) {
              console.error(`Error checking ${collection} collection:`, err);
            }
          }
          
          // If role not found in any collection, log detailed error
          if (!userRole) {
            const errorMsg = `User ${currentUser.uid} not found in any role collection (admins, instructors, invigilators, security)`;
            console.error(errorMsg);
            setError(errorMsg);
            await signOut(auth);
            setUser(null);
            setRole(null);
            setLoading(false);
            return;
          }
          
          setRole(userRole);
        } catch (error) {
          const errorMsg = `Error fetching user role: ${error}`;
          console.error(errorMsg);
          setError(errorMsg);
          await signOut(auth);
          setUser(null);
          setRole(null);
        }
      } else {
        setUser(null);
        setRole(null);
        setError('');
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', backgroundColor: '#f5f5f5' }}>
        <p style={{ fontSize: '18px', color: '#666' }}>Loading...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', backgroundColor: '#f5f5f5' }}>
        <div style={{ background: 'white', padding: '40px', borderRadius: '8px', maxWidth: '400px', textAlign: 'center', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
          <h2 style={{ color: '#dc2626', margin: '0 0 16px 0' }}>Authentication Error</h2>
          <p style={{ color: '#666', margin: '0 0 24px 0', fontSize: '14px' }}>{error}</p>
          <p style={{ color: '#999', fontSize: '12px' }}>Please contact your administrator if you believe this is an error.</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  // Route based on role (user exists and role has been determined)
  if (role === 'admin') {
    return <AdminDashboard user={user} />;
  } else if (role === 'instructor') {
    return <InstructorDashboard user={user} />;
  } else if (role === 'invigilator') {
    return <InvigilatorDashboard user={user} />;
  }

  // Fallback (should not reach here if authentication is working properly)
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', backgroundColor: '#f5f5f5' }}>
      <p style={{ fontSize: '18px', color: '#666' }}>Loading dashboard...</p>
    </div>
  );
}

export default App;
