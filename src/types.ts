export interface User {
  id: string;
  username: string;
  email: string;
  password?: string; // Optional for simplified demo
  name: string;
  role: 'admin' | 'user';
  faceDescriptor: number[]; // Store as array for JSON compatibility
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  userName: string;
  type: 'check-in' | 'check-out';
  timestamp: string;
  location: {
    latitude: number;
    longitude: number;
  };
}

export const STORAGE_KEYS = {
  USERS: 'face_auth_users',
  RECORDS: 'face_auth_records',
  SESSION: 'face_auth_session',
};
