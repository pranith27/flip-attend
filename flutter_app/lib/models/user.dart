import 'dart:convert';

class User {
  User({
    required this.id,
    required this.username,
    required this.email,
    required this.name,
    required this.role,
    required this.companyName,
    this.department = '',
    this.designation = '',
    this.shiftStart = '09:30',
    this.shiftEnd = '18:30',
    this.faceImagePath,
    this.password,
    required this.faceDescriptor,
  });

  final String id;
  final String username;
  final String email;
  final String name;
  final String role;
  final String companyName;
  final String department;
  final String designation;
  final String shiftStart;
  final String shiftEnd;
  final String? faceImagePath;
  final String? password;
  final List<double> faceDescriptor;

  bool get hasFace => faceDescriptor.isNotEmpty;

  User copyWith({
    String? id,
    String? username,
    String? email,
    String? name,
    String? role,
    String? companyName,
    String? department,
    String? designation,
    String? shiftStart,
    String? shiftEnd,
    String? faceImagePath,
    String? password,
    List<double>? faceDescriptor,
    bool clearPassword = false,
  }) {
    return User(
      id: id ?? this.id,
      username: username ?? this.username,
      email: email ?? this.email,
      name: name ?? this.name,
      role: role ?? this.role,
      companyName: companyName ?? this.companyName,
      department: department ?? this.department,
      designation: designation ?? this.designation,
      shiftStart: shiftStart ?? this.shiftStart,
      shiftEnd: shiftEnd ?? this.shiftEnd,
      faceImagePath: faceImagePath ?? this.faceImagePath,
      password: clearPassword ? null : (password ?? this.password),
      faceDescriptor: faceDescriptor ?? this.faceDescriptor,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'username': username,
        'email': email,
        'name': name,
        'role': role,
        'companyName': companyName,
        'department': department,
        'designation': designation,
        'shiftStart': shiftStart,
        'shiftEnd': shiftEnd,
        if (faceImagePath != null) 'faceImagePath': faceImagePath,
        if (password != null) 'password': password,
        'faceDescriptor': faceDescriptor,
      };

  factory User.fromJson(Map<String, dynamic> json) {
    final raw = (json['faceDescriptor'] as List?)?.map((e) => (e as num).toDouble()).toList() ?? <double>[];
    // Web app used face-api 128-D embeddings; Flutter uses ML Kit landmarks — incompatible.
    final faceDescriptor = raw.length == 128 ? <double>[] : raw;
    return User(
      id: json['id'] as String,
      username: json['username'] as String,
      email: json['email'] as String,
      name: json['name'] as String,
      role: json['role'] as String,
      companyName: (json['companyName'] as String?) ?? 'UNASSIGNED',
      department: (json['department'] as String?) ?? '',
      designation: (json['designation'] as String?) ?? '',
      shiftStart: (json['shiftStart'] as String?) ?? '09:30',
      shiftEnd: (json['shiftEnd'] as String?) ?? '18:30',
      faceImagePath: json['faceImagePath'] as String?,
      password: json['password'] as String?,
      faceDescriptor: faceDescriptor,
    );
  }

  static List<User> listFromJson(String source) {
    final list = jsonDecode(source) as List<dynamic>;
    return list.map((e) => User.fromJson(Map<String, dynamic>.from(e as Map))).toList();
  }

  static String listToJson(List<User> users) =>
      jsonEncode(users.map((u) => u.toJson()).toList());
}
