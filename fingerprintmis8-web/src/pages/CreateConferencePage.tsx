import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, addDoc, serverTimestamp, getDocs, query, orderBy, doc, deleteDoc } from 'firebase/firestore';
import '../styles/FormPages.css';

interface Conference {
  id: string;
  conferenceName: string;
  description: string;
  startDate: Date;
  endDate: Date;
  createdAt: Date;
}

export default function CreateConferencePage() {
  const [formData, setFormData] = useState({
    conferenceName: '',
    description: '',
    startDate: '',
    endDate: '',
  });
  const [conferences, setConferences] = useState<Conference[]>([]);
  const [filteredConferences, setFilteredConferences] = useState<Conference[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'upcoming' | 'ongoing' | 'completed'>('all');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    loadConferences();
  }, []);

  const loadConferences = async () => {
    try {
      setLoading(true);
      const q = query(collection(db, 'conferences'), orderBy('startDate', 'desc'));
      const querySnapshot = await getDocs(q);
      
      const conferencesData: Conference[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        conferencesData.push({
          id: doc.id,
          conferenceName: data.conferenceName || '',
          description: data.description || '',
          startDate: data.startDate?.toDate() || new Date(),
          endDate: data.endDate?.toDate() || new Date(),
          createdAt: data.createdAt?.toDate() || new Date(),
        });
      });
      
      setConferences(conferencesData);
      applyFilter(conferencesData, statusFilter);
    } catch (err) {
      console.error('Error loading conferences:', err);
      setError('Failed to load conferences');
    } finally {
      setLoading(false);
    }
  };

  const applyFilter = (conferenceList: Conference[], filter: 'all' | 'upcoming' | 'ongoing' | 'completed') => {
    const now = new Date();
    let filtered = conferenceList;

    if (filter === 'upcoming') {
      filtered = conferenceList.filter(conf => conf.startDate > now);
    } else if (filter === 'ongoing') {
      filtered = conferenceList.filter(conf => conf.startDate <= now && conf.endDate >= now);
    } else if (filter === 'completed') {
      filtered = conferenceList.filter(conf => conf.endDate < now);
    }

    setFilteredConferences(filtered);
  };

  const handleFilterChange = (filter: 'all' | 'upcoming' | 'ongoing' | 'completed') => {
    setStatusFilter(filter);
    applyFilter(conferences, filter);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!formData.conferenceName.trim()) {
      setError('Conference name is required');
      return;
    }

    if (!formData.startDate) {
      setError('Start date is required');
      return;
    }

    if (!formData.endDate) {
      setError('End date is required');
      return;
    }

    const startDate = new Date(formData.startDate);
    const endDate = new Date(formData.endDate);

    if (endDate < startDate) {
      setError('End date must be after start date');
      return;
    }

    try {
      setSubmitting(true);
      await addDoc(collection(db, 'conferences'), {
        conferenceName: formData.conferenceName.trim(),
        description: formData.description.trim(),
        startDate: startDate,
        endDate: endDate,
        status: 'scheduled',
        createdAt: serverTimestamp(),
      });

      setSuccess(`Conference "${formData.conferenceName}" created successfully!`);
      setFormData({
        conferenceName: '',
        description: '',
        startDate: '',
        endDate: '',
      });

      // Reload conferences and reset filter
      setStatusFilter('all');
      await loadConferences();
    } catch (err) {
      console.error('Error creating conference:', err);
      setError('Failed to create conference');
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const getConferenceStatus = (startDate: Date, endDate: Date) => {
    const now = new Date();
    if (now < startDate) return 'Upcoming';
    if (now > endDate) return 'Completed';
    return 'Ongoing';
  };

  const deleteConference = async (conferenceId: string, conferenceName: string) => {
    if (window.confirm(`Are you sure you want to delete "${conferenceName}"? This action cannot be undone.`)) {
      try {
        setDeleting(conferenceId);
        await deleteDoc(doc(db, 'conferences', conferenceId));
        setSuccess(`Conference "${conferenceName}" deleted successfully!`);
        await loadConferences();
      } catch (err) {
        console.error('Error deleting conference:', err);
        setError('Failed to delete conference');
      } finally {
        setDeleting(null);
      }
    }
  };

  return (
    <div className="page-container">
      <div className="content-header">
        <h1>🎓 Create Conference</h1>
      </div>

      <div className="form-container">
        <form onSubmit={handleSubmit} className="course-form">
          <div className="form-group">
            <label htmlFor="conferenceName">Conference Name *</label>
            <input
              type="text"
              id="conferenceName"
              name="conferenceName"
              value={formData.conferenceName}
              onChange={handleChange}
              placeholder="e.g., Annual Tech Conference 2025"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="description">Description</label>
            <textarea
              id="description"
              name="description"
              value={formData.description}
              onChange={handleChange}
              placeholder="Optional description about the conference..."
              rows={4}
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="startDate">Start Date *</label>
              <input
                type="date"
                id="startDate"
                name="startDate"
                value={formData.startDate}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="endDate">End Date *</label>
              <input
                type="date"
                id="endDate"
                name="endDate"
                value={formData.endDate}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          {error && <div className="alert alert-error">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}

          <button
            type="submit"
            className="submit-btn"
            disabled={submitting}
          >
            {submitting ? 'Creating...' : '➕ Create Conference'}
          </button>
        </form>
      </div>

      {/* Status Filter */}
      <div className="filter-section" style={{ marginBottom: '20px' }}>
        <label style={{ display: 'block', marginBottom: '10px', fontWeight: 'bold' }}>Filter by Status:</label>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={() => handleFilterChange('all')}
            style={{
              padding: '8px 16px',
              borderRadius: '6px',
              border: '2px solid',
              cursor: 'pointer',
              borderColor: statusFilter === 'all' ? '#3b82f6' : '#d1d5db',
              backgroundColor: statusFilter === 'all' ? '#dbeafe' : 'white',
              color: statusFilter === 'all' ? '#1e40af' : '#6b7280',
              fontWeight: statusFilter === 'all' ? 'bold' : 'normal',
            }}
          >
            All
          </button>
          <button
            onClick={() => handleFilterChange('upcoming')}
            style={{
              padding: '8px 16px',
              borderRadius: '6px',
              border: '2px solid',
              cursor: 'pointer',
              borderColor: statusFilter === 'upcoming' ? '#f59e0b' : '#d1d5db',
              backgroundColor: statusFilter === 'upcoming' ? '#fef3c7' : 'white',
              color: statusFilter === 'upcoming' ? '#92400e' : '#6b7280',
              fontWeight: statusFilter === 'upcoming' ? 'bold' : 'normal',
            }}
          >
            Upcoming
          </button>
          <button
            onClick={() => handleFilterChange('ongoing')}
            style={{
              padding: '8px 16px',
              borderRadius: '6px',
              border: '2px solid',
              cursor: 'pointer',
              borderColor: statusFilter === 'ongoing' ? '#10b981' : '#d1d5db',
              backgroundColor: statusFilter === 'ongoing' ? '#d1fae5' : 'white',
              color: statusFilter === 'ongoing' ? '#065f46' : '#6b7280',
              fontWeight: statusFilter === 'ongoing' ? 'bold' : 'normal',
            }}
          >
            Ongoing
          </button>
          <button
            onClick={() => handleFilterChange('completed')}
            style={{
              padding: '8px 16px',
              borderRadius: '6px',
              border: '2px solid',
              cursor: 'pointer',
              borderColor: statusFilter === 'completed' ? '#ef4444' : '#d1d5db',
              backgroundColor: statusFilter === 'completed' ? '#fee2e2' : 'white',
              color: statusFilter === 'completed' ? '#991b1b' : '#6b7280',
              fontWeight: statusFilter === 'completed' ? 'bold' : 'normal',
            }}
          >
            Completed
          </button>
        </div>
      </div>

      {/* Conferences List */}
      <div className="list-container">
        <h2>📋 Recent Conferences</h2>
        {loading ? (
          <div className="loading-spinner">Loading...</div>
        ) : conferences.length === 0 ? (
          <div className="empty-state">
            <p>No conferences created yet</p>
          </div>
        ) : filteredConferences.length === 0 ? (
          <div className="empty-state">
            <p>No conferences found for the selected status</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Conference Name</th>
                  <th>Start Date</th>
                  <th>End Date</th>
                  <th>Status</th>
                  <th>Description</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredConferences.map(conf => (
                  <tr key={conf.id}>
                    <td className="font-bold">{conf.conferenceName}</td>
                    <td>{formatDate(conf.startDate)}</td>
                    <td>{formatDate(conf.endDate)}</td>
                    <td>
                      <span className={`badge badge-${getConferenceStatus(conf.startDate, conf.endDate).toLowerCase()}`}>
                        {getConferenceStatus(conf.startDate, conf.endDate)}
                      </span>
                    </td>
                    <td className="text-gray-600">{conf.description || '-'}</td>
                    <td>
                      <button
                        onClick={() => deleteConference(conf.id, conf.conferenceName)}
                        disabled={deleting === conf.id}
                        className="delete-btn"
                        title="Delete Conference"
                      >
                        {deleting === conf.id ? '⏳' : '🗑️'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
