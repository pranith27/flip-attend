import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:flip_attend/main.dart';

void main() {
  testWidgets('MaterialApp mounts', (WidgetTester tester) async {
    await tester.pumpWidget(const FlipAttendApp());
    expect(find.byType(MaterialApp), findsOneWidget);
  });
}
