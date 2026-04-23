import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

import '../models/attendance_record.dart';
import '../models/leave_request.dart';
import '../models/user.dart';

class BackendSyncService {
  BackendSyncService({String? baseUrl})
      : _baseUrl = baseUrl ??
            const String.fromEnvironment(
              'BACKEND_URL',
              defaultValue: kIsWeb
                  ? 'http://localhost:4000'
                  : 'http://10.0.2.2:4000',
            );

  final String _baseUrl;

  Uri _uri(String p, [Map<String, String>? q]) =>
      Uri.parse('$_baseUrl$p').replace(queryParameters: q);

  Future<void> upsertUser(User user) async {
    final body = jsonEncode(user.toJson());
    final create = await http.post(
      _uri('/users'),
      headers: {'Content-Type': 'application/json'},
      body: body,
    );
    if (create.statusCode == 201) return;
    await http.patch(
      _uri('/users/${user.id}'),
      headers: {'Content-Type': 'application/json'},
      body: body,
    );
  }

  Future<void> uploadFaceImage(String userId, String filePath) async {
    final req = http.MultipartRequest('POST', _uri('/users/$userId/face-image'));
    req.files.add(await http.MultipartFile.fromPath('image', filePath));
    await req.send();
  }

  Future<void> deleteUser(String userId) async {
    await http.delete(_uri('/users/$userId'));
  }

  Future<void> createAttendance(
    AttendanceRecord record, {
    required String companyName,
  }) async {
    await http.post(
      _uri('/attendance'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        ...record.toJson(),
        'companyName': companyName,
      }),
    );
  }

  Future<void> createLeave(LeaveRequest leave) async {
    await http.post(
      _uri('/leaves'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode(leave.toJson()),
    );
  }

  Future<void> reviewLeave({
    required String leaveId,
    required String status,
    required String reviewedBy,
    required String reviewerCompany,
  }) async {
    await http.patch(
      _uri('/leaves/$leaveId/review'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'status': status,
        'reviewedBy': reviewedBy,
        'reviewerCompany': reviewerCompany,
      }),
    );
  }

  Future<void> createNotification(Map<String, dynamic> body) async {
    await http.post(
      _uri('/notifications'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode(body),
    );
  }

  Future<void> markNotificationsReadAll({
    required String targetUserId,
    required String companyName,
    required String role,
  }) async {
    await http.patch(
      _uri('/notifications/read-all'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'targetUserId': targetUserId,
        'companyName': companyName,
        'role': role,
      }),
    );
  }

  Future<Map<String, dynamic>?> getAdminDashboard(String companyName) async {
    final res = await http.get(
      _uri('/dashboard/admin', {'companyName': companyName}),
    );
    if (res.statusCode >= 200 && res.statusCode < 300) {
      return jsonDecode(res.body) as Map<String, dynamic>;
    }
    return null;
  }

  Future<void> safe(Future<void> Function() fn) async {
    try {
      await fn();
    } catch (e) {
      debugPrint('backend sync skipped: $e');
    }
  }
}
