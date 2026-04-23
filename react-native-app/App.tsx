import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { CameraType, CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  Image,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AppNotification,
  AttendanceRecord,
  CaptureResult,
  EventType,
  FaceFeatureLite,
  LeaveRequest,
  MessageType,
  Role,
  User,
  ViewMode,
} from './src/models/types';
import {
  STORAGE_KEYS,
  averageDescriptors,
  compareDescriptors,
  dateStr,
  descriptorFromFace,
  isValidDate,
  matchesPose,
  timeStr,
  uid,
  validateAdminUsername,
} from './src/services/core';

function FlipAttendApp() {
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [locationPermission, requestLocationPermission] = Location.useForegroundPermissions();
  const cameraRef = useRef<CameraView | null>(null);
  const { width, height } = useWindowDimensions();
  const isWide = width > 900;
  const insets = useSafeAreaInsets();

  const [boot, setBoot] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [msg, setMsg] = useState<{ type: MessageType; text: string } | null>(null);
  const [now, setNow] = useState(new Date());

  const [users, setUsers] = useState<User[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [mode, setMode] = useState<ViewMode>('login');

  // forms
  const [suCompany, setSuCompany] = useState('');
  const [suName, setSuName] = useState('');
  const [suUsername, setSuUsername] = useState('');
  const [suEmail, setSuEmail] = useState('');
  const [suPassword, setSuPassword] = useState('');
  const [suRole, setSuRole] = useState<Role>('user');

  const [liUsername, setLiUsername] = useState('');
  const [liPassword, setLiPassword] = useState('');

  // leave form
  const [leaveFrom, setLeaveFrom] = useState('');
  const [leaveTo, setLeaveTo] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  // capture modal
  const [captureOpen, setCaptureOpen] = useState(false);
  const [faceModuleReady, setFaceModuleReady] = useState(false);
  const [captureTitle, setCaptureTitle] = useState('');
  const [captureResolve, setCaptureResolve] = useState<null | ((d: CaptureResult | null) => void)>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [captureBusy, setCaptureBusy] = useState(false);
  const [captureHint, setCaptureHint] = useState<string | null>(null);
  const [captureFacing, setCaptureFacing] = useState<CameraType>('front');
  const [lastActionMeta, setLastActionMeta] = useState<{ type: EventType; timestamp: string; address: string } | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') {
      setFaceModuleReady(false);
      return;
    }
    // Expo Go does not include expo-face-detector native module.
    const inExpoGo = Constants.appOwnership === 'expo';
    setFaceModuleReady(!inExpoGo);
  }, []);

  useEffect(() => {
    (async () => {
      const [u, r, s, l, n] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.USERS),
        AsyncStorage.getItem(STORAGE_KEYS.RECORDS),
        AsyncStorage.getItem(STORAGE_KEYS.SESSION),
        AsyncStorage.getItem(STORAGE_KEYS.LEAVES),
        AsyncStorage.getItem(STORAGE_KEYS.NOTIFICATIONS),
      ]);
      const loadedUsers = u ? (JSON.parse(u) as User[]) : [];
      const loadedRecords = r ? (JSON.parse(r) as AttendanceRecord[]) : [];
      const loadedLeaves = l ? (JSON.parse(l) as LeaveRequest[]) : [];
      const loadedNotifications = n ? (JSON.parse(n) as AppNotification[]) : [];
      const session = s ? (JSON.parse(s) as User) : null;
      setUsers(loadedUsers);
      setRecords(loadedRecords);
      setLeaves(loadedLeaves);
      setNotifications(loadedNotifications);
      setCurrentUser(session);
      if (session) setMode(session.faceDescriptor?.length ? 'auth' : 'setup');
      setBoot(false);
    })();
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
  }, [users]);
  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(records));
  }, [records]);
  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.LEAVES, JSON.stringify(leaves));
  }, [leaves]);
  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(notifications));
  }, [notifications]);
  useEffect(() => {
    if (currentUser) AsyncStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(currentUser));
    else AsyncStorage.removeItem(STORAGE_KEYS.SESSION);
  }, [currentUser]);

  const isAdmin = currentUser?.role === 'admin';

  const companyUsers = useMemo(() => {
    if (!currentUser) return [];
    if (isAdmin) return users.filter((u) => u.companyName === currentUser.companyName);
    return users.filter((u) => u.id === currentUser.id);
  }, [users, currentUser, isAdmin]);

  const visibleRecords = useMemo(() => {
    if (!currentUser) return [];
    if (isAdmin) {
      const ids = new Set(users.filter((u) => u.companyName === currentUser.companyName).map((u) => u.id));
      return records.filter((r) => ids.has(r.userId));
    }
    return records.filter((r) => r.userId === currentUser.id);
  }, [records, users, currentUser, isAdmin]);

  const visibleLeaves = useMemo(() => {
    if (!currentUser) return [];
    if (isAdmin) return leaves.filter((l) => l.companyName === currentUser.companyName);
    return leaves.filter((l) => l.employeeId === currentUser.id);
  }, [leaves, currentUser, isAdmin]);

  const currentStatus = useMemo(() => {
    if (!currentUser) return null;
    return records.find((r) => r.userId === currentUser.id)?.type ?? null;
  }, [records, currentUser]);

  const visibleNotifications = useMemo(() => {
    if (!currentUser) return [];
    return notifications.filter(
      (n) => n.companyName === currentUser.companyName && (!n.targetUserId || n.targetUserId === currentUser.id),
    );
  }, [notifications, currentUser]);

  const ensurePermissions = async () => {
    if (!cameraPermission?.granted) {
      const c = await requestCameraPermission();
      if (!c.granted) return false;
    }
    if (!locationPermission?.granted) {
      const l = await requestLocationPermission();
      if (!l.granted) return false;
    }
    return true;
  };

  const takePicture = async () => {
    const cam = cameraRef.current;
    if (!cam) return null;
    if (!cameraReady) return null;
    return (cam as any).takePictureAsync({ quality: 0.85, skipProcessing: true });
  };

  const detectFaces = async (uri: string): Promise<FaceFeatureLite[]> => {
    // Expo Go cannot load expo-face-detector native module.
    // We dynamically import and gracefully degrade instead of crashing.
    if (Platform.OS === 'web') {
      setFaceModuleReady(false);
      return [];
    }
    try {
      const modulesCore = await import('expo-modules-core');
      if (!(modulesCore as any).NativeModulesProxy?.ExpoFaceDetector) {
        setFaceModuleReady(false);
        return [];
      }
      const FaceDetector = await import('expo-face-detector');
      const result = await FaceDetector.detectFacesAsync(uri, {
        mode: FaceDetector.FaceDetectorMode.accurate,
        detectLandmarks: FaceDetector.FaceDetectorLandmarks.all,
        runClassifications: FaceDetector.FaceDetectorClassifications.none,
        minDetectionInterval: 100,
        tracking: false,
      });
      setFaceModuleReady(true);
      return (result.faces as FaceFeatureLite[]) ?? [];
    } catch {
      setFaceModuleReady(false);
      return [];
    }
  };

  const captureOnce = async (): Promise<CaptureResult> => {
    const photo = await takePicture();
    if (!photo?.uri) return { descriptor: null as number[] | null, uri: undefined as string | undefined, face: null as FaceFeatureLite | null };
    const faces = await detectFaces(photo.uri);
    if (!faces.length) return { descriptor: null, uri: photo.uri as string, face: null };
    return { descriptor: descriptorFromFace(faces[0]), uri: photo.uri as string, face: faces[0] };
  };

  const openCapture = (title: string) =>
    new Promise<CaptureResult | null>((resolve) => {
      setCaptureTitle(title);
      setCaptureHint(null);
      setCaptureBusy(false);
      setCameraReady(false);
      setCaptureFacing('front');
      setCaptureResolve(() => resolve);
      setCaptureOpen(true);
    });

  const setSession = (u: User | null) => {
    setCurrentUser(u);
    if (!u) setMode('login');
    else setMode(u.faceDescriptor?.length ? 'auth' : 'setup');
  };

  const signup = () => {
    const firstRun = users.length === 0;
    const role: Role = firstRun ? 'admin' : suRole;
    if (!suCompany || !suName || !suUsername || !suEmail || !suPassword) return setMsg({ type: 'error', text: 'MISSING DATA' });
    if (role === 'admin' && !validateAdminUsername(suUsername)) return setMsg({ type: 'error', text: 'ADMIN ID MUST START WITH admin@' });
    if (users.some((u) => u.username === suUsername)) return setMsg({ type: 'error', text: 'USERNAME TAKEN' });
    if (users.some((u) => u.email === suEmail)) return setMsg({ type: 'error', text: 'EMAIL ALREADY REGISTERED' });

    const user: User = {
      id: uid(),
      name: suName,
      username: suUsername,
      email: suEmail,
      password: suPassword,
      role,
      companyName: suCompany,
      department: '',
      designation: '',
      shiftStart: '09:30',
      shiftEnd: '18:30',
      faceDescriptor: [],
    };
    setUsers((prev) => [...prev, user]);
    setSession(user);
    setMsg({ type: 'success', text: `ACCOUNT CREATED: ${user.name}` });
  };

  const notify = (title: string, message: string, targetUserId?: string) => {
    if (!currentUser) return;
    setNotifications((prev) => [
      {
        id: uid(),
        companyName: currentUser.companyName,
        targetUserId,
        title,
        message,
        createdAt: new Date().toISOString(),
        readBy: [],
      },
      ...prev,
    ]);
  };

  const adminSignup = () => {
    // Replicates Flutter "New Admin Enrollment" from Admin Login screen
    if (!suCompany || !suName || !suUsername || !suEmail || !suPassword) return setMsg({ type: 'error', text: 'MISSING DATA' });
    const companyHasAdmin = users.some(
      (u) => u.role === 'admin' && u.companyName.trim().toLowerCase() === suCompany.trim().toLowerCase(),
    );
    if (companyHasAdmin && currentUser?.role !== 'admin') {
      return setMsg({ type: 'error', text: 'ONLY ADMIN CAN CREATE NEW ADMINS FOR THIS COMPANY' });
    }
    if (!validateAdminUsername(suUsername)) return setMsg({ type: 'error', text: 'ADMIN ID MUST START WITH admin@' });
    if (users.some((u) => u.username === suUsername)) return setMsg({ type: 'error', text: 'USERNAME TAKEN' });
    if (users.some((u) => u.email === suEmail)) return setMsg({ type: 'error', text: 'EMAIL ALREADY REGISTERED' });

    const user: User = {
      id: uid(),
      name: suName,
      username: suUsername,
      email: suEmail,
      password: suPassword,
      role: 'admin',
      companyName: suCompany,
      department: '',
      designation: '',
      shiftStart: '09:30',
      shiftEnd: '18:30',
      faceDescriptor: [],
    };
    setUsers((prev) => [...prev, user]);
    setSession(user);
    setMsg({ type: 'success', text: `ACCOUNT CREATED: ${user.name}` });
  };

  const login = (adminOnly: boolean) => {
    if (!liUsername || !liPassword) return setMsg({ type: 'error', text: 'USERNAME & PASSWORD REQUIRED' });
    const user = users.find((u) => u.username === liUsername && u.password === liPassword);
    if (!user) return setMsg({ type: 'error', text: 'INVALID CREDENTIALS' });
    if (adminOnly && user.role !== 'admin') return setMsg({ type: 'error', text: 'RESTRICTED: ADMINS ONLY' });
    setSession(user);
    setMsg({ type: 'success', text: `WELCOME BACK, ${user.name}` });
  };

  const enrollCreate = () => {
    if (!currentUser) return;
    if (suRole === 'admin' && !validateAdminUsername(suUsername)) return setMsg({ type: 'error', text: 'ADMIN ID MUST START WITH admin@' });
    if (!suCompany) setSuCompany(currentUser.companyName);
    signup();
  };

  const registerFace = async () => {
    if (!currentUser || processing) return;
    setProcessing(true);
    try {
      if (!(await ensurePermissions())) return setMsg({ type: 'error', text: 'PERMISSION REQUIRED' });
      if (!faceModuleReady) {
        setMsg({ type: 'error', text: 'FACE MODULE NOT AVAILABLE IN EXPO GO. USE DEV BUILD.' });
        Alert.alert('Face module', 'Face recognition is not available in Expo Go. Run a development build with `npm run android` (expo run:android).');
        return;
      }
      const steps: Array<{ pose: 'front' | 'left' | 'right'; label: string }> = [
        { pose: 'front', label: 'LOOK STRAIGHT' },
        { pose: 'left', label: 'TURN SLIGHTLY LEFT' },
        { pose: 'right', label: 'TURN SLIGHTLY RIGHT' },
      ];
      const captures: number[][] = [];
      let faceImageUri: string | undefined;
      for (const step of steps) {
        setMsg({ type: 'success', text: `FACE SETUP: ${step.label}` });
        // Prompt user per-pose; allow retries instead of failing immediately
        // eslint-disable-next-line no-constant-condition
        while (true) {
          const captured = await openCapture(`FACE SETUP: ${step.label}`);
          if (!captured) {
            setMsg({ type: 'error', text: 'CAPTURE CANCELLED' });
            return;
          }
          const { descriptor, uri, face } = captured;
          if (!faceImageUri) faceImageUri = uri;
          if (descriptor && matchesPose(face, step.pose)) {
            captures.push(descriptor);
            break;
          }
          setMsg({ type: 'error', text: 'POSE NOT DETECTED. TRY AGAIN.' });
        }
      }
      const merged = averageDescriptors(captures);
      if (!merged) return setMsg({ type: 'error', text: 'SCAN FAILED' });
      const updated = { ...currentUser, faceDescriptor: merged, faceImageUri };
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setSession(updated);
      setMsg({ type: 'success', text: 'FACE ID REGISTERED' });
    } finally {
      setProcessing(false);
    }
  };

  const handleAuth = async (type: EventType) => {
    if (processing) return;
    setProcessing(true);
    try {
      if (!(await ensurePermissions())) return setMsg({ type: 'error', text: 'PERMISSION REQUIRED' });
      if (!faceModuleReady) {
        setMsg({ type: 'error', text: 'FACE MODULE NOT AVAILABLE IN EXPO GO. USE DEV BUILD.' });
        Alert.alert('Face module', 'Face recognition is not available in Expo Go. Run a development build with `npm run android` (expo run:android).');
        return;
      }
      const captured = await openCapture(type === 'check-in' ? 'CHECK IN SCAN' : 'CHECK OUT SCAN');
      if (!captured?.descriptor || !currentUser?.faceDescriptor?.length) return setMsg({ type: 'error', text: 'SCAN FAILED' });
      const isMatch = compareDescriptors(captured.descriptor, currentUser.faceDescriptor);
      if (!isMatch) return setMsg({ type: 'error', text: 'IDENTITY MISMATCH' });
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const reverse = await Location.reverseGeocodeAsync({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      });
      const top = reverse[0];
      const address = top
        ? [top.name, top.street, top.city, top.region].filter(Boolean).join(', ')
        : `LAT: ${loc.coords.latitude.toFixed(4)}, LNG: ${loc.coords.longitude.toFixed(4)}`;
      const ts = new Date();
      const rec: AttendanceRecord = {
        id: uid(),
        userId: currentUser.id,
        userName: currentUser.name,
        type,
        timestamp: ts.toISOString(),
        location: { latitude: loc.coords.latitude, longitude: loc.coords.longitude },
      };
      setRecords((prev) => [rec, ...prev]);
      notify('ATTENDANCE', `${currentUser.name} ${type === 'check-in' ? 'checked in' : 'checked out'} at ${timeStr(ts)}.`);
      setLastActionMeta({ type, timestamp: ts.toISOString(), address });
      const tStr = timeStr(ts);
      const dStr = dateStr(ts);
      const locStr = address;
      setMsg({ type: 'success', text: type === 'check-in' ? `SUCCESS: YOU HAVE CHECKED IN AT ${tStr}` : `SUCCESS: YOU HAVE CHECKED OUT AT ${tStr}` });
      Alert.alert('AUTHENTICATION SUCCESSFUL', `User: ${currentUser.name}\nAction: ${type.toUpperCase()}\nDate: ${dStr}\nTime: ${tStr}\nLocation: ${locStr}`);
    } catch {
      setMsg({ type: 'error', text: 'LOCATION ACCESS REQUIRED' });
    } finally {
      setProcessing(false);
    }
  };

  const updateUser = (updated: User) => {
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    if (currentUser?.id === updated.id) setCurrentUser(updated);
    setMsg({ type: 'success', text: `UPDATED: ${updated.name}` });
  };

  const deleteUser = (userId: string) => {
    setUsers((prev) => prev.filter((u) => u.id !== userId));
    setMsg({ type: 'success', text: 'USER DELETED' });
  };

  const purgeRecords = () => setRecords([]);

  const submitLeave = () => {
    if (!currentUser) return;
    if (!leaveFrom || !leaveTo || !leaveReason) return setMsg({ type: 'error', text: 'MISSING DATA' });
    if (!isValidDate(leaveFrom) || !isValidDate(leaveTo)) return setMsg({ type: 'error', text: 'INVALID DATE FORMAT' });
    if (new Date(`${leaveTo}T00:00:00`).getTime() < new Date(`${leaveFrom}T00:00:00`).getTime()) {
      return setMsg({ type: 'error', text: 'INVALID DATE RANGE' });
    }
    const req: LeaveRequest = {
      id: uid(),
      employeeId: currentUser.id,
      employeeName: currentUser.name,
      companyName: currentUser.companyName,
      fromDate: leaveFrom,
      toDate: leaveTo,
      reason: leaveReason,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    setLeaves((prev) => [req, ...prev]);
    setLeaveFrom('');
    setLeaveTo('');
    setLeaveReason('');
    setMsg({ type: 'success', text: 'LEAVE APPLIED' });
    notify('LEAVE REQUEST', `${currentUser.name} applied leave from ${leaveFrom} to ${leaveTo}.`);
    setMode('auth');
  };

  const reviewLeave = (id: string, status: 'approved' | 'rejected') => {
    const reviewed = leaves.find((l) => l.id === id);
    setLeaves((prev) => prev.map((l) => (l.id === id ? { ...l, status } : l)));
    if (reviewed) notify('LEAVE UPDATE', `Your leave request has been ${status}.`, reviewed.employeeId);
    setMsg({ type: 'success', text: `LEAVE ${status.toUpperCase()}` });
  };

  const markNotificationRead = (id: string) => {
    if (!currentUser) return;
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, readBy: [...new Set([...n.readBy, currentUser.id])] } : n)));
  };

  const logout = () => setSession(null);

  if (boot) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.center}>
          <Text style={styles.title}>INITIALIZING ENGINE</Text>
        </View>
      </SafeAreaView>
    );
  }

  const showCamera = false;
  const camHeight = Math.max(170, Math.min(280, height * 0.38));

  const content = (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 24 : 0}
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.form, { paddingBottom: Math.max(24, insets.bottom + 24) }]}
        >
          {!!msg && <Text style={[styles.msg, msg.type === 'error' ? styles.err : styles.ok]}>{msg.text}</Text>}

          {users.length === 0 ? (
            <>
              <Text style={styles.h2}>INITIAL SETUP</Text>
              <Text style={styles.subAccent}>REGISTERING SYSTEM ADMINISTRATOR</Text>
              <View style={styles.notice}><Text style={styles.noticeTxt}>NOTICE: THE FIRST USER REGISTERED WILL BE THE SYSTEM ADMINISTRATOR.</Text></View>
              <Input label="COMPANY NAME" value={suCompany} setValue={setSuCompany} />
              <Input label="FULL NAME" value={suName} setValue={setSuName} />
              <Input label="USERNAME / ID" value={suUsername} setValue={setSuUsername} />
              <Input label="EMAIL ADDRESS" value={suEmail} setValue={setSuEmail} />
              <Input label="PASSWORD" value={suPassword} setValue={setSuPassword} secure />
              <Pressable style={[styles.action, styles.primary]} onPress={signup}><Text style={styles.actionTxt}>CREATE ACCOUNT</Text></Pressable>
            </>
          ) : !currentUser && mode === 'login' ? (
            <>
              <Text style={styles.h2}>ACCESS{'\n'}COMMAND</Text>
              <Input label="USERNAME" value={liUsername} setValue={setLiUsername} />
              <Input label="CREDENTIALS" value={liPassword} setValue={setLiPassword} secure />
              <Pressable style={[styles.action, styles.primary]} onPress={() => login(false)}><Text style={styles.actionTxt}>INITIALIZE SESSION</Text></Pressable>
            </>
          ) : !currentUser && mode === 'admin-signup' ? (
            <>
              <Text style={styles.h2}>CREATE PROFILE</Text>
              <Text style={styles.subAccent}>NEW ADMIN ENROLLMENT</Text>
              <Input label="COMPANY NAME" value={suCompany} setValue={setSuCompany} />
              <Input label="FULL NAME" value={suName} setValue={setSuName} />
              <Input label="ADMIN USERNAME / ID (admin@...)" value={suUsername} setValue={setSuUsername} />
              <Input label="EMAIL ADDRESS" value={suEmail} setValue={setSuEmail} />
              <Input label="PASSWORD" value={suPassword} setValue={setSuPassword} secure />
              <View style={styles.notice}>
                <Text style={styles.noticeTxt}>THIS WILL CREATE AN ADMIN ACCOUNT. AFTER CREATION YOU MUST SET UP FACE ID.</Text>
              </View>
              <Pressable style={[styles.action, styles.primary]} onPress={adminSignup}>
                <Text style={styles.actionTxt}>CREATE ADMIN ACCOUNT</Text>
              </Pressable>
              <Pressable style={[styles.action, { backgroundColor: 'transparent', borderColor: '#333' }]} onPress={() => setMode('login')}>
                <Text style={styles.actionTxtWhite}>BACK TO LOGIN</Text>
              </Pressable>
            </>
          ) : currentUser && isAdmin && mode === 'register' ? (
            <>
              <Text style={styles.h2}>CREATE PROFILE</Text>
              <Text style={styles.subAccent}>ADMINISTRATOR PORTAL</Text>
              <Input label="COMPANY NAME" value={suCompany} setValue={setSuCompany} />
              <Input label="FULL NAME" value={suName} setValue={setSuName} />
              <Input label="USERNAME / ID" value={suUsername} setValue={setSuUsername} />
              <Input label="EMAIL ADDRESS" value={suEmail} setValue={setSuEmail} />
              <Input label="PASSWORD" value={suPassword} setValue={setSuPassword} secure />
              <Text style={styles.label}>ROLE SELECTION</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
                <RoleBtn on={suRole === 'user'} label="EMPLOYEE" onPress={() => setSuRole('user')} />
                <RoleBtn on={suRole === 'admin'} label="ADMIN" onPress={() => setSuRole('admin')} />
              </View>
              <Pressable style={[styles.action, styles.primary]} onPress={enrollCreate}><Text style={styles.actionTxt}>CREATE ACCOUNT</Text></Pressable>
            </>
          ) : currentUser && mode === 'profile' ? (
            <>
              <Text style={styles.h2}>MY{'\n'}PROFILE</Text>
              <Text style={styles.subAccent}>FACE PROFILE AND ACCOUNT DETAILS</Text>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{currentUser.name}</Text>
                <Text style={styles.cardSub}>USER ID: {currentUser.username}</Text>
                <Text style={styles.cardSub}>ROLE: {currentUser.role.toUpperCase()}</Text>
                <Text style={styles.cardSub}>COMPANY: {currentUser.companyName}</Text>
                <Text style={styles.cardSub}>EMAIL: {currentUser.email}</Text>
              </View>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>REGISTERED FACE PHOTO</Text>
                {currentUser.faceImageUri ? (
                  <CameraImagePreview uri={currentUser.faceImageUri} />
                ) : (
                  <Text style={styles.cardSub}>NO FACE PHOTO REGISTERED YET. COMPLETE SECURITY SETUP.</Text>
                )}
              </View>
            </>
          ) : currentUser && isAdmin && mode === 'members' ? (
            <>
              <Text style={styles.h2}>REGISTRY</Text>
              <Text style={styles.subAccent}>SYSTEM IDENTITY MANAGEMENT</Text>
              {companyUsers.map((u) => (
                <MemberCard key={u.id} meId={currentUser.id} user={u} onUpdate={updateUser} onDelete={deleteUser} />
              ))}
            </>
          ) : currentUser && isAdmin && mode === 'logs' ? (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                <Text style={styles.h2}>SYSTEM{'\n'}LOGS</Text>
                <Pressable onPress={() => Alert.alert('Purge', 'Purge all data?', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Purge', style: 'destructive', onPress: purgeRecords },
                ])}><Text style={styles.purge}>PURGE</Text></Pressable>
              </View>
              {visibleRecords.length === 0 ? <Text style={styles.empty}>EMPTY REGISTRY</Text> : visibleRecords.map((r) => <LogCard key={r.id} record={r} />)}
            </>
          ) : currentUser && isAdmin && mode === 'dashboard' ? (
            <>
              <Text style={styles.h2}>ADMIN{'\n'}DASHBOARD</Text>
              <SummaryCard label="TEAM MEMBERS" value={`${companyUsers.length}`} />
              <SummaryCard label="ATTENDANCE LOGS" value={`${visibleRecords.length}`} />
              <SummaryCard label="PENDING LEAVES" value={`${visibleLeaves.filter((l) => l.status === 'pending').length}`} />
            </>
          ) : currentUser && isAdmin && mode === 'admin-overview' ? (
            <>
              <Text style={styles.h2}>ADMIN{'\n'}OVERVIEW</Text>
              <InfoCard title="COMPANY" text={currentUser.companyName} />
              <InfoCard title="ADMINS" text={`${companyUsers.filter((u) => u.role === 'admin').length}`} />
              <InfoCard title="EMPLOYEES" text={`${companyUsers.filter((u) => u.role === 'user').length}`} />
            </>
          ) : currentUser && isAdmin && mode === 'schedule' ? (
            <>
              <Text style={styles.h2}>TEAM{'\n'}SCHEDULE</Text>
              {companyUsers.map((u) => (
                <InfoCard key={u.id} title={u.name} text={`${u.shiftStart || '09:30'} - ${u.shiftEnd || '18:30'}`} />
              ))}
            </>
          ) : currentUser && isAdmin && mode === 'team-insights' ? (
            <>
              <Text style={styles.h2}>TEAM{'\n'}INSIGHTS</Text>
              <InfoCard title="CHECK-IN RATE" text={`${visibleRecords.filter((r) => r.type === 'check-in').length}`} />
              <InfoCard title="CHECK-OUT RATE" text={`${visibleRecords.filter((r) => r.type === 'check-out').length}`} />
              <InfoCard title="TOTAL LEAVE REQUESTS" text={`${visibleLeaves.length}`} />
            </>
          ) : currentUser && isAdmin && mode === 'reports' ? (
            <>
              <Text style={styles.h2}>SYSTEM{'\n'}REPORTS</Text>
              <InfoCard title="TODAY" text={`Records: ${visibleRecords.filter((r) => dateStr(new Date(r.timestamp)) === dateStr(new Date())).length}`} />
              <InfoCard title="MONTH" text={`Leaves: ${visibleLeaves.length}`} />
            </>
          ) : currentUser && isAdmin && mode === 'announcements' ? (
            <>
              <Text style={styles.h2}>ANNOUNCEMENTS</Text>
              <InfoCard title="STATUS" text="Use notifications to broadcast company updates." />
            </>
          ) : currentUser && mode === 'calendar' ? (
            <>
              <Text style={styles.h2}>ATTENDANCE{'\n'}CALENDAR</Text>
              {visibleRecords.slice(0, 14).map((r) => (
                <InfoCard key={r.id} title={`${new Date(r.timestamp).toLocaleDateString()} ${r.type.toUpperCase()}`} text={r.userName} />
              ))}
            </>
          ) : currentUser && mode === 'my-logs' ? (
            <>
              <Text style={styles.h2}>MY{'\n'}LOGS</Text>
              {records.filter((r) => r.userId === currentUser.id).map((r) => <LogCard key={r.id} record={r} />)}
            </>
          ) : currentUser && !isAdmin && mode === 'tasks' ? (
            <>
              <Text style={styles.h2}>MY{'\n'}TASKS</Text>
              <InfoCard title="TASKS" text="Task module parity placeholder: connect with backend/task provider." />
            </>
          ) : currentUser && !isAdmin && mode === 'payroll' ? (
            <>
              <Text style={styles.h2}>PAYROLL</Text>
              <InfoCard title="PAYSLIPS" text="Payroll module parity placeholder: connect with payroll API." />
            </>
          ) : currentUser && mode === 'support' ? (
            <>
              <Text style={styles.h2}>SUPPORT</Text>
              <InfoCard title="HELP" text="For account/camera support, contact your administrator." />
            </>
          ) : currentUser && !isAdmin && mode === 'leave' ? (
            <>
              <Text style={styles.h2}>LEAVE{'\n'}REQUEST</Text>
              <Text style={styles.subAccent}>SUBMIT REQUEST FOR ADMIN APPROVAL</Text>
              <Input label="FROM (YYYY-MM-DD)" value={leaveFrom} setValue={setLeaveFrom} />
              <Input label="TO (YYYY-MM-DD)" value={leaveTo} setValue={setLeaveTo} />
              <Input label="REASON" value={leaveReason} setValue={setLeaveReason} multiline />
              <Pressable style={[styles.action, styles.primary]} onPress={submitLeave}><Text style={styles.actionTxt}>SUBMIT</Text></Pressable>
              <Text style={[styles.subAccent, { marginTop: 18 }]}>MY REQUESTS</Text>
              {visibleLeaves.map((l) => <LeaveCard key={l.id} leave={l} />)}
            </>
          ) : currentUser && isAdmin && mode === 'leave-review' ? (
            <>
              <Text style={styles.h2}>LEAVE{'\n'}REVIEW</Text>
              <Text style={styles.subAccent}>APPROVE OR REJECT REQUESTS</Text>
              {visibleLeaves.map((l) => (
                <LeaveCard key={l.id} leave={l} admin onApprove={() => reviewLeave(l.id, 'approved')} onReject={() => reviewLeave(l.id, 'rejected')} />
              ))}
            </>
          ) : currentUser && mode === 'notifications' ? (
            <>
              <Text style={styles.h2}>NOTIFICATIONS</Text>
              {visibleNotifications.length === 0 ? <Text style={styles.empty}>NO NOTIFICATIONS</Text> : visibleNotifications.map((n) => (
                <NotificationCard key={n.id} notification={n} currentUserId={currentUser.id} onOpen={() => markNotificationRead(n.id)} />
              ))}
            </>
          ) : currentUser && mode === 'auth' ? (
            <>
              <Text style={styles.timeBig}>{timeStr(now)}</Text>
              <Text style={styles.date}>{now.toLocaleDateString()}</Text>
              <Pressable style={[styles.action, styles.primary, currentStatus === 'check-in' && styles.disabled]} disabled={processing || currentStatus === 'check-in'} onPress={() => handleAuth('check-in')}>
                <Text style={styles.actionTxt}>CHECK IN</Text>
              </Pressable>
              <Pressable style={[styles.action, currentStatus !== 'check-in' && styles.disabled]} disabled={processing || currentStatus !== 'check-in'} onPress={() => handleAuth('check-out')}>
                <Text style={styles.actionTxtWhite}>CHECK OUT</Text>
              </Pressable>
              {lastActionMeta && (
                <View style={styles.notice}>
                  <Text style={styles.noticeTxt}>{lastActionMeta.type === 'check-in' ? 'CHECKED IN' : 'CHECKED OUT'}</Text>
                  <Text style={styles.cardSub}>{new Date(lastActionMeta.timestamp).toLocaleString()}</Text>
                  <Text style={styles.cardSub}>{lastActionMeta.address}</Text>
                </View>
              )}
            </>
          ) : currentUser && mode === 'setup' ? (
            <>
              <Text style={styles.h2}>SECURITY{'\n'}SETUP</Text>
              <Text style={styles.subAccent}>ACCOUNT CREATED. FINAL SECURITY STEP REQUIRED:</Text>
              <View style={styles.notice}><Text style={styles.noticeTxt}>CAPTURE YOUR FACE ONCE. THIS PHOTO AND ITS ENCRYPTED FACE TEMPLATE WILL BE USED FOR DAILY CHECK-IN/CHECK-OUT VERIFICATION.</Text></View>
              <Pressable style={[styles.action, styles.primary]} onPress={registerFace} disabled={processing}>
                <Text style={styles.actionTxt}>{processing ? 'SCANNING...' : 'SCAN & ACTIVATE FACE ID'}</Text>
              </Pressable>
            </>
          ) : (
            <Text style={styles.empty}>SELECT A TAB</Text>
          )}
        </ScrollView>
      </TouchableWithoutFeedback>
    </KeyboardAvoidingView>
  );

  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      <View style={[styles.header, { paddingTop: Math.max(12, insets.top) }]}>
        <Text style={styles.logo}>FLIP ATTEND</Text>
        <View style={styles.nav}>
          {!currentUser ? (
            <>
              <NavBtn active={mode === 'login'} label="LOGIN" onPress={() => setMode('login')} />
              <NavBtn active={mode === 'admin-signup'} label="ADMIN SIGNUP" onPress={() => setMode('admin-signup')} />
            </>
          ) : (
            <>
              <NavBtn active={mode === 'auth'} label="BIOMETRIC" onPress={() => setMode('auth')} />
              <NavBtn active={mode === 'profile'} label="PROFILE" onPress={() => setMode('profile')} />
              <NavBtn active={mode === 'notifications'} label="NOTIFY" onPress={() => setMode('notifications')} />
              <NavBtn active={mode === 'calendar'} label="CALENDAR" onPress={() => setMode('calendar')} />
              {!isAdmin && <NavBtn active={mode === 'my-logs'} label="MY LOGS" onPress={() => setMode('my-logs')} />}
              {!isAdmin && <NavBtn active={mode === 'tasks'} label="TASKS" onPress={() => setMode('tasks')} />}
              {!isAdmin && <NavBtn active={mode === 'payroll'} label="PAYROLL" onPress={() => setMode('payroll')} />}
              <NavBtn active={mode === 'support'} label="SUPPORT" onPress={() => setMode('support')} />
              {isAdmin && <NavBtn active={mode === 'register'} label="ENROLL" onPress={() => setMode('register')} />}
              {isAdmin && <NavBtn active={mode === 'members'} label="MEMBERS" onPress={() => setMode('members')} />}
              {isAdmin && <NavBtn active={mode === 'logs'} label="LOGS" onPress={() => setMode('logs')} />}
              {isAdmin && <NavBtn active={mode === 'dashboard'} label="DASHBOARD" onPress={() => setMode('dashboard')} />}
              {isAdmin && <NavBtn active={mode === 'admin-overview'} label="OVERVIEW" onPress={() => setMode('admin-overview')} />}
              {isAdmin && <NavBtn active={mode === 'schedule'} label="SCHEDULE" onPress={() => setMode('schedule')} />}
              {isAdmin && <NavBtn active={mode === 'team-insights'} label="INSIGHTS" onPress={() => setMode('team-insights')} />}
              {isAdmin && <NavBtn active={mode === 'reports'} label="REPORTS" onPress={() => setMode('reports')} />}
              {isAdmin && <NavBtn active={mode === 'announcements'} label="ANNOUNCE" onPress={() => setMode('announcements')} />}
              {!isAdmin && <NavBtn active={mode === 'leave'} label="LEAVE" onPress={() => setMode('leave')} />}
              {isAdmin && <NavBtn active={mode === 'leave-review'} label="LEAVES" onPress={() => setMode('leave-review')} />}
              <NavBtn label="LOGOUT" danger onPress={logout} />
            </>
          )}
        </View>
      </View>

      {showCamera ? (
        isWide ? (
          <View style={[styles.body, styles.bodyWide]}>
            <View style={[styles.cameraCard, styles.half]}>
              <CameraView
                style={styles.camera}
                facing={'front' as CameraType}
                mirror
                ratio="4:3"
                animateShutter
                onCameraReady={() => setCameraReady(true)}
                onMountError={(e) => {
                  setCameraReady(false);
                  setMsg({ type: 'error', text: e.message || 'CAMERA ERROR' });
                }}
                ref={cameraRef}
              />
            </View>
            <View style={[styles.panel, styles.half]}>
              {!!msg && <Text style={[styles.msg, msg.type === 'error' ? styles.err : styles.ok]}>{msg.text}</Text>}
              {mode === 'setup' ? (
                <>
                  <Text style={styles.h2}>SECURITY{'\n'}SETUP</Text>
                  <Text style={styles.subAccent}>ACCOUNT CREATED. FINAL SECURITY STEP REQUIRED:</Text>
                  <View style={styles.notice}><Text style={styles.noticeTxt}>POSITION YOUR FACE CLEARLY IN THE SCANNER. WE CREATE YOUR BIOMETRIC TEMPLATE FOR CHECK-INS.</Text></View>
                  <Pressable style={[styles.action, styles.primary]} onPress={registerFace} disabled={processing}>
                    <Text style={styles.actionTxt}>{processing ? 'SCANNING...' : 'SCAN & ACTIVATE FACE ID'}</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={styles.timeBig}>{timeStr(now)}</Text>
                  <Text style={styles.date}>{now.toLocaleDateString()}</Text>
                  <Pressable style={[styles.action, styles.primary, currentStatus === 'check-in' && styles.disabled]} disabled={processing || currentStatus === 'check-in'} onPress={() => handleAuth('check-in')}>
                    <Text style={styles.actionTxt}>CHECK IN</Text>
                  </Pressable>
                  <Pressable style={[styles.action, currentStatus !== 'check-in' && styles.disabled]} disabled={processing || currentStatus !== 'check-in'} onPress={() => handleAuth('check-out')}>
                    <Text style={styles.actionTxtWhite}>CHECK OUT</Text>
                  </Pressable>
                </>
              )}
            </View>
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <View style={[styles.cameraCard, { height: camHeight }]}>
              <CameraView
                style={styles.camera}
                facing={'front' as CameraType}
                mirror
                ratio="4:3"
                animateShutter
                onCameraReady={() => setCameraReady(true)}
                onMountError={(e) => {
                  setCameraReady(false);
                  setMsg({ type: 'error', text: e.message || 'CAMERA ERROR' });
                }}
                ref={cameraRef}
              />
            </View>
            <View style={{ flex: 1, padding: 12 }}>
              {!!msg && <Text style={[styles.msg, msg.type === 'error' ? styles.err : styles.ok]}>{msg.text}</Text>}
              {mode === 'setup' ? (
                <>
                  <Text style={[styles.h2, { fontSize: 34, lineHeight: 36 }]}>SECURITY{'\n'}SETUP</Text>
                  <Text style={styles.subAccent}>FINAL SECURITY STEP REQUIRED</Text>
                  <Pressable style={[styles.action, styles.primary]} onPress={registerFace} disabled={processing}>
                    <Text style={styles.actionTxt}>{processing ? 'SCANNING...' : 'SCAN & ACTIVATE FACE ID'}</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={[styles.timeBig, { fontSize: 44 }]}>{timeStr(now)}</Text>
                  <Text style={styles.date}>{now.toLocaleDateString()}</Text>
                  <Pressable style={[styles.action, styles.primary, currentStatus === 'check-in' && styles.disabled]} disabled={processing || currentStatus === 'check-in'} onPress={() => handleAuth('check-in')}>
                    <Text style={styles.actionTxt}>CHECK IN</Text>
                  </Pressable>
                  <Pressable style={[styles.action, currentStatus !== 'check-in' && styles.disabled]} disabled={processing || currentStatus !== 'check-in'} onPress={() => handleAuth('check-out')}>
                    <Text style={styles.actionTxtWhite}>CHECK OUT</Text>
                  </Pressable>
                </>
              )}
            </View>
          </View>
        )
      ) : (
        content
      )}

      <CaptureModal
        open={captureOpen}
        title={captureTitle}
        hint={captureHint}
        ready={cameraReady}
        busy={captureBusy}
        onCancel={() => {
          setCaptureOpen(false);
          setCaptureBusy(false);
          setCaptureHint(null);
          setCameraReady(false);
          captureResolve?.(null);
          setCaptureResolve(null);
        }}
        onCapture={async () => {
          if (captureBusy) return;
          setCaptureBusy(true);
          try {
            if (!cameraReady) {
              setCaptureHint('CAMERA NOT READY. WAIT A SECOND.');
              return;
            }
            const captured = await captureOnce();
            const { descriptor } = captured;
            if (!descriptor) {
              setCaptureHint('NO FACE DETECTED. MOVE CLOSER AND TRY AGAIN.');
              return;
            }
            setCaptureOpen(false);
            captureResolve?.(captured);
            setCaptureResolve(null);
          } finally {
            setCaptureBusy(false);
          }
        }}
        cameraRef={cameraRef}
        facing={captureFacing}
        onToggleFacing={() => setCaptureFacing((prev) => (prev === 'front' ? 'back' : 'front'))}
        onCameraReady={() => setCameraReady(true)}
        onMountError={(message) => {
          setCameraReady(false);
          setCaptureHint(message || 'CAMERA ERROR');
        }}
      />

      <View style={[styles.footer, { paddingBottom: Math.max(10, insets.bottom) }]}>
        <Text style={styles.footerLeft}>FaceAuth v2.1</Text>
        {currentUser && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={styles.dot} />
            <Text style={styles.footerRight}>{`${currentUser.role}: ${currentUser.username}`.toUpperCase()}</Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <FlipAttendApp />
    </SafeAreaProvider>
  );
}

