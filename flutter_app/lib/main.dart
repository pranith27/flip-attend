import 'package:flutter/material.dart';

import 'flip_attend_page.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const FlipAttendApp());
}

class FlipAttendApp extends StatelessWidget {
  const FlipAttendApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Flip Attend',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.dark,
        useMaterial3: true,
        scaffoldBackgroundColor: const Color(0xFF0A0A0A),
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF00FF7F),
          brightness: Brightness.dark,
          surface: const Color(0xFF121212),
        ),
        inputDecorationTheme: const InputDecorationTheme(
          border: OutlineInputBorder(),
        ),
      ),
      home: const FlipAttendPage(),
    );
  }
}
