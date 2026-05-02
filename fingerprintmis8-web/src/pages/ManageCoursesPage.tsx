import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import {
  collection,
  getDocs,
  deleteDoc,
  doc,
  updateDoc,
  Timestamp,
} from 'firebase/firestore';
import '../styles/FormPages.css';

interface Course {
  id: string;
  courseName: string;
  instructorName: string;
  instructorId: string;
  session: string;
  credits: number;
  creditHours: number;
  department: string;
  startDate: Timestamp | Date;
  endDate: Timestamp | Date;
  registrationDeadline?: Timestamp | Date;
  registrationPeriodDays?: number;
}

interface Instructor {
  id: string;
  name: string;
}

interface Department {
  id: string;
  name: string;
}

export default function ManageCoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [filteredCourses, setFilteredCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('Active');
  const [message, setMessage] = useState({ type: '', text: '' });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editData, setEditData] = useState<Partial<Course>>({});
  const [editRegistrationPeriod, setEditRegistrationPeriod] = useState<number>(3);
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  useEffect(() => {
    loadCourses();
    loadInstructorsAndDepartments();
  }, []);

  useEffect(() => {
    applyFilter();
  }, [courses, filter]);

  const loadCourses = async () => {
    try {
      const coursesSnap = await getDocs(collection(db, 'instructor_courses'));
      const coursesData = coursesSnap.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
        } as Course;
      });
      setCourses(coursesData);
      setLoading(false);
    } catch (error) {
      console.error('Error loading courses:', error);
      setMessage({ type: 'error', text: 'Failed to load courses' });
      setLoading(false);
    }
  };

  const loadInstructorsAndDepartments = async () => {
    try {
      const instructorsSnap = await getDocs(collection(db, 'instructors'));
      const instructorsList = instructorsSnap.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name || 'Unnamed Instructor',
      }));
      setInstructors(instructorsList);

      const departmentsSnap = await getDocs(collection(db, 'departments'));
      const departmentsList = departmentsSnap.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name || 'Unnamed Department',
      }));
      setDepartments(departmentsList);
    } catch (error) {
      console.error('Error loading instructors/departments:', error);
    }
  };

  const applyFilter = () => {
    const now = new Date();
    let filtered = courses;

    if (filter === 'Active') {
      filtered = courses.filter(course => {
        const endDate = course.endDate instanceof Timestamp
          ? course.endDate.toDate()
          : new Date(course.endDate);
        return endDate > now;
      });
    } else if (filter === 'Ended') {
      filtered = courses.filter(course => {
        const endDate = course.endDate instanceof Timestamp
          ? course.endDate.toDate()
          : new Date(course.endDate);
        return endDate <= now;
      });
    }

    setFilteredCourses(filtered);
  };

  const handleEdit = (course: Course) => {
    setEditingId(course.id);
    setEditData(course);
    setEditRegistrationPeriod(course.registrationPeriodDays || 3);
  };

  const handleSaveEdit = async () => {
    if (!editingId) return;

    // Validation
    if (!editData.courseName?.trim()) {
      setMessage({ type: 'error', text: 'Please enter a course name' });
      return;
    }
    if (!editData.instructorId) {
      setMessage({ type: 'error', text: 'Please select an instructor' });
      return;
    }
    if (!editData.startDate || !editData.endDate) {
      setMessage({ type: 'error', text: 'Please select start and end dates' });
      return;
    }
    if (!editData.department) {
      setMessage({ type: 'error', text: 'Please select a department' });
      return;
    }

    try {
      // Calculate registration deadline based on new period
      const now = new Date();
      const registrationDeadline = new Date(now.getTime() + (editRegistrationPeriod * 24 * 60 * 60 * 1000));

      // Find instructor name
      const instructor = instructors.find(i => i.id === editData.instructorId);
      const instructorName = instructor?.name || 'Unknown';

      await updateDoc(doc(db, 'instructor_courses', editingId), {
        courseName: editData.courseName.trim(),
        session: editData.session,
        credits: editData.credits,
        creditHours: editData.credits,
        department: editData.department,
        startDate: convertToDate(editData.startDate),
        endDate: convertToDate(editData.endDate),
        instructorId: editData.instructorId,
        instructorName: instructorName,
        registrationDeadline: registrationDeadline,
        registrationPeriodDays: editRegistrationPeriod,
      });

      setMessage({ type: 'success', text: 'Course updated successfully' });
      setEditingId(null);
      loadCourses();

      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error updating course:', error);
      setMessage({ type: 'error', text: 'Failed to update course' });
    }
  };

  const handleDelete = async (courseId: string, courseName: string) => {
    if (!window.confirm(`Are you sure you want to delete "${courseName}"?`)) return;

    try {
      await deleteDoc(doc(db, 'instructor_courses', courseId));
      setMessage({ type: 'success', text: 'Course deleted successfully' });
      loadCourses();

      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error deleting course:', error);
      setMessage({ type: 'error', text: 'Failed to delete course' });
    }
  };

  const formatDateForInput = (date: any): string => {
    if (!date) return '';
    let dateObj: Date;
    
    if (date instanceof Date) {
      dateObj = date;
    } else if (date instanceof Timestamp) {
      dateObj = date.toDate();
    } else if (typeof date === 'string') {
      dateObj = new Date(date);
    } else {
      return '';
    }
    
    return dateObj.toISOString().split('T')[0];
  };

  const convertToDate = (date: any): Date => {
    if (!date) return new Date();
    
    if (date instanceof Date) {
      return date;
    } else if (date instanceof Timestamp) {
      return date.toDate();
    } else if (typeof date === 'string') {
      return new Date(date);
    }
    return new Date();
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
          <h1>📚 Manage Courses</h1>
          <p>View, edit, or delete existing courses</p>
        </div>

        {message.text && (
          <div className={`message message-${message.type}`}>
            {message.type === 'success' ? '✅' : '❌'} {message.text}
          </div>
        )}

        {/* Filter */}
        <div className="filter-group">
          <button
            className={`filter-btn ${filter === 'Active' ? 'active' : ''}`}
            onClick={() => setFilter('Active')}
          >
            Active Courses ({courses.filter(c => {
              const endDate = c.endDate instanceof Timestamp
                ? c.endDate.toDate()
                : new Date(c.endDate);
              return endDate > new Date();
            }).length})
          </button>
          <button
            className={`filter-btn ${filter === 'Ended' ? 'active' : ''}`}
            onClick={() => setFilter('Ended')}
          >
            Ended Courses ({courses.filter(c => {
              const endDate = c.endDate instanceof Timestamp
                ? c.endDate.toDate()
                : new Date(c.endDate);
              return endDate <= new Date();
            }).length})
          </button>
        </div>

        {filteredCourses.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: '#6b7280' }}>
            <p style={{ fontSize: '16px' }}>No courses found in {filter.toLowerCase()} status</p>
          </div>
        ) : (
          <div className="list-container">
            {filteredCourses.map(course => (
              <div key={course.id} className="list-item">
                {editingId === course.id ? (
                  <div style={{ width: '100%', padding: '16px', backgroundColor: '#f9fafb', borderRadius: '8px' }}>
                    <div className="form-row">
                      <div className="form-group" style={{ margin: 0 }}>
                        <label>Course Name *</label>
                        <input
                          type="text"
                          value={editData.courseName || ''}
                          onChange={(e) => setEditData(prev => ({
                            ...prev,
                            courseName: e.target.value,
                          }))}
                          placeholder="Course Name"
                        />
                      </div>
                      <div className="form-group" style={{ margin: 0 }}>
                        <label>Session *</label>
                        <select
                          value={editData.session || 'Day'}
                          onChange={(e) => setEditData(prev => ({
                            ...prev,
                            session: e.target.value,
                          }))}
                        >
                          <option value="Day">Day</option>
                          <option value="Evening">Evening</option>
                          <option value="Weekend">Weekend</option>
                        </select>
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group" style={{ margin: 0 }}>
                        <label>Instructor *</label>
                        <select
                          value={editData.instructorId || ''}
                          onChange={(e) => setEditData(prev => ({
                            ...prev,
                            instructorId: e.target.value,
                          }))}
                        >
                          <option value="">Select Instructor</option>
                          {instructors.map(inst => (
                            <option key={inst.id} value={inst.id}>{inst.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="form-group" style={{ margin: 0 }}>
                        <label>Credits *</label>
                        <select
                          value={editData.credits || 10}
                          onChange={(e) => setEditData(prev => ({
                            ...prev,
                            credits: parseInt(e.target.value),
                          }))}
                        >
                          <option value={10}>10 Credits</option>
                          <option value={15}>15 Credits</option>
                          <option value={20}>20 Credits</option>
                        </select>
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group" style={{ margin: 0 }}>
                        <label>Department *</label>
                        <select
                          value={editData.department || ''}
                          onChange={(e) => setEditData(prev => ({
                            ...prev,
                            department: e.target.value,
                          }))}
                        >
                          <option value="">Select Department</option>
                          <option value="General">🌐 General (Open to All Departments)</option>
                          {departments.map(dept => (
                            <option key={dept.id} value={dept.name}>{dept.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="form-group" style={{ margin: 0 }}>
                        <label>Registration Period (days) *</label>
                        <select
                          value={editRegistrationPeriod}
                          onChange={(e) => setEditRegistrationPeriod(parseInt(e.target.value))}
                        >
                          <option value={3}>3 days</option>
                          <option value={7}>7 days</option>
                          <option value={14}>14 days</option>
                          <option value={21}>21 days</option>
                          <option value={30}>30 days</option>
                        </select>
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group" style={{ margin: 0 }}>
                        <label>Start Date *</label>
                        <input
                          type="date"
                          value={formatDateForInput(editData.startDate)}
                          onChange={(e) => setEditData(prev => ({
                            ...prev,
                            startDate: new Date(e.target.value),
                          }))}
                        />
                      </div>
                      <div className="form-group" style={{ margin: 0 }}>
                        <label>End Date *</label>
                        <input
                          type="date"
                          value={formatDateForInput(editData.endDate)}
                          onChange={(e) => setEditData(prev => ({
                            ...prev,
                            endDate: new Date(e.target.value),
                          }))}
                        />
                      </div>
                    </div>

                    <div style={{ marginTop: '16px', display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                      <button
                        className="btn btn-primary"
                        onClick={handleSaveEdit}
                        style={{ padding: '8px 16px' }}
                      >
                        ✅ Save
                      </button>
                      <button
                        className="btn btn-secondary"
                        onClick={() => setEditingId(null)}
                        style={{ padding: '8px 16px' }}
                      >
                        ❌ Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="list-item-content">
                      <p className="list-item-title">{course.courseName}</p>
                      <p className="list-item-subtitle">
                        {course.instructorName} • {course.session} • {course.credits} Credits • {course.department}
                      </p>
                      <p className="list-item-subtitle" style={{ fontSize: '12px', marginTop: '4px' }}>
                        {course.startDate instanceof Timestamp
                          ? course.startDate.toDate().toLocaleDateString()
                          : new Date(course.startDate).toLocaleDateString()} -{' '}
                        {course.endDate instanceof Timestamp
                          ? course.endDate.toDate().toLocaleDateString()
                          : new Date(course.endDate).toLocaleDateString()}
                      </p>
                      {course.registrationDeadline && (
                        <p className="list-item-subtitle" style={{ fontSize: '12px', marginTop: '4px', color: '#7c3aed', fontWeight: 'bold' }}>
                          📋 Registration Deadline: {
                            course.registrationDeadline instanceof Timestamp
                              ? course.registrationDeadline.toDate().toLocaleDateString()
                              : new Date(course.registrationDeadline).toLocaleDateString()
                          } ({course.registrationPeriodDays} days)
                        </p>
                      )}
                    </div>
                    <div className="list-item-actions">
                      <button
                        className="btn btn-secondary btn-small"
                        onClick={() => handleEdit(course)}
                      >
                        ✏️ Edit
                      </button>
                      <button
                        className="btn btn-danger btn-small"
                        onClick={() => handleDelete(course.id, course.courseName)}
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
