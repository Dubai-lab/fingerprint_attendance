import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import '../styles/FormPages.css';

interface Conference {
  id: string;
  conferenceName: string;
  startDate: Date;
  endDate: Date;
}

interface Department {
  id: string;
  name: string;
}

interface AttendanceRecord {
  regNumber: string;
  studentName: string;
  department: string;
  session: string;
  enrolledCourses: string[];
  checkInTime: Date;
  checkOutTime?: Date;
  status: string;
}

interface SummaryRecord {
  regNumber: string;
  studentName: string;
  department: string;
  session: string;
  daysAttended: number;
  totalConferenceDays: number;
  attendancePercentage: string;
  enrolledCourses: string[];
}

export default function ConferenceReportsPage() {
  const [conferences, setConferences] = useState<Conference[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [sessions] = useState<string[]>(['Day', 'Evening', 'Weekend']);
  const [selectedConference, setSelectedConference] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [selectedSession, setSelectedSession] = useState('');
  const [reportData, setReportData] = useState<AttendanceRecord[]>([]);
  const [summaryData, setSummaryData] = useState<SummaryRecord[]>([]);
  const [viewMode, setViewMode] = useState<'detailed' | 'summary'>('summary');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadInitialData = async () => {
      try {
        await Promise.all([loadConferences(), loadDepartments()]);
      } catch (err) {
        console.error('Error loading initial data:', err);
        setError('Failed to load data');
      }
    };

    loadInitialData();
  }, []);

  const loadConferences = async () => {
    try {
      const q = query(collection(db, 'conferences'), orderBy('startDate', 'desc'));
      const querySnapshot = await getDocs(q);

      const conferencesData: Conference[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        conferencesData.push({
          id: doc.id,
          conferenceName: data.conferenceName || '',
          startDate: data.startDate?.toDate() || new Date(),
          endDate: data.endDate?.toDate() || new Date(),
        });
      });

      setConferences(conferencesData);
    } catch (err) {
      console.error('Error loading conferences:', err);
    }
  };

  const loadDepartments = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, 'departments'));

      const departmentsData: Department[] = [];
      querySnapshot.forEach((doc) => {
        departmentsData.push({
          id: doc.id,
          name: doc.data().name || '',
        });
      });

      setDepartments(departmentsData);
    } catch (err) {
      console.error('Error loading departments:', err);
    }
  };

  const generateReport = async () => {
    if (!selectedConference) {
      setError('Please select a conference');
      return;
    }

    try {
      setGenerating(true);
      setError('');
      setReportData([]);

      const attendanceCollRef = collection(
        db,
        'conferences',
        selectedConference,
        'attendance'
      );
      const querySnapshot = await getDocs(attendanceCollRef);

      let records: AttendanceRecord[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        // Extract actual regNumber from document ID (format: regNumber_YYYY-MM-DD)
        // If doc.id is "20136_2022_2025-12-07", extract "20136_2022"
        const docId = doc.id;
        const lastUnderscoreIndex = docId.lastIndexOf('_');
        const actualRegNumber = lastUnderscoreIndex > -1 && /^\d{4}-\d{2}-\d{2}$/.test(docId.substring(lastUnderscoreIndex + 1))
          ? docId.substring(0, lastUnderscoreIndex)
          : docId;

        records.push({
          regNumber: actualRegNumber,
          studentName: data.studentName || 'N/A',
          department: data.studentDepartment || data.department || 'Unknown',
          session: data.session || 'Unknown',
          enrolledCourses: data.enrolledCourses || [],
          checkInTime: data.checkInTime?.toDate() || new Date(),
          checkOutTime: data.checkOutTime?.toDate(),
          status: data.status || 'PENDING',
        });
      });

      // Filter by department if selected
      if (selectedDepartment) {
        records = records.filter(r => r.department === selectedDepartment);
      }

      // Filter by session if selected
      if (selectedSession) {
        records = records.filter(r => r.session === selectedSession);
      }

      // Sort by department, then by reg number
      records.sort((a, b) => {
        if (a.department !== b.department) {
          return a.department.localeCompare(b.department);
        }
        return a.regNumber.localeCompare(b.regNumber);
      });

      setReportData(records);

      // Generate summary data
      const studentSummary = new Map<string, {
        studentName: string;
        department: string;
        session: string;
        enrolledCourses: Set<string>;
        daysAttended: Set<string>;
      }>();

      records.forEach(record => {
        const key = record.regNumber;
        if (!studentSummary.has(key)) {
          studentSummary.set(key, {
            studentName: record.studentName,
            department: record.department,
            session: record.session,
            enrolledCourses: new Set(record.enrolledCourses),
            daysAttended: new Set(),
          });
        }
        // Track unique days attended (based on check-in time)
        const dayKey = record.checkInTime.toLocaleDateString();
        studentSummary.get(key)?.daysAttended.add(dayKey);
      });

      // Convert to summary records
      const totalConferenceDays = new Set(records.map(r => r.checkInTime.toLocaleDateString())).size;
      
      const summary: SummaryRecord[] = Array.from(studentSummary.entries()).map(([regNumber, data]) => {
        const daysAttendedCount = data.daysAttended.size;
        // Calculate actual percentage earned per student
        // Check-in only = 5%, Check-in + Check-out = 10% per day
        const studentRecords = records.filter(r => r.regNumber === regNumber);
        const totalPercentageEarned = studentRecords.reduce((sum, r) => {
          if (r.status === 'CHECKED_IN_OUT') return sum + 10;
          else if (r.status === 'CHECKED_IN') return sum + 5;
          return sum;
        }, 0);

        return {
          regNumber,
          studentName: data.studentName,
          department: data.department,
          session: data.session,
          daysAttended: daysAttendedCount,
          totalConferenceDays: totalConferenceDays,
          attendancePercentage: `${totalPercentageEarned}%`,
          enrolledCourses: Array.from(data.enrolledCourses),
        };
      });

      setSummaryData(summary);
    } catch (err) {
      console.error('Error generating report:', err);
      setError('Failed to generate report');
    } finally {
      setGenerating(false);
    }
  };

  const calculateAttendancePercentage = (record: AttendanceRecord): string => {
    if (record.status === 'CHECKED_IN_OUT') {
      return '10%';
    } else if (record.status === 'CHECKED_IN') {
      return '5%';
    }
    return '0%';
  };

  const formatTime = (date: Date): string => {
    if (!date) return '-';
    return new Date(date).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  const generateCSV = (): string => {
    if (viewMode === 'summary') {
      // Summary CSV
      const headers = ['Reg Number', 'Student Name', 'Department', 'Session', 'Days Attended', 'Total Conference Days', 'Attendance %', 'Enrolled Courses'];
      const rows = summaryData.map(record => [
        record.regNumber,
        record.studentName,
        record.department,
        record.session,
        record.daysAttended,
        record.totalConferenceDays,
        record.attendancePercentage,
        record.enrolledCourses?.join('; ') || '',
      ]);

      const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
      ].join('\n');

      return csvContent;
    } else {
      // Detailed CSV
      const headers = ['Reg Number', 'Student Name', 'Department', 'Session', 'Check-In Time', 'Check-Out Time', 'Attendance %', 'Enrolled Courses'];
      const rows = reportData.map(record => [
        record.regNumber,
        record.studentName,
        record.department,
        record.session,
        formatTime(record.checkInTime),
        record.checkOutTime ? formatTime(record.checkOutTime) : '-',
        calculateAttendancePercentage(record),
        record.enrolledCourses?.join('; ') || '',
      ]);

      const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
      ].join('\n');

      return csvContent;
    }
  };

  const downloadCSV = (csvContent: string, filename: string) => {
    const element = document.createElement('a');
    element.setAttribute('href', `data:text/csv;charset=utf-8,${encodeURIComponent(csvContent)}`);
    element.setAttribute('download', filename);
    element.style.display = 'none';
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const selectedConferenceName = conferences.find(c => c.id === selectedConference)?.conferenceName || '';

  return (
    <div className="page-container">
      <div className="content-header">
        <h1>📊 Conference Reports</h1>
      </div>

      {/* Filters */}
      <div className="filter-section">
        <div className="filter-group">
          <label htmlFor="conferenceSelect">Select Conference *</label>
          <select
            id="conferenceSelect"
            value={selectedConference}
            onChange={(e) => {
              setSelectedConference(e.target.value);
              setReportData([]);
            }}
          >
            <option value="">-- Select a Conference --</option>
            {conferences.map(conf => (
              <option key={conf.id} value={conf.id}>
                {conf.conferenceName} ({new Date(conf.startDate).toLocaleDateString()})
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="departmentSelect">Filter by Department (Optional)</label>
          <select
            id="departmentSelect"
            value={selectedDepartment}
            onChange={(e) => {
              setSelectedDepartment(e.target.value);
              setReportData([]);
            }}
          >
            <option value="">-- All Departments --</option>
            {departments.map(dept => (
              <option key={dept.id} value={dept.name}>
                {dept.name}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="sessionSelect">Filter by Session (Optional)</label>
          <select
            id="sessionSelect"
            value={selectedSession}
            onChange={(e) => {
              setSelectedSession(e.target.value);
              setReportData([]);
            }}
          >
            <option value="">-- All Sessions --</option>
            {sessions.map(session => (
              <option key={session} value={session}>
                {session}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={generateReport}
          className="btn btn-primary"
          disabled={!selectedConference || generating}
        >
          {generating ? 'Generating...' : '🔍 Generate Report'}
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {/* Report Section */}
      {reportData.length > 0 && (
        <div className="report-section">
          <div className="report-header">
            <h2>📋 {selectedConferenceName}</h2>
            <div className="report-stats">
              <div className="stat-box">
                <div className="stat-label">Total Unique Students</div>
                <div className="stat-value">{summaryData.length}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Total Attendance Records</div>
                <div className="stat-value">{reportData.length}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Conference Days</div>
                <div className="stat-value">
                  {new Set(reportData.map(r => r.checkInTime.toLocaleDateString())).size}
                </div>
              </div>
            </div>
          </div>

          {/* View Mode Toggle */}
          <div className="filter-section">
            <div className="filter-group" style={{ display: 'flex', gap: '10px', marginBottom: '16px' }}>
              <button
                onClick={() => setViewMode('summary')}
                className="btn"
                style={{
                  backgroundColor: viewMode === 'summary' ? '#7c3aed' : '#e5e7eb',
                  color: viewMode === 'summary' ? 'white' : '#374151',
                  border: 'none',
                  padding: '10px 16px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                }}
              >
                📊 Summary Report
              </button>
              <button
                onClick={() => setViewMode('detailed')}
                className="btn"
                style={{
                  backgroundColor: viewMode === 'detailed' ? '#7c3aed' : '#e5e7eb',
                  color: viewMode === 'detailed' ? 'white' : '#374151',
                  border: 'none',
                  padding: '10px 16px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                }}
              >
                📋 Detailed Report
              </button>
            </div>
          </div>

          {/* Report Tables */}
          {viewMode === 'summary' ? (
            // Summary Report Table
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Reg Number</th>
                    <th>Student Name</th>
                    <th>Department</th>
                    <th>Session</th>
                    <th>Days Attended</th>
                    <th>Attendance %</th>
                    <th>Enrolled Courses</th>
                  </tr>
                </thead>
                <tbody>
                  {summaryData
                    .sort((a, b) => {
                      if (a.session !== b.session) {
                        return a.session.localeCompare(b.session);
                      }
                      if (a.department !== b.department) {
                        return a.department.localeCompare(b.department);
                      }
                      return a.regNumber.localeCompare(b.regNumber);
                    })
                    .map((record) => (
                      <tr key={record.regNumber}>
                        <td className="font-bold">{record.regNumber}</td>
                        <td>{record.studentName}</td>
                        <td className="text-blue-600">{record.department}</td>
                        <td>{record.session}</td>
                        <td>
                          <span className="badge badge-info">
                            <strong>{record.daysAttended}/{record.totalConferenceDays}</strong>
                          </span>
                        </td>
                        <td>
                          <span className="badge badge-success">{record.attendancePercentage}</span>
                        </td>
                        <td>
                          {record.enrolledCourses && record.enrolledCourses.length > 0 ? (
                            <div className="courses-list">
                              {record.enrolledCourses.map((course, idx) => (
                                <span key={idx} className="badge badge-secondary">
                                  {course}
                                </span>
                              ))}
                            </div>
                          ) : (
                            '-'
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : (
            // Detailed Report Table
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Reg Number</th>
                    <th>Student Name</th>
                    <th>Department</th>
                    <th>Session</th>
                    <th>Check-In Time</th>
                    <th>Check-Out Time</th>
                    <th>Attendance %</th>
                    <th>Enrolled Courses</th>
                  </tr>
                </thead>
                <tbody>
                  {reportData.map((record, index) => (
                    <tr key={`${record.regNumber}_${index}`}>
                      <td className="font-bold">{record.regNumber}</td>
                      <td>{record.studentName}</td>
                      <td className="text-blue-600">{record.department}</td>
                      <td>{record.session}</td>
                      <td>{formatTime(record.checkInTime)}</td>
                      <td>{record.checkOutTime ? formatTime(record.checkOutTime) : '-'}</td>
                      <td>
                        <span className="badge badge-info">
                          {calculateAttendancePercentage(record)}
                        </span>
                      </td>
                      <td>
                        {record.enrolledCourses && record.enrolledCourses.length > 0 ? (
                          <div className="courses-list">
                            {record.enrolledCourses.map((course, idx) => (
                              <span key={idx} className="badge badge-secondary">
                                {course}
                              </span>
                            ))}
                          </div>
                        ) : (
                          '-'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="export-section">
            <button
              onClick={() => {
                const csv = generateCSV();
                downloadCSV(csv, `${selectedConferenceName}-report.csv`);
              }}
              className="btn btn-secondary"
            >
              📥 Export as CSV
            </button>
          </div>
        </div>
      )}

      {reportData.length === 0 && selectedConference && !generating && (
        <div className="empty-state">
          <p>No attendance records found for this conference</p>
        </div>
      )}
    </div>
  );
}
