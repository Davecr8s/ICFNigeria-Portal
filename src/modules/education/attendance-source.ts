export interface AttendanceRecord {
  /** Provider registrant id, when the report includes one. */
  registrantId: string | null;
  email: string | null;
  displayName: string;
  joinedAt: Date;
  leftAt: Date;
}

/**
 * Raw join and leave evidence for one session. A Zoom adapter and a CSV import will
 * both implement this. It never decides eligibility: that needs approved rules.
 */
export interface AttendanceSource {
  fetchAttendance(sessionId: string): Promise<AttendanceRecord[]>;
}
