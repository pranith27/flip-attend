# Flutter -> React Native Parity Checklist

This checklist maps Flutter source behavior to React Native target implementation files.

## Source files

- `flutter_app/lib/flip_attend_page.dart`
- `flutter_app/lib/flip_attend_model.dart`
- `flutter_app/lib/services/face_auth_service.dart`
- `flutter_app/lib/models/*.dart`

## Target files

- `react-native-app/App.tsx`
- `react-native-app/src/models/*`
- `react-native-app/src/services/*`
- `react-native-app/src/state/*`
- `react-native-app/src/screens/*`

## Feature map

- [x] Auth flow parity (login, signup, admin signup, first-admin bootstrap)
- [x] Role access parity (admin and employee view/permission gates)
- [x] Face setup parity (front/left/right pose registration)
- [x] Face auth parity (strict current-user descriptor match only)
- [x] Capture UX parity (camera switch, overlay, capture/cancel, retry hints)
- [x] Attendance parity (check-in/out gating, success state, record persistence)
- [x] Leave parity (validation, employee submit, admin review)
- [x] Profile parity (registered face and user data visibility)
- [x] Notifications parity (local model, read/unread state, visibility)
- [x] Extra modules parity (dashboard, calendar, my logs, schedule, team insights, reports, announcements, support, payroll, tasks)

## Verification checklist

- [x] Lint clean on edited files
- [x] Type check clean
- [x] Expo Go fallback does not crash face modules
- [ ] Development build biometric flow passes end-to-end