function NavBtn({ label, active, danger, onPress }: { label: string; active?: boolean; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress}>
      <Text style={[styles.navTxt, active && styles.navActive, danger && styles.navDanger]}>{label}</Text>
    </Pressable>
  );
}

function RoleBtn({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.roleBtn, on && styles.roleOn]}>
      <Text style={[styles.roleTxt, on && styles.roleTxtOn]}>{label}</Text>
    </Pressable>
  );
}

function Input({
  label,
  value,
  setValue,
  secure,
  multiline,
}: {
  label: string;
  value: string;
  setValue: (v: string) => void;
  secure?: boolean;
  multiline?: boolean;
}) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        secureTextEntry={secure}
        value={value}
        onChangeText={setValue}
        style={[styles.input, multiline && { height: 110, textAlignVertical: 'top' }]}
        placeholderTextColor="#666"
        multiline={multiline}
      />
    </View>
  );
}

function MemberCard({
  user,
  meId,
  onUpdate,
  onDelete,
}: {
  user: User;
  meId: string;
  onUpdate: (u: User) => void;
  onDelete: (id: string) => void;
}) {
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username);
  const [email, setEmail] = useState(user.email);
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>(user.role);

  const save = () => {
    onUpdate({
      ...user,
      name,
      username,
      email,
      role,
      password: password ? password : user.password,
    });
    setEdit(false);
  };

  return (
    <View style={styles.card}>
      {!edit ? (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={styles.cardTitle}>{user.name}</Text>
            <Text style={[styles.badge, user.role === 'admin' && styles.badgeAdmin]}>{user.role.toUpperCase()}</Text>
          </View>
          <Text style={styles.cardSub}>ID: {user.username} • {user.email}</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <Pressable onPress={() => setEdit(true)}><Text style={styles.link}>EDIT</Text></Pressable>
            {user.id !== meId && (
              <Pressable onPress={() => Alert.alert('Confirm', `DEACTIVATE ${user.name}?`, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: () => onDelete(user.id) },
              ])}><Text style={[styles.link, { color: '#ff6b6b' }]}>DELETE</Text></Pressable>
            )}
          </View>
        </>
      ) : (
        <>
          <Input label="NAME" value={name} setValue={setName} />
          <Input label="LOGIN ID" value={username} setValue={setUsername} />
          <Input label="EMAIL" value={email} setValue={setEmail} />
          <Input label="NEW PASSWORD (OPTIONAL)" value={password} setValue={setPassword} secure />
          <Text style={styles.label}>LEVEL</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            <RoleBtn on={role === 'user'} label="EMPLOYEE" onPress={() => setRole('user')} />
            <RoleBtn on={role === 'admin'} label="ADMIN" onPress={() => setRole('admin')} />
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Pressable style={[styles.smallBtn, styles.primary]} onPress={save}><Text style={styles.smallTxt}>SAVE</Text></Pressable>
            <Pressable style={styles.smallBtn} onPress={() => setEdit(false)}><Text style={styles.smallTxtWhite}>CANCEL</Text></Pressable>
          </View>
        </>
      )}
    </View>
  );
}

