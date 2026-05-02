import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import {
  collection,
  getDocs,
  addDoc,
  serverTimestamp,
} from 'firebase/firestore';
import '../styles/FormPages.css';

interface Course {
  id: string;
  courseName: string;
  instructorName: string;
  department: string;
}

export default function ActivitySchedulePage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCourse, setSelectedCourse] = useState('');
  const [activityType, setActivityType] = useState('CAT');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    loadCourses();
  }, []);

  const loadCourses = async () => {
    try {
      const coursesSnap = await getDocs(collection(db, 'instructor_courses'));
      const coursesList = coursesSnap.docs
        .map(doc => ({
          id: doc.id,
          courseName: doc.data().courseName,
          instructorName: doc.data().instructorName,
          department: doc.data().department,
        }))
        .sort((a, b) => a.courseName.localeCompare(b.courseName));
      setCourses(coursesList);
      if (coursesList.length > 0) {
        setSelectedCourse(coursesList[0].id);
      }
      setLoading(false);
    } catch (error) {
      console.error('Error loading courses:', error);
      setMessage({ type: 'error', text: 'Failed to load courses' });
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedCourse || !date || !startTime || !endTime) {
      setMessage({ type: 'error', text: 'Please fill all required fields' });
      return;
    }

    const start = parseInt(startTime.split(':')[0]);
    const end = parseInt(endTime.split(':')[0]);

    if (end <= start) {
      setMessage({ type: 'error', text: 'End time must be after start time' });
      return;
    }

    setSubmitting(true);

    try {
      const course = courses.find(c => c.id === selectedCourse);
      if (!course) {
        setMessage({ type: 'error', text: 'Course not found' });
        return;
      }

      await addDoc(collection(db, 'scheduled_activities'), {
        courseId: selectedCourse,
        courseName: course.courseName,
        activityType,
        scheduledDate: new Date(date),
        startTime,
        endTime,
        status: 'scheduled',
        createdAt: serverTimestamp(),
      });

      setMessage({
        type: 'success',
        text: `✅ ${activityType} scheduled for ${course.courseName}`,
      });

      // Reset form
      setActivityType('CAT');
      setDate('');
      setStartTime('09:00');
      setEndTime('10:00');

      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error scheduling activity:', error);
      setMessage({ type: 'error', text: `Failed to schedule activity: ${error}` });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="form-container">
        <div className="loading">Loading courses...</div>
      </div>
    );
  }

  return (
    <div className="form-container">
      <div className="form-card">
        <div className="form-header">
          <h1>📅 Schedule Activity</h1>
          <p>Schedule exams or CATs for courses</p>
        </div>

        {message.text && (
          <div className={`message message-${message.type}`}>
            {message.type === 'success' ? '✅' : '❌'} {message.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="form">
          {/* Course Selection */}
          <div className="form-group">
            <label htmlFor="course">Course *</label>
            <select
              id="course"
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              required
            >
              {courses.map(course => (
                <option key={course.id} value={course.id}>
                  {course.courseName} - {course.instructorName}
                </option>
              ))}
            </select>
          </div>

          {/* Activity Type */}
          <div className="form-group">
            <label htmlFor="activityType">Activity Type *</label>
            <select
              id="activityType"
              value={activityType}
              onChange={(e) => setActivityType(e.target.value)}
            >
              <option value="CAT">CAT (Continuous Assessment Test)</option>
              <option value="EXAM">EXAM (Final Examination)</option>
            </select>
          </div>

          {/* Date */}
          <div className="form-group">
            <label htmlFor="date">Date *</label>
            <input
              type="date"
              id="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          {/* Time Range */}
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="startTime">Start Time *</label>
              <input
                type="time"
                id="startTime"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="endTime">End Time *</label>
              <input
                type="time"
                id="endTime"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Submit */}
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Scheduling...' : '📅 Schedule Activity'}
          </button>
        </form>
      </div>
    </div>
  );
}
