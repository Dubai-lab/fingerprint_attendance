import React, { useState, useEffect } from 'react';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebase';
import { collection, getDocs, doc, getDoc, query, where } from 'firebase/firestore';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export default function CourseDetailsPage({ user, courseId, onBack }: any) {
  const [courseDetails, setCourseDetails] = useState<any>(null);
  const [courseStudents, setCourseStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [attendanceDates, setAttendanceDates] = useState<string[]>([]);
  const [studentAttendance, setStudentAttendance] = useState<any>({});
  const [currentView, setCurrentView] = useState<'course' | 'invigilator'>('course');
  const [activities, setActivities] = useState<any[]>([]);
  const [selectedActivity, setSelectedActivity] = useState<string>('');
  const [activityStudents, setActivityStudents] = useState<any[]>([]);

  // Load course details
  useEffect(() => {
    const fetchCourseData = async () => {
      try {
        const courseDoc = await getDoc(doc(db, 'instructor_courses', courseId));
        if (courseDoc.exists()) {
          setCourseDetails(courseDoc.data());
        }

        // Fetch attendance sessions for daily breakdown
        const sessionsRef = collection(db, 'instructor_courses', courseId, 'attendance_sessions');
        const sessionsSnapshot = await getDocs(sessionsRef);

        console.log('Attendance sessions found:', sessionsSnapshot.size);

        const dateMap: { [key: string]: any } = {};
        const attendanceMap: { [key: string]: any } = {};
        const studentSet = new Set<string>();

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
              
              console.log(`Student ${regNumber} data:`, data);
              
              // Initialize student record for this date if not exists
              if (!attendanceMap[regNumber]) {
                attendanceMap[regNumber] = {};
              }
              
              // Check if student has check-in or check-out
              const hasCheckIn = !!data.checkInTime;
              const hasCheckOut = !!data.checkOutTime;
              
              // Get the percentage for this day
              let dayPercentage = 0;
              if (data.totalDayPercentage !== undefined && data.totalDayPercentage !== null) {
                // If totalDayPercentage exists, use it
                dayPercentage = data.totalDayPercentage;
              } else if (data.checkInPercentage && data.checkOutPercentage) {
                // If both check-in and check-out percentages exist, add them
                dayPercentage = (data.checkInPercentage || 0) + (data.checkOutPercentage || 0);
              } else if (data.checkInPercentage) {
                // If only check-in percentage exists, use it
                dayPercentage = data.checkInPercentage;
              }
              
              console.log(`Student ${regNumber}: dayPercentage=${dayPercentage}, hasCheckIn=${hasCheckIn}, hasCheckOut=${hasCheckOut}`);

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

        console.log('Final attendanceMap:', attendanceMap);
        console.log('Final dateMap:', dateMap);

        // Build students array from attendance records (sorted)
        const studentsData = Array.from(studentSet)
          .map(regNumber => ({
            regNumber,
          }))
          .sort((a, b) => (a.regNumber || '').localeCompare(b.regNumber || ''));

        // Sort dates chronologically
        const sortedDates = Object.keys(dateMap).sort((a, b) => {
          const dateA = new Date(a.split('/').reverse().join('-'));
          const dateB = new Date(b.split('/').reverse().join('-'));
          return dateA.getTime() - dateB.getTime();
        });

        console.log('Final students:', studentsData);
        console.log('Sorted dates:', sortedDates);
        console.log('All attendance data:', attendanceMap);

        setCourseStudents(studentsData);
        setAttendanceDates(sortedDates);
        setStudentAttendance(attendanceMap);
      } catch (error) {
        console.error('Error fetching course data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchCourseData();
  }, [courseId]);

  // Load invigilator activities for this course
  useEffect(() => {
    const fetchInvigilatorData = async () => {
      if (currentView !== 'invigilator' || !courseDetails) return;

      try {
        // Fetch all scheduled activities and filter by course
        const activitiesRef = collection(db, 'scheduled_activities');
        const activitiesSnapshot = await getDocs(activitiesRef);

        const activitiesData = activitiesSnapshot.docs.map(doc => {
          const data = doc.data();
          const formatDate = (timestamp: any) => {
            if (!timestamp) return new Date().toISOString();
            if (timestamp.toDate) return timestamp.toDate().toISOString();
            if (typeof timestamp === 'string') return timestamp;
            return new Date().toISOString();
          };

          return {
            id: doc.id,
            courseName: data.courseName || 'Unknown Course',
            courseCode: data.courseCode || data.courseName?.slice(0, 3).toUpperCase() || 'N/A',
            activityType: data.activityType || 'ASSESSMENT',
            date: formatDate(data.scheduledDate),
            status: data.status || 'scheduled'
          };
        }).filter(activity =>
          activity.courseCode === courseDetails.courseCode ||
          activity.courseName === courseDetails.courseName
        ).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

        console.log('Filtered activities for course:', courseDetails.courseCode, activitiesData);

        setActivities(activitiesData);

        if (activitiesData.length > 0) {
          setSelectedActivity(activitiesData[0].id);
        } else {
          setSelectedActivity('');
          setActivityStudents([]);
        }
      } catch (error) {
        console.error('Error fetching invigilator activities:', error);
      }
    };

    fetchInvigilatorData();
  }, [currentView, courseDetails]);

  // Load students for selected activity
  useEffect(() => {
    const fetchActivityStudents = async () => {
      if (!selectedActivity) return;

      try {
        const attendanceRef = collection(db, 'scheduled_activities', selectedActivity, 'attendance');
        const attendanceSnapshot = await getDocs(attendanceRef);

        const studentsData = attendanceSnapshot.docs.map(doc => {
          const data = doc.data();
          return {
            regNumber: data?.regNumber || doc.id,
            name: data?.name || 'N/A',
            timestamp: data?.timestamp?.toDate?.() || new Date(),
            status: data?.status || 'PRESENT',
            matchScore: data?.matchScore || 0
          };
        }).sort((a, b) => (a.name || '').localeCompare(b.name || ''));

        setActivityStudents(studentsData);
      } catch (error) {
        console.error('Error fetching activity students:', error);
      }
    };

    fetchActivityStudents();
  }, [selectedActivity]);

  const handleLogout = async () => {
    await signOut(auth);
  };

  const calculateStats = (regNumber: string) => {
    const record = studentAttendance[regNumber] || {};
    
    // Calculate total percentage by summing all day percentages
    let totalPercentage = 0;
    let attendedDays = 0;
    
    Object.values(record).forEach((day: any) => {
      if (day && typeof day === 'object' && day.present) {
        attendedDays++;
        totalPercentage += day.percentage || 0;
      }
    });
    
    const totalDays = attendanceDates.length;
    // Sum all percentages (don't divide)
    const finalPercentage = totalPercentage;
    
    return { attendedDays, totalDays, percentage: finalPercentage };
  };

  const exportCoursePDF = () => {
    if (!courseDetails || courseStudents.length === 0) return;

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFontSize(16);
    doc.setTextColor(37, 99, 235);
    doc.text('Course Attendance Report', pageWidth / 2, 20, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.text(`Course: ${courseDetails.courseName} (${courseDetails.credits} Credits)`, 20, 35);
    doc.text(`Instructor: ${courseDetails.instructorName || 'N/A'}`, 20, 42);
    doc.text(`Total Students: ${courseStudents.length}`, 20, 49);
    doc.text(`Total Sessions: ${attendanceDates.length}`, 20, 56);
    doc.text(`Generated: ${new Date().toLocaleDateString()}`, 20, 63);

    // Build daily attendance table data
    const tableData = courseStudents.map((student) => {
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

    autoTable(doc, {
      startY: 72,
      head: [headers],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold', fontSize: 9 },
      bodyStyles: { fontSize: 8 },
      columnStyles: { 0: { cellWidth: 20 } },
      alternateRowStyles: { fillColor: [245, 245, 245] }
    });

    doc.save(`Course_${courseDetails.credits}_Credits_Attendance.pdf`);
  };

  const exportCourseExcel = () => {
    if (!courseDetails || courseStudents.length === 0) return;

    const tableData = courseStudents.map((student) => {
      const stats = calculateStats(student.regNumber);
      const record = studentAttendance[student.regNumber] || {};
      
      const row: any = {
        'Student No': student.regNumber,
      };

      // Add daily attendance columns
      attendanceDates.forEach(date => {
        const attendance = record[date];
        row[date] = attendance ? `${attendance.percentage.toFixed(1)}%` : '-';
      });

      row['Attended/Total'] = `${stats.attendedDays}/${stats.totalDays}`;
      row['Overall %'] = `${stats.percentage}%`;
      
      return row;
    });

    // Create sheet data as array with header rows
    const sheetData = [
      [`Course: ${courseDetails.courseName}`, `Credits: ${courseDetails.credits}`],
      [],
      // Column headers
      ['Student No', ...attendanceDates, 'Attended/Total', 'Overall %'],
      // Student data
      ...tableData.map(row => [
        row['Student No'],
        ...attendanceDates.map(date => row[date] || '-'),
        row['Attended/Total'],
        row['Overall %']
      ])
    ];

    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const colWidths = [{ wch: 20 }, ...attendanceDates.map(() => ({ wch: 12 })), { wch: 15 }, { wch: 12 }];
    ws['!cols'] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Attendance');
    XLSX.writeFile(wb, `Course_${courseDetails?.credits}_Credits_Attendance.xlsx`);
  };

  const exportInvigilatorPDF = () => {
    if (!courseDetails || !selectedActivity || activityStudents.length === 0) return;

    const activity = activities.find(a => a.id === selectedActivity);
    if (!activity) return;

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFontSize(16);
    doc.setTextColor(37, 99, 235);
    doc.text('Invigilator Activity Attendance Report', pageWidth / 2, 20, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.text(`Course: ${courseDetails.courseName} (${courseDetails.credits} Credits)`, 20, 35);
    doc.text(`Activity: ${activity.activityType} - ${activity.courseName}`, 20, 42);
    doc.text(`Date: ${new Date(activity.date).toLocaleDateString()}`, 20, 49);
    doc.text(`Total Students Present: ${activityStudents.length}`, 20, 56);
    doc.text(`Generated: ${new Date().toLocaleDateString()}`, 20, 63);

    const tableData = activityStudents.map((student, index) => [
      (index + 1).toString(),
      student.regNumber,
      student.status || 'PRESENT',
      new Date(student.timestamp).toLocaleTimeString()
    ]);

    autoTable(doc, {
      startY: 72,
      head: [['#', 'Registration Number', 'Status', 'Check-In Time']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [245, 245, 245] }
    });

    doc.save(`Invigilator_${activity.activityType}_${courseDetails.credits}_Credits_${new Date(activity.date).toLocaleDateString().replace(/\//g, '-')}.pdf`);
  };

  const exportInvigilatorExcel = () => {
    if (!courseDetails || !selectedActivity || activityStudents.length === 0) return;

    const activity = activities.find(a => a.id === selectedActivity);
    if (!activity) return;

    const sheetData: any[] = [
      [`Course: ${courseDetails.courseName}`, `Credits: ${courseDetails.credits}`],
      [`Activity: ${activity.activityType}`, `Date: ${new Date(activity.date).toLocaleDateString()}`],
      [],
      ['#', 'Registration Number', 'Status', 'Check-In Time']
    ];

    const tableData = activityStudents.map((student, index) => [
      index + 1,
      student.regNumber,
      student.status || 'PRESENT',
      new Date(student.timestamp).toLocaleTimeString()
    ]);

    sheetData.push(...tableData);

    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    ws['!cols'] = [{ wch: 5 }, { wch: 20 }, { wch: 12 }, { wch: 20 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Activity Attendance');
    XLSX.writeFile(wb, `Invigilator_${activity.activityType}_${courseDetails.courseCode}_${new Date(activity.date).toLocaleDateString().replace(/\//g, '-')}.xlsx`);
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <p>Loading...</p>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f5f5f5' }}>
      {/* Header */}
      <div style={{ backgroundColor: 'white', borderBottom: '1px solid #e0e0e0', padding: '20px 0' }}>
        <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '0 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <button onClick={onBack} style={{ background: '#2563eb', color: 'white', padding: '8px 16px', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '600', marginBottom: '10px', fontSize: '14px' }}>
              ← Back to Dashboard
            </button>
            <h1 style={{ fontSize: '28px', fontWeight: '600', margin: '0 0 8px 0' }}>
              {courseDetails?.courseName} ({courseDetails?.credits} Credits)
            </h1>
            <p style={{ fontSize: '14px', color: '#666', margin: 0 }}>Instructor: {courseDetails?.instructorName || 'N/A'}</p>
          </div>
          <button onClick={handleLogout} style={{ background: '#dc2626', color: 'white', padding: '10px 20px', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '600' }}>
            Logout
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '30px 20px' }}>
        {/* View Selector */}
        <div style={{ display: 'flex', gap: '12px', marginBottom: '24px' }}>
          <button
            onClick={() => setCurrentView('course')}
            style={{
              padding: '12px 24px',
              border: 'none',
              background: currentView === 'course' ? '#2563eb' : '#e5e7eb',
              color: currentView === 'course' ? 'white' : '#374151',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '14px'
            }}
          >
            📚 Course Attendance
          </button>
          <button
            onClick={() => setCurrentView('invigilator')}
            style={{
              padding: '12px 24px',
              border: 'none',
              background: currentView === 'invigilator' ? '#2563eb' : '#e5e7eb',
              color: currentView === 'invigilator' ? 'white' : '#374151',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '14px'
            }}
          >
            👥 Invigilator Attendance
          </button>
        </div>

        {currentView === 'course' && (
          <>
            {/* Course Attendance View */}
            <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px', marginBottom: '20px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '16px' }}>
                <div>
                  <p style={{ fontSize: '12px', color: '#666', margin: '0 0 8px 0', fontWeight: '600', textTransform: 'uppercase' }}>Total Students</p>
                  <p style={{ fontSize: '24px', margin: 0, fontWeight: '600' }}>{courseStudents.length}</p>
                </div>
                <div>
                  <p style={{ fontSize: '12px', color: '#666', margin: '0 0 8px 0', fontWeight: '600', textTransform: 'uppercase' }}>Total Sessions</p>
                  <p style={{ fontSize: '24px', margin: 0, fontWeight: '600', color: '#16a34a' }}>{attendanceDates.length}</p>
                </div>
              </div>
            </div>

            {/* Export Buttons */}
            <div style={{ display: 'flex', gap: '12px', marginBottom: '20px' }}>
              <button onClick={exportCoursePDF} disabled={courseStudents.length === 0} style={{ background: courseStudents.length > 0 ? '#10b981' : '#ccc', color: 'white', padding: '10px 20px', border: 'none', borderRadius: '6px', cursor: courseStudents.length > 0 ? 'pointer' : 'not-allowed', fontWeight: '600' }}>
                📄 Export PDF
              </button>
              <button onClick={exportCourseExcel} disabled={courseStudents.length === 0} style={{ background: courseStudents.length > 0 ? '#10b981' : '#ccc', color: 'white', padding: '10px 20px', border: 'none', borderRadius: '6px', cursor: courseStudents.length > 0 ? 'pointer' : 'not-allowed', fontWeight: '600' }}>
                📊 Export Excel
              </button>
            </div>

            {/* Daily Attendance Table */}
            <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', overflow: 'hidden' }}>
              <div style={{ padding: '20px', borderBottom: '1px solid #e5e7eb', backgroundColor: '#f9fafb' }}>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>
                  📋 Instructor Course Attendance ({courseStudents.length} students, {attendanceDates.length} sessions)
                </h3>
              </div>
              {courseStudents.length > 0 ? (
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
                      {courseStudents.map((student, index) => {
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
                  No student data available
                </div>
              )}
            </div>
          </>
        )}

        {currentView === 'invigilator' && (
          <>
            {/* Activity Selector */}
            {activities.length > 0 && (
              <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px', marginBottom: '20px' }}>
                <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '6px', textTransform: 'uppercase' }}>Select Activity</label>
                    <select
                      value={selectedActivity}
                      onChange={(e) => setSelectedActivity(e.target.value)}
                      style={{ minWidth: '300px', padding: '10px', border: '1px solid #ddd', borderRadius: '6px' }}
                    >
                      <option value="">-- Select an activity --</option>
                      {activities.map(activity => (
                        <option key={activity.id} value={activity.id}>
                          {activity.activityType} - {activity.courseName} ({new Date(activity.date).toLocaleDateString()})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <button onClick={exportInvigilatorPDF} disabled={!selectedActivity || activityStudents.length === 0} style={{ background: activityStudents.length > 0 ? '#10b981' : '#ccc', color: 'white', padding: '10px 20px', border: 'none', borderRadius: '6px', cursor: activityStudents.length > 0 ? 'pointer' : 'not-allowed', fontWeight: '600' }}>
                      📄 Export PDF
                    </button>
                    <button onClick={exportInvigilatorExcel} disabled={!selectedActivity || activityStudents.length === 0} style={{ background: activityStudents.length > 0 ? '#10b981' : '#ccc', color: 'white', padding: '10px 20px', border: 'none', borderRadius: '6px', cursor: activityStudents.length > 0 ? 'pointer' : 'not-allowed', fontWeight: '600' }}>
                      📊 Export Excel
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Activity Details */}
            {selectedActivity && activities.find(a => a.id === selectedActivity) && (
              <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px', marginBottom: '20px' }}>
                <h2 style={{ margin: '0 0 16px 0', fontSize: '18px', fontWeight: '600' }}>
                  {activities.find(a => a.id === selectedActivity)?.activityType} - {activities.find(a => a.id === selectedActivity)?.courseName}
                </h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '16px' }}>
                  <div>
                    <p style={{ fontSize: '12px', color: '#666', margin: '0 0 8px 0', fontWeight: '600', textTransform: 'uppercase' }}>Activity Date</p>
                    <p style={{ fontSize: '14px', margin: 0, fontWeight: '500' }}>
                      {activities.find(a => a.id === selectedActivity)?.date ? new Date(activities.find(a => a.id === selectedActivity)?.date).toLocaleDateString() : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <p style={{ fontSize: '12px', color: '#666', margin: '0 0 8px 0', fontWeight: '600', textTransform: 'uppercase' }}>Total Present</p>
                    <p style={{ fontSize: '14px', margin: 0, fontWeight: '500', color: '#16a34a' }}>{activityStudents.length}</p>
                  </div>
                  <div>
                    <p style={{ fontSize: '12px', color: '#666', margin: '0 0 8px 0', fontWeight: '600', textTransform: 'uppercase' }}>Activity Status</p>
                    <p style={{ fontSize: '14px', margin: 0, fontWeight: '500' }}>{activities.find(a => a.id === selectedActivity)?.status || 'scheduled'}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Students Table */}
            <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', overflow: 'hidden' }}>
              <div style={{ padding: '20px', borderBottom: '1px solid #e5e7eb', backgroundColor: '#f9fafb' }}>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>
                  👥 Invigilator Activity Attendance ({activityStudents.length} students)
                </h3>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead style={{ background: '#f9fafb', borderBottom: '2px solid #e5e7eb' }}>
                  <tr>
                    <th style={{ padding: '16px', textAlign: 'left', fontWeight: '600', fontSize: '13px', color: '#374151', textTransform: 'uppercase' }}>#</th>
                    <th style={{ padding: '16px', textAlign: 'left', fontWeight: '600', fontSize: '13px', color: '#374151', textTransform: 'uppercase' }}>Registration Number</th>
                    <th style={{ padding: '16px', textAlign: 'left', fontWeight: '600', fontSize: '13px', color: '#374151', textTransform: 'uppercase' }}>Status</th>
                    <th style={{ padding: '16px', textAlign: 'left', fontWeight: '600', fontSize: '13px', color: '#374151', textTransform: 'uppercase' }}>Check-In Time</th>
                  </tr>
                </thead>
                <tbody>
                  {activityStudents.length > 0 ? (
                    activityStudents.map((student, index) => (
                      <tr key={student.regNumber} style={{ borderBottom: '1px solid #f3f4f6', backgroundColor: index % 2 === 0 ? '#fff' : '#f9fafb' }}>
                        <td style={{ padding: '16px', color: '#1f2937', fontSize: '14px' }}>{index + 1}</td>
                        <td style={{ padding: '16px', color: '#1f2937', fontSize: '14px' }}>{student.regNumber}</td>
                        <td style={{ padding: '16px', color: '#1f2937', fontSize: '14px' }}>
                          <strong style={{ color: '#16a34a' }}>✓ {student.status || 'PRESENT'}</strong>
                        </td>
                        <td style={{ padding: '16px', color: '#1f2937', fontSize: '14px' }}>
                          {new Date(student.timestamp).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} style={{ padding: '40px', textAlign: 'center', color: '#666' }}>
                        {activities.length === 0 ? 'No activities found for this course' : 'Select an activity to view student attendance'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