function LogCard({ record }: { record: AttendanceRecord }) {
  const dt = new Date(record.timestamp);
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={styles.cardSub}>{dt.toLocaleDateString()}</Text>
        <Text style={[styles.cardSub, { color: record.type === 'check-in' ? '#00FF7F' : '#ffb347' }]}>[{record.type.toUpperCase()}]</Text>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
        <View>
          <Text style={styles.cardTitle}>{record.userName}</Text>
          <Text style={styles.cardSub}>{record.location.latitude.toFixed(4)}, {record.location.longitude.toFixed(4)}</Text>
        </View>
        <Text style={styles.cardSub}>{dt.toLocaleTimeString()}</Text>
      </View>
    </View>
  );
}

function LeaveCard({
  leave,
  admin,
  onApprove,
  onReject,
}: {
  leave: LeaveRequest;
  admin?: boolean;
  onApprove?: () => void;
  onReject?: () => void;
}) {
  const pending = leave.status === 'pending';
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{leave.employeeName} • {leave.status.toUpperCase()}</Text>
      <Text style={styles.cardSub}>{leave.fromDate} to {leave.toDate}</Text>
      <Text style={styles.cardSub}>{leave.reason}</Text>
      {admin && pending && (
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 10 }}>
          <Pressable style={[styles.smallBtn, styles.primary]} onPress={onApprove}><Text style={styles.smallTxt}>APPROVE</Text></Pressable>
          <Pressable style={[styles.smallBtn, { borderColor: '#ff6b6b' }]} onPress={onReject}><Text style={[styles.smallTxtWhite, { color: '#ff6b6b' }]}>REJECT</Text></Pressable>
        </View>
      )}
    </View>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.card}>
      <Text style={styles.subAccent}>{label}</Text>
      <Text style={styles.cardTitle}>{value}</Text>
    </View>
  );
}

