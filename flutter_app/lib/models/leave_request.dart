import 'dart:convert';

class LeaveRequest {
  LeaveRequest({
    required this.id,
    required this.employeeId,
    required this.employeeName,
    required this.companyName,
    required this.fromDate,
    required this.toDate,
    required this.reason,
    required this.status,
    required this.createdAt,
    this.reviewedAt,
    this.reviewedBy,
  });

  final String id;
  final String employeeId;
  final String employeeName;
  final String companyName;
  final String fromDate;
  final String toDate;
  final String reason;
  final String status; // pending, approved, rejected
  final String createdAt;
  final String? reviewedAt;
  final String? reviewedBy;

  LeaveRequest copyWith({
    String? status,
    String? reviewedAt,
    String? reviewedBy,
  }) {
    return LeaveRequest(
      id: id,
      employeeId: employeeId,
      employeeName: employeeName,
      companyName: companyName,
      fromDate: fromDate,
      toDate: toDate,
      reason: reason,
      status: status ?? this.status,
      createdAt: createdAt,
      reviewedAt: reviewedAt ?? this.reviewedAt,
      reviewedBy: reviewedBy ?? this.reviewedBy,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'employeeId': employeeId,
        'employeeName': employeeName,
        'companyName': companyName,
        'fromDate': fromDate,
        'toDate': toDate,
        'reason': reason,
        'status': status,
        'createdAt': createdAt,
        'reviewedAt': reviewedAt,
        'reviewedBy': reviewedBy,
      };

  factory LeaveRequest.fromJson(Map<String, dynamic> json) {
    return LeaveRequest(
      id: json['id'] as String,
      employeeId: json['employeeId'] as String,
      employeeName: json['employeeName'] as String,
      companyName: (json['companyName'] as String?) ?? 'UNASSIGNED',
      fromDate: json['fromDate'] as String,
      toDate: json['toDate'] as String,
      reason: json['reason'] as String,
      status: json['status'] as String,
      createdAt: json['createdAt'] as String,
      reviewedAt: json['reviewedAt'] as String?,
      reviewedBy: json['reviewedBy'] as String?,
    );
  }

  static List<LeaveRequest> listFromJson(String source) {
    final list = jsonDecode(source) as List<dynamic>;
    return list
        .map((e) => LeaveRequest.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();
  }

  static String listToJson(List<LeaveRequest> requests) =>
      jsonEncode(requests.map((r) => r.toJson()).toList());
}
