import 'dart:convert';

class AttendanceRecord {
  AttendanceRecord({
    required this.id,
    required this.userId,
    required this.userName,
    required this.type,
    required this.timestamp,
    required this.latitude,
    required this.longitude,
  });

  final String id;
  final String userId;
  final String userName;
  final String type;
  final String timestamp;
  final double latitude;
  final double longitude;

  Map<String, dynamic> toJson() => {
        'id': id,
        'userId': userId,
        'userName': userName,
        'type': type,
        'timestamp': timestamp,
        'location': {
          'latitude': latitude,
          'longitude': longitude,
        },
      };

  factory AttendanceRecord.fromJson(Map<String, dynamic> json) {
    final loc = json['location'] as Map<String, dynamic>;
    return AttendanceRecord(
      id: json['id'] as String,
      userId: json['userId'] as String,
      userName: json['userName'] as String,
      type: json['type'] as String,
      timestamp: json['timestamp'] as String,
      latitude: (loc['latitude'] as num).toDouble(),
      longitude: (loc['longitude'] as num).toDouble(),
    );
  }

  static List<AttendanceRecord> listFromJson(String source) {
    final list = jsonDecode(source) as List<dynamic>;
    return list.map((e) => AttendanceRecord.fromJson(Map<String, dynamic>.from(e as Map))).toList();
  }

  static String listToJson(List<AttendanceRecord> records) =>
      jsonEncode(records.map((r) => r.toJson()).toList());
}
