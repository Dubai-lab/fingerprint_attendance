import React, { useState, useEffect } from 'react';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import '../styles/AdminDashboard.css';
import CreateCoursePage from './CreateCoursePage';
import ManageCoursesPage from './ManageCoursesPage';
import StaffRegistrationPage from './StaffRegistrationPage';
import ManageDepartmentsPage from './ManageDepartmentsPage';
import JoinStudentsPage from './JoinStudentsPage';
import UserManagementPage from './UserManagementPage';
import ActivitySchedulePage from './ActivitySchedulePage';
import ManageActivitiesPage from './ManageActivitiesPage';
import CreateConferencePage from './CreateConferencePage';
import CourseDetailsPage from './CourseDetailsPage';
import CourseReportsListPage from './CourseReportsListPage';
import ConferenceReportsPage from './ConferenceReportsPage';

interface NavItem {
  id: string;
  label: string;
  icon: string;
  page: string;
  section: string;
  color: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: '📊', page: 'dashboard', section: 'HOME', color: '#7c3aed' },
  { id: 'create-course', label: 'Create Course', icon: '➕', page: 'create-course', section: 'COURSES', color: '#3b82f6' },
  { id: 'manage-courses', label: 'Manage Courses', icon: '✏️', page: 'manage-courses', section: 'COURSES', color: '#3b82f6' },
  { id: 'staff-register', label: 'Register Staff', icon: '👤', page: 'staff-register', section: 'REGISTRATION', color: '#a855f7' },
  { id: 'manage-depts', label: 'Manage Departments', icon: '🏢', page: 'manage-departments', section: 'STUDENTS', color: '#10b981' },
  { id: 'join-students', label: 'Join Students', icon: '👥', page: 'join-students', section: 'STUDENTS', color: '#10b981' },
  { id: 'manage-users', label: 'User Management', icon: '👨‍💼', page: 'user-management', section: 'STUDENTS', color: '#10b981' },
  { id: 'schedule-activity', label: 'Schedule Activity', icon: '📅', page: 'activity-schedule', section: 'ACTIVITIES', color: '#f59e0b' },
  { id: 'manage-activities', label: 'Manage Activities', icon: '📋', page: 'manage-activities', section: 'ACTIVITIES', color: '#f59e0b' },
  { id: 'create-conference', label: 'Create Conference', icon: '🎓', page: 'create-conference', section: 'ACTIVITIES', color: '#f59e0b' },
  { id: 'conference-reports', label: 'Conference Reports', icon: '📊', page: 'conference-reports', section: 'REPORTS', color: '#ef4444' },
  { id: 'reports', label: 'Attendance Reports', icon: '📋', page: 'reports', section: 'REPORTS', color: '#ef4444' },
];

