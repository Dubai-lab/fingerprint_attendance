import React, { useState } from 'react';
import { db } from '../firebase';
import {
  collection,
  doc,
  getDocs,
  query,
  where,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import '../styles/FormPages.css';

interface Course {
  id: string;
  courseName: string;
  session: string;
  department: string;
}

interface Student {
  name: string;
  regNumber: string;
  department: string;
  session: string;
}

export default function JoinStudentsPage() {
  const [regNumber, setRegNumber] = useState('');
  const [student, setStudent] = useState<Student | null>(null);
  const [availableCourses, setAvailableCourses] = useState<Course[]>([]);
  const [searching, setSearching] = useState(false);
  const [joining, setJoining] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!regNumber.trim()) {
      setMessage({ type: 'error', text: 'Please enter a registration number' });
      return;
    }

    setSearching(true);
    setMessage({ type: '', text: '' });

    try {
      // Search by partial registration number (e.g., "20410" should match "20410/2022")
      const searchInput = regNumber.trim();
      
      // Get all students and filter by those whose regNumber starts with the input
      const allStudentsSnap = await getDocs(collection(db, 'students'));
      
      let foundStudentData: Student | null = null;

      // Search: exact match first (with or without /year), then partial match
      for (const doc of allStudentsSnap.docs) {
        const data = doc.data();
        const studentReg = data.regNumber || '';
        
        // Exact match (full regNumber like "20410/2022")
        if (studentReg === searchInput) {
          foundStudentData = data as Student;
          break;
        }
        
        // Partial match (first digits like "20410" matching "20410/2022")
        if (studentReg.startsWith(searchInput + '/') || studentReg.startsWith(searchInput)) {
          foundStudentData = data as Student;
          break;
        }
      }

      if (!foundStudentData) {
        setMessage({ type: 'error', text: '❌ Student not found' });
        setStudent(null);
        setAvailableCourses([]);
        setSearching(false);
        return;
      }

      setStudent(foundStudentData);
      await loadAvailableCourses(foundStudentData.department, foundStudentData.session, foundStudentData.regNumber);
      setMessage({ type: 'success', text: `✅ Student found: ${foundStudentData.name}` });
    } catch (error) {
      console.error('Search error:', error);
      setMessage({ type: 'error', text: '❌ Error searching for student' });
      setStudent(null);
      setAvailableCourses([]);
    } finally {
      setSearching(false);
    }
  };

  const loadAvailableCourses = async (dept: string, session: string, studentRegNumber?: string) => {
    try {
      const coursesSnap = await getDocs(collection(db, 'instructor_courses'));
      const now = new Date();

      const available: Course[] = [];

      for (const courseDoc of coursesSnap.docs) {
        const courseData = courseDoc.data();
        const endDate = courseData.endDate?.toDate?.() || new Date(courseData.endDate);
        const registrationDeadline = courseData.registrationDeadline?.toDate?.() || new Date(courseData.registrationDeadline);

        // Check 1: Session must match
        if (courseData.session !== session) {
          continue;
        }

        // Check 2: Department filter
        // If course department is "General", student from ANY department can join
        // If course department is specific, only students from that department can join
        const courseIsGeneral = courseData.department === 'General';
        if (!courseIsGeneral && courseData.department !== dept) {
          continue;
        }

        // Check 3: Course must be active (not ended)
        if (endDate <= now) {
          continue;
        }

        // Check 4: Registration deadline must not have passed
        if (registrationDeadline <= now) {
          continue;
        }

        // Check if student is already enrolled in this course
        if (studentRegNumber) {
          const sanitized = studentRegNumber.replaceAll('/', '_');
          const studentInCourse = await getDocs(
            query(
              collection(db, 'instructor_courses', courseDoc.id, 'students'),
              where('__name__', '==', sanitized)
            )
          );

          // Skip this course if student is already enrolled
          if (studentInCourse.docs.length > 0) {
            continue;
          }
        }

        available.push({
          id: courseDoc.id,
          courseName: courseData.courseName,
          session: courseData.session,
          department: courseData.department,
        });
      }

      setAvailableCourses(available);

      if (available.length === 0) {
        setMessage({
          type: 'info',
          text: `⚠️ No available courses for ${session} session students`,
        });
      }
    } catch (error) {
      console.error('Error loading courses:', error);
      setMessage({ type: 'error', text: 'Failed to load courses' });
    }
  };

  const handleEnrollStudent = async (courseId: string, courseName: string) => {
    if (!student) return;

    setJoining(true);

    try {
      const sanitized = student.regNumber.replaceAll('/', '_');

      await setDoc(
        doc(db, 'instructor_courses', courseId, 'students', sanitized),
        {
          regNumber: student.regNumber,
          name: student.name,
          department: student.department,
          session: student.session,
          joinedAt: serverTimestamp(),
        }
      );

      setMessage({
        type: 'success',
        text: `✅ ${student.name} enrolled in ${courseName}`,
      });

      // Reload courses
      await loadAvailableCourses(student.department, student.session, student.regNumber);

      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Enrollment error:', error);
      setMessage({ type: 'error', text: `Failed to enroll student: ${error}` });
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="form-container">
      <div className="form-card">
        <div className="form-header">
          <h1>👥 Join Students to Courses</h1>
          <p>Search for students and enroll them in available courses</p>
        </div>

        {message.text && (
          <div className={`message message-${message.type}`}>
            {message.text}
          </div>
        )}

        {/* Search Form */}
        <form onSubmit={handleSearch} className="form" style={{ marginBottom: '30px' }}>
          <div className="form-group">
            <label>Student Registration Number</label>
            <div style={{ display: 'flex', gap: '12px' }}>
              <input
                type="text"
                value={regNumber}
                onChange={(e) => setRegNumber(e.target.value)}
                placeholder="e.g., 20136/2022"
                style={{ flex: 1 }}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={searching}
              >
                🔍 {searching ? 'Searching...' : 'Search'}
              </button>
            </div>
          </div>
        </form>

        {/* Student Info */}
        {student && (
          <div style={{
            background: '#dbeafe',
            border: '1px solid #93c5fd',
            borderRadius: '8px',
            padding: '16px',
            marginBottom: '24px',
          }}>
            <p style={{ margin: 0, fontWeight: '600', color: '#0c2340' }}>
              {student.name} ({student.regNumber})
            </p>
            <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#0c2340' }}>
              {student.department} • {student.session} Session
            </p>
          </div>
        )}

        {/* Available Courses */}
        {student && availableCourses.length > 0 && (
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: '600', marginBottom: '16px', color: '#374151' }}>
              Available Courses ({availableCourses.length})
            </h2>
            <div className="list-container">
              {availableCourses.map(course => (
                <div key={course.id} className="list-item">
                  <div className="list-item-content">
                    <p className="list-item-title">{course.courseName}</p>
                    <p className="list-item-subtitle">{course.session} • {course.department}</p>
                  </div>
                  <button
                    className="btn btn-success btn-small"
                    onClick={() => handleEnrollStudent(course.id, course.courseName)}
                    disabled={joining}
                  >
                    {joining ? 'Enrolling...' : '✅ Enroll'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {student && availableCourses.length === 0 && (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: '#6b7280' }}>
            <p>No available courses for this student</p>
          </div>
        )}
      </div>
    </div>
  );
}
