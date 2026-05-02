import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import {
  collection,
  getDocs,
  addDoc,
  deleteDoc,
  doc,
  updateDoc,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import '../styles/FormPages.css';

interface Department {
  id: string;
  name: string;
}

export default function ManageDepartmentsPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [newDept, setNewDept] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    loadDepartments();
  }, []);

  const loadDepartments = async () => {
    try {
      const deptsSnap = await getDocs(collection(db, 'departments'));
      const deptsList = deptsSnap.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name || '',
      }));
      setDepartments(deptsList.sort((a, b) => a.name.localeCompare(b.name)));
      setLoading(false);
    } catch (error) {
      console.error('Error loading departments:', error);
      setMessage({ type: 'error', text: 'Failed to load departments' });
      setLoading(false);
    }
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!newDept.trim()) {
      setMessage({ type: 'error', text: 'Please enter a department name' });
      return;
    }

    // Check if department already exists
    if (departments.some(d => d.name.toLowerCase() === newDept.toLowerCase())) {
      setMessage({ type: 'error', text: 'Department already exists' });
      return;
    }

    try {
      await addDoc(collection(db, 'departments'), {
        name: newDept.trim(),
        createdAt: serverTimestamp(),
      });

      setMessage({ type: 'success', text: `Department "${newDept}" added successfully` });
      setNewDept('');
      loadDepartments();

      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error adding department:', error);
      setMessage({ type: 'error', text: `Failed to add department: ${error}` });
    }
  };

  const handleEditDepartment = async (id: string, newName: string) => {
    if (!newName.trim()) {
      setMessage({ type: 'error', text: 'Please enter a department name' });
      return;
    }

    try {
      await updateDoc(doc(db, 'departments', id), {
        name: newName.trim(),
      });

      setMessage({ type: 'success', text: 'Department updated successfully' });
      setEditingId(null);
      loadDepartments();

      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error updating department:', error);
      setMessage({ type: 'error', text: 'Failed to update department' });
    }
  };

  const handleDeleteDepartment = async (deptId: string, deptName: string) => {
    try {
      // Check if department is being used
      const studentsSnap = await getDocs(
        query(collection(db, 'students'), where('department', '==', deptName))
      );

      const coursesSnap = await getDocs(
        query(collection(db, 'instructor_courses'), where('department', '==', deptName))
      );

      if (studentsSnap.size > 0 || coursesSnap.size > 0) {
        setMessage({
          type: 'error',
          text: 'Cannot delete department that is being used by students or courses',
        });
        return;
      }

      if (!window.confirm(`Delete department "${deptName}"?`)) return;

      await deleteDoc(doc(db, 'departments', deptId));
      setMessage({ type: 'success', text: 'Department deleted successfully' });
      loadDepartments();

      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error deleting department:', error);
      setMessage({ type: 'error', text: 'Failed to delete department' });
    }
  };

  if (loading) {
    return (
      <div className="form-container">
        <div className="loading">Loading departments...</div>
      </div>
    );
  }

  return (
    <div className="form-container">
      <div className="form-card">
        <div className="form-header">
          <h1>🏢 Manage Departments</h1>
          <p>Add, edit, or delete departments</p>
        </div>

        {message.text && (
          <div className={`message message-${message.type}`}>
            {message.type === 'success' ? '✅' : '❌'} {message.text}
          </div>
        )}

        {/* Add Department Form */}
        <form onSubmit={handleAddDepartment} className="form" style={{ marginBottom: '30px' }}>
          <div className="form-group">
            <label>Add New Department</label>
            <div style={{ display: 'flex', gap: '12px' }}>
              <input
                type="text"
                value={newDept}
                onChange={(e) => setNewDept(e.target.value)}
                placeholder="Enter department name"
                style={{ flex: 1 }}
              />
              <button type="submit" className="btn btn-primary">
                ➕ Add
              </button>
            </div>
          </div>
        </form>

        {/* Departments List */}
        <h2 style={{ fontSize: '18px', fontWeight: '600', marginBottom: '16px', color: '#374151' }}>
          Existing Departments ({departments.length})
        </h2>

        {departments.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: '#6b7280' }}>
            <p>No departments yet. Add one above!</p>
          </div>
        ) : (
          <div className="list-container">
            {departments.map(dept => (
              <div key={dept.id} className="list-item">
                {editingId === dept.id ? (
                  <div style={{ width: '100%', display: 'flex', gap: '12px' }}>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Department name"
                      style={{ flex: 1 }}
                    />
                    <button
                      className="btn btn-success btn-small"
                      onClick={() => handleEditDepartment(dept.id, editName)}
                    >
                      Save
                    </button>
                    <button
                      className="btn btn-secondary btn-small"
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="list-item-content">
                      <p className="list-item-title">{dept.name}</p>
                    </div>
                    <div className="list-item-actions">
                      <button
                        className="btn btn-secondary btn-small"
                        onClick={() => {
                          setEditingId(dept.id);
                          setEditName(dept.name);
                        }}
                      >
                        ✏️ Edit
                      </button>
                      <button
                        className="btn btn-danger btn-small"
                        onClick={() => handleDeleteDepartment(dept.id, dept.name)}
                      >
                        🗑️ Delete
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