export default function AdminDashboard({ user }: any) {
  const [currentPage, setCurrentPage] = useState(() => {
    // Load from localStorage on initial render, default to 'dashboard'
    return localStorage.getItem('adminCurrentPage') || 'dashboard';
  });
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [stats, setStats] = useState({
    students: 0,
    instructors: 0,
    invigilators: 0,
    security: 0,
    courses: 0,
    departments: 0,
    conferences: 0,
  });
  const [loading, setLoading] = useState(true);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);

  // Save current page to localStorage whenever it changes
  useEffect(() => {
    localStorage.setItem('adminCurrentPage', currentPage);
  }, [currentPage]);

  // Load all statistics using real-time listeners - SAME FIRESTORE AS MOBILE APP
  useEffect(() => {
    const unsubscribes: (() => void)[] = [];

    try {
      // Students listener
      unsubscribes.push(
        onSnapshot(collection(db, 'students'), (snapshot) => {
          setStats(prev => ({ ...prev, students: snapshot.size }));
        })
      );

      // Instructors listener
      unsubscribes.push(
        onSnapshot(collection(db, 'instructors'), (snapshot) => {
          setStats(prev => ({ ...prev, instructors: snapshot.size }));
        })
      );

      // Invigilators listener
      unsubscribes.push(
        onSnapshot(collection(db, 'invigilators'), (snapshot) => {
          setStats(prev => ({ ...prev, invigilators: snapshot.size }));
        })
      );

      // Security listener
      unsubscribes.push(
        onSnapshot(collection(db, 'security'), (snapshot) => {
          setStats(prev => ({ ...prev, security: snapshot.size }));
        })
      );

      // Courses listener
      unsubscribes.push(
        onSnapshot(collection(db, 'instructor_courses'), (snapshot) => {
          setStats(prev => ({ ...prev, courses: snapshot.size }));
        })
      );

      // Departments listener
      unsubscribes.push(
        onSnapshot(collection(db, 'departments'), (snapshot) => {
          setStats(prev => ({ ...prev, departments: snapshot.size }));
        })
      );

      // Conferences listener
      unsubscribes.push(
        onSnapshot(collection(db, 'conferences'), (snapshot) => {
          setStats(prev => ({ ...prev, conferences: snapshot.size }));
          setLoading(false);
        })
      );
    } catch (error) {
      console.error('Error setting up listeners:', error);
      setLoading(false);
    }

    return () => {
      unsubscribes.forEach(unsub => unsub());
    };
  }, []);

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return renderDashboard();
      case 'create-course':
        return <CreateCoursePage />;
      case 'manage-courses':
        return <ManageCoursesPage />;
      case 'staff-register':
        return <StaffRegistrationPage />;
      case 'manage-departments':
        return <ManageDepartmentsPage />;
      case 'join-students':
        return <JoinStudentsPage />;
      case 'user-management':
        return <UserManagementPage />;
      case 'activity-schedule':
        return <ActivitySchedulePage />;
      case 'manage-activities':
        return <ManageActivitiesPage />;
      case 'create-conference':
        return <CreateConferencePage />;
      case 'conference-reports':
        return <ConferenceReportsPage />;
      case 'reports':
        return selectedCourseId ? (
          <CourseDetailsPage
            user={user}
            courseId={selectedCourseId}
            onBack={() => {
              setSelectedCourseId(null);
              setCurrentPage('reports');
            }}
          />
        ) : (
          <CourseReportsListPage onSelectCourse={(courseId) => setSelectedCourseId(courseId)} />
        );
      default:
        return renderDashboard();
    }
  };

  const renderDashboard = () => {
    if (loading) {
      return (
        <div className="loading-spinner">Loading...</div>
      );
    }

    return (
      <>
        <div className="content-header">
          <h1>Dashboard</h1>
          <button className="logout-btn" onClick={handleLogout}>
            🚪 Logout
          </button>
        </div>

        {/* Statistics Cards */}
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-icon">👨‍🎓</div>
            <div className="stat-info">
              <p className="stat-label">Total Students</p>
              <p className="stat-value">{stats.students}</p>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">👨‍🏫</div>
            <div className="stat-info">
              <p className="stat-label">Total Instructors</p>
              <p className="stat-value">{stats.instructors}</p>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">👁️</div>
            <div className="stat-info">
              <p className="stat-label">Total Invigilators</p>
              <p className="stat-value">{stats.invigilators}</p>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">🔒</div>
            <div className="stat-info">
              <p className="stat-label">Security Staff</p>
              <p className="stat-value">{stats.security}</p>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">📚</div>
            <div className="stat-info">
              <p className="stat-label">Total Courses</p>
              <p className="stat-value">{stats.courses}</p>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">🏢</div>
            <div className="stat-info">
              <p className="stat-label">Departments</p>
              <p className="stat-value">{stats.departments}</p>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">🎓</div>
            <div className="stat-info">
              <p className="stat-label">Conferences</p>
              <p className="stat-value">{stats.conferences}</p>
            </div>
          </div>
        </div>

        {/* Quick Links */}
        <div className="quick-links-section">
          <h2>Quick Links</h2>
          <div className="quick-links-grid">
            {NAV_ITEMS.filter(item => item.page !== 'dashboard').map(item => (
              <button
                key={item.id}
                className="quick-link-btn"
                onClick={() => setCurrentPage(item.page)}
                style={{ borderColor: item.color }}
              >
                <span className="quick-link-icon">{item.icon}</span>
                <span className="quick-link-label">{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      </>
    );
  };

  const getNavSections = () => {
    const sections: { [key: string]: NavItem[] } = {};
    NAV_ITEMS.forEach(item => {
      if (!sections[item.section]) {
        sections[item.section] = [];
      }
      sections[item.section].push(item);
    });
    return sections;
  };

  return (
    <div className="admin-container">
      {/* Sidebar */}
      <div className={`admin-sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
        <div className="sidebar-header">
          <div className="admin-logo">
            <span className="logo-icon">🎓</span>
            <span className="logo-text" style={{ display: sidebarOpen ? 'inline' : 'none' }}>
              Admin Panel
            </span>
          </div>
          <button className="toggle-sidebar-btn" onClick={() => setSidebarOpen(!sidebarOpen)}>
            {sidebarOpen ? '◀' : '▶'}
          </button>
        </div>

        <nav className="sidebar-nav">
          {Object.entries(getNavSections()).map(([section, items]) => (
            <div key={section} className="nav-section">
              <div className="nav-section-title" style={{ display: sidebarOpen ? 'block' : 'none' }}>
                {section}
              </div>
              {items.map(item => (
                <button
                  key={item.id}
                  className={`nav-item ${currentPage === item.page ? 'active' : ''}`}
                  onClick={() => setCurrentPage(item.page)}
                  style={{
                    borderLeftColor: currentPage === item.page ? item.color : 'transparent'
                  }}
                  title={sidebarOpen ? '' : item.label}
                >
                  <span className="nav-icon">{item.icon}</span>
                  <span className="nav-label" style={{ display: sidebarOpen ? 'inline' : 'none' }}>
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </nav>
      </div>

      {/* Main Content */}
      <div className="admin-main">
        <div className="admin-content">
          {renderPage()}
        </div>
      </div>
    </div>
  );
}
