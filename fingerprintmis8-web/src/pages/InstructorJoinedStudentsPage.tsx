import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, getDocs, query, where } from 'firebase/firestore';
import '../styles/FormPages.css';

interface EnrolledStudent {
  regNumber: string;
  name: string;
  department: string;
  attendance: number;
  joinedAt?: any;
}

export default function InstructorJoinedStudentsPage({ user, onBack }: any) {
  const [courses, setCourses] = useState<any[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<string>('');
  const [enrolledStudents, setEnrolledStudents] = useState<EnrolledStudent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [message, setMessage] = useState('');

  // Load instructor's courses
  useEffect(() => {
    const loadCourses = async () => {
      try {
        const q = query(collection(db, 'instructor_courses'), where('instructorId', '==', user.uid));
        const snapshot = await getDocs(q);
        
        const coursesData = snapshot.docs.map(doc => {
          const data = doc.data();
          return {
            id: doc.id,
            courseName: data.courseName || 'Unnamed Course',
            credits: data.credits || 0,
            session: data.session || 'Day',
          };
        });

        setCourses(coursesData);
        if (coursesData.length > 0) {
          setSelectedCourse(coursesData[0].id);
          loadEnrolledStudents(coursesData[0].id);
        }
        setLoading(false);
      } catch (error) {
        console.error('Error loading courses:', error);
        setMessage('❌ Failed to load courses');
        setLoading(false);
      }
    };

    loadCourses();
  }, [user.uid]);

  // Load students for selected course
  const loadEnrolledStudents = async (courseId: string) => {
    if (!courseId) return;

    setLoadingStudents(true);
    setMessage('');

    try {
      const studentsRef = collection(db, 'instructor_courses', courseId, 'students');
      const studentsSnapshot = await getDocs(studentsRef);

      const studentsData: EnrolledStudent[] = [];

      for (const doc of studentsSnapshot.docs) {
        const studentData = doc.data();
        const attendance = await calculateStudentAttendancePercentage(courseId, doc.id);

        studentsData.push({
          regNumber: doc.id,
          name: studentData.name || 'Unknown',
          department: studentData.department || 'Unknown',
          attendance: attendance,
          joinedAt: studentData.joinedAt,
        });
      }

      // Sort by name
      studentsData.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

      setEnrolledStudents(studentsData);
      if (studentsData.length === 0) {
        setMessage('⚠️ No students enrolled in this course');
      }
      setLoadingStudents(false);
    } catch (error) {
      console.error('Error loading students:', error);
      setMessage('❌ Failed to load students');
      setLoadingStudents(false);
    }
  };

  // Calculate student's overall attendance percentage
  const calculateStudentAttendancePercentage = async (courseId: string, studentRegNumber: string): Promise<number> => {
    try {
      const sessionsRef = collection(db, 'instructor_courses', courseId, 'attendance_sessions');
      const sessionsSnapshot = await getDocs(sessionsRef);

      let totalPercentage = 0.0;

      for (const session of sessionsSnapshot.docs) {
        const studentDoc = await getDocs(
          query(
            collection(db, 'instructor_courses', courseId, 'attendance_sessions', session.id, 'students'),
            where('__name__', '==', studentRegNumber)
          )
        );

        if (studentDoc.docs.length > 0) {
          const data = studentDoc.docs[0].data();

          if (data.totalDayPercentage !== undefined && data.totalDayPercentage !== null) {
            totalPercentage += data.totalDayPercentage;
          } else if (data.checkInPercentage || data.checkOutPercentage) {
            totalPercentage += (data.checkInPercentage || 0) + (data.checkOutPercentage || 0);
          } else if (data.status === 'ABSENT') {
            totalPercentage -= 10.0;
          }
        }
      }

      return Math.max(0, Math.min(100, totalPercentage));
    } catch (error) {
      console.error('Error calculating attendance:', error);
      return 0.0;
    }
  };

  const getAttendanceColor = (percentage: number) => {
    if (percentage >= 80) return '#10b981';
    if (percentage >= 60) return '#f59e0b';
    return '#ef4444';
  };

  const getAttendanceStatus = (percentage: number) => {
    if (percentage >= 80) return '✅ Excellent';
    if (percentage >= 60) return '⚠️ Acceptable';
    return '❌ Poor';
  };

  if (loading) {
    return (
      <div className="form-container">
        <div className="loading-spinner">Loading...</div>
      </div>
    );
  }

  return (
    <div className="form-container">
      <div className="form-card">
        <div className="form-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '12px' }}>
            <button
              onClick={onBack}
              style={{
                background: '#6b7280',
                color: 'white',
                padding: '8px 16px',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontWeight: '600',
                fontSize: '14px'
              }}
            >
              ← Back
            </button>
            <h1 style={{ margin: 0 }}>👥 Enrolled Students</h1>
          </div>
          <p>View all students enrolled in your courses and their attendance status</p>
        </div>

        {message && (
          <div className={`message message-${message.includes('Failed') ? 'error' : 'info'}`} style={{ marginBottom: '24px' }}>
            {message}
          </div>
        )}

        {/* Course Selection */}
        <div className="form-group" style={{ marginBottom: '24px' }}>
          <label>Select Course</label>
          <select
            value={selectedCourse}
            onChange={(e) => {
              setSelectedCourse(e.target.value);
              loadEnrolledStudents(e.target.value);
            }}
            style={{ width: '100%', padding: '12px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '14px' }}
          >
            {courses.map(course => (
              <option key={course.id} value={course.id}>
                {course.courseName} ({course.session} • {course.credits} Credits)
              </option>
            ))}
          </select>
        </div>

        {/* Stats */}
        {selectedCourse && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '16px', marginBottom: '24px' }}>
            <div style={{ background: '#dbeafe', border: '1px solid #93c5fd', borderRadius: '8px', padding: '16px' }}>
              <p style={{ fontSize: '12px', color: '#0c2340', margin: '0 0 8px 0', fontWeight: '600' }}>Total Enrolled</p>
              <p style={{ fontSize: '24px', fontWeight: '700', margin: 0, color: '#0c2340' }}>{enrolledStudents.length}</p>
            </div>
            <div style={{ background: '#dcfce7', border: '1px solid #6ee7b7', borderRadius: '8px', padding: '16px' }}>
              <p style={{ fontSize: '12px', color: '#065f46', margin: '0 0 8px 0', fontWeight: '600' }}>Excellent (80%+)</p>
              <p style={{ fontSize: '24px', fontWeight: '700', margin: 0, color: '#065f46' }}>
                {enrolledStudents.filter(s => s.attendance >= 80).length}
              </p>
            </div>
            <div style={{ background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: '8px', padding: '16px' }}>
              <p style={{ fontSize: '12px', color: '#92400e', margin: '0 0 8px 0', fontWeight: '600' }}>Acceptable (60-79%)</p>
              <p style={{ fontSize: '24px', fontWeight: '700', margin: 0, color: '#92400e' }}>
                {enrolledStudents.filter(s => s.attendance >= 60 && s.attendance < 80).length}
              </p>
            </div>
            <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: '8px', padding: '16px' }}>
              <p style={{ fontSize: '12px', color: '#991b1b', margin: '0 0 8px 0', fontWeight: '600' }}>Poor (&lt;60%)</p>
              <p style={{ fontSize: '24px', fontWeight: '700', margin: 0, color: '#991b1b' }}>
                {enrolledStudents.filter(s => s.attendance < 60).length}
              </p>
            </div>
          </div>
        )}

        {/* Students List */}
        {loadingStudents ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: '#6b7280' }}>
            <p>Loading students...</p>
          </div>
        ) : enrolledStudents.length > 0 ? (
          <div className="list-container">
            {enrolledStudents.map((student) => {
              const color = getAttendanceColor(student.attendance);
              const status = getAttendanceStatus(student.attendance);

              return (
                <div
                  key={student.regNumber}
                  className="list-item"
                  style={{
                    borderLeft: `4px solid ${color}`,
                    background: color === '#10b981' ? '#ecfdf5' : color === '#f59e0b' ? '#fffbeb' : '#fef2f2'
                  }}
                >
                  <div className="list-item-content">
                    <p className="list-item-title">{student.name}</p>
                    <p className="list-item-subtitle">
                      {student.regNumber} • {student.department}
                    </p>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
                    <div style={{
                      background: color,
                      color: 'white',
                      padding: '8px 16px',
                      borderRadius: '6px',
                      fontWeight: '600',
                      fontSize: '14px',
                      minWidth: '100px',
                      textAlign: 'center'
                    }}>
                      {student.attendance.toFixed(1)}%
                    </div>
                    <p style={{ margin: 0, fontSize: '12px', color: '#666', fontWeight: '500' }}>
                      {status}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: '#6b7280' }}>
            <p>No students enrolled in this course yet</p>
          </div>
        )}
      </div>
    </div>
  );
}
