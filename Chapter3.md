CHAPTER THREE: SYSTEM REQUIREMENTS AND ANALYSIS
3.1 Introduction
This chapter analyzes the existing attendance system at the University of Lay Adventists of Kigali (UNILAK) and presents the requirements for the proposed Fingerprint-Based Attendance and Management Information System (MIS). It examines the current NFC-based system, identifies its limitations, and outlines how the proposed fingerprint-based solution addresses these challenges. The analysis covers technical, economic, and operational feasibility to ensure alignment with institutional capabilities and goals, while demonstrating the advantages of biometric authentication over card-based systems.

3.2 Historical Background
Attendance management has traditionally been a manual process involving paper registers and physical sign-in sheets. This method, while simple, has been prone to errors, manipulation, and inefficiencies. Over time, organizations sought to automate attendance tracking to improve accuracy and reduce administrative burdens.
The introduction of electronic attendance systems marked a significant advancement. Early systems utilized technologies such as punch cards and magnetic stripe cards, which automated data collection but still required physical tokens. These systems improved record-keeping but were vulnerable to proxy attendance and loss of cards.
With the advent of RFID and barcode technologies, attendance systems became more sophisticated, allowing contactless and faster data capture. However, these methods still faced challenges related to security and user authentication.
Biometric technologies, particularly fingerprint recognition, emerged as a reliable solution to these challenges. By leveraging unique physiological traits, biometric attendance systems offer enhanced security, reduce fraudulent practices, and streamline the attendance process.
This historical progression underscores the need for modern, biometric-based attendance systems that address the limitations of previous methods while leveraging current technological capabilities.

3.3 Institutional Context: University of Lay Adventists of Kigali (UNILAK)
UNILAK is a prominent educational institution in Rwanda committed to providing quality education and supporting student development. The university serves multiple departments and faculties with diverse student populations across day, evening, and weekend sessions. The institution requires robust administrative systems to manage attendance, courses, student records, and financial tracking efficiently while maintaining academic integrity and security.
3.4 Mission, Vision, and Values
3.4.1 Mission Statement
UNILAK's mission is to deliver quality education through innovative and secure systems that enhance institutional efficiency and student accountability. The Fingerprint-Based MIS aligns with this mission by providing a secure, reliable, and efficient attendance and management solution.

3.4.2 Vision Statement
To establish UNILAK as a leader in adopting biometric solutions that promote academic integrity, transparency, and technological advancement across all institutional operations.

3.4.3 Value Statement
UNILAK values integrity, innovation, inclusivity, and accountability. The fingerprint-based system reflects these values by ensuring transparent attendance verification, providing equitable access to technology, and maintaining robust security and privacy protection for all stakeholders.

3.5 Current System: NFC-Based Attendance at UNILAK
UNILAK currently uses an NFC (Near Field Communication) card-based attendance system. This system allows students to scan NFC cards or enable smartphone NFC functionality for attendance marking in courses and activities. However, the NFC system has significant security and operational limitations:

**NFC System Characteristics:**
• Card-based attendance marking via proximity scanning
• Limited unique identification - relies on card ownership
• Vulnerable to fraud: students can scan each other's cards/phones (proxy attendance)
• No biometric verification of actual person identity
• Basic attendance recording without comprehensive institutional features
• Limited integration with course management, financial tracking, or activity management
• Delayed reporting and analytics capabilities
• No prevention of duplicate or fraudulent attendance marking

**Key Limitations:**
• Security Risk: Students can mark attendance on behalf of absent peers using another's NFC card/phone
• Fraud Vulnerability: No way to verify if the person holding the card is the actual student
• Lack of Accountability: Difficult to audit who actually attended vs. who scanned the card
• Limited Functionality: Attendance-only, not integrated with other institutional systems

3.6 Problem Analysis
The NFC-based attendance system at UNILAK faces critical security and operational challenges:

**Security Issues:**
• Proxy Attendance: Students can scan friends' NFC cards, allowing fraudulent attendance marking
• No Unique Identification: NFC card/phone ownership doesn't verify person identity
• Card Vulnerability: Lost, stolen, or duplicated cards compromise system integrity
• Audit Difficulty: Cannot determine if actual person attended vs. card was scanned

