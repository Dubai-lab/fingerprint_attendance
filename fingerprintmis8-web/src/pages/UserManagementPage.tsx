import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, getDocs, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import '../styles/FormPages.css';

interface User {
  id: string;
  name: string;
  email?: string;
  type: 'students' | 'instructors' | 'invigilators' | 'security' | 'admins';
  regNumber?: string;
  department?: string;
}

export default function UserManagementPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    loadAllUsers();
  }, []);

  useEffect(() => {
    applyFilters();
  }, [users, filterType, searchQuery]);

  const loadAllUsers = async () => {
    try {
      const allUsers: User[] = [];

      // Load students
      const studentsSnap = await getDocs(collection(db, 'students'));
      studentsSnap.docs.forEach(doc => {
        allUsers.push({
          id: doc.id,
          name: doc.data().name || '',
          type: 'students',
          regNumber: doc.data().regNumber,
          department: doc.data().department,
        });
      });

      // Load instructors
      const instSnap = await getDocs(collection(db, 'instructors'));
      instSnap.docs.forEach(doc => {
        allUsers.push({
          id: doc.id,
          name: doc.data().name || '',
          email: doc.data().email,
          type: 'instructors',
        });
      });

      // Load invigilators
      const invSnap = await getDocs(collection(db, 'invigilators'));
      invSnap.docs.forEach(doc => {
        allUsers.push({
          id: doc.id,
          name: doc.data().name || '',
          email: doc.data().email,
          type: 'invigilators',
        });
      });

      // Load security
      const secSnap = await getDocs(collection(db, 'security'));
      secSnap.docs.forEach(doc => {
        allUsers.push({
          id: doc.id,
          name: doc.data().name || '',
          email: doc.data().email,
          type: 'security',
        });
      });

      // Load admins
      const adminSnap = await getDocs(collection(db, 'admins'));
      adminSnap.docs.forEach(doc => {
        allUsers.push({
          id: doc.id,
          name: doc.data().name || '',
          email: doc.data().email,
          type: 'admins',
        });
      });

      setUsers(allUsers);
      setLoading(false);
    } catch (error) {
      console.error('Error loading users:', error);
      setMessage({ type: 'error', text: 'Failed to load users' });
      setLoading(false);
    }
  };

  const applyFilters = () => {
    let filtered = users;

    if (filterType !== 'all') {
      filtered = filtered.filter(u => u.type === filterType);
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(u =>
        u.name.toLowerCase().includes(query) ||
        u.regNumber?.toLowerCase().includes(query) ||
        u.department?.toLowerCase().includes(query) ||
        u.email?.toLowerCase().includes(query)
      );
    }

    setFilteredUsers(filtered);
  };

  const handleDeleteUser = async (userId: string, userName: string, userType: string) => {
    if (!window.confirm(`Delete ${userName}?`)) return;

    try {
      await deleteDoc(doc(db, userType, userId));
      setMessage({ type: 'success', text: 'User deleted successfully' });
      loadAllUsers();

      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error deleting user:', error);
      setMessage({ type: 'error', text: 'Failed to delete user' });
    }
  };

  const typeLabels: { [key: string]: string } = {
    students: '👨‍🎓 Student',
    instructors: '👨‍🏫 Instructor',
    invigilators: '👁️ Invigilator',
    security: '🔒 Security',
    admins: '⚙️ Admin',
  };

  if (loading) {
    return (
      <div className="form-container">
        <div className="loading">Loading users...</div>
      </div>
    );
  }

  return (
    <div className="form-container">
      <div className="form-card">
        <div className="form-header">
          <h1>👥 User Management</h1>
          <p>View and manage all system users</p>
        </div>

        {message.text && (
          <div className={`message message-${message.type}`}>
            {message.type === 'success' ? '✅' : '❌'} {message.text}
          </div>
        )}

        {/* Search */}
        <div className="search-box">
          <input
            type="text"
            className="search-input"
            placeholder="Search by name, email, or registration number..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Filter */}
        <div className="filter-group">
          <button
            className={`filter-btn ${filterType === 'all' ? 'active' : ''}`}
            onClick={() => setFilterType('all')}
          >
            All Users ({users.length})
          </button>
          {Object.entries(typeLabels).map(([type, label]) => (
            <button
              key={type}
              className={`filter-btn ${filterType === type ? 'active' : ''}`}
              onClick={() => setFilterType(type)}
            >
              {label} ({users.filter(u => u.type === type).length})
            </button>
          ))}
        </div>

        {/* Users List */}
        {filteredUsers.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: '#6b7280' }}>
            <p>No users found</p>
          </div>
        ) : (
          <div className="list-container">
            {filteredUsers.map(user => (
              <div key={user.id} className="list-item">
                <div className="list-item-content">
                  <p className="list-item-title">{user.name}</p>
                  <p className="list-item-subtitle">
                    {typeLabels[user.type]} {user.regNumber && `• Reg: ${user.regNumber}`}
                    {user.department && ` • ${user.department}`}
                  </p>
                  {user.email && (
                    <p className="list-item-subtitle" style={{ fontSize: '12px', marginTop: '4px' }}>
                      {user.email}
                    </p>
                  )}
                </div>
                <div className="list-item-actions">
                  <button
                    className="btn btn-danger btn-small"
                    onClick={() => handleDeleteUser(user.id, user.name, user.type)}
                  >
                    🗑️ Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
