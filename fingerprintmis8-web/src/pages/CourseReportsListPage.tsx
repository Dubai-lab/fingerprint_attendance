import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, getDocs } from 'firebase/firestore';
import '../styles/FormPages.css';

interface Course {
  id: string;
  courseName: string;
  instructorName: string;
  credits: number;
  session: string;
  department: string;
}

export default function CourseReportsListPage({ onSelectCourse }: { onSelectCourse: (courseId: string) => void }) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [filteredCourses, setFilteredCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSession, setFilterSession] = useState('All');

  useEffect(() => {
    const loadCourses = async () => {
      try {
        const coursesSnap = await getDocs(collection(db, 'instructor_courses'));
        const coursesList: Course[] = coursesSnap.docs.map(doc => ({
          id: doc.id,
          courseName: doc.data().courseName || 'Unknown',
          instructorName: doc.data().instructorName || 'N/A',
          credits: doc.data().credits || 0,
          session: doc.data().session || 'Day',
          department: doc.data().department || 'N/A',
        }));
        setCourses(coursesList);
        setFilteredCourses(coursesList);
      } catch (error) {
        console.error('Error loading courses:', error);
      } finally {
        setLoading(false);
      }
    };

    loadCourses();
  }, []);

  useEffect(() => {
    let filtered = courses;

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(course =>
        course.courseName.toLowerCase().includes(query) ||
        course.instructorName.toLowerCase().includes(query) ||
        course.department.toLowerCase().includes(query)
      );
    }

    // Filter by session
    if (filterSession !== 'All') {
      filtered = filtered.filter(course => course.session === filterSession);
    }

    setFilteredCourses(filtered);
  }, [searchQuery, filterSession, courses]);

  if (loading) {
    return (
      <div className="form-container">
        <div className="loading-spinner">Loading courses...</div>
      </div>
    );
  }

  return (
    <div className="form-container">
      <div className="form-card">
        <div className="form-header">
          <h1>📊 Course Reports</h1>
          <p>View instructor course attendance and invigilator activity records</p>
        </div>

        {/* Search and Filter */}
        <div style={{ marginBottom: '24px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
            <div className="form-group">
              <label>Search Course</label>
              <input
                type="text"
                placeholder="Search by course name, instructor, or department"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Filter by Session</label>
              <select
                value={filterSession}
                onChange={(e) => setFilterSession(e.target.value)}
              >
                <option value="All">All Sessions</option>
                <option value="Day">Day</option>
                <option value="Evening">Evening</option>
                <option value="Weekend">Weekend</option>
              </select>
            </div>
          </div>
        </div>

        {/* Courses List */}
        {filteredCourses.length > 0 ? (
          <div className="list-container">
            {filteredCourses.map(course => (
              <div key={course.id} className="list-item">
                <div className="list-item-content">
                  <p className="list-item-title">{course.courseName}</p>
                  <p className="list-item-subtitle">
                    {course.instructorName} • {course.session} • {course.department} • {course.credits} Credits
                  </p>
                </div>
                <button
                  className="btn btn-primary btn-small"
                  onClick={() => onSelectCourse(course.id)}
                >
                  📈 View Report
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: '#6b7280' }}>
            <p>No courses found matching your search criteria</p>
          </div>
        )}

        {/* Info Box */}
        <div style={{
          background: '#dbeafe',
          border: '1px solid #93c5fd',
          borderRadius: '8px',
          padding: '16px',
          marginTop: '24px',
          fontSize: '13px',
          color: '#0c2340',
        }}>
          <p style={{ margin: '0 0 8px 0', fontWeight: '600' }}>ℹ️ About Course Reports</p>
          <ul style={{ margin: 0, paddingLeft: '20px' }}>
            <li>View detailed attendance records for instructor courses</li>
            <li>Track invigilator activity attendance (CAT/EXAM)</li>
            <li>Export attendance data as PDF or Excel</li>
            <li>Monitor student attendance percentages and patterns</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