**Operational Limitations:**
• Single-Purpose System: Attendance-only, not integrated with courses, finance, or activity management
• Limited Analytics: No real-time reporting or comprehensive institutional dashboard
• Administrative Overhead: Separate systems for courses, payments, and activities create inefficiency
• No Fraud Prevention: Duplicate scans and multiple attendance markings not prevented
• Poor Data Integrity: Inaccurate records due to proxy attendance and system limitations

**Institutional Impact:**
• Compromised academic integrity through fraudulent attendance records
• Inability to track student payments, course enrollment, and activity participation in unified system
• Inefficient administrative processes requiring multiple systems
• Delayed decision-making due to lack of real-time data synchronization
• Limited accountability and transparency in attendance tracking

3.7 Proposed System Overview
The proposed Fingerprint-Based Attendance and Management Information System addresses UNILAK's challenges through:

**Security Enhancement:**
• Biometric Verification: Fingerprint uniquely identifies the actual person, preventing proxy attendance
• No Card Dependency: Fingerprints cannot be lost, stolen, or duplicated
• Template Matching: 80% similarity threshold ensures accurate identification
• Fraud Prevention: Duplicate-scan prevention (3-second debounce) eliminates repeated attendance marking

**Comprehensive MIS Integration:**
• Unified System: Single platform for attendance, courses, departments, finances, and activities
• Five User Roles: Students, Instructors, Invigilators, Admins, Security with role-specific features
• Real-Time Data: Immediate attendance recording with timestamp verification
• Financial Tracking: Student payment status, fee management, and balance tracking
• Activity Management: Support for classes, CATs, exams, and conferences with separate tracking
• Analytics Dashboard: Real-time reporting and administrative insights

**Technical Implementation:**
• Cross-Platform: Mobile (Flutter) and web (React) applications with synchronized functionality
• Cloud Infrastructure: Firebase backend ensuring scalability, real-time sync, and remote access
• Hardware Integration: Custom SDK for reliable fingerprint scanner communication
• Data Security: Encryption, authentication protocols, and privacy compliance

3.8 Feasibility Analysis

3.8.1 Technical Feasibility
The system is technically viable using proven technologies: Flutter for mobile development, React for web platform, Firebase for backend services, and fingerprint scanning hardware. This combination ensures cross-platform compatibility, scalability, real-time data synchronization, and secure cloud infrastructure.

3.8.2 Economic Feasibility
Implementation costs include fingerprint hardware (cost-effective), software development, and Firebase cloud services (pay-as-you-go pricing). Long-term benefits include elimination of proxy attendance fraud, reduced administrative overhead, and integration of multiple institutional systems into one platform, resulting in significant cost savings.

3.8.3 Operational Feasibility
The system features an intuitive interface requiring minimal user training. Fingerprint enrollment is quick and simple. The biometric approach eliminates card management, reducing operational complexity. Minimal workflow disruption and seamless integration with UNILAK's institutional processes ensure smooth adoption.

3.8.4 Advantages: Fingerprint vs. NFC
**Fingerprint-Based System Advantages:**
• Unique Identification: Fingerprints identify the actual person, preventing proxy attendance completely
• No Equipment Dependency: Works without cards, phones, or additional devices
• Security: Cannot be lost, stolen, shared, or duplicated
• Accountability: Complete audit trail of who actually attended
• Integrated MIS: Comprehensive institutional management beyond attendance
• Real-Time Analytics: Immediate access to data for decision-making
• Fraud Prevention: Built-in duplicate-scan prevention and matching threshold

**Comparison with UNILAK's Current NFC System:**
• NFC: Card-based → Fingerprint: Person-based
• NFC: Proxy-vulnerable → Fingerprint: Proxy-proof
• NFC: Attendance-only → Fingerprint: Comprehensive MIS
• NFC: Limited reporting → Fingerprint: Real-time analytics
• NFC: Multiple systems → Fingerprint: Unified platform
