import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart' show ChangeNotifier, debugPrint;
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

import 'models/attendance_record.dart';
import 'models/app_notification.dart';
import 'models/leave_request.dart';
import 'models/storage_keys.dart';
import 'models/user.dart';
import 'services/backend_sync_service.dart';
import 'services/face_auth_service.dart';

enum FlipView {
  login,
  signup,
  register,
  registry,
  setup,
  auth,
  dashboard,
  leaveRequest,
  leaveReview,
  calendar,
  myLogs,
  profile,
  adminOverview,
  schedule,
  teamInsights,
  reports,
  announcements,
  support,
  payroll,
  tasks,
}

class Message {
  Message({required this.type, required this.text});
  final String type;
  final String text;
}

class FlipAttendModel extends ChangeNotifier {
  FlipAttendModel(this.face);

  final FaceAuthService face;
  final BackendSyncService backend = BackendSyncService();

  final _uuid = const Uuid();

  bool isBootstrapping = true;
  bool isProcessing = false;
  Map<String, dynamic>? adminDashboardSnapshot;
  List<User> users = [];
  List<AttendanceRecord> records = [];
  List<LeaveRequest> leaveRequests = [];
  List<AppNotification> notifications = [];
  User? currentUser;
  FlipView view = FlipView.login;
  Message? message;
  DateTime currentTime = DateTime.now();

  Timer? _clock;

  void startClock() {
    _clock ??= Timer.periodic(const Duration(seconds: 1), (_) {
      currentTime = DateTime.now();
      notifyListeners();
    });
  }

  @override
  void dispose() {
    _clock?.cancel();
    super.dispose();
  }

  Future<void> bootstrap() async {
    try {
      await face.loadModels();
      final prefs = await SharedPreferences.getInstance();
      final u = prefs.getString(StorageKeys.users);
      final r = prefs.getString(StorageKeys.records);
      final s = prefs.getString(StorageKeys.session);
      final l = prefs.getString(StorageKeys.leaves);
      final n = prefs.getString(StorageKeys.notifications);
      if (u != null && u.isNotEmpty) {
        users = User.listFromJson(u);
      }
      if (r != null && r.isNotEmpty) {
        records = AttendanceRecord.listFromJson(r);
      }
      if (s != null && s.isNotEmpty) {
        try {
          currentUser = User.fromJson(Map<String, dynamic>.from(jsonDecode(s) as Map));
          if (currentUser!.hasFace) {
            view = FlipView.auth;
          } else {
            view = FlipView.setup;
          }
        } catch (_) {
          currentUser = null;
          view = FlipView.login;
        }
      }
      if (l != null && l.isNotEmpty) {
        leaveRequests = LeaveRequest.listFromJson(l);
      }
      if (n != null && n.isNotEmpty) {
        notifications = AppNotification.listFromJson(n);
      }
    } catch (e, st) {
      debugPrint('bootstrap error: $e\n$st');
    } finally {
      isBootstrapping = false;
      notifyListeners();
    }
  }

