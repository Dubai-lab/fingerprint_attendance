import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import {
  collection,
  getDocs,
  deleteDoc,
  doc,
  updateDoc,
  Timestamp,
  query,
  where,
} from 'firebase/firestore';
import '../styles/FormPages.css';

interface Activity {
  id: string;
  courseName: string;
  activityType: string;
  scheduledDate: Timestamp | Date;
  startTime: string;
  endTime: string;
  status: 'scheduled' | 'completed';
  completedAt?: Timestamp | Date;
}

export default function ManageActivitiesPage() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [filteredActivities, setFilteredActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    loadActivities();
  }, []);

  useEffect(() => {
    applyFilter();
  }, [activities, filter]);

  const loadActivities = async () => {
    try {
      let q;
      if (filter === 'scheduled') {
        q = query(collection(db, 'scheduled_activities'), where('status', '==', 'scheduled'));
      } else if (filter === 'completed') {
        q = query(collection(db, 'scheduled_activities'), where('status', '==', 'completed'));
      } else {
        q = collection(db, 'scheduled_activities');
      }

      const activitiesSnap = await getDocs(q);
      const activitiesList = activitiesSnap.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          courseName: data.courseName,
          activityType: data.activityType,
          scheduledDate: data.scheduledDate,
          startTime: data.startTime,
          endTime: data.endTime,
          status: data.status,
          completedAt: data.completedAt,
        } as Activity;
      });

      // Sort by date (newest first)
      activitiesList.sort((a, b) => {
        const dateA = a.scheduledDate instanceof Timestamp
          ? a.scheduledDate.toDate()
          : new Date(a.scheduledDate);
        const dateB = b.scheduledDate instanceof Timestamp
          ? b.scheduledDate.toDate()
          : new Date(b.scheduledDate);
        return dateB.getTime() - dateA.getTime();
      });

      setActivities(activitiesList);
      setLoading(false);
    } catch (error) {
      console.error('Error loading activities:', error);
      setMessage({ type: 'error', text: 'Failed to load activities' });
      setLoading(false);
    }
  };

  const applyFilter = () => {
    let filtered = activities;

    if (filter === 'scheduled') {
      filtered = activities.filter(a => a.status === 'scheduled');
    } else if (filter === 'completed') {
      filtered = activities.filter(a => a.status === 'completed');
    }

    setFilteredActivities(filtered);
  };

  const handleMarkComplete = async (activityId: string) => {
    try {
      await updateDoc(doc(db, 'scheduled_activities', activityId), {
        status: 'completed',
        completedAt: new Date(),
      });

      setMessage({ type: 'success', text: 'Activity marked as completed' });
      loadActivities();

      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error updating activity:', error);
      setMessage({ type: 'error', text: 'Failed to update activity' });
    }
  };

  const handleReopen = async (activityId: string) => {
    try {
      await updateDoc(doc(db, 'scheduled_activities', activityId), {
        status: 'scheduled',
        completedAt: null,
      });

      setMessage({ type: 'success', text: 'Activity reopened' });
      loadActivities();

      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error reopening activity:', error);
      setMessage({ type: 'error', text: 'Failed to reopen activity' });
    }
  };

  const handleDelete = async (activityId: string) => {
    if (!window.confirm('Delete this activity?')) return;

    try {
      await deleteDoc(doc(db, 'scheduled_activities', activityId));
      setMessage({ type: 'success', text: 'Activity deleted successfully' });
      loadActivities();

      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error deleting activity:', error);
      setMessage({ type: 'error', text: 'Failed to delete activity' });
    }
  };

  if (loading) {
    return (
      <div className="form-container">
        <div className="loading">Loading activities...</div>
      </div>
    );
  }

  return (
    <div className="form-container">
      <div className="form-card">
        <div className="form-header">
          <h1>📋 Manage Scheduled Activities</h1>
          <p>View and manage all scheduled activities</p>
        </div>

        {message.text && (
          <div className={`message message-${message.type}`}>
            {message.type === 'success' ? '✅' : '❌'} {message.text}
          </div>
        )}

        {/* Filter */}
        <div className="filter-group">
          <button
            className={`filter-btn ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All ({activities.length})
          </button>
          <button
            className={`filter-btn ${filter === 'scheduled' ? 'active' : ''}`}
            onClick={() => setFilter('scheduled')}
          >
            Scheduled ({activities.filter(a => a.status === 'scheduled').length})
          </button>
          <button
            className={`filter-btn ${filter === 'completed' ? 'active' : ''}`}
            onClick={() => setFilter('completed')}
          >
            Completed ({activities.filter(a => a.status === 'completed').length})
          </button>
        </div>

        {/* Activities List */}
        {filteredActivities.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: '#6b7280' }}>
            <p>No activities found</p>
          </div>
        ) : (
          <div className="list-container">
            {filteredActivities.map(activity => {
              const date = activity.scheduledDate instanceof Timestamp
                ? activity.scheduledDate.toDate()
                : new Date(activity.scheduledDate);

              return (
                <div key={activity.id} className="list-item">
                  <div className="list-item-content">
                    <p className="list-item-title">
                      {activity.activityType} • {activity.courseName}
                    </p>
                    <p className="list-item-subtitle">
                      {date.toLocaleDateString()} • {activity.startTime} - {activity.endTime}
                    </p>
                    <p className="list-item-subtitle" style={{
                      fontSize: '12px',
                      marginTop: '4px',
                      color: activity.status === 'completed' ? '#10b981' : '#f59e0b',
                    }}>
                      Status: {activity.status === 'completed' ? '✅ Completed' : '🟡 Scheduled'}
                    </p>
                  </div>
                  <div className="list-item-actions">
                    {activity.status === 'scheduled' ? (
                      <>
                        <button
                          className="btn btn-success btn-small"
                          onClick={() => handleMarkComplete(activity.id)}
                        >
                          ✅ Complete
                        </button>
                        <button
                          className="btn btn-danger btn-small"
                          onClick={() => handleDelete(activity.id)}
                        >
                          🗑️ Delete
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          className="btn btn-secondary btn-small"
                          onClick={() => handleReopen(activity.id)}
                        >
                          🔄 Reopen
                        </button>
                        <button
                          className="btn btn-danger btn-small"
                          onClick={() => handleDelete(activity.id)}
                        >
                          🗑️ Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