function InfoCard({ title, text }: { title: string; text: string }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardSub}>{text}</Text>
    </View>
  );
}

function NotificationCard({
  notification,
  currentUserId,
  onOpen,
}: {
  notification: AppNotification;
  currentUserId: string;
  onOpen: () => void;
}) {
  const read = notification.readBy.includes(currentUserId);
  return (
    <Pressable style={[styles.card, !read && styles.notice]} onPress={onOpen}>
      <Text style={styles.cardTitle}>{notification.title}</Text>
      <Text style={styles.cardSub}>{notification.message}</Text>
      <Text style={styles.cardSub}>{new Date(notification.createdAt).toLocaleString()}</Text>
    </Pressable>
  );
}

function CaptureModal({
  open,
  title,
  hint,
  ready,
  busy,
  onCancel,
  onCapture,
  cameraRef,
  facing,
  onToggleFacing,
  onCameraReady,
  onMountError,
}: {
  open: boolean;
  title: string;
  hint: string | null;
  ready: boolean;
  busy: boolean;
  onCancel: () => void;
  onCapture: () => void;
  cameraRef: { current: CameraView | null };
  facing: CameraType;
  onToggleFacing: () => void;
  onCameraReady: () => void;
  onMountError: (message?: string) => void;
}) {
  const [overlayTime, setOverlayTime] = useState(new Date());
  const [overlayAddress, setOverlayAddress] = useState('Detecting location...');

  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => setOverlayTime(new Date()), 1000);
    (async () => {
      try {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const reverse = await Location.reverseGeocodeAsync({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        });
        const top = reverse[0];
        const address = top
          ? [top.name, top.street, top.city, top.region].filter(Boolean).join(', ')
          : `LAT: ${loc.coords.latitude.toFixed(4)}, LNG: ${loc.coords.longitude.toFixed(4)}`;
        setOverlayAddress(address);
      } catch {
        setOverlayAddress('Location unavailable');
      }
    })();
    return () => clearInterval(t);
  }, [open]);

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>{title}</Text>
          <Text style={styles.modalSub}>POSITION FACE IN FRAME THEN CAPTURE.</Text>
          {!ready && <Text style={styles.modalWarn}>CAMERA INITIALIZING…</Text>}
          {!!hint && <Text style={styles.modalWarn}>{hint}</Text>}
          <View style={styles.modalPreview}>
            <CameraView
              style={styles.camera}
              facing={facing}
              mirror={facing === 'front'}
              animateShutter
              onCameraReady={onCameraReady}
              onMountError={(e) => onMountError(e.message)}
              ref={cameraRef}
            />
            <View style={styles.captureOverlay}>
              <Text style={styles.captureOverlayTxt}>{overlayTime.toLocaleString()}</Text>
              <Text style={styles.captureOverlayTxt}>{overlayAddress}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
            <Pressable style={styles.smallBtn} onPress={onToggleFacing}><Text style={styles.smallTxtWhite}>TURN CAMERA</Text></Pressable>
            <Pressable style={styles.smallBtn} onPress={onCancel}><Text style={styles.smallTxtWhite}>CANCEL</Text></Pressable>
            <Pressable style={[styles.smallBtn, styles.primary, busy && styles.disabled]} onPress={onCapture}>
              <Text style={styles.smallTxt}>{busy ? 'CAPTURING…' : 'CAPTURE'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function CameraImagePreview({ uri }: { uri: string }) {
  return (
    <View style={styles.modalPreview}>
      <Image source={{ uri }} style={{ flex: 1 }} resizeMode="cover" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A0A0A' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { color: '#fff', letterSpacing: 2, fontWeight: '900' },
  logo: { color: '#fff', fontWeight: '900', fontSize: 28 },
  header: { paddingHorizontal: 16, paddingBottom: 12, borderBottomColor: '#222', borderBottomWidth: 1 },
  nav: { flexDirection: 'row', marginTop: 12, gap: 14, flexWrap: 'wrap' },
  navTxt: { color: '#888', fontWeight: '800', fontSize: 12, letterSpacing: 1.5 },
  navActive: { color: '#00FF7F' },
  navDanger: { color: '#ff5c5c' },
  body: { flex: 1, padding: 12, gap: 12 },
  bodyWide: { flexDirection: 'row' },
  half: { flex: 1 },
  cameraCard: { backgroundColor: '#111', borderWidth: 1, borderColor: '#222', borderRadius: 12, overflow: 'hidden' },
  camera: { flex: 1 },
  panel: { backgroundColor: '#0c0c0c', borderWidth: 1, borderColor: '#222', borderRadius: 12, padding: 14 },
  timeBig: { color: '#fff', fontSize: 54, fontWeight: '900' },
  date: { color: '#888', marginBottom: 12 },
  msg: { marginBottom: 12, borderWidth: 1, padding: 10, fontWeight: '800', textAlign: 'center' },
  err: { color: '#ff6b6b', borderColor: '#ff6b6b55', backgroundColor: '#ff6b6b10' },
  ok: { color: '#00FF7F', borderColor: '#00FF7F55', backgroundColor: '#00FF7F10' },
  action: { paddingVertical: 16, borderRadius: 12, borderWidth: 1, borderColor: '#333', marginBottom: 10, alignItems: 'center' },
  primary: { backgroundColor: '#00FF7F', borderColor: '#00FF7F' },
  disabled: { opacity: 0.35 },
  actionTxt: { color: '#000', fontWeight: '900', fontSize: 18, letterSpacing: 0.5 },
  actionTxtWhite: { color: '#fff', fontWeight: '900', fontSize: 22 },
  form: { padding: 16 },
  label: { color: '#888', fontSize: 11, letterSpacing: 2, marginBottom: 6, fontWeight: '800' },
  input: { backgroundColor: '#151515', color: '#fff', borderColor: '#333', borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 14, fontSize: 18, fontWeight: '700' },
  h2: { color: '#fff', fontSize: 42, fontWeight: '900', marginBottom: 10, lineHeight: 44 },
  subAccent: { color: '#00FF7F', fontSize: 10, fontWeight: '900', letterSpacing: 2, marginBottom: 12 },
  notice: { borderWidth: 1, borderColor: '#00FF7F55', backgroundColor: '#00FF7F10', padding: 12, marginBottom: 12 },
  noticeTxt: { color: '#00FF7F', fontSize: 10, fontWeight: '900', letterSpacing: 1.5, lineHeight: 14 },
  badge: { color: '#aaa', backgroundColor: '#333', paddingHorizontal: 8, paddingVertical: 2, fontSize: 10, fontWeight: '900' },
  badgeAdmin: { backgroundColor: '#00FF7F', color: '#000' },
  card: { borderWidth: 1, borderColor: '#222', borderRadius: 12, padding: 14, marginBottom: 12, backgroundColor: '#101010' },
  cardTitle: { color: '#fff', fontWeight: '900', fontSize: 18 },
  cardSub: { color: '#888', marginTop: 6 },
  link: { color: '#00FF7F', fontWeight: '900', letterSpacing: 1.5, fontSize: 10 },
  purge: { color: '#ff6b6b', fontWeight: '900', textDecorationLine: 'underline', letterSpacing: 2 },
  empty: { color: '#666', marginTop: 40, textAlign: 'center', letterSpacing: 3, fontWeight: '800' },
  roleBtn: { flex: 1, borderWidth: 2, borderColor: '#333', paddingVertical: 12, alignItems: 'center' },
  roleOn: { backgroundColor: '#00FF7F', borderColor: '#00FF7F' },
  roleTxt: { color: '#888', fontWeight: '900', fontSize: 10, letterSpacing: 2 },
  roleTxtOn: { color: '#000' },
  smallBtn: { flex: 1, borderWidth: 2, borderColor: '#333', paddingVertical: 12, alignItems: 'center' },
  smallTxt: { color: '#000', fontWeight: '900', letterSpacing: 2, fontSize: 10 },
  smallTxtWhite: { color: '#fff', fontWeight: '900', letterSpacing: 2, fontSize: 10 },
  modalBackdrop: { flex: 1, backgroundColor: '#000000aa', justifyContent: 'center', padding: 16 },
  modalCard: { backgroundColor: '#121212', borderWidth: 1, borderColor: '#222', borderRadius: 12, padding: 14 },
  modalTitle: { color: '#fff', fontWeight: '900', fontSize: 18 },
  modalSub: { color: '#888', marginTop: 6, marginBottom: 10, fontWeight: '700' },
  modalWarn: { color: '#ffb347', fontWeight: '900', letterSpacing: 1.5, fontSize: 10, marginBottom: 10 },
  modalPreview: { height: 340, borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: '#222', backgroundColor: '#111' },
  captureOverlay: { position: 'absolute', left: 8, right: 8, bottom: 8, backgroundColor: '#00000099', borderRadius: 8, padding: 8 },
  captureOverlayTxt: { color: '#fff', fontSize: 10, fontWeight: '700' },

  footer: { paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#222', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  footerLeft: { color: '#666', fontSize: 9, fontWeight: '900', letterSpacing: 2 },
  footerRight: { color: '#00FF7F', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  dot: { width: 6, height: 6, borderRadius: 10, backgroundColor: '#00FF7F' },
});
