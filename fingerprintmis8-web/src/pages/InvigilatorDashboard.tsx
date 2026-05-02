import React, { useState, useEffect } from 'react';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebase';
import { collection, getDocs } from 'firebase/firestore';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export default function InvigilatorDashboard({ user }: any) {
  const [activities, setActivities] = useState<any[]>([]);
  const [selectedActivity, setSelectedActivity] = useState<string>('');
  const [activityDetails, setActivityDetails] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [todayAttendanceCount, setTodayAttendanceCount] = useState(0);
  const [totalActivitiesCount, setTotalActivitiesCount] = useState(0);

  // Load today's attendance and total activities
  useEffect(() => {
    const fetchStats = async () => {
      try {
        // Fetch scheduled activities (CAT, EXAM) created by admin
        const activitiesRef = collection(db, 'scheduled_activities');
        const activitiesSnap = await getDocs(activitiesRef);
        
        let allActivities: any[] = [];
        for (const activityDoc of activitiesSnap.docs) {
          const activityData = activityDoc.data();
          const formatDate = (timestamp: any) => {
            if (!timestamp) return new Date().toISOString();
            if (timestamp.toDate) return timestamp.toDate().toISOString();
            if (typeof timestamp === 'string') return timestamp;
            return new Date().toISOString();
          };
          
          allActivities.push({
            id: activityDoc.id,
            courseName: activityData.courseName || 'Unknown Course',
            courseCode: activityData.courseCode || activityData.courseName?.slice(0, 3).toUpperCase() || 'N/A',
            activityType: activityData.activityType || 'ASSESSMENT',
            date: formatDate(activityData.scheduledDate),
            status: activityData.status || 'scheduled'
          });
        }
        
        setActivities(allActivities);
        setTotalActivitiesCount(allActivities.length);
        
        if (allActivities.length > 0) {
          setSelectedActivity(allActivities[0].id);
        }
      } catch (error) {
        console.error('Error fetching activities:', error);
      } finally {
        setLoading(false);
      }
    };
    
    fetchStats();
  }, []);

  // Load activity details and students
  useEffect(() => {
    const fetchActivityData = async () => {
      if (!selectedActivity) return;

      try {
        const activity = activities.find(a => a.id === selectedActivity);
        if (!activity) return;

        setActivityDetails(activity);

        // Fetch students attendance for this scheduled activity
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

        setStudents(studentsData);
        
        // Update today's attendance count
        const now = new Date();
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
        
        const todayCount = studentsData.filter(s => {
          const stampDate = new Date(s.timestamp);
          return stampDate >= startOfDay && stampDate <= endOfDay;
        }).length;
        
        setTodayAttendanceCount(todayCount);
      } catch (error) {
        console.error('Error fetching activity data:', error);
      }
    };

    fetchActivityData();
  }, [selectedActivity, activities]);

  const handleLogout = async () => {
    await signOut(auth);
  };

  const exportToPDF = () => {
    if (!activityDetails || students.length === 0) return;

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFontSize(16);
    doc.setTextColor(37, 99, 235);
    doc.text('Activity Attendance Report', pageWidth / 2, 20, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    const formatDateForPDF = (date: any) => {
      if (!date) return 'N/A';
      if (date.toDate) return date.toDate().toLocaleDateString();
      try { return new Date(date).toLocaleDateString(); } catch { return 'N/A'; }
    };
    doc.text(`Activity: ${activityDetails.courseName} (${activityDetails.activityType})`, 20, 35);
    doc.text(`Date: ${formatDateForPDF(activityDetails.date)}`, 20, 42);
    doc.text(`Total Students Present: ${students.length}`, 20, 49);
    doc.text(`Generated: ${new Date().toLocaleDateString()}`, 20, 56);

    const tableData = students.map((student, index) => [
      (index + 1).toString(),
      student.regNumber,
      student.status || 'PRESENT',
      new Date(student.timestamp).toLocaleTimeString()
    ]);

    autoTable(doc, {
      startY: 65,
      head: [['#', 'Registration Number', 'Status', 'Check-In Time']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [245, 245, 245] }
    });

    doc.save(`Activity_Attendance_${activityDetails.activityType}_${new Date(activityDetails.date).toLocaleDateString().replace(/\//g, '-')}.pdf`);
  };

  const exportToExcel = () => {
    if (!activityDetails || students.length === 0) return;

    const formatDateForExcel = (date: any) => {
      if (!date) return 'N/A';
      if (date.toDate) return date.toDate().toLocaleDateString();
      try { return new Date(date).toLocaleDateString(); } catch { return 'N/A'; }
    };

    const sheetData: any[] = [
      [`Activity: ${activityDetails.courseName}`, `Type: ${activityDetails.activityType}`],
      [`Date: ${formatDateForExcel(activityDetails.date)}`, `Total Present: ${students.length}`],
      [],
      ['#', 'Registration Number', 'Status', 'Check-In Time']
    ];

    const tableData = students.map((student, index) => [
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
    XLSX.writeFile(wb, `Activity_${activityDetails?.activityType}_${new Date(activityDetails?.date).toLocaleDateString().replace(/\//g, '-')}.xlsx`);
  };

  const presentCount = students.length;
  const absentCount = 0; // All records in the attendance collection are present students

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
          <h1 style={{ fontSize: '28px', fontWeight: '600', margin: 0 }}>Dashboard</h1>
          <button onClick={handleLogout} style={{ background: '#dc2626', color: 'white', padding: '10px 20px', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '600' }}>
            Logout
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '30px 20px' }}>
        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginBottom: '30px' }}>
          <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px' }}>
            <p style={{ fontSize: '12px', color: '#666', margin: 0, fontWeight: '600', textTransform: 'uppercase' }}>Today's Attendance</p>
            <p style={{ fontSize: '32px', fontWeight: '700', margin: '12px 0 0 0' }}>{todayAttendanceCount}</p>
          </div>
          <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px' }}>
            <p style={{ fontSize: '12px', color: '#666', margin: 0, fontWeight: '600', textTransform: 'uppercase' }}>Total Activities</p>
            <p style={{ fontSize: '32px', fontWeight: '700', margin: '12px 0 0 0' }}>{totalActivitiesCount}</p>
          </div>
          <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px' }}>
            <p style={{ fontSize: '12px', color: '#666', margin: 0, fontWeight: '600', textTransform: 'uppercase' }}>Present</p>
            <p style={{ fontSize: '32px', fontWeight: '700', margin: '12px 0 0 0', color: '#16a34a' }}>{presentCount}</p>
          </div>
          <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px' }}>
            <p style={{ fontSize: '12px', color: '#666', margin: 0, fontWeight: '600', textTransform: 'uppercase' }}>Absent</p>
            <p style={{ fontSize: '32px', fontWeight: '700', margin: '12px 0 0 0', color: '#dc2626' }}>{absentCount}</p>
          </div>
        </div>

        {/* Filters */}
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px', marginBottom: '20px', display: 'flex', gap: '16px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '6px', textTransform: 'uppercase' }}>Select Activity/Assessment</label>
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
            <button onClick={exportToPDF} disabled={!selectedActivity || students.length === 0} style={{ background: students.length > 0 ? '#10b981' : '#ccc', color: 'white', padding: '10px 20px', border: 'none', borderRadius: '6px', cursor: students.length > 0 ? 'pointer' : 'not-allowed', fontWeight: '600' }}>
              📄 Export PDF
            </button>
            <button onClick={exportToExcel} disabled={!selectedActivity || students.length === 0} style={{ background: students.length > 0 ? '#10b981' : '#ccc', color: 'white', padding: '10px 20px', border: 'none', borderRadius: '6px', cursor: students.length > 0 ? 'pointer' : 'not-allowed', fontWeight: '600' }}>
              📊 Export Excel
            </button>
          </div>
        </div>

        {/* Activity Details */}
        {selectedActivity && activityDetails && (
          <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px', marginBottom: '20px' }}>
            <h2 style={{ margin: '0 0 16px 0', fontSize: '18px', fontWeight: '600' }}>
              {activityDetails.activityType} - {activityDetails.courseName}
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '16px' }}>
              <div>
                <p style={{ fontSize: '12px', color: '#666', margin: '0 0 8px 0', fontWeight: '600', textTransform: 'uppercase' }}>Activity Date</p>
                <p style={{ fontSize: '14px', margin: 0, fontWeight: '500' }}>
                  {activityDetails.date ? (typeof activityDetails.date === 'string' ? new Date(activityDetails.date).toLocaleDateString() : activityDetails.date.toDate?.().toLocaleDateString?.()) : 'N/A'}
                </p>
              </div>
              <div>
                <p style={{ fontSize: '12px', color: '#666', margin: '0 0 8px 0', fontWeight: '600', textTransform: 'uppercase' }}>Total Present</p>
                <p style={{ fontSize: '14px', margin: 0, fontWeight: '500', color: '#16a34a' }}>{students.length}</p>
              </div>
              <div>
                <p style={{ fontSize: '12px', color: '#666', margin: '0 0 8px 0', fontWeight: '600', textTransform: 'uppercase' }}>Activity Status</p>
                <p style={{ fontSize: '14px', margin: 0, fontWeight: '500' }}>{activityDetails.status || 'scheduled'}</p>
              </div>
            </div>
          </div>
        )}

        {/* Students Table */}
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', overflow: 'hidden' }}>
          <div style={{ padding: '20px', borderBottom: '1px solid #e5e7eb' }}>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>
              Student Attendance ({students.length} students)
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
              {students.length > 0 ? (
                students.map((student, index) => (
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
                    Select an activity to view student attendance
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
