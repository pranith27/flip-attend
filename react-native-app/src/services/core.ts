import { FaceFeatureLite } from '../models/types';

export const STORAGE_KEYS = {
  USERS: 'face_auth_users',
  RECORDS: 'face_auth_records',
  SESSION: 'face_auth_session',
  LEAVES: 'face_auth_leaves',
  NOTIFICATIONS: 'face_auth_notifications',
};

export const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const pad2 = (n: number) => String(n).padStart(2, '0');
export const timeStr = (dt: Date) => `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}:${pad2(dt.getSeconds())}`;
export const dateStr = (dt: Date) => `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;

export function descriptorFromFace(face: FaceFeatureLite): number[] {
  const b = face.bounds;
  const width = Math.max(1, b.size.width);
  const left = b.origin.x;
  const top = b.origin.y;
  const pts = [
    face.leftEyePosition,
    face.rightEyePosition,
    face.noseBasePosition,
    face.leftMouthPosition,
    face.rightMouthPosition,
    face.bottomMouthPosition,
    face.leftEarPosition,
    face.rightEarPosition,
    face.leftCheekPosition,
    face.rightCheekPosition,
  ];
  return pts.flatMap((p) => (p ? [(p.x - left) / width, (p.y - top) / width] : [0, 0]));
}

export function averageDescriptors(list: number[][]): number[] | null {
  if (!list.length) return null;
  const len = list[0].length;
  if (!len || list.some((x) => x.length !== len)) return null;
  const out = Array.from({ length: len }, () => 0);
  for (const d of list) for (let i = 0; i < len; i += 1) out[i] += d[i];
  for (let i = 0; i < len; i += 1) out[i] /= list.length;
  return out;
}

export function compareDescriptors(a: number[], b: number[]): boolean {
  if (!a.length || !b.length || a.length !== b.length) return false;
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum) < 0.78;
}

export function matchesPose(face: FaceFeatureLite | null, pose: 'front' | 'left' | 'right') {
  const yaw = face?.yawAngle ?? 0;
  if (pose === 'front') return Math.abs(yaw) <= 10;
  if (pose === 'left') return yaw >= 14;
  return yaw <= -14;
}

export const validateAdminUsername = (username: string) => username.toLowerCase().startsWith('admin@');

export const isValidDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
