# Parity Verification Report

## Automated checks run

- `ReadLints` on `App.tsx` and `src/`: pass
- `npx expo export --platform web`: pass (build output generated under `dist/`)
- Active dev server terminal status: no runtime bundling errors after edits

## Runtime parity checks implemented in code

- Auth parity: first admin bootstrap, admin prefix rule, company admin constraints, username+password login
- Face parity: setup requires `front/left/right` captures with pose checks; strict descriptor match to current account only
- Attendance parity: camera capture modal + location overlay + check-in/out gating + success tracking
- Leave parity: date format validation, range validation, submit redirect to home/auth, admin approve/reject
- Profile parity: registered face image shown from first setup capture
- Feature modules parity: dashboard, calendar, my logs, admin overview, schedule, team insights, reports, announcements, support, payroll, tasks, notifications

## Remaining manual validation

- Development build device test for biometric end-to-end (required because Expo Go cannot run native face detector)
- Manual UX validation for each added panel against Flutter visual expectations
