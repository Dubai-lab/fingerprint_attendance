import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, getDocs, query, where, Timestamp } from 'firebase/firestore';
import '../styles/FormPages.css';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface AttendanceRecord {
  regNumber: string;
  status: string;
  checkInTime?: Timestamp | null;
  checkOutTime?: Timestamp | null;
  checkInPercentage: number;
  checkOutPercentage: number;
  totalDayPercentage: number;
  timestamp?: Timestamp | null;
  matchScore?: number;
  matchQuality?: string;
}

export default function AttendanceViewPage({ user, onBack }: any) {
  const [courses, setCourses] = useState<any[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<string>('');
  const [sessions, setSessions] = useState<string[]>([]);
  const [selectedSession, setSelectedSession] = useState<string>('');
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [status, setStatus] = useState('');

  // Load instructor's courses
  useEffect(() => {
    const loadCourses = async () => {
      try {
        const now = new Date();
        const q = query(collection(db, 'instructor_courses'), where('instructorId', '==', user.uid));
        const snapshot = await getDocs(q);

        const validCourses = snapshot.docs
          .filter((doc) => {
            const data = doc.data();
            const endDate = data.endDate as Timestamp | null;
            // If endDate is null, show the course; otherwise show if endDate is in the future
            return !endDate || endDate.toDate() > now;
          })
          .map((doc) => {
            const data = doc.data();
            return {
              id: doc.id,
              name: data.courseName || 'Unnamed Course',
              session: data.session || 'Day',
            };
          });

        setCourses(validCourses);
        setLoadingCourses(false);
      } catch (error) {
        console.error('Error loading courses:', error);
        setStatus(`Failed to load courses: ${error}`);
        setLoadingCourses(false);
      }
    };

    loadCourses();
  }, [user.uid]);

  // Handle course selection
  const handleCourseSelect = (courseId: string) => {
    setSelectedCourse(courseId);
    setSelectedSession('');
    setAttendanceRecords([]);
    setLoadingSessions(true);
    setStatus('');

    if (courseId) {
      const course = courses.find((c) => c.id === courseId);
      if (course && course.session) {
        setSessions([course.session]);
        setLoadingSessions(false);
      } else {
        setSessions([]);
        setLoadingSessions(false);
      }
    } else {
      setSessions([]);
      setLoadingSessions(false);
    }
  };

  // Handle session selection
  const handleSessionSelect = async (session: string) => {
    setSelectedSession(session);
    setAttendanceRecords([]);
    setLoadingRecords(true);
    setStatus('');

    if (!selectedCourse || !session) {
      setLoadingRecords(false);
      return;
    }

    try {
      // Get ALL attendance sessions for this course
      const sessionsRef = collection(db, 'instructor_courses', selectedCourse, 'attendance_sessions');
      const sessionsSnapshot = await getDocs(sessionsRef);

      const allRecords: AttendanceRecord[] = [];

      // For each attendance session, get all student records
      for (const sessionDoc of sessionsSnapshot.docs) {
        const studentsRef = collection(
          db,
          'instructor_courses',
          selectedCourse,
          'attendance_sessions',
          sessionDoc.id,
          'students'
        );
        const studentsSnapshot = await getDocs(studentsRef);

        for (const studentDoc of studentsSnapshot.docs) {
          const data = studentDoc.data();
          const checkInTime = data.checkInTime as Timestamp | null;
          const checkOutTime = data.checkOutTime as Timestamp | null;
          const timestamp = checkOutTime || checkInTime;

          const checkInPercentage = (data.checkInPercentage as number) ?? 0.0;
          const checkOutPercentage = (data.checkOutPercentage as number) ?? 0.0;
          const totalDayPercentage =
            (data.totalDayPercentage as number) ?? checkInPercentage + checkOutPercentage;

          allRecords.push({
            regNumber: data.regNumber || '',
            status: data.status || 'PRESENT',
            checkInTime,
            checkOutTime,
            checkInPercentage,
            checkOutPercentage,
            totalDayPercentage,
            timestamp,
            matchScore: data.matchScore || 0,
            matchQuality: data.matchQuality || 'UNKNOWN',
          });
        }
      }

      // Sort by timestamp (most recent first)
      allRecords.sort((a, b) => {
        const timestampA = (a.timestamp?.toDate() ?? new Date(1970)).getTime();
        const timestampB = (b.timestamp?.toDate() ?? new Date(1970)).getTime();
        return timestampB - timestampA;
      });

      setAttendanceRecords(allRecords);
      if (allRecords.length === 0) {
        setStatus('No attendance records found for selected course and session.');
      }
      setLoadingRecords(false);
    } catch (error) {
      console.error('Error loading attendance records:', error);
      setStatus(`Failed to load attendance records: ${error}`);
      setLoadingRecords(false);
    }
  };

  const formatTimestamp = (timestamp: Timestamp | null | undefined): string => {
    if (!timestamp) return '';
    try {
      const date = timestamp.toDate();
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');
      return `${year}-${month}-${day} ${hours}:${minutes}`;
    } catch {
      return '';
    }
  };

  const exportToExcel = () => {
    const courseName = courses.find((c) => c.id === selectedCourse)?.name || 'Unknown Course';
    const worksheetData = [
      ['ATTENDANCE REPORT'],
      [`Course: ${courseName}`],
      [`Session: ${selectedSession}`],
      [''],
      ['S/N', 'RegNo.', 'Status', 'Check-In', 'Check-Out', 'Check-In %', 'Check-Out %', 'Day Total %'],
      ...attendanceRecords.map((record, index) => [
        index + 1,
        record.regNumber || '',
        record.status || 'PRESENT',
        formatTimestamp(record.checkInTime),
        formatTimestamp(record.checkOutTime),
        record.checkInPercentage.toFixed(1),
        record.checkOutPercentage.toFixed(1),
        record.totalDayPercentage.toFixed(1),
      ]),
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Attendance');

    // Set column widths
    worksheet['!cols'] = [
      { wch: 5 },
      { wch: 12 },
      { wch: 10 },
      { wch: 16 },
      { wch: 16 },
      { wch: 11 },
      { wch: 12 },
      { wch: 12 },
    ];

    const timestamp = new Date().getTime();
    const fileName = `attendance_${courseName.replace(/\s+/g, '_')}_${selectedSession}_${timestamp}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  };

  const exportToPDF = () => {
    const courseName = courses.find((c) => c.id === selectedCourse)?.name || 'Unknown Course';
    const doc = new jsPDF();

    // Add title
    doc.setFontSize(16);
    doc.text('ATTENDANCE REPORT', 14, 15);

    // Add course and session info
    doc.setFontSize(11);
    doc.text(`Course: ${courseName}`, 14, 25);
    doc.text(`Session: ${selectedSession}`, 14, 32);

    // Add table
    const tableData = attendanceRecords.map((record, index) => [
      index + 1,
      record.regNumber || '',
      record.status || 'PRESENT',
      formatTimestamp(record.checkInTime),
      formatTimestamp(record.checkOutTime),
      record.checkInPercentage.toFixed(1),
      record.checkOutPercentage.toFixed(1),
      record.totalDayPercentage.toFixed(1),
    ]);

    autoTable(doc, {
      head: [['S/N', 'RegNo.', 'Status', 'Check-In', 'Check-Out', 'Check-In %', 'Check-Out %', 'Day Total %']],
      body: tableData,
      startY: 42,
      styles: {
        fontSize: 10,
        cellPadding: 5,
      },
      headStyles: {
        fillColor: [63, 81, 181],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [245, 245, 245],
      },
    });

    const timestamp = new Date().getTime();
    const fileName = `attendance_${courseName.replace(/\s+/g, '_')}_${selectedSession}_${timestamp}.pdf`;
    doc.save(fileName);
  };

  return (
    <div className="form-container">
      <div className="form-card" style={{ maxWidth: '100%', margin: '0', borderRadius: '0' }}>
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
                fontSize: '14px',
              }}
            >
              ← Back
            </button>
            <h1 style={{ margin: 0 }}>👁️ Attendance View</h1>
          </div>
          <p>View detailed attendance records for each student</p>
        </div>

        {status && (
          <div
            className={`message message-${status.includes('Failed') ? 'error' : 'info'}`}
            style={{ marginBottom: '24px', marginLeft: '20px', marginRight: '20px' }}
          >
            {status}
          </div>
        )}

        {/* Filters Section */}
        <div style={{ padding: '0 20px 24px 20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '24px' }}>
            {/* Course Selection */}
            <div className="form-group">
              <label>Select Course</label>
              {loadingCourses ? (
                <div style={{ color: '#6b7280' }}>Loading courses...</div>
              ) : (
                <select
                  value={selectedCourse}
                  onChange={(e) => handleCourseSelect(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '12px',
                    border: '1px solid #ddd',
                    borderRadius: '6px',
                    fontSize: '14px',
                  }}
                >
                  <option value="">Select Course</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Session Selection */}
            <div className="form-group">
              <label>Select Session</label>
              {loadingSessions ? (
                <div style={{ color: '#6b7280' }}>Loading sessions...</div>
              ) : (
                <select
                  value={selectedSession}
                  onChange={(e) => handleSessionSelect(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '12px',
                    border: '1px solid #ddd',
                    borderRadius: '6px',
                    fontSize: '14px',
                  }}
                >
                  <option value="">Select Session</option>
                  {sessions.map((session) => (
                    <option key={session} value={session}>
                      {session}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Display selected course and session */}
          {selectedCourse && (
            <div style={{
              background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
              color: 'white',
              borderRadius: '8px',
              padding: '20px',
              marginBottom: '24px',
              boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)'
            }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', alignItems: 'center', gap: '20px' }}>
                <div>
                  <p style={{ margin: '8px 0', fontWeight: 'bold', fontSize: '18px' }}>
                    📚 Course:{' '}
                    {courses.find((c) => c.id === selectedCourse)?.name || selectedCourse}
                  </p>
                  {selectedSession && (
                    <p style={{ margin: '8px 0', fontWeight: 'bold', fontSize: '18px' }}>
                      🕐 Session: {selectedSession}
                    </p>
                  )}
                </div>
                
                {/* Export Buttons */}
                {attendanceRecords.length > 0 && (
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <button
                      onClick={exportToPDF}
                      style={{
                        background: 'rgba(255, 255, 255, 0.2)',
                        color: 'white',
                        padding: '10px 16px',
                        border: '2px solid white',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontWeight: '600',
                        fontSize: '14px',
                        transition: 'all 0.3s',
                        backdropFilter: 'blur(4px)',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = 'rgba(255, 255, 255, 0.3)';
                        e.currentTarget.style.transform = 'translateY(-2px)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)';
                        e.currentTarget.style.transform = 'translateY(0)';
                      }}
                    >
                      📄 Export PDF
                    </button>
                    <button
                      onClick={exportToExcel}
                      style={{
                        background: 'rgba(255, 255, 255, 0.2)',
                        color: 'white',
                        padding: '10px 16px',
                        border: '2px solid white',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontWeight: '600',
                        fontSize: '14px',
                        transition: 'all 0.3s',
                        backdropFilter: 'blur(4px)',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = 'rgba(255, 255, 255, 0.3)';
                        e.currentTarget.style.transform = 'translateY(-2px)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)';
                        e.currentTarget.style.transform = 'translateY(0)';
                      }}
                    >
                      📊 Export Excel
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Attendance Records Table */}
        {loadingRecords ? (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: '#6b7280' }}>
            <p>Loading attendance records...</p>
          </div>
        ) : attendanceRecords.length > 0 ? (
          <div style={{ 
            overflowX: 'auto',
            maxHeight: 'calc(100vh - 450px)',
            marginTop: '24px',
            borderTop: '2px solid #e5e7eb'
          }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '14px',
                minWidth: '900px'
              }}
            >
              <thead style={{ position: 'sticky', top: 0, backgroundColor: '#f9fafb', zIndex: 10 }}>
                <tr style={{ backgroundColor: '#f3f4f6', borderBottom: '2px solid #d1d5db' }}>
                  <th style={{ padding: '14px', textAlign: 'left', fontWeight: '600', color: '#374151' }}>S/N</th>
                  <th style={{ padding: '14px', textAlign: 'left', fontWeight: '600', color: '#374151' }}>RegNo.</th>
                  <th style={{ padding: '14px', textAlign: 'left', fontWeight: '600', color: '#374151' }}>Status</th>
                  <th style={{ padding: '14px', textAlign: 'left', fontWeight: '600', color: '#374151' }}>Check-In</th>
                  <th style={{ padding: '14px', textAlign: 'left', fontWeight: '600', color: '#374151' }}>Check-Out</th>
                  <th style={{ padding: '14px', textAlign: 'right', fontWeight: '600', color: '#374151' }}>Check-In %</th>
                  <th style={{ padding: '14px', textAlign: 'right', fontWeight: '600', color: '#374151' }}>Check-Out %</th>
                  <th style={{ padding: '14px', textAlign: 'right', fontWeight: '600', color: '#374151' }}>Day Total %</th>
                </tr>
              </thead>
              <tbody>
                {attendanceRecords.map((record, index) => (
                  <tr 
                    key={index} 
                    style={{ 
                      borderBottom: '1px solid #e5e7eb',
                      backgroundColor: index % 2 === 0 ? '#ffffff' : '#f9fafb',
                      transition: 'background-color 0.2s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f3f4f6'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = index % 2 === 0 ? '#ffffff' : '#f9fafb'}
                  >
                    <td style={{ padding: '14px', fontWeight: '500' }}>{index + 1}</td>
                    <td style={{ padding: '14px', fontWeight: '500', color: '#1f2937' }}>{record.regNumber || ''}</td>
                    <td style={{ padding: '14px', fontWeight: '500' }}>
                      <span style={{
                        display: 'inline-block',
                        padding: '4px 8px',
                        borderRadius: '4px',
                        backgroundColor: record.status === 'PRESENT' ? '#d1fae5' : '#fee2e2',
                        color: record.status === 'PRESENT' ? '#065f46' : '#991b1b',
                        fontSize: '12px',
                        fontWeight: '600'
                      }}>
                        {record.status || 'PRESENT'}
                      </span>
                    </td>
                    <td style={{ padding: '14px', color: '#4b5563' }}>{formatTimestamp(record.checkInTime)}</td>
                    <td style={{ padding: '14px', color: '#4b5563' }}>{formatTimestamp(record.checkOutTime)}</td>
                    <td style={{ padding: '14px', textAlign: 'right', fontWeight: '500' }}>
                      {record.checkInPercentage.toFixed(1)}%
                    </td>
                    <td style={{ padding: '14px', textAlign: 'right', fontWeight: '500' }}>
                      {record.checkOutPercentage.toFixed(1)}%
                    </td>
                    <td style={{ padding: '14px', textAlign: 'right', fontWeight: '600' }}>
                      <span style={{
                        color: record.totalDayPercentage >= 80 ? '#10b981' : 
                               record.totalDayPercentage >= 60 ? '#f59e0b' : '#ef4444'
                      }}>
                        {record.totalDayPercentage.toFixed(1)}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '80px 20px', color: '#6b7280' }}>
            <p style={{ fontSize: '16px' }}>
              {status === ''
                ? 'No attendance records'
                : status}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
