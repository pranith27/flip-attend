import 'dart:convert';

class AppNotification {
  AppNotification({
    required this.id,
    required this.targetUserId,
    required this.companyName,
    required this.title,
    required this.body,
    required this.createdAt,
    required this.read,
  });

  final String id;
  final String targetUserId; // user id or "company:<companyName>"
  final String companyName;
  final String title;
  final String body;
  final String createdAt;
  final bool read;

  AppNotification copyWith({bool? read}) {
    return AppNotification(
      id: id,
      targetUserId: targetUserId,
      companyName: companyName,
      title: title,
      body: body,
      createdAt: createdAt,
      read: read ?? this.read,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'targetUserId': targetUserId,
        'companyName': companyName,
        'title': title,
        'body': body,
        'createdAt': createdAt,
        'read': read,
      };

  factory AppNotification.fromJson(Map<String, dynamic> json) {
    return AppNotification(
      id: json['id'] as String,
      targetUserId: json['targetUserId'] as String,
      companyName: (json['companyName'] as String?) ?? 'UNASSIGNED',
      title: json['title'] as String,
      body: json['body'] as String,
      createdAt: json['createdAt'] as String,
      read: (json['read'] as bool?) ?? false,
    );
  }

  static List<AppNotification> listFromJson(String source) {
    final list = jsonDecode(source) as List<dynamic>;
    return list
        .map((e) => AppNotification.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();
  }

  static String listToJson(List<AppNotification> items) =>
      jsonEncode(items.map((n) => n.toJson()).toList());
}