  Future<void> _persistUsers() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(StorageKeys.users, User.listToJson(users));
    notifyListeners();
  }

  Future<void> _persistRecords() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(StorageKeys.records, AttendanceRecord.listToJson(records));
    notifyListeners();
  }

  Future<void> _persistLeaves() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(StorageKeys.leaves, LeaveRequest.listToJson(leaveRequests));
    notifyListeners();
  }

  Future<void> _persistNotifications() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(StorageKeys.notifications, AppNotification.listToJson(notifications));
    notifyListeners();
  }

  Future<void> _persistSession() async {
    final prefs = await SharedPreferences.getInstance();
    if (currentUser == null) {
      await prefs.remove(StorageKeys.session);
    } else {
      await prefs.setString(StorageKeys.session, jsonEncode(currentUser!.toJson()));
    }
  }

  void clearMessage() {
    message = null;
    notifyListeners();
  }

  void setMessage(Message? m) {
    message = m;
    notifyListeners();
  }

  void setView(FlipView v) {
    view = v;
    notifyListeners();
  }

  Future<void> setSession(User? user) async {
    currentUser = user;
    await _persistSession();
    if (user == null) {
      view = FlipView.login;
    } else if (!user.hasFace) {
      view = FlipView.setup;
    } else {
      view = FlipView.auth;
    }
    notifyListeners();
  }

  bool get isAdmin => currentUser?.role == 'admin';

  List<User> get companyUsers {
    final u = currentUser;
    if (u == null) return const [];
    if (isAdmin) {
      return users.where((x) => x.companyName == u.companyName).toList();
    }
    return users.where((x) => x.id == u.id).toList();
  }

  List<AttendanceRecord> get visibleRecords {
    final u = currentUser;
    if (u == null) return const [];
    if (isAdmin) {
      final companyUserIds =
          users.where((x) => x.companyName == u.companyName).map((x) => x.id).toSet();
      return records.where((r) => companyUserIds.contains(r.userId)).toList();
    }
    return records.where((r) => r.userId == u.id).toList();
  }

  List<LeaveRequest> get visibleLeaves {
    final u = currentUser;
    if (u == null) return const [];
    if (isAdmin) {
      return leaveRequests.where((r) => r.companyName == u.companyName).toList();
    }
    return leaveRequests.where((r) => r.employeeId == u.id).toList();
  }

  List<AppNotification> get visibleNotifications {
    final u = currentUser;
    if (u == null) return const [];
    final companyTarget = 'company:${u.companyName}';
    return notifications
        .where((n) => n.targetUserId == u.id || (isAdmin && n.targetUserId == companyTarget))
        .toList();
  }

  int get pendingLeaveCount =>
      visibleLeaves.where((l) => l.status == 'pending').length;

  int get unreadNotificationCount =>
      visibleNotifications.where((n) => !n.read).length;

  int get totalEmployees {
    if (!isAdmin) return 0;
    final company = currentUser?.companyName;
    if (company == null) return 0;
    return users.where((u) => u.companyName == company && u.role != 'admin').length;
  }

  int get todayCheckins {
    final company = currentUser?.companyName;
    if (company == null) return 0;
    final today = DateTime.now();
    final y = today.year;
    final m = today.month;
    final d = today.day;
    return visibleRecords.where((r) {
      final dt = DateTime.tryParse(r.timestamp)?.toLocal();
      if (dt == null || r.type != 'check-in') return false;
      return dt.year == y && dt.month == m && dt.day == d;
    }).length;
  }

  int get onLeaveToday {
    final today = DateTime.now();
    return visibleLeaves.where((l) {
      if (l.status != 'approved') return false;
      final from = DateTime.tryParse(l.fromDate);
      final to = DateTime.tryParse(l.toDate);
      if (from == null || to == null) return false;
      final start = DateTime(from.year, from.month, from.day);
      final end = DateTime(to.year, to.month, to.day);
      final t = DateTime(today.year, today.month, today.day);
      return !t.isBefore(start) && !t.isAfter(end);
    }).length;
  }

  String? get currentUserStatus {
    final u = currentUser;
    if (u == null) return null;
    for (final r in records) {
      if (r.userId == u.id) return r.type;
    }
    return null;
  }

  Future<void> handleSignup({
    required String name,
    required String username,
    required String email,
    required String password,
    required String role,
    required String companyName,
    bool activateSession = true,
  }) async {
    if (name.isEmpty || username.isEmpty || email.isEmpty || companyName.isEmpty) {
      setMessage(Message(type: 'error', text: 'MISSING DATA'));
      return;
    }
    if (users.any((u) => u.username == username)) {
      setMessage(Message(type: 'error', text: 'USERNAME TAKEN'));
      return;
    }
    if (users.any((u) => u.email == email)) {
      setMessage(Message(type: 'error', text: 'EMAIL ALREADY REGISTERED'));
      return;
    }
    if (role == 'admin' && !username.startsWith('admin@')) {
      setMessage(Message(type: 'error', text: 'ADMIN ID MUST START WITH admin@'));
      return;
    }
    final newUser = User(
      id: _uuid.v4(),
      name: name,
      username: username,
      email: email,
      password: password,
      role: role,
      companyName: companyName,
      department: '',
      designation: role == 'admin' ? 'Administrator' : 'Employee',
      shiftStart: '09:30',
      shiftEnd: '18:30',
      faceDescriptor: const [],
    );
    users = [...users, newUser];
    await _persistUsers();
    await _addNotification(
      targetUserId: newUser.id,
      companyName: newUser.companyName,
      title: 'Account created',
      body: 'Your ${newUser.role} account has been created for ${newUser.companyName}.',
    );
    setMessage(Message(type: 'success', text: 'ACCOUNT CREATED: ${newUser.name}'));
    if (activateSession) {
      await setSession(newUser);
    } else {
      notifyListeners();
    }
    await backend.safe(() => backend.upsertUser(newUser));
  }

  Future<void> handleUpdateUser(User updated) async {
    if (updated.role == 'admin' && !updated.username.startsWith('admin@')) {
      setMessage(Message(type: 'error', text: 'ADMIN ID MUST START WITH admin@'));
      return;
    }
    users = users.map((u) => u.id == updated.id ? updated : u).toList();
    await _persistUsers();
    if (currentUser?.id == updated.id) {
      currentUser = updated;
      await _persistSession();
    }
    setMessage(Message(type: 'success', text: 'UPDATED: ${updated.name}'));
    await backend.safe(() => backend.upsertUser(updated));
  }

  Future<void> handleDeleteUser(String userId) async {
    users = users.where((u) => u.id != userId).toList();
    await _persistUsers();
    setMessage(Message(type: 'success', text: 'USER DELETED'));
    await backend.safe(() => backend.deleteUser(userId));
  }

  Future<void> handleFaceRegistration(
    List<double>? descriptor, {
    String? faceImagePath,
  }) async {
    final u = currentUser;
    if (u == null || descriptor == null) {
      setMessage(Message(type: 'error', text: 'SCAN FAILED'));
      return;
    }
    final updated = u.copyWith(
      faceDescriptor: descriptor,
      faceImagePath: faceImagePath ?? u.faceImagePath,
    );
    users = users.map((e) => e.id == updated.id ? updated : e).toList();
    await _persistUsers();
    await setSession(updated);
    setMessage(Message(type: 'success', text: 'FACE ID REGISTERED'));
    await backend.safe(() => backend.upsertUser(updated));
    if (faceImagePath != null && faceImagePath.isNotEmpty) {
      await backend.safe(() => backend.uploadFaceImage(updated.id, faceImagePath));
    }
  }

  Future<void> handleAuth({
    required List<double>? descriptor,
    required String type,
    required void Function(String title, String body) alert,
  }) async {
    final session = currentUser;
    if (session == null) {
      setMessage(Message(type: 'error', text: 'LOGIN REQUIRED'));
      return;
    }
    if (descriptor == null) {
      setMessage(Message(type: 'error', text: 'FACE NOT CAPTURED PROPERLY'));
      return;
    }
    if (!session.hasFace || !face.compareFaces(descriptor, session.faceDescriptor)) {
      setMessage(Message(type: 'error', text: 'THIS FACE IS NOT REGISTERED FOR YOUR ACCOUNT'));
      alert(
        'Face mismatch',
        'This is not the face registered to your account. Please scan with the registered face.',
      );
      return;
    }

    var perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) {
      perm = await Geolocator.requestPermission();
    }
    if (perm == LocationPermission.deniedForever) {
      setMessage(Message(type: 'error', text: 'LOCATION ACCESS REQUIRED'));
      alert(
        'Location',
        'Location permission is off for this app. Open system settings and allow location, then try again.',
      );
      await Geolocator.openAppSettings();
      return;
    }
    if (perm == LocationPermission.denied) {
      setMessage(Message(type: 'error', text: 'LOCATION ACCESS REQUIRED'));
      alert('Location', 'Location permission is required to save attendance with coordinates.');
      return;
    }

    Position? pos;
    try {
      pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.medium,
          timeLimit: Duration(seconds: 22),
        ),
      );
    } catch (e) {
      debugPrint('getCurrentPosition: $e');
    }
    pos ??= await Geolocator.getLastKnownPosition();

    if (pos == null) {
      setMessage(Message(type: 'error', text: 'LOCATION UNAVAILABLE'));
      alert(
        'Location',
        'Could not read a GPS fix. Try moving near a window, wait a few seconds, or enable high-accuracy mode, then try check-in again.',
      );
      return;
    }

    final now = DateTime.now();
    final rec = AttendanceRecord(
      id: _uuid.v4(),
      userId: session.id,
      userName: session.name,
      type: type,
      timestamp: now.toUtc().toIso8601String(),
      latitude: pos.latitude,
      longitude: pos.longitude,
    );
    records = [rec, ...records];
    await _persistRecords();
    await _addNotification(
      targetUserId: session.id,
      companyName: session.companyName,
      title: type == 'check-in' ? 'Check-in success' : 'Check-out success',
      body:
          'Recorded ${type == 'check-in' ? 'check-in' : 'check-out'} at ${TimeOfDayFormatHelper.format(now)}.',
    );

    final timeStr = TimeOfDayFormatHelper.format(now);
    final dateStr =
        '${now.year}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
    final locStr =
        'LAT: ${pos.latitude.toStringAsFixed(4)}, LNG: ${pos.longitude.toStringAsFixed(4)}';

    if (type == 'check-in') {
      setMessage(Message(type: 'success', text: 'SUCCESS: YOU HAVE CHECKED IN AT $timeStr'));
      alert(
        'AUTHENTICATION SUCCESSFUL',
        'User: ${session.name}\nAction: CHECK-IN\nDate: $dateStr\nTime: $timeStr\nLocation: $locStr',
      );
    } else {
      setMessage(Message(type: 'success', text: 'SUCCESS: YOU HAVE CHECKED OUT AT $timeStr'));
      alert(
        'AUTHENTICATION SUCCESSFUL',
        'User: ${session.name}\nAction: CHECK-OUT\nDate: $dateStr\nTime: $timeStr\nLocation: $locStr\n\nSession Terminated.',
      );
    }
    await backend.safe(() => backend.createAttendance(rec, companyName: session.companyName));
  }

  Future<void> purgeRecords() async {
    records = [];
    await _persistRecords();
  }

  Future<void> submitLeaveRequest({
    required DateTime from,
    required DateTime to,
    required String reason,
  }) async {
    final u = currentUser;
    if (u == null) return;
    if (to.isBefore(from)) {
      setMessage(Message(type: 'error', text: 'INVALID DATE RANGE'));
      return;
    }
    if (reason.trim().isEmpty) {
      setMessage(Message(type: 'error', text: 'REASON REQUIRED'));
      return;
    }
    final req = LeaveRequest(
      id: _uuid.v4(),
      employeeId: u.id,
      employeeName: u.name,
      companyName: u.companyName,
      fromDate: from.toIso8601String(),
      toDate: to.toIso8601String(),
      reason: reason.trim(),
      status: 'pending',
      createdAt: DateTime.now().toUtc().toIso8601String(),
    );
    leaveRequests = [req, ...leaveRequests];
    await _persistLeaves();
    final admins = users.where((x) => x.companyName == u.companyName && x.role == 'admin');
    for (final admin in admins) {
      await _addNotification(
        targetUserId: admin.id,
        companyName: u.companyName,
        title: 'Leave request pending',
        body: '${u.name} requested leave from ${req.fromDate.substring(0, 10)} to ${req.toDate.substring(0, 10)}.',
      );
    }
    await _addNotification(
      targetUserId: u.id,
      companyName: u.companyName,
      title: 'Leave submitted',
      body: 'Your leave request was submitted for admin approval.',
    );
    setMessage(Message(type: 'success', text: 'LEAVE REQUEST SUBMITTED'));
    await backend.safe(() => backend.createLeave(req));
  }

  Future<void> reviewLeaveRequest(String requestId, String status) async {
    final reviewer = currentUser;
    if (reviewer == null || reviewer.role != 'admin') return;
    final idx = leaveRequests.indexWhere((r) => r.id == requestId);
    if (idx < 0) return;
    final original = leaveRequests[idx];
    if (original.companyName != reviewer.companyName) return;
    final updated = original.copyWith(
      status: status,
      reviewedAt: DateTime.now().toUtc().toIso8601String(),
      reviewedBy: reviewer.name,
    );
    leaveRequests[idx] = updated;
    await _persistLeaves();
    await _addNotification(
      targetUserId: updated.employeeId,
      companyName: updated.companyName,
      title: 'Leave request $status',
      body: 'Your leave request (${updated.fromDate.substring(0, 10)} to ${updated.toDate.substring(0, 10)}) was $status.',
    );
    setMessage(Message(type: 'success', text: 'LEAVE REQUEST ${status.toUpperCase()}'));
    await backend.safe(() => backend.reviewLeave(
          leaveId: requestId,
          status: status,
          reviewedBy: reviewer.name,
          reviewerCompany: reviewer.companyName,
        ));
  }

  Future<void> markAllNotificationsRead() async {
    final u = currentUser;
    if (u == null) return;
    final companyTarget = 'company:${u.companyName}';
    notifications = notifications
        .map((n) {
          final mine = n.targetUserId == u.id || (isAdmin && n.targetUserId == companyTarget);
          return mine ? n.copyWith(read: true) : n;
        })
        .toList();
    await _persistNotifications();
    await backend.safe(() => backend.markNotificationsReadAll(
          targetUserId: u.id,
          companyName: u.companyName,
          role: u.role,
        ));
  }

  Future<void> _addNotification({
    required String targetUserId,
    required String companyName,
    required String title,
    required String body,
  }) async {
    final item = AppNotification(
      id: _uuid.v4(),
      targetUserId: targetUserId,
      companyName: companyName,
      title: title,
      body: body,
      createdAt: DateTime.now().toUtc().toIso8601String(),
      read: false,
    );
    notifications = [item, ...notifications];
    await _persistNotifications();
    await backend.safe(() => backend.createNotification(item.toJson()));
  }

  Future<void> refreshAdminDashboard() async {
    final u = currentUser;
    if (u == null || u.role != 'admin') return;
    try {
      adminDashboardSnapshot = await backend.getAdminDashboard(u.companyName);
      notifyListeners();
    } catch (e) {
      debugPrint('dashboard fetch failed: $e');
    }
  }
}

class TimeOfDayFormatHelper {
  static String format(DateTime dt) {
    final h = dt.hour.toString().padLeft(2, '0');
    final m = dt.minute.toString().padLeft(2, '0');
    final s = dt.second.toString().padLeft(2, '0');
    return '$h:$m:$s';
  }
}
