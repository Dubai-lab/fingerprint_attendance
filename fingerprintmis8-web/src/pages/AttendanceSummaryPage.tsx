import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, getDocs, query, where, doc, getDoc } from 'firebase/firestore';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import '../styles/FormPages.css';

export default function AttendanceSummaryPage({ user, onBack }: any) {
  const [courses, setCourses] = useState<any[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<string>('');
  const [courseDetails, setCourseDetails] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [attendanceDates, setAttendanceDates] = useState<string[]>([]);
  const [studentAttendance, setStudentAttendance] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Load instructor's courses only
  useEffect(() => {
    const fetchCourses = async () => {
      try {
        const coursesRef = collection(db, 'instructor_courses');
        const q = query(coursesRef, where('instructorId', '==', user.uid));
        const snapshot = await getDocs(q);
        
        const coursesData = snapshot.docs.map(doc => {
          const data = doc.data();
          return {
            id: doc.id,
            courseName: data.courseName || '',
            courseCode: data.courseCode || '',
            session: data.session || 'Day',
            ...data
          };
        });

        setCourses(coursesData);
        if (coursesData.length > 0) {
          setSelectedCourse(coursesData[0].id);
        }
      } catch (error) {
        console.error('Error fetching courses:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchCourses();
  }, [user.uid]);

  // Load course details and attendance sessions
  const fetchCourseData = async (courseId: string) => {
    if (!courseId) return;

    try {
      const courseDoc = await getDoc(doc(db, 'instructor_courses', courseId));
      if (courseDoc.exists()) {
        setCourseDetails(courseDoc.data());
      }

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
            if (data.totalDayPercentage !== undefined && data.totalDayPercentage !== null) {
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
      console.error('Error fetching course data:', error);
    }
  };

  useEffect(() => {
    fetchCourseData(selectedCourse);
  }, [selectedCourse]);

  // Refresh function to manually reload data
  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchCourseData(selectedCourse);
    setRefreshing(false);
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
    
    // Sum all percentages (don't average)
    const finalPercentage = totalPercentage;
    
    return { attendedDays, totalDays, percentage: finalPercentage };
  };

  const exportToPDF = () => {
    if (!courseDetails || students.length === 0) return;

    const pdfDoc = new jsPDF();
    const pageWidth = pdfDoc.internal.pageSize.getWidth();

    pdfDoc.setFontSize(16);
    pdfDoc.setTextColor(37, 99, 235);
    pdfDoc.text('Attendance Summary Report', pageWidth / 2, 20, { align: 'center' });

    pdfDoc.setFontSize(11);
    pdfDoc.setTextColor(0, 0, 0);
    pdfDoc.text(`Course: ${courseDetails.courseName}`, 20, 35);
    pdfDoc.text(`Total Sessions: ${attendanceDates.length}`, 20, 42);
    pdfDoc.text(`Generated: ${new Date().toLocaleDateString()}`, 20, 49);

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
      'Attended/Total',
      'Overall %'
    ];

    autoTable(pdfDoc, {
      startY: 60,
      head: [headers],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold', fontSize: 9 },
      bodyStyles: { fontSize: 8 },
      columnStyles: { 0: { cellWidth: 20 } },
      alternateRowStyles: { fillColor: [245, 245, 245] }
    });

    pdfDoc.save(`Attendance_${courseDetails.courseName}.pdf`);
  };

  const exportToExcel = () => {
    if (!courseDetails || students.length === 0) return;

    const tableData = students.map((student) => {
      const stats = calculateStats(student.regNumber);
      const record = studentAttendance[student.regNumber] || {};
      
      const row: any = {
        'Student No': student.regNumber,
      };

      attendanceDates.forEach(date => {
        const attendance = record[date];
        row[date] = attendance ? `${attendance.percentage.toFixed(1)}%` : '-';
      });

      row['Attended/Total'] = `${stats.attendedDays}/${stats.totalDays}`;
      row['Overall %'] = `${stats.percentage}%`;
      
      return row;
    });

    const ws = XLSX.utils.json_to_sheet(tableData);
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
            <h1 style={{ margin: 0 }}>📊 Attendance Summary</h1>
          </div>
          <p>Detailed daily attendance records for your course students</p>
        </div>

        {/* Course Selection */}
        <div className="form-group" style={{ marginBottom: '24px' }}>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end' }}>
            <div style={{ flex: 1 }}>
              <label>Select Course</label>
              <select
                value={selectedCourse}
                onChange={(e) => setSelectedCourse(e.target.value)}
                style={{ width: '100%', padding: '12px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '14px' }}
              >
                {courses.map(course => (
                  <option key={course.id} value={course.id}>
                    {course.courseName} ({course.session})
                  </option>
                ))}
              </select>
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
        </div>

        {/* Stats */}
        {selectedCourse && courseDetails && (
          <>
            {/* Course Header Card */}
            <div style={{
              background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
              color: 'white',
              borderRadius: '12px',
              padding: '24px',
              marginBottom: '24px',
              boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)'
            }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
                <div>
                  <p style={{ fontSize: '14px', opacity: 0.9, margin: '0 0 8px 0' }}>📚 Course</p>
                  <h2 style={{ fontSize: '24px', fontWeight: '700', margin: 0, marginBottom: '8px' }}>
                    {courseDetails.courseName}
                  </h2>
                  <p style={{ fontSize: '13px', opacity: 0.9, margin: 0 }}>
                    Code: {courseDetails.courseCode || 'N/A'} • Session: {courseDetails.session || 'N/A'}
                  </p>
                </div>
                <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <p style={{ fontSize: '13px', opacity: 0.9, margin: '0 0 8px 0' }}>Course Statistics</p>
                  <div style={{ display: 'flex', gap: '20px', justifyContent: 'flex-end' }}>
                    <div>
                      <p style={{ fontSize: '28px', fontWeight: '700', margin: 0 }}>{students.length}</p>
                      <p style={{ fontSize: '12px', opacity: 0.8, margin: 0 }}>Students</p>
                    </div>
                    <div>
                      <p style={{ fontSize: '28px', fontWeight: '700', margin: 0 }}>{attendanceDates.length}</p>
                      <p style={{ fontSize: '12px', opacity: 0.8, margin: 0 }}>Sessions</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Key Metrics Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginBottom: '24px' }}>
              <div style={{ background: '#dbeafe', border: '1px solid #93c5fd', borderRadius: '8px', padding: '20px' }}>
                <p style={{ fontSize: '12px', color: '#0c2340', margin: '0 0 12px 0', fontWeight: '700', textTransform: 'uppercase' }}>👥 Total Students</p>
                <p style={{ fontSize: '32px', fontWeight: '700', margin: 0, color: '#0c2340' }}>{students.length}</p>
              </div>
              <div style={{ background: '#dcfce7', border: '1px solid #6ee7b7', borderRadius: '8px', padding: '20px' }}>
                <p style={{ fontSize: '12px', color: '#065f46', margin: '0 0 12px 0', fontWeight: '700', textTransform: 'uppercase' }}>📅 Total Sessions</p>
                <p style={{ fontSize: '32px', fontWeight: '700', margin: 0, color: '#065f46' }}>{attendanceDates.length}</p>
              </div>
              <div style={{ background: '#fce7f3', border: '1px solid #fbcfe8', borderRadius: '8px', padding: '20px' }}>
                <p style={{ fontSize: '12px', color: '#831843', margin: '0 0 12px 0', fontWeight: '700', textTransform: 'uppercase' }}>📊 Avg Attendance</p>
                <p style={{ fontSize: '32px', fontWeight: '700', margin: 0, color: '#831843' }}>
                  {students.length > 0 
                    ? ((students.reduce((sum, s) => sum + calculateStats(s.regNumber).attendedDays, 0) / students.length / attendanceDates.length) * 100).toFixed(1)
                    : 0}%
                </p>
              </div>
              <div style={{ background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: '8px', padding: '20px' }}>
                <p style={{ fontSize: '12px', color: '#92400e', margin: '0 0 12px 0', fontWeight: '700', textTransform: 'uppercase' }}>📈 Date Range</p>
                <p style={{ fontSize: '16px', fontWeight: '700', margin: 0, color: '#92400e' }}>
                  {attendanceDates.length > 0 ? `${attendanceDates[0]} to ${attendanceDates[attendanceDates.length - 1]}` : 'N/A'}
                </p>
              </div>
            </div>
          </>
        )}

        {/* Export Buttons */}
        {selectedCourse && courseDetails && (
          <div style={{ display: 'flex', gap: '12px', marginBottom: '24px' }}>
            <button
              onClick={exportToPDF}
              disabled={students.length === 0}
              className="btn btn-success"
              style={{ cursor: students.length > 0 ? 'pointer' : 'not-allowed', opacity: students.length > 0 ? 1 : 0.6 }}
            >
              📄 Export PDF
            </button>
            <button
              onClick={exportToExcel}
              disabled={students.length === 0}
              className="btn btn-success"
              style={{ cursor: students.length > 0 ? 'pointer' : 'not-allowed', opacity: students.length > 0 ? 1 : 0.6 }}
            >
              📊 Export Excel
            </button>
          </div>
        )}

        {/* Attendance Table */}
        {selectedCourse && courseDetails && students.length > 0 ? (
          <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', overflow: 'hidden', marginBottom: '24px' }}>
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
                      </th>
                    ))}
                    <th style={{ padding: '12px 16px', textAlign: 'center', fontWeight: '600', fontSize: '12px', color: '#374151', textTransform: 'uppercase', minWidth: '130px', borderLeft: '2px solid #e5e7eb' }}>
                      Attended/Total
                    </th>
                    <th style={{ padding: '12px 16px', textAlign: 'center', fontWeight: '600', fontSize: '12px', color: '#374151', textTransform: 'uppercase', minWidth: '140px' }}>
                      Overall %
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
          <div style={{ textAlign: 'center', padding: '40px 20px', color: '#6b7280' }}>
            <p>No attendance data available for this course</p>
          </div>
        )}
      </div>
    </div>
  );
}
