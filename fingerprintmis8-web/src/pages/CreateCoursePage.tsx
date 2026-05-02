import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import {
  collection,
  getDocs,
  addDoc,
  query,
  where,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import '../styles/FormPages.css';

interface Instructor {
  id: string;
  name: string;
}

interface Department {
  id: string;
  name: string;
}

export default function CreateCoursePage() {
  const [formData, setFormData] = useState({
    courseName: '',
    instructorId: '',
    session: 'Day',
    credits: 10,
    startDate: '',
    endDate: '',
    department: '',
    registrationPeriodDays: 3,
  });

  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    loadInstructorsAndDepartments();
  }, []);

  const loadInstructorsAndDepartments = async () => {
    try {
      // Load instructors
      const instructorsSnap = await getDocs(collection(db, 'instructors'));
      const instList = instructorsSnap.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name || 'Unnamed Instructor',
      }));
      setInstructors(instList);
      if (instList.length > 0 && !formData.instructorId) {
        setFormData(prev => ({ ...prev, instructorId: instList[0].id }));
      }

      // Load departments
      const deptsSnap = await getDocs(collection(db, 'departments'));
      const deptList = deptsSnap.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name || 'Unnamed Department',
      }));
      setDepartments(deptList);

      setLoading(false);
    } catch (error) {
      console.error('Error loading data:', error);
      setMessage({ type: 'error', text: 'Failed to load instructors and departments' });
      setLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'credits' ? parseInt(value) : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.courseName.trim()) {
      setMessage({ type: 'error', text: 'Please enter a course name' });
      return;
    }

    if (!formData.instructorId) {
      setMessage({ type: 'error', text: 'Please select an instructor' });
      return;
    }

    if (!formData.startDate || !formData.endDate) {
      setMessage({ type: 'error', text: 'Please select both start and end dates' });
      return;
    }

    if (!formData.department) {
      setMessage({ type: 'error', text: 'Please select a department' });
      return;
    }

    if (new Date(formData.startDate) >= new Date(formData.endDate)) {
      setMessage({ type: 'error', text: 'End date must be after start date' });
      return;
    }

    setSubmitting(true);

    try {
      // Find instructor name
      const instructor = instructors.find(i => i.id === formData.instructorId);
      const instructorName = instructor?.name || 'Unknown';

      // Calculate registration deadline (now + registration period in days)
      const now = new Date();
      const registrationDeadline = new Date(now.getTime() + (formData.registrationPeriodDays * 24 * 60 * 60 * 1000));

      // Add course to Firestore - SAME STRUCTURE AS FLUTTER APP
      await addDoc(collection(db, 'instructor_courses'), {
        instructorId: formData.instructorId,
        instructorName,
        courseName: formData.courseName.trim(),
        credits: formData.credits,
        creditHours: formData.credits,
        totalDays: formData.credits,
        totalAttendancePercentage: 100,
        session: formData.session,
        startDate: new Date(formData.startDate),
        endDate: new Date(formData.endDate),
        department: formData.department,
        createdAt: serverTimestamp(),
        registrationDeadline: registrationDeadline,
        registrationPeriodDays: formData.registrationPeriodDays,
      });

      setMessage({
        type: 'success',
        text: `Course "${formData.courseName}" created successfully!`,
      });

      // Reset form
      setFormData({
        courseName: '',
        instructorId: instructors[0]?.id || '',
        session: 'Day',
        credits: 10,
        startDate: '',
        endDate: '',
        department: '',
        registrationPeriodDays: 3,
      });

      // Clear message after 3 seconds
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error creating course:', error);
      setMessage({ type: 'error', text: `Failed to create course: ${error}` });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="form-container">
        <div className="loading">Loading...</div>
      </div>
    );
  }

  return (
    <div className="form-container">
      <div className="form-card">
        <div className="form-header">
          <h1>📚 Create New Course</h1>
          <p>Add a new course to the system</p>
        </div>

        {message.text && (
          <div className={`message message-${message.type}`}>
            {message.type === 'success' ? '✅' : '❌'} {message.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="form">
          {/* Course Name */}
          <div className="form-group">
            <label htmlFor="courseName">Course Name *</label>
            <input
              type="text"
              id="courseName"
              name="courseName"
              value={formData.courseName}
              onChange={handleInputChange}
              placeholder="e.g., Data Structures"
              required
            />
          </div>

          {/* Instructor Selection */}
          <div className="form-group">
            <label htmlFor="instructorId">Instructor *</label>
            <select
              id="instructorId"
              name="instructorId"
              value={formData.instructorId}
              onChange={handleInputChange}
              required
            >
              {instructors.map(inst => (
                <option key={inst.id} value={inst.id}>
                  {inst.name}
                </option>
              ))}
            </select>
          </div>

          {/* Session Selection */}
          <div className="form-group">
            <label htmlFor="session">Session *</label>
            <select
              id="session"
              name="session"
              value={formData.session}
              onChange={handleInputChange}
            >
              <option value="Day">Day</option>
              <option value="Evening">Evening</option>
              <option value="Weekend">Weekend</option>
            </select>
          </div>

          {/* Credits Selection */}
          <div className="form-group">
            <label htmlFor="credits">Credit Hours *</label>
            <select
              id="credits"
              name="credits"
              value={formData.credits}
              onChange={handleInputChange}
            >
              <option value={10}>10 Credits (10 Days)</option>
              <option value={15}>15 Credits (15 Days)</option>
              <option value={20}>20 Credits (20 Days)</option>
            </select>
          </div>

          {/* Department Selection */}
          <div className="form-group">
            <label htmlFor="department">Department *</label>
            <select
              id="department"
              name="department"
              value={formData.department}
              onChange={handleInputChange}
              required
            >
              <option value="">Select a Department</option>
              <option value="General">🌐 General (Open to All Departments)</option>
              {departments.map(dept => (
                <option key={dept.id} value={dept.name}>
                  {dept.name}
                </option>
              ))}
            </select>
          </div>

          {/* Registration Period Selection */}
          <div className="form-group">
            <label htmlFor="registrationPeriodDays">Registration Period (days) *</label>
            <select
              id="registrationPeriodDays"
              name="registrationPeriodDays"
              value={formData.registrationPeriodDays}
              onChange={handleInputChange}
              required
            >
              <option value={3}>3 days</option>
              <option value={7}>7 days</option>
              <option value={14}>14 days</option>
              <option value={21}>21 days</option>
              <option value={30}>30 days</option>
            </select>
          </div>

          {/* Date Range */}
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="startDate">Start Date *</label>
              <input
                type="date"
                id="startDate"
                name="startDate"
                value={formData.startDate}
                onChange={handleInputChange}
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
                onChange={handleInputChange}
                required
              />
            </div>
          </div>

          {/* Submit Button */}
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Creating...' : '➕ Create Course'}
          </button>
        </form>
      </div>
    </div>
  );
}
