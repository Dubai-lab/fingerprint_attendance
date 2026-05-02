import React, { useState, useEffect } from 'react';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebase';
import { collection, getDocs, query, where, doc, getDoc } from 'firebase/firestore';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import AttendanceSummaryPage from './AttendanceSummaryPage';
import AttendanceViewPage from './AttendanceViewPage';
import InstructorJoinedStudentsPage from './InstructorJoinedStudentsPage';
import InstructorHistoryPage from './InstructorHistoryPage';

type PageView = 'dashboard' | 'attendance-summary' | 'attendance-view' | 'joined-students' | 'history';

export default function InstructorDashboard({ user }: any) {
  const [currentPage, setCurrentPage] = useState<PageView>(() => {
    // Load from localStorage on initial render, default to 'dashboard'
    return (localStorage.getItem('instructorCurrentPage') || 'dashboard') as PageView;
  });
  const [courses, setCourses] = useState<any[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<string>('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [selectedSession, setSelectedSession] = useState<string>('');
  const [courseDetails, setCourseDetails] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [attendanceDates, setAttendanceDates] = useState<string[]>([]);
  const [studentAttendance, setStudentAttendance] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Save current page to localStorage whenever it changes
  useEffect(() => {
    localStorage.setItem('instructorCurrentPage', currentPage);
  }, [currentPage]);

  // Load instructor's courses only
  useEffect(() => {
    const fetchCourses = async () => {
      try {
        const now = new Date();
        const coursesRef = collection(db, 'instructor_courses');
        const q = query(coursesRef, where('instructorId', '==', user.uid));
        const snapshot = await getDocs(q);
        
        // Filter only active courses (endDate > now)
        const coursesData = snapshot.docs
          .map(doc => {
            const data = doc.data();
            return {
              id: doc.id,
              courseName: data.courseName || '',
              courseCode: data.courseCode || '',
              session: data.session || 'Day',
              endDate: data.endDate,
              ...data
            };
          })
          .filter(course => {
            if (!course.endDate) return true; // Show courses without end date
            const endDate = course.endDate.toDate ? course.endDate.toDate() : new Date(course.endDate);
            return endDate > now; // Only show active courses
          });

        setCourses(coursesData);
        if (coursesData.length > 0) {
          setSelectedCourse(coursesData[0].id);
          setSelectedSession(coursesData[0].session || 'Day');
        }
      } catch (error) {
        console.error('Error fetching courses:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchCourses();
  }, [user.uid]);

  // Load course details, students, and attendance sessions with date-wise data
  const fetchCourseData = async (courseId: string) => {
    if (!courseId) return;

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

      console.log('Total sessions found:', sessionsSnapshot.size);

      // Process each attendance session
      for (const sessionDoc of sessionsSnapshot.docs) {
        const sessionData = sessionDoc.data();
        console.log('Session data:', sessionData);
        
        // Get the date from startTime 
        let sessionDate: Date | null = null;
        if (sessionData.startTime?.toDate) {
          sessionDate = sessionData.startTime.toDate();
        } else if (typeof sessionData.startTime === 'string') {
          sessionDate = new Date(sessionData.startTime);
        }
        
        console.log('Session date:', sessionDate);

        if (sessionDate) {
          const dateStr = sessionDate.toLocaleDateString('en-GB');
          dateMap[dateStr] = sessionDate;

          // Get all students in this attendance session
          const sessionStudentsRef = collection(
            db, 
            'instructor_courses', 
            courseId, 
            'attendance_sessions', 
            sessionDoc.id, 
            'students'
          );
          const sessionStudentsSnapshot = await getDocs(sessionStudentsRef);

          console.log('Students in session:', sessionStudentsSnapshot.size);

          // Process each student record in this session
          sessionStudentsSnapshot.docs.forEach(studentDoc => {
            const regNumber = studentDoc.id;
            const data = studentDoc.data();
            
            studentSet.add(regNumber);
            
            // Initialize student record for this date if not exists
            if (!attendanceMap[regNumber]) {
              attendanceMap[regNumber] = {};
            }
            
            // Check if student has checked in or out
            const hasCheckIn = !!data.checkInTime;
            const hasCheckOut = !!data.checkOutTime;
            
            // Get the percentage for this day
            let dayPercentage = 0;
            if (data.totalDayPercentage) {
              // If totalDayPercentage exists, use it
              dayPercentage = data.totalDayPercentage;
            } else if (data.checkInPercentage && data.checkOutPercentage) {
              // If both check-in and check-out percentages exist, add them
              dayPercentage = (data.checkInPercentage || 0) + (data.checkOutPercentage || 0);
            } else if (data.checkInPercentage) {
              // If only check-in percentage exists, use it
              dayPercentage = data.checkInPercentage;
            }
            
            console.log(`Student ${regNumber}: checkIn=${hasCheckIn}, checkOut=${hasCheckOut}, percentage=${dayPercentage}`);

            // If student has checked in or out, store their attendance percentage for this date
            if (hasCheckIn || hasCheckOut) {
              attendanceMap[regNumber][dateStr] = {
                present: true,
                percentage: dayPercentage
              };
            }
          });
        }
      }

      // Build students array from attendance records
      const studentsData = Array.from(studentSet)
        .map(regNumber => ({
          regNumber,
        }))
        .sort((a, b) => (a.regNumber || '').localeCompare(b.regNumber || ''));

      console.log('Final students:', studentsData);
      console.log('Attendance map:', attendanceMap);

      // Sort dates chronologically
      const sortedDates = Object.keys(dateMap).sort((a, b) => {
        const dateA = new Date(a.split('/').reverse().join('-'));
        const dateB = new Date(b.split('/').reverse().join('-'));
        return dateA.getTime() - dateB.getTime();
      });

      console.log('Sorted dates:', sortedDates);
      console.log('IMPORTANT: Attendance map structure:', attendanceMap);
      console.log('IMPORTANT: Sorted dates length:', sortedDates.length);

      setStudents(studentsData);
      setAttendanceDates(sortedDates);
      setStudentAttendance(attendanceMap);
    } catch (error) {
      console.error('Error fetching course data:', error);
    }
  };

  useEffect(() => {
    fetchCourseData(selectedCourse);
  }, [selectedCourse]);

  const handleLogout = async () => {
    await signOut(auth);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchCourseData(selectedCourse);
    setRefreshing(false);
  };

  // Calculate attendance stats
  const calculateStats = (regNumber: string) => {
    const record = studentAttendance[regNumber] || {};
    
    // Calculate total percentage by summing all attended days
    let totalPercentage = 0;
    let attendedDays = 0;
    
    Object.values(record).forEach((day: any) => {
      if (day && typeof day === 'object' && day.present) {
        attendedDays++;
        totalPercentage += day.percentage || 0;
      }
    });
    
    const totalDays = attendanceDates.length;
    // Sum all percentages (don't average)
    const finalPercentage = totalPercentage;
    
    return { attendedDays, totalDays, percentage: finalPercentage };
  };

  const exportToPDF = () => {
    if (!courseDetails || students.length === 0) return;

    const pdfDoc = new jsPDF();
    const pageWidth = pdfDoc.internal.pageSize.getWidth();
    let currentY = 20;

    // Header
    pdfDoc.setFontSize(16);
    pdfDoc.setTextColor(37, 99, 235);
    pdfDoc.text('Attendance Summary Report', pageWidth / 2, currentY, { align: 'center' });
    currentY += 15;

    // Course info
    pdfDoc.setFontSize(11);
    pdfDoc.setTextColor(0, 0, 0);
    pdfDoc.text(`Course: ${courseDetails.courseName}`, 20, currentY);
    currentY += 8;
    pdfDoc.text(`Total Sessions: ${attendanceDates.length}`, 20, currentY);
    currentY += 8;
    pdfDoc.text(`Generated: ${new Date().toLocaleDateString()}`, 20, currentY);
    currentY += 15;

    // Table data
    const tableData = students.map((student) => {
      const stats = calculateStats(student.regNumber);
      const record = studentAttendance[student.regNumber] || {};
      
      const row = [
        student.regNumber,
        ...attendanceDates.map(date => {
          const attendance = record[date];
          return attendance ? `${attendance.percentage.toFixed(1)}%` : '-';
        }),
        `${stats.attendedDays}/${stats.totalDays}`,
        `${stats.percentage}%`
      ];
      return row;
    });

    const headers = [
      'Student No',
      ...attendanceDates,
      'Attended Days/Total',
      'Total %'
    ];

    autoTable(pdfDoc, {
      startY: currentY,
      head: [headers],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold', fontSize: 9 },
      bodyStyles: { fontSize: 8 },
      alternateRowStyles: { fillColor: [245, 245, 245] },
      columnStyles: {
        0: { cellWidth: 18 }
      },
      margin: { top: 10, right: 10, bottom: 10, left: 10 }
    });

    pdfDoc.save(`Attendance_${courseDetails.courseName}.pdf`);
  };

  const exportToExcel = () => {
    if (!courseDetails || students.length === 0) return;

    const tableData = students.map((student) => {
      const stats = calculateStats(student.regNumber);
      const record = studentAttendance[student.regNumber] || {};
      
      const row: any = {
        'Student Number': student.regNumber,
      };

      attendanceDates.forEach(date => {
        const attendance = record[date];
        row[date] = attendance ? `${attendance.percentage.toFixed(1)}%` : '-';
      });

      row['Attended Days'] = `${stats.attendedDays}/${stats.totalDays}`;
      row['Total Percentage (%)'] = stats.percentage;

      return row;
    });

    // Create sheet data as array with header rows
    const sheetData = [
      [`Course: ${courseDetails.courseName}`, `Session: ${courseDetails.session || 'Day'}`],
      [],
      // Column headers
      ['Student Number', ...attendanceDates, 'Attended Days', 'Total Percentage (%)'],
      // Student data
      ...tableData.map(row => [
        row['Student Number'],
        ...attendanceDates.map(date => row[date] || '-'),
        row['Attended Days'],
        row['Total Percentage (%)']
      ])
    ];

    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    ws['!cols'] = [
      { wch: 18 },
      ...attendanceDates.map(() => ({ wch: 12 })),
      { wch: 18 },
      { wch: 18 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Attendance');
    XLSX.writeFile(wb, `Attendance_${courseDetails?.courseName}.xlsx`);
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <p>Loading...</p>
      </div>
    );
  }

  // Page routing - moved before courses check so history is accessible even with no active courses
  return (
    <>
      {currentPage === 'attendance-summary' && (
        <AttendanceSummaryPage user={user} onBack={() => setCurrentPage('dashboard')} />
      )}
      {currentPage === 'attendance-view' && (
        <AttendanceViewPage user={user} onBack={() => setCurrentPage('dashboard')} />
      )}
      {currentPage === 'joined-students' && (
        <InstructorJoinedStudentsPage user={user} onBack={() => setCurrentPage('dashboard')} />
      )}
      {currentPage === 'history' && (
        <InstructorHistoryPage user={user} onBack={() => setCurrentPage('dashboard')} />
      )}
      {currentPage === 'dashboard' && (
        <div style={{ minHeight: '100vh', backgroundColor: '#f5f5f5' }}>
          {/* Header */}
          <div style={{ backgroundColor: 'white', borderBottom: '1px solid #e0e0e0', padding: '20px 0' }}>
            <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '0 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h1 style={{ fontSize: '28px', fontWeight: '600', margin: 0 }}>Dashboard</h1>
              <button onClick={handleLogout} style={{ background: '#dc2626', color: 'white', padding: '10px 20px', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '600' }}>
                Logout
              </button>
            </div>
          </div>

          {/* Handle no active courses state */}
          {courses.length === 0 ? (
            <>
              {/* Navigation available even with no active courses */}
              <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '20px 20px 0 20px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '20px' }}>
                  <button
                    onClick={() => setCurrentPage('history')}
                    style={{
                      background: '#f59e0b',
                      color: 'white',
                      padding: '12px 16px',
                      border: 'none',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      fontWeight: '600',
                      fontSize: '14px',
                      textAlign: 'left'
                    }}
                  >
                    📚 Course History
                  </button>
                </div>
              </div>

              {/* No Courses Message */}
              <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '40px 20px', textAlign: 'center' }}>
                <div style={{ background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: '8px', padding: '24px', display: 'inline-block', maxWidth: '500px' }}>
                  <p style={{ fontSize: '18px', color: '#92400e', margin: '0 0 8px 0', fontWeight: '600' }}>⚠️ No Active Courses</p>
                  <p style={{ fontSize: '14px', color: '#92400e', margin: 0 }}>
                    You don't have any active courses assigned right now. Please contact your administrator to assign courses to your account.
                  </p>
                  <p style={{ fontSize: '13px', color: '#b45309', margin: '12px 0 0 0', fontStyle: 'italic' }}>
                    💡 Tip: Check your Course History above to view previously taught courses and their attendance records.
                  </p>
                  <p style={{ fontSize: '12px', color: '#b45309', margin: '12px 0 0 0' }}>
                    Your instructor ID: {user?.uid}
                  </p>
                </div>
              </div>
            </>
          ) : (
            // Normal dashboard with active courses
            <>
          {/* Quick Navigation Links */}
          <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '20px 20px 0 20px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '20px' }}>
              <button
                onClick={() => setCurrentPage('attendance-summary')}
                style={{
                  background: '#3b82f6',
                  color: 'white',
                  padding: '12px 16px',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: '600',
                  fontSize: '14px',
                  textAlign: 'left'
                }}
              >
                📊 Attendance Summary
              </button>
              <button
                onClick={() => setCurrentPage('attendance-view')}
                style={{
                  background: '#8b5cf6',
                  color: 'white',
                  padding: '12px 16px',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: '600',
                  fontSize: '14px',
                  textAlign: 'left'
                }}
              >
                👁️ Attendance View
              </button>
              <button
                onClick={() => setCurrentPage('joined-students')}
                style={{
                  background: '#10b981',
                  color: 'white',
                  padding: '12px 16px',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: '600',
                  fontSize: '14px',
                  textAlign: 'left'
                }}
              >
                👥 Enrolled Students
              </button>
              <button
                onClick={() => setCurrentPage('history')}
                style={{
                  background: '#f59e0b',
                  color: 'white',
                  padding: '12px 16px',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: '600',
                  fontSize: '14px',
                  textAlign: 'left'
                }}
              >
                📚 Course History
              </button>
            </div>
          </div>

          {/* Main Content */}
          <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '30px 20px' }}>
        {/* Stats Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginBottom: '30px' }}>
          <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px' }}>
            <p style={{ fontSize: '12px', color: '#666', margin: 0, fontWeight: '600', textTransform: 'uppercase' }}>Total Courses</p>
            <p style={{ fontSize: '32px', fontWeight: '700', margin: '12px 0 0 0' }}>{courses.length}</p>
          </div>
          <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px' }}>
            <p style={{ fontSize: '12px', color: '#666', margin: 0, fontWeight: '600', textTransform: 'uppercase' }}>Total Students</p>
            <p style={{ fontSize: '32px', fontWeight: '700', margin: '12px 0 0 0' }}>{students.length}</p>
          </div>
          <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px' }}>
            <p style={{ fontSize: '12px', color: '#666', margin: 0, fontWeight: '600', textTransform: 'uppercase' }}>Sessions</p>
            <p style={{ fontSize: '32px', fontWeight: '700', margin: '12px 0 0 0' }}>{attendanceDates.length}</p>
          </div>
        </div>

        {/* Course Selection and Session Filter */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '20px', marginBottom: '20px', alignItems: 'flex-end' }}>
          <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '12px', textTransform: 'uppercase' }}>
              Select Course
            </label>
            <select
              value={selectedCourse}
              onChange={(e) => {
                setSelectedCourse(e.target.value);
                const course = courses.find(c => c.id === e.target.value);
                setSelectedSession(course?.session || 'Day');
              }}
              style={{ width: '100%', padding: '12px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '14px' }}
            >
              {courses.map(course => (
                <option key={course.id} value={course.id}>
                  {course.courseName} ({course.session || 'N/A'})
                </option>
              ))}
            </select>
          </div>

          <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '12px', textTransform: 'uppercase' }}>
              Session Type
            </label>
            <div style={{ padding: '12px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '14px', backgroundColor: '#f9fafb', color: '#374151', fontWeight: '500' }}>
              {courseDetails?.session || 'N/A'}
            </div>
          </div>

          <button
            onClick={handleRefresh}
            disabled={refreshing}
            style={{
              background: refreshing ? '#d1d5db' : '#3b82f6',
              color: 'white',
              padding: '12px 16px',
              border: 'none',
              borderRadius: '6px',
              cursor: refreshing ? 'not-allowed' : 'pointer',
              fontWeight: '600',
              fontSize: '14px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              whiteSpace: 'nowrap',
              transition: 'all 0.3s ease'
            }}
          >
            {refreshing ? (
              <>
                <span style={{ display: 'inline-block', animation: 'spin 1s linear infinite' }}>⟳</span>
                Refreshing...
              </>
            ) : (
              <>
                🔄 Refresh
              </>
            )}
          </button>
        </div>

        {/* Export Buttons */}
        {selectedCourse && courseDetails && (
          <div style={{
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            color: 'white',
            borderRadius: '8px',
            padding: '20px',
            marginBottom: '20px',
            boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '20px'
          }}>
            <div>
              <p style={{ margin: '8px 0', fontWeight: 'bold', fontSize: '16px' }}>
                📚 {courseDetails.courseName}
              </p>
              <p style={{ margin: '4px 0', fontSize: '14px', opacity: '0.9' }}>
                Session: {courseDetails.session || 'N/A'}
              </p>
            </div>

            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                onClick={exportToPDF}
                disabled={students.length === 0}
                style={{
                  background: students.length > 0 ? 'rgba(255, 255, 255, 0.2)' : 'rgba(255, 255, 255, 0.1)',
                  color: 'white',
                  padding: '10px 16px',
                  border: '2px solid white',
                  borderRadius: '6px',
                  cursor: students.length > 0 ? 'pointer' : 'not-allowed',
                  fontWeight: '600',
                  fontSize: '14px',
                  transition: 'all 0.3s',
                  backdropFilter: 'blur(4px)',
                  opacity: students.length > 0 ? 1 : 0.5,
                }}
                onMouseEnter={(e) => {
                  if (students.length > 0) {
                    e.currentTarget.style.background = 'rgba(255, 255, 255, 0.3)';
                    e.currentTarget.style.transform = 'translateY(-2px)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (students.length > 0) {
                    e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)';
                    e.currentTarget.style.transform = 'translateY(0)';
                  }
                }}
              >
                📄 Export PDF
              </button>
              <button
                onClick={exportToExcel}
                disabled={students.length === 0}
                style={{
                  background: students.length > 0 ? 'rgba(255, 255, 255, 0.2)' : 'rgba(255, 255, 255, 0.1)',
                  color: 'white',
                  padding: '10px 16px',
                  border: '2px solid white',
                  borderRadius: '6px',
                  cursor: students.length > 0 ? 'pointer' : 'not-allowed',
                  fontWeight: '600',
                  fontSize: '14px',
                  transition: 'all 0.3s',
                  backdropFilter: 'blur(4px)',
                  opacity: students.length > 0 ? 1 : 0.5,
                }}
                onMouseEnter={(e) => {
                  if (students.length > 0) {
                    e.currentTarget.style.background = 'rgba(255, 255, 255, 0.3)';
                    e.currentTarget.style.transform = 'translateY(-2px)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (students.length > 0) {
                    e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)';
                    e.currentTarget.style.transform = 'translateY(0)';
                  }
                }}
              >
                📊 Export Excel
              </button>
            </div>
          </div>
        )}

        {/* Course Details */}
        {selectedCourse && courseDetails && (
          <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px', marginBottom: '20px' }}>
            <h2 style={{ margin: '0 0 16px 0', fontSize: '18px', fontWeight: '600' }}>
              {courseDetails.courseName}
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '16px' }}>
              <div>
                <p style={{ fontSize: '12px', color: '#666', margin: '0 0 8px 0', fontWeight: '600', textTransform: 'uppercase' }}>Credit Hours</p>
                <p style={{ fontSize: '14px', margin: 0, fontWeight: '500' }}>{courseDetails.credits || courseDetails.creditHours || 'N/A'}</p>
              </div>
              <div>
                <p style={{ fontSize: '12px', color: '#666', margin: '0 0 8px 0', fontWeight: '600', textTransform: 'uppercase' }}>Session</p>
                <p style={{ fontSize: '14px', margin: 0, fontWeight: '500' }}>{courseDetails.session || 'N/A'}</p>
              </div>
              <div>
                <p style={{ fontSize: '12px', color: '#666', margin: '0 0 8px 0', fontWeight: '600', textTransform: 'uppercase' }}>Department</p>
                <p style={{ fontSize: '14px', margin: 0, fontWeight: '500' }}>{courseDetails.department || 'N/A'}</p>
              </div>
              <div>
                <p style={{ fontSize: '12px', color: '#666', margin: '0 0 8px 0', fontWeight: '600', textTransform: 'uppercase' }}>Total Sessions</p>
                <p style={{ fontSize: '14px', margin: 0, fontWeight: '500' }}>{attendanceDates.length}</p>
              </div>
            </div>
          </div>
        )}

        {/* Attendance Table */}
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', overflow: 'hidden' }}>
          <div style={{ padding: '20px', borderBottom: '1px solid #e5e7eb', backgroundColor: '#f9fafb' }}>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>
              Attendance Summary ({students.length} students)
            </h3>
          </div>

          {students.length > 0 ? (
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
          ) : (
            <div style={{ padding: '40px', textAlign: 'center', color: '#666' }}>
              No attendance data available for this course
            </div>
          )}
        </div>
      </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
