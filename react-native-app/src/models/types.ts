export type Role = 'admin' | 'user';

export type ViewMode =
  | 'login'
  | 'admin-signup'
  | 'register'
  | 'setup'
  | 'auth'
  | 'profile'
  | 'members'
  | 'logs'
  | 'leave'
  | 'leave-review'
  | 'dashboard'
  | 'calendar'
  | 'my-logs'
  | 'admin-overview'
  | 'schedule'
  | 'team-insights'
  | 'reports'
  | 'announcements'
  | 'support'
  | 'payroll'
  | 'tasks'
  | 'notifications';

export type EventType = 'check-in' | 'check-out';
export type MessageType = 'success' | 'error';

export type Point = { x: number; y: number };

export type FaceFeatureLite = {
  bounds: { origin: Point; size: { width: number; height: number } };
  leftEyePosition?: Point;
  rightEyePosition?: Point;
  noseBasePosition?: Point;
  leftMouthPosition?: Point;
  rightMouthPosition?: Point;
  bottomMouthPosition?: Point;
  leftEarPosition?: Point;
  rightEarPosition?: Point;
  leftCheekPosition?: Point;
  rightCheekPosition?: Point;
  yawAngle?: number;
};

export type User = {
  id: string;
  name: string;
  username: string;
  email: string;
  password?: string;
  role: Role;
  companyName: string;
  department?: string;
  designation?: string;
  shiftStart?: string;
  shiftEnd?: string;
  faceImageUri?: string;
  faceDescriptor: number[];
};

export type AttendanceRecord = {
  id: string;
  userId: string;
  userName: string;
  type: EventType;
  timestamp: string;
  location: { latitude: number; longitude: number };
};

export type LeaveRequest = {
  id: string;
  employeeId: string;
  employeeName: string;
  companyName: string;
  fromDate: string;
  toDate: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
};

export type AppNotification = {
  id: string;
  companyName: string;
  targetUserId?: string;
  title: string;
  message: string;
  createdAt: string;
  readBy: string[];
};

export type CaptureResult = {
  descriptor: number[] | null;
  uri?: string;
  face: FaceFeatureLite | null;
};
