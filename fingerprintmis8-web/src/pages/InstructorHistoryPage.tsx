import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, getDocs, query, where, Timestamp, doc, getDoc } from 'firebase/firestore';

export default function InstructorHistoryPage({ user, onBack }: any) {
  const [endedCourses, setEndedCourses] = useState<any[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<string>('');
  const [courseDetails, setCourseDetails] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [attendanceDates, setAttendanceDates] = useState<string[]>([]);
  const [studentAttendance, setStudentAttendance] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'attendance'>('list');
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadEndedCourses();
  }, [user.uid]);

  const loadEndedCourses = async () => {
    try {
      const now = new Date();
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

      const coursesRef = collection(db, 'instructor_courses');
      const q = query(
        coursesRef,
        where('instructorId', '==', user.uid),
        where('endDate', '<=', endOfToday)
      );

      const snapshot = await getDocs(q);
      const courses = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          courseName: data.courseName || 'Unnamed Course',
          session: data.session || 'N/A',
          department: data.department || 'N/A',
          startDate: data.startDate instanceof Timestamp ? data.startDate.toDate() : new Date(data.startDate),
          endDate: data.endDate instanceof Timestamp ? data.endDate.toDate() : new Date(data.endDate),
          credits: data.credits || 0,
        };
      });

      courses.sort((a, b) => b.endDate.getTime() - a.endDate.getTime());

      setEndedCourses(courses);
      if (courses.length > 0) {
        setSelectedCourse(courses[0].id);
      }
      setLoading(false);
    } catch (error) {
      console.error('Error loading ended courses:', error);
      setMessage('Failed to load course history');
      setLoading(false);
    }
  };

  const loadCourseAttendance = async (courseId: string) => {
    try {
      // Get course details
      const courseDoc = await getDoc(doc(db, 'instructor_courses', courseId));
      if (courseDoc.exists()) {
        setCourseDetails(courseDoc.data());
      }

      // Get all attendance sessions for this course
      const sessionsRef = collection(db, 'instructor_courses', courseId, 'attendance_sessions');
      const sessionsSnapshot = await getDocs(sessionsRef);

      const dateMap: { [key: string]: any } = {};
      const attendanceMap: { [key: string]: any } = {};
      const studentSet = new Set<string>();

      for (const sessionDoc of sessionsSnapshot.docs) {
        const sessionData = sessionDoc.data();
        
        let sessionDate: Date | null = null;
        if (sessionData.startTime?.toDate) {
          sessionDate = sessionData.startTime.toDate();
        } else if (typeof sessionData.startTime === 'string') {
          sessionDate = new Date(sessionData.startTime);
        }
        
        if (sessionDate) {
          const dateStr = sessionDate.toLocaleDateString('en-GB');
          dateMap[dateStr] = sessionDate;

          const sessionStudentsRef = collection(
            db, 
            'instructor_courses', 
            courseId, 
            'attendance_sessions', 
            sessionDoc.id, 
            'students'
          );
          const sessionStudentsSnapshot = await getDocs(sessionStudentsRef);

          sessionStudentsSnapshot.docs.forEach(studentDoc => {
            const regNumber = studentDoc.id;
            const data = studentDoc.data();
            
            studentSet.add(regNumber);
            
            if (!attendanceMap[regNumber]) {
              attendanceMap[regNumber] = {};
            }
            
            const hasCheckIn = !!data.checkInTime;
            const hasCheckOut = !!data.checkOutTime;
            
            let dayPercentage = 0;
            if (data.totalDayPercentage) {
              dayPercentage = data.totalDayPercentage;
            } else if (data.checkInPercentage && data.checkOutPercentage) {
              dayPercentage = (data.checkInPercentage || 0) + (data.checkOutPercentage || 0);
            } else if (data.checkInPercentage) {
              dayPercentage = data.checkInPercentage;
            }
            
            if (hasCheckIn || hasCheckOut) {
              attendanceMap[regNumber][dateStr] = {
                present: true,
                percentage: dayPercentage
              };
            }
          });
        }
      }

      const studentsData = Array.from(studentSet)
        .map(regNumber => ({ regNumber }))
        .sort((a, b) => (a.regNumber || '').localeCompare(b.regNumber || ''));

      const sortedDates = Object.keys(dateMap).sort((a, b) => {
        const dateA = new Date(a.split('/').reverse().join('-'));
        const dateB = new Date(b.split('/').reverse().join('-'));
        return dateA.getTime() - dateB.getTime();
      });

      setStudents(studentsData);
      setAttendanceDates(sortedDates);
      setStudentAttendance(attendanceMap);
    } catch (error) {
      console.error('Error loading course attendance:', error);
      setMessage('Failed to load attendance data');
    }
  };

  const handleCourseSelect = async (courseId: string) => {
    setSelectedCourse(courseId);
    setViewMode('attendance');
    await loadCourseAttendance(courseId);
  };

  const calculateStats = (regNumber: string) => {
    const record = studentAttendance[regNumber] || {};
    
    let totalPercentage = 0;
    let attendedDays = 0;
    
    Object.values(record).forEach((day: any) => {
      if (day && typeof day === 'object' && day.present) {
        attendedDays++;
        totalPercentage += day.percentage || 0;
      }
    });
    
    const totalDays = attendanceDates.length;
    const finalPercentage = totalPercentage;
    
    return { attendedDays, totalDays, percentage: finalPercentage };
  };

  const formatDate = (date: Date): string => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const getDaysSinceEnd = (endDate: Date): string => {
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - endDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Ended today';
    if (diffDays === 1) return 'Ended 1 day ago';
    return `Ended ${diffDays} days ago`;
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f5f5f5' }}>
      {/* Header */}
      <div style={{ backgroundColor: 'white', borderBottom: '1px solid #e0e0e0', padding: '20px 0' }}>
        <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '0 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 style={{ fontSize: '28px', fontWeight: '600', margin: 0 }}>📚 Course History</h1>
          <button
            onClick={onBack}
            style={{
              background: '#3b82f6',
              color: 'white',
              padding: '10px 20px',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '14px'
            }}
          >
            ← Back to Dashboard
          </button>
        </div>
      </div>

      {/* Content */}
      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '40px 20px' }}>
        {message && (
          <div style={{
            background: '#fee2e2',
            border: '1px solid #fca5a5',
            borderRadius: '8px',
            padding: '16px',
            marginBottom: '20px',
            color: '#991b1b'
          }}>
            {message}
          </div>
        )}

        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px' }}>
            <p style={{ fontSize: '18px', color: '#666' }}>Loading course history...</p>
          </div>
        ) : endedCourses.length === 0 ? (
          <div style={{
            background: 'white',
            border: '1px solid #e5e7eb',
            borderRadius: '8px',
            padding: '40px',
            textAlign: 'center'
          }}>
            <p style={{ fontSize: '18px', color: '#666', margin: 0 }}>📭 No ended courses in your history</p>
            <p style={{ fontSize: '14px', color: '#999', margin: '8px 0 0 0' }}>
              Courses will appear here after their end date passes
            </p>
          </div>
        ) : viewMode === 'list' ? (
          // Course List View
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '24px' }}>
            {endedCourses.map(course => (
              <div
                key={course.id}
                onClick={() => handleCourseSelect(course.id)}
                style={{
                  background: 'white',
                  border: '1px solid #e5e7eb',
                  borderRadius: '12px',
                  padding: '20px',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                  transition: 'all 0.3s ease',
                  cursor: 'pointer'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)';
                  e.currentTarget.style.transform = 'translateY(-4px)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.1)';
                  e.currentTarget.style.transform = 'translateY(0)';
                }}
              >
                {/* Course Title */}
                <h3 style={{
                  fontSize: '18px',
                  fontWeight: '700',
                  margin: '0 0 12px 0',
                  color: '#1f2937',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}>
                  {course.courseName}
                </h3>

                {/* Session Badge */}
                <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                  <span style={{
                    display: 'inline-block',
                    background: '#dbeafe',
                    color: '#1e40af',
                    padding: '4px 12px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: '600'
                  }}>
                    {course.session}
                  </span>
                  <span style={{
                    display: 'inline-block',
                    background: '#f0fdf4',
                    color: '#166534',
                    padding: '4px 12px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: '600'
                  }}>
                    {course.credits} Credits
                  </span>
                </div>

                {/* Department */}
                <p style={{
                  fontSize: '13px',
                  color: '#666',
                  margin: '0 0 12px 0',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}>
                  📍 {course.department}
                </p>

                {/* Divider */}
                <div style={{ height: '1px', background: '#e5e7eb', margin: '12px 0' }}></div>

                {/* Dates */}
                <div style={{ fontSize: '13px', color: '#666', lineHeight: '1.6' }}>
                  <p style={{ margin: '4px 0' }}>
                    <strong>Start:</strong> {formatDate(course.startDate)}
                  </p>
                  <p style={{ margin: '4px 0' }}>
                    <strong>End:</strong> {formatDate(course.endDate)}
                  </p>
                </div>

                {/* Days Since End */}
                <div style={{
                  marginTop: '12px',
                  padding: '8px 12px',
                  background: '#f3f4f6',
                  borderRadius: '6px',
                  fontSize: '12px',
                  color: '#666',
                  fontStyle: 'italic',
                  textAlign: 'center'
                }}>
                  {getDaysSinceEnd(course.endDate)}
                </div>

                {/* View Attendance Button */}
                <button
                  style={{
                    width: '100%',
                    marginTop: '12px',
                    padding: '8px 12px',
                    background: '#3b82f6',
                    color: 'white',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontWeight: '600',
                    fontSize: '13px'
                  }}
                >
                  📊 View Attendance
                </button>
              </div>
            ))}
          </div>
        ) : (
          // Attendance View
          <div>
            {/* Back to List Button */}
            <button
              onClick={() => setViewMode('list')}
              style={{
                marginBottom: '20px',
                background: '#6b7280',
                color: 'white',
                padding: '10px 20px',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontWeight: '600',
                fontSize: '14px'
              }}
            >
              ← Back to Course List
            </button>

            {courseDetails && (
              <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px', marginBottom: '20px' }}>
                <h2 style={{ fontSize: '22px', fontWeight: '700', margin: '0 0 12px 0' }}>
                  {courseDetails.courseName}
                </h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
                  <div>
                    <p style={{ fontSize: '12px', color: '#666', margin: 0, fontWeight: '600', textTransform: 'uppercase' }}>Session</p>
                    <p style={{ fontSize: '16px', fontWeight: '700', margin: '8px 0 0 0' }}>{courseDetails.session}</p>
                  </div>
                  <div>
                    <p style={{ fontSize: '12px', color: '#666', margin: 0, fontWeight: '600', textTransform: 'uppercase' }}>Total Sessions</p>
                    <p style={{ fontSize: '16px', fontWeight: '700', margin: '8px 0 0 0' }}>{attendanceDates.length}</p>
                  </div>
                  <div>
                    <p style={{ fontSize: '12px', color: '#666', margin: 0, fontWeight: '600', textTransform: 'uppercase' }}>Enrolled Students</p>
                    <p style={{ fontSize: '16px', fontWeight: '700', margin: '8px 0 0 0' }}>{students.length}</p>
                  </div>
                  <div>
                    <p style={{ fontSize: '12px', color: '#666', margin: 0, fontWeight: '600', textTransform: 'uppercase' }}>Generated</p>
                    <p style={{ fontSize: '16px', fontWeight: '700', margin: '8px 0 0 0' }}>{new Date().toLocaleDateString()}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Attendance Table */}
            {students.length > 0 && attendanceDates.length > 0 ? (
              <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', overflow: 'hidden' }}>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead style={{ background: '#f9fafb', borderBottom: '2px solid #e5e7eb', position: 'sticky', top: 0 }}>
                      <tr>
                        <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: '600', fontSize: '12px', color: '#374151', textTransform: 'uppercase', minWidth: '140px', borderRight: '2px solid #e5e7eb' }}>
                          Student Number
                        </th>
                        {attendanceDates.map(date => (
                          <th key={date} style={{ padding: '12px 8px', textAlign: 'center', fontWeight: '600', fontSize: '11px', color: '#374151', minWidth: '110px' }}>
                            <div style={{ fontWeight: '700', fontSize: '12px' }}>{date}</div>
                            <div style={{ fontWeight: '400', fontSize: '10px', color: '#6b7280', marginTop: '4px' }}>Attendance %</div>
                          </th>
                        ))}
                        <th style={{ padding: '12px 16px', textAlign: 'center', fontWeight: '600', fontSize: '12px', color: '#374151', textTransform: 'uppercase', minWidth: '130px', borderLeft: '2px solid #e5e7eb' }}>
                          Attended Days
                        </th>
                        <th style={{ padding: '12px 16px', textAlign: 'center', fontWeight: '600', fontSize: '12px', color: '#374151', textTransform: 'uppercase', minWidth: '140px' }}>
                          Total Percentage (%)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {students.map((student, index) => {
                        const stats = calculateStats(student.regNumber);
                        const record = studentAttendance[student.regNumber] || {};
                        
                        return (
                          <tr key={student.regNumber} style={{ borderBottom: '1px solid #f3f4f6', backgroundColor: index % 2 === 0 ? '#fff' : '#f9fafb' }}>
                            <td style={{ padding: '12px 16px', color: '#1f2937', fontSize: '14px', fontWeight: '500', borderRight: '2px solid #e5e7eb' }}>
                              {student.regNumber}
                            </td>
                            {attendanceDates.map(date => {
                              const attendance = record[date];
                              const percentage = attendance?.percentage || 0;
                              return (
                                <td key={`${student.regNumber}-${date}`} style={{ padding: '12px 8px', textAlign: 'center', fontSize: '12px', color: '#1f2937' }}>
                                  <span style={{
                                    padding: '6px 10px',
                                    borderRadius: '6px',
                                    backgroundColor: attendance ? '#dcfce7' : '#f3f4f6',
                                    color: attendance ? '#166534' : '#666',
                                    fontWeight: '500',
                                    display: 'inline-block'
                                  }}>
                                    {attendance ? `${percentage.toFixed(1)}%` : '-'}
                                  </span>
                                </td>
                              );
                            })}
                            <td style={{ padding: '12px 16px', color: '#1f2937', fontSize: '14px', fontWeight: '600', textAlign: 'center', borderLeft: '2px solid #e5e7eb' }}>
                              {stats.attendedDays}/{stats.totalDays}
                            </td>
                            <td style={{ padding: '12px 16px', color: '#1f2937', fontSize: '14px', fontWeight: '600', textAlign: 'center' }}>
                              <span style={{
                                padding: '6px 12px',
                                borderRadius: '6px',
                                backgroundColor: stats.percentage >= 75 ? '#dcfce7' : '#fee2e2',
                                color: stats.percentage >= 75 ? '#166534' : '#991b1b',
                                fontWeight: '600',
                                display: 'inline-block'
                              }}>
                                {stats.percentage}%
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div style={{
                background: 'white',
                border: '1px solid #e5e7eb',
                borderRadius: '8px',
                padding: '40px',
                textAlign: 'center'
              }}>
                <p style={{ fontSize: '16px', color: '#666', margin: 0 }}>No attendance data available for this course</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
