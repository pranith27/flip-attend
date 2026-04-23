import 'dart:async';
import 'dart:math' as math;
import 'dart:io';

import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import 'flip_attend_model.dart';
import 'models/attendance_record.dart';
import 'models/leave_request.dart';
import 'models/user.dart';
import 'services/face_auth_service.dart';

class FlipAttendPage extends StatefulWidget {
  const FlipAttendPage({super.key});

  @override
  State<FlipAttendPage> createState() => _FlipAttendPageState();
}

class _FlipAttendPageState extends State<FlipAttendPage> {
  final FaceAuthService _face = FaceAuthService();
  late final FlipAttendModel _model;
  CameraController? _camera;
  bool _scanning = false;
  Future<void> _cameraOp = Future<void>.value();

  @override
  void initState() {
    super.initState();
    _model = FlipAttendModel(_face)..startClock();
    _model.addListener(_onModel);
    unawaited(_model.bootstrap());
  }

  void _onModel() {
    if (mounted) setState(() {});
  }

  Future<void> _queueCameraOp(Future<void> Function() op) {
    _cameraOp = _cameraOp.then((_) => op());
    return _cameraOp;
  }

  Future<void> _openCamera() async {
    if (_camera != null && (_camera?.value.isInitialized ?? false)) return;

    final cams = await availableCameras();
    if (cams.isEmpty) return Future.value();

    CameraDescription cam;

    try {
      cam = cams.firstWhere(
        (c) => c.lensDirection == CameraLensDirection.front,
      );
    } catch (_) {
      cam = cams.first;
    }

    final controller = CameraController(
      cam,
      ResolutionPreset.medium,
      enableAudio: false,
      imageFormatGroup: Platform.isAndroid
          ? ImageFormatGroup.nv21
          : ImageFormatGroup.bgra8888,
    );

    try {
      await controller.initialize();
      if (!mounted) {
        await controller.dispose();
        return;
      }

      _camera = controller;
      setState(() {});
    } catch (_) {
      await controller.dispose();
    }
  }

  Future<void> _closeCamera() async {
    final old = _camera;
    _camera = null;
    if (old != null) {
      try {
        await old.dispose();
      } catch (_) {}
    }
    if (mounted) setState(() {});
  }

  Future<void> _alert(String title, String body) async {
    if (!mounted) return;
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: const Color(0xFF121212),
        title: Text(title, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900)),
        content: Text(body, style: const TextStyle(color: Color(0xFFB0B0B0))),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('OK', style: TextStyle(color: Color(0xFF00FF7F))),
          ),
        ],
      ),
    );
  }

  Future<void> _onRegisterFace() async {
    if (_scanning) return;
    await _queueCameraOp(_openCamera);
    final c = _camera;
    if (c == null || !c.value.isInitialized) {
      _model.setMessage(Message(type: 'error', text: 'HW LINK ERROR'));
      return;
    }
    setState(() => _scanning = true);
    try {
      String? faceImagePath;
      try {
        final pic = await c.takePicture();
        faceImagePath = pic.path;
      } catch (_) {}
      const poseSteps = <({String pose, String label})>[
        (pose: 'front', label: 'LOOK STRAIGHT'),
        (pose: 'left', label: 'TURN SLIGHTLY LEFT'),
        (pose: 'right', label: 'TURN SLIGHTLY RIGHT'),
      ];
      final captures = <List<double>>[];
      for (final step in poseSteps) {
        _model.setMessage(Message(type: 'success', text: 'FACE SETUP: ${step.label}'));
        final d = await _face.getFaceDescriptorForPose(c, pose: step.pose);
        if (d == null) {
          _model.setMessage(
            Message(type: 'error', text: 'FACE NOT CAPTURED PROPERLY. TRY FACE SETUP AGAIN.'),
          );
          return;
        }
        captures.add(d);
        await Future<void>.delayed(const Duration(milliseconds: 250));
      }
      final merged = _face.averageDescriptors(captures);
      await _model.handleFaceRegistration(
        merged,
        faceImagePath: faceImagePath,
      );
    } finally {
      await _queueCameraOp(_closeCamera);
      if (mounted) setState(() => _scanning = false);
    }
  }

  Future<void> _onAuth(String type) async {
    if (_scanning) return;
    await _queueCameraOp(_openCamera);
    final c = _camera;
    if (c == null || !c.value.isInitialized) {
      _model.setMessage(Message(type: 'error', text: 'HW LINK ERROR'));
      return;
    }
    final descriptor = await _showCaptureDialog(
      controller: c,
      title: type == 'check-in' ? 'CHECK IN SCAN' : 'CHECK OUT SCAN',
    );
    if (descriptor == null) {
      await _queueCameraOp(_closeCamera);
      _model.setMessage(Message(type: 'error', text: 'CAPTURE CANCELLED'));
      return;
    }
    setState(() => _scanning = true);
    try {
      await _model.handleAuth(
        descriptor: descriptor,
        type: type,
        alert: _alert,
      );
    } finally {
      await _queueCameraOp(_closeCamera);
      if (mounted) setState(() => _scanning = false);
    }
  }

  Future<List<double>?> _showCaptureDialog({
    required CameraController controller,
    required String title,
  }) async {
    var processing = false;
    return showDialog<List<double>?>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => StatefulBuilder(
        builder: (context, setLocal) {
          Future<void> capture() async {
            if (processing) return;
            setLocal(() => processing = true);
            final d = await _face.getFaceDescriptor(controller);
            if (context.mounted) {
              Navigator.pop(ctx, d);
            }
          }

          return AlertDialog(
            backgroundColor: const Color(0xFF121212),
            title: Text(title, style: const TextStyle(color: Colors.white)),
            content: SizedBox(
              width: 290,
              height: 330,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: CameraPreview(controller),
              ),
            ),
            actions: [
              TextButton(
                onPressed: processing ? null : () => Navigator.pop(ctx, null),
                child: const Text('CANCEL'),
              ),
              ElevatedButton.icon(
                onPressed: processing ? null : capture,
                icon: processing
                    ? const SizedBox(
                        width: 14,
                        height: 14,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.camera_alt_outlined),
                label: Text(processing ? 'CAPTURING...' : 'CAPTURE'),
              ),
            ],
          );
        },
      ),
    );
  }

  @override
  void dispose() {
    _model.removeListener(_onModel);
    _model.dispose();
    _camera?.dispose();
    _face.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_model.isBootstrapping) {
      return const Scaffold(
        backgroundColor: Colors.black,
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              CircularProgressIndicator(color: Color(0xFF00FF7F)),
              SizedBox(height: 16),
              Text(
                'INITIALIZING ENGINE',
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 10,
                  fontWeight: FontWeight.w900,
                  letterSpacing: 3,
                ),
              ),
            ],
          ),
        ),
      );
    }

    return ListenableBuilder(
      listenable: _model,
      builder: (context, _) {
        return Scaffold(
          backgroundColor: const Color(0xFF0A0A0A),
          body: SafeArea(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _Header(model: _model),
                Expanded(child: _Body(model: _model, camera: _camera, scanning: _scanning, onAuth: _onAuth, onRegisterFace: _onRegisterFace)),
                _Footer(model: _model),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.model});
  final FlipAttendModel model;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
      decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: Color(0xFF222222)))),
      child: Row(
        children: [
          if (model.currentUser != null)
            IconButton(
              onPressed: () => model.setView(FlipView.profile),
              icon: const Icon(Icons.account_circle_outlined, color: Colors.white),
              tooltip: 'Profile',
            ),
          Expanded(
            child: GestureDetector(
              onTap: () {
                if (model.currentUser != null && model.view != FlipView.login) {
                  model.setView(FlipView.auth);
                }
              },
              child: const Text(
                'FLIP ATTEND',
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 20,
                  fontWeight: FontWeight.w900,
                  letterSpacing: -0.5,
                ),
              ),
            ),
          ),
          if (model.currentUser != null)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: Text(
                model.currentUser!.companyName.toUpperCase(),
                style: const TextStyle(
                  color: Color(0xFF00FF7F),
                  fontSize: 10,
                  fontWeight: FontWeight.w900,
                  letterSpacing: 1.5,
                ),
              ),
            ),
          if (model.currentUser != null)
            Stack(
              children: [
                IconButton(
                  onPressed: () => _openNotifications(context),
                  icon: const Icon(Icons.notifications_outlined, color: Colors.white),
                ),
                if (model.unreadNotificationCount > 0)
                  Positioned(
                    right: 8,
                    top: 8,
                    child: Container(
                      width: 8,
                      height: 8,
                      decoration: const BoxDecoration(
                        color: Colors.redAccent,
                        shape: BoxShape.circle,
                      ),
                    ),
                  ),
              ],
            ),
          Flexible(
            child: Align(
              alignment: Alignment.centerRight,
              child: _navMenu(context),
            ),
          ),
        ],
      ),
    );
  }

  Widget _navMenu(BuildContext context) {
    final u = model.currentUser;
    if (u == null) {
      if (model.users.isEmpty) {
        return Text(
            'SYSTEM INITIALIZATION',
            style: TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w800,
              letterSpacing: 2,
              color: const Color(0xFF00FF7F).withValues(alpha: 0.9),
            ),
          );
      }
      return Wrap(
        alignment: WrapAlignment.end,
        spacing: 12,
        runSpacing: 8,
        children: [
          _navText('LOGIN', model.view == FlipView.login, () => model.setView(FlipView.login)),
          _navText('SIGN UP', model.view == FlipView.signup, () => model.setView(FlipView.signup)),
        ],
      );
    }
    return TextButton(
      onPressed: () => model.setSession(null),
      child: const Text(
        'LOGOUT',
        style: TextStyle(color: Colors.redAccent, fontSize: 10, fontWeight: FontWeight.w800, letterSpacing: 2),
      ),
    );
  }

  Future<void> _openNotifications(BuildContext context) async {
    await showDialog<void>(
      context: context,
      builder: (ctx) {
        final items = model.visibleNotifications;
        return AlertDialog(
          backgroundColor: const Color(0xFF121212),
          title: const Text('Notifications', style: TextStyle(color: Colors.white)),
          content: SizedBox(
            width: 420,
            child: items.isEmpty
                ? const Text('No notifications yet.', style: TextStyle(color: Color(0xFFBBBBBB)))
                : ListView.builder(
                    shrinkWrap: true,
                    itemCount: items.length,
                    itemBuilder: (context, i) {
                      final n = items[i];
                      return ListTile(
                        title: Text(n.title, style: const TextStyle(color: Colors.white)),
                        subtitle: Text(n.body, style: const TextStyle(color: Color(0xFFB0B0B0))),
                        dense: true,
                      );
                    },
                  ),
          ),
          actions: [
            TextButton(
              onPressed: () async {
                await model.markAllNotificationsRead();
                if (context.mounted) Navigator.pop(ctx);
              },
              child: const Text('MARK ALL READ'),
            ),
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('CLOSE'),
            ),
          ],
        );
      },
    );
  }

  Widget _navText(String label, bool active, VoidCallback onTap) {
    return TextButton(
      onPressed: onTap,
      child: Text(
        label,
        style: TextStyle(
          fontSize: 10,
          fontWeight: FontWeight.w800,
          letterSpacing: 2,
          color: active ? const Color(0xFF00FF7F) : const Color(0xFF888888),
        ),
      ),
    );
  }
}

class _Body extends StatelessWidget {
  const _Body({
    required this.model,
    required this.camera,
    required this.scanning,
    required this.onAuth,
    required this.onRegisterFace,
  });

  final FlipAttendModel model;
  final CameraController? camera;
  final bool scanning;
  final Future<void> Function(String type) onAuth;
  final Future<void> Function() onRegisterFace;

  @override
  Widget build(BuildContext context) {
    final showCamera = camera != null && model.view == FlipView.setup;

    if (showCamera) {
      return LayoutBuilder(
        builder: (context, c) {
          final wide = c.maxWidth >= 900;
          final cam = _CameraPane(camera: camera, scanning: scanning, compact: !wide);
          final content = _ContentPane(
            model: model,
            onAuth: onAuth,
            onRegisterFace: onRegisterFace,
            message: model.message,
            allowExpandedBody: wide,
          );
          if (wide) {
            return Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(flex: 6, child: cam),
                const VerticalDivider(width: 1, color: Color(0xFF222222)),
                Expanded(flex: 4, child: content),
              ],
            );
          }
          final camHeight = math.max(210.0, math.min(350.0, c.maxHeight * 0.5));
          return Column(
            children: [
              SizedBox(height: camHeight, child: cam),
              const Divider(height: 1, color: Color(0xFF222222)),
              Expanded(
                child: _ContentPane(
                  model: model,
                  onAuth: onAuth,
                  onRegisterFace: onRegisterFace,
                  message: model.message,
                  allowExpandedBody: true,
                ),
              ),
            ],
          );
        },
      );
    }

    return _ContentPane(
      model: model,
      onAuth: onAuth,
      onRegisterFace: onRegisterFace,
      message: model.message,
      allowExpandedBody: true,
    );
  }
}

class _CameraPane extends StatelessWidget {
  const _CameraPane({
    required this.camera,
    required this.scanning,
    required this.compact,
  });

  final CameraController? camera;
  final bool scanning;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final c = camera;
    return Container(
      color: const Color(0xFF080808),
      padding: EdgeInsets.all(compact ? 10 : 20),
      child: AspectRatio(
        aspectRatio: 1,
        child: ClipRRect(
          borderRadius: BorderRadius.circular(10),
          child: DecoratedBox(
            decoration: const BoxDecoration(color: Color(0xFF111111)),
            child: c != null && c.value.isInitialized
                ? LayoutBuilder(
                    builder: (context, constraints) {
                      final preview = c.value.previewSize;
                      if (preview == null) {
                        return const SizedBox.shrink();
                      }
                      final previewRatio = preview.height / preview.width;
                      final boxRatio = constraints.maxWidth / constraints.maxHeight;
                      return Stack(
                        fit: StackFit.expand,
                        children: [
                          FittedBox(
                            fit: boxRatio > previewRatio ? BoxFit.fitWidth : BoxFit.fitHeight,
                            child: SizedBox(
                              width: constraints.maxWidth,
                              height: constraints.maxWidth / previewRatio,
                              child: CameraPreview(c),
                            ),
                          ),
                          if (scanning)
                            Container(
                              color: Colors.black26,
                              alignment: Alignment.center,
                              child: const CircularProgressIndicator(
                                color: Color(0xFF00FF7F),
                              ),
                            ),
                        ],
                      );
                    },
                  )
                : const Center(
                    child: Text(
                      'Camera unavailable',
                      style: TextStyle(
                        color: Color(0xFF888888),
                        fontStyle: FontStyle.italic,
                      ),
                    ),
                  ),
          ),
        ),
      ),
    );
  }
}

class _ContentPane extends StatelessWidget {
  const _ContentPane({
    required this.model,
    required this.onAuth,
    required this.onRegisterFace,
    required this.message,
    required this.allowExpandedBody,
  });

  final FlipAttendModel model;
  final Future<void> Function(String type) onAuth;
  final Future<void> Function() onRegisterFace;
  final Message? message;
  final bool allowExpandedBody;

  @override
  Widget build(BuildContext context) {
    final narrow = MediaQuery.sizeOf(context).width < 900;
    final showBack = model.currentUser != null &&
        model.view != FlipView.auth &&
        model.view != FlipView.setup &&
        model.view != FlipView.login;
    return Container(
      color: const Color(0xFF0A0A0A),
      padding: EdgeInsets.symmetric(horizontal: narrow ? 20 : 40, vertical: 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (showBack)
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: () => model.setView(FlipView.auth),
                icon: const Icon(Icons.arrow_back, size: 16),
                label: const Text('BACK'),
              ),
            ),
          if (message != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  border: Border.all(
                    color: message!.type == 'success'
                        ? const Color(0xFF00FF7F).withValues(alpha: 0.3)
                        : Colors.redAccent.withValues(alpha: 0.3),
                  ),
                  color: message!.type == 'success'
                      ? const Color(0xFF00FF7F).withValues(alpha: 0.08)
                      : Colors.redAccent.withValues(alpha: 0.08),
                ),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                  child: Text(
                    message!.text,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w900,
                      letterSpacing: 2,
                      color: message!.type == 'success' ? const Color(0xFF00FF7F) : Colors.redAccent,
                    ),
                  ),
                ),
              ),
            ),
          if (allowExpandedBody)
            Expanded(
              child: model.users.isEmpty
                  ? _SignupFirst(model: model)
                  : _MainPanels(model: model, onAuth: onAuth, onRegisterFace: onRegisterFace),
            )
          else
            model.users.isEmpty
                ? _SignupFirst(model: model)
                : _MainPanels(model: model, onAuth: onAuth, onRegisterFace: onRegisterFace),
        ],
      ),
    );
  }
}

class _SignupFirst extends StatefulWidget {
  const _SignupFirst({required this.model});
  final FlipAttendModel model;

  @override
  State<_SignupFirst> createState() => _SignupFirstState();
}

class _SignupFirstState extends State<_SignupFirst> {
  final name = TextEditingController();
  final username = TextEditingController();
  final email = TextEditingController();
  final password = TextEditingController();
  final company = TextEditingController();

  @override
  void dispose() {
    name.dispose();
    username.dispose();
    email.dispose();
    password.dispose();
    company.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (name.text.isEmpty || username.text.isEmpty || email.text.isEmpty || password.text.isEmpty || company.text.isEmpty) {
      await _alert(context, 'Missing fields', 'Please fill in ALL fields.');
      return;
    }
    if (!email.text.contains('@')) {
      await _alert(context, 'Email', 'Please enter a valid email address.');
      return;
    }
    await widget.model.handleSignup(
      name: name.text,
      username: username.text,
      email: email.text,
      password: password.text,
      role: 'admin',
      companyName: company.text.trim(),
    );
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      children: [
        const Text('INITIAL SETUP', style: TextStyle(color: Colors.white, fontSize: 36, fontWeight: FontWeight.w900)),
        const SizedBox(height: 8),
        const Text(
          'REGISTERING SYSTEM ADMINISTRATOR',
          style: TextStyle(color: Color(0xFF00FF7F), fontSize: 10, fontWeight: FontWeight.w800, letterSpacing: 2),
        ),
        const SizedBox(height: 20),
        const _NoticeBox(
          text: 'Notice: The first user registered will be the system administrator.',
        ),
        _field('FULL NAME', name),
        _field('USERNAME / ID', username),
        _field('EMAIL ADDRESS', email, keyboard: TextInputType.emailAddress),
        _field('PASSWORD', password, obscure: true),
        _field('COMPANY NAME', company),
        const SizedBox(height: 12),
        _bigButton(label: 'CREATE ACCOUNT', onPressed: () => _submit(), filled: true),
      ],
    );
  }
}

class _MainPanels extends StatelessWidget {
  const _MainPanels({required this.model, required this.onAuth, required this.onRegisterFace});

  final FlipAttendModel model;
  final Future<void> Function(String type) onAuth;
  final Future<void> Function() onRegisterFace;

  @override
  Widget build(BuildContext context) {
    switch (model.view) {
      case FlipView.login:
        return _LoginPanel(model: model);
      case FlipView.signup:
        return _SignupAdmin(model: model);
      case FlipView.register:
        if (model.currentUser?.role != 'admin') return const SizedBox.shrink();
        return _RegisterMember(model: model);
      case FlipView.registry:
        if (model.currentUser?.role != 'admin') return const SizedBox.shrink();
        return _RegistryPanel(model: model);
      case FlipView.setup:
        return _SetupPanel(onRegisterFace: onRegisterFace);
      case FlipView.auth:
        return _AuthPanel(model: model, onAuth: onAuth);
      case FlipView.dashboard:
        if (model.currentUser?.role != 'admin') return const SizedBox.shrink();
        return _LogsPanel(model: model);
      case FlipView.leaveRequest:
        return _LeaveRequestPanel(model: model);
      case FlipView.leaveReview:
        if (model.currentUser?.role != 'admin') return const SizedBox.shrink();
        return _LeaveReviewPanel(model: model);
      case FlipView.calendar:
        return _CalendarPanel(model: model);
      case FlipView.myLogs:
        return _LogsPanel(model: model, myOnly: true);
      case FlipView.profile:
        return _ProfilePanel(model: model);
      case FlipView.adminOverview:
        if (model.currentUser?.role != 'admin') return const SizedBox.shrink();
        return _AdminOverviewPanel(model: model);
      case FlipView.schedule:
        if (model.currentUser?.role != 'admin') return const SizedBox.shrink();
        return _SchedulePanel(model: model);
      case FlipView.teamInsights:
        if (model.currentUser?.role != 'admin') return const SizedBox.shrink();
        return _TeamInsightsPanel(model: model);
      case FlipView.reports:
        if (model.currentUser?.role != 'admin') return const SizedBox.shrink();
        return _ReportsPanel(model: model);
      case FlipView.announcements:
        if (model.currentUser?.role != 'admin') return const SizedBox.shrink();
        return _AnnouncementsPanel(model: model);
      case FlipView.support:
        return _SupportPanel(model: model);
      case FlipView.payroll:
        if (model.currentUser?.role == 'admin') return const SizedBox.shrink();
        return _EmployeeSimplePanel(
          title: 'PAYROLL',
          subtitle: 'View salary cycle, payout date and status.',
          items: const ['Current month status', 'Last payout date', 'Download payslip (coming soon)'],
        );
      case FlipView.tasks:
        if (model.currentUser?.role == 'admin') return const SizedBox.shrink();
        return _EmployeeSimplePanel(
          title: 'MY TASKS',
          subtitle: 'Track assigned work for the day.',
          items: const ['Today priorities', 'Pending approvals', 'Self checklist'],
        );
    }
  }
}

class _LoginPanel extends StatefulWidget {
  const _LoginPanel({required this.model});
  final FlipAttendModel model;

  @override
  State<_LoginPanel> createState() => _LoginPanelState();
}

enum _LoginStep { login, forgot, reset }

class _LoginPanelState extends State<_LoginPanel> {
  _LoginStep step = _LoginStep.login;
  final userCtrl = TextEditingController();
  final passCtrl = TextEditingController();
  final resetEmail = TextEditingController();
  final newPass = TextEditingController();
  User? resetUser;

  @override
  void dispose() {
    userCtrl.dispose();
    passCtrl.dispose();
    resetEmail.dispose();
    newPass.dispose();
    super.dispose();
  }

  void _login() {
    User? u;
    for (final x in widget.model.users) {
      if (x.username == userCtrl.text && x.password == passCtrl.text) {
        u = x;
        break;
      }
    }
    if (u == null) {
      widget.model.setMessage(Message(type: 'error', text: 'INVALID CREDENTIALS'));
      return;
    }
    widget.model.setMessage(Message(type: 'success', text: 'WELCOME BACK, ${u.name}'));
    widget.model.setSession(u);
  }

  void _forgot() {
    User? u;
    for (final x in widget.model.users) {
      if (x.email == resetEmail.text) {
        u = x;
        break;
      }
    }
    if (u == null) {
      _alert(context, 'Recovery', 'Email not found in system.');
      return;
    }
    resetUser = u;
    setState(() => step = _LoginStep.reset);
  }

  Future<void> _resetSubmit() async {
    final u = resetUser;
    if (u == null || newPass.text.isEmpty) return;
    await widget.model.handleUpdateUser(User(
      id: u.id,
      username: u.username,
      email: u.email,
      name: u.name,
      role: u.role,
      companyName: u.companyName,
      department: u.department,
      designation: u.designation,
      shiftStart: u.shiftStart,
      shiftEnd: u.shiftEnd,
      password: newPass.text,
      faceDescriptor: u.faceDescriptor,
    ));
    setState(() {
      step = _LoginStep.login;
      newPass.clear();
      resetUser = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    String title;
    switch (step) {
      case _LoginStep.login:
        title = 'ACCESS\nCOMMAND';
        break;
      case _LoginStep.forgot:
        title = 'RECALL\nCOMMAND';
        break;
      case _LoginStep.reset:
        title = 'UPDATE\nCOMMAND';
        break;
    }

    return ListView(
      children: [
        Text(title, style: const TextStyle(color: Colors.white, fontSize: 42, fontWeight: FontWeight.w900, height: 0.95)),
        const SizedBox(height: 24),
        if (step == _LoginStep.login) ...[
          _field('USERNAME', userCtrl),
          _field('CREDENTIALS', passCtrl, obscure: true),
          _bigButton(label: 'INITIALIZE SESSION', onPressed: _login, filled: true),
          TextButton(
            onPressed: () => setState(() => step = _LoginStep.forgot),
            child: const Text('FORGOT PASSWORD?', style: TextStyle(color: Color(0xFF888888), fontSize: 10, fontWeight: FontWeight.w800)),
          ),
        ] else if (step == _LoginStep.forgot) ...[
          _field('RECOVERY EMAIL', resetEmail, keyboard: TextInputType.emailAddress),
          _bigButton(label: 'CONTINUE', onPressed: _forgot, accent: true),
          TextButton(
            onPressed: () => setState(() => step = _LoginStep.login),
            child: const Text('BACK TO LOGIN', style: TextStyle(color: Color(0xFF888888), fontSize: 10)),
          ),
        ] else ...[
          _field('NEW CREDENTIALS', newPass, obscure: true),
          _bigButton(label: 'FINISH RESET', onPressed: () => _resetSubmit(), filled: true),
          TextButton(
            onPressed: () => setState(() {
              step = _LoginStep.forgot;
              resetUser = null;
            }),
            child: const Text('BACK', style: TextStyle(color: Color(0xFF888888), fontSize: 10)),
          ),
        ],
      ],
    );
  }
}

class _SignupAdmin extends StatefulWidget {
  const _SignupAdmin({required this.model});
  final FlipAttendModel model;

  @override
  State<_SignupAdmin> createState() => _SignupAdminState();
}

class _SignupAdminState extends State<_SignupAdmin> {
  final name = TextEditingController();
  final username = TextEditingController();
  final email = TextEditingController();
  final password = TextEditingController();
  final company = TextEditingController();

  @override
  void dispose() {
    name.dispose();
    username.dispose();
    email.dispose();
    password.dispose();
    company.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (name.text.isEmpty || username.text.isEmpty || email.text.isEmpty || password.text.isEmpty || company.text.isEmpty) {
      await _alert(context, 'Missing', 'Please fill in ALL fields.');
      return;
    }
    if (!email.text.contains('@')) {
      await _alert(context, 'Email', 'Please enter a valid email address.');
      return;
    }
    if (!username.text.startsWith('admin@')) {
      await _alert(context, 'Username / ID', 'Admin signup ID must start with admin@');
      return;
    }
    await widget.model.handleSignup(
      name: name.text,
      username: username.text,
      email: email.text,
      password: password.text,
      role: 'admin',
      companyName: company.text.trim(),
    );
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      children: [
        const Text('CREATE PROFILE', style: TextStyle(color: Colors.white, fontSize: 32, fontWeight: FontWeight.w900)),
        const SizedBox(height: 8),
        const Text(
          'ADMIN SIGN UP',
          style: TextStyle(color: Color(0xFF00FF7F), fontSize: 10, fontWeight: FontWeight.w800, letterSpacing: 2),
        ),
        const SizedBox(height: 20),
        const _NoticeBox(
          text: 'Admin username / ID must start with admin@',
        ),
        const SizedBox(height: 12),
        _field('FULL NAME', name),
        _field('USERNAME / ID', username),
        _field('EMAIL ADDRESS', email, keyboard: TextInputType.emailAddress),
        _field('PASSWORD', password, obscure: true),
        _field('COMPANY NAME', company),
        const SizedBox(height: 16),
        _bigButton(label: 'CREATE ACCOUNT', onPressed: () => _submit(), filled: true),
        TextButton(
          onPressed: () => widget.model.setView(FlipView.login),
          child: const Text('BACK TO LOGIN', style: TextStyle(color: Color(0xFF888888), fontSize: 10)),
        ),
      ],
    );
  }
}

class _RegisterMember extends StatefulWidget {
  const _RegisterMember({required this.model});
  final FlipAttendModel model;

  @override
  State<_RegisterMember> createState() => _RegisterMemberState();
}

class _RegisterMemberState extends State<_RegisterMember> {
  final name = TextEditingController();
  final username = TextEditingController();
  final email = TextEditingController();
  final password = TextEditingController();
  final department = TextEditingController();
  final designation = TextEditingController();
  final shiftStart = TextEditingController(text: '09:30');
  final shiftEnd = TextEditingController(text: '18:30');
  String role = 'user';

  @override
  void dispose() {
    name.dispose();
    username.dispose();
    email.dispose();
    password.dispose();
    department.dispose();
    designation.dispose();
    shiftStart.dispose();
    shiftEnd.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (name.text.isEmpty || username.text.isEmpty || email.text.isEmpty || password.text.isEmpty) {
      await _alert(context, 'Missing', 'Please fill in ALL fields.');
      return;
    }
    if (!email.text.contains('@')) {
      await _alert(context, 'Email', 'Please enter a valid email address.');
      return;
    }
    if (role == 'admin' && !username.text.startsWith('admin@')) {
      await _alert(context, 'Username / ID', 'Admin username / ID must start with admin@');
      return;
    }
    await widget.model.handleSignup(
      name: name.text,
      username: username.text,
      email: email.text,
      password: password.text,
      role: role,
      companyName: widget.model.currentUser?.companyName ?? 'UNASSIGNED',
      activateSession: false,
    );
    User? created;
    for (final u in widget.model.users) {
      if (u.username == username.text) {
        created = u;
        break;
      }
    }
    if (created != null) {
      await widget.model.handleUpdateUser(
        created.copyWith(
          department: department.text.trim(),
          designation: designation.text.trim(),
          shiftStart: shiftStart.text.trim().isEmpty ? '09:30' : shiftStart.text.trim(),
          shiftEnd: shiftEnd.text.trim().isEmpty ? '18:30' : shiftEnd.text.trim(),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      children: [
        const Text('ENROLL ACCOUNT', style: TextStyle(color: Colors.white, fontSize: 32, fontWeight: FontWeight.w900)),
        const SizedBox(height: 8),
        const Text(
          'ADMINISTRATOR PORTAL',
          style: TextStyle(color: Color(0xFF00FF7F), fontSize: 10, fontWeight: FontWeight.w800, letterSpacing: 2),
        ),
        const SizedBox(height: 20),
        _field('FULL NAME', name),
        _field('USERNAME / ID', username),
        _field('EMAIL ADDRESS', email, keyboard: TextInputType.emailAddress),
        _field('PASSWORD', password, obscure: true),
        _field('DEPARTMENT', department),
        _field('DESIGNATION', designation),
        Row(
          children: [
            Expanded(child: _field('SHIFT START (HH:MM)', shiftStart)),
            const SizedBox(width: 8),
            Expanded(child: _field('SHIFT END (HH:MM)', shiftEnd)),
          ],
        ),
        const Text('ROLE SELECTION', style: TextStyle(color: Color(0xFF888888), fontSize: 10, fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: _roleChipBtn('EMPLOYEE', role == 'user', () => setState(() => role = 'user')),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _roleChipBtn('ADMIN', role == 'admin', () => setState(() => role = 'admin')),
            ),
          ],
        ),
        const SizedBox(height: 10),
        const Text(
          'Note: Admin IDs must start with admin@',
          style: TextStyle(color: Color(0xFF888888), fontSize: 10),
        ),
        const SizedBox(height: 16),
        _bigButton(label: 'CREATE ACCOUNT', onPressed: () => _submit(), filled: true),
      ],
    );
  }
}

class _LeaveRequestPanel extends StatefulWidget {
  const _LeaveRequestPanel({required this.model});
  final FlipAttendModel model;

  @override
  State<_LeaveRequestPanel> createState() => _LeaveRequestPanelState();
}

class _LeaveRequestPanelState extends State<_LeaveRequestPanel> {
  DateTime? from;
  DateTime? to;
  final reason = TextEditingController();

  @override
  void dispose() {
    reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      children: [
        const Text('REQUEST LEAVE', style: TextStyle(color: Colors.white, fontSize: 34, fontWeight: FontWeight.w900)),
        const SizedBox(height: 8),
        const Text('EMPLOYEE SELF SERVICE', style: TextStyle(color: Color(0xFF00FF7F), fontSize: 10, fontWeight: FontWeight.w800, letterSpacing: 2)),
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(
              child: OutlinedButton(
                onPressed: () async {
                  final picked = await showDatePicker(
                    context: context,
                    firstDate: DateTime.now().subtract(const Duration(days: 365)),
                    lastDate: DateTime.now().add(const Duration(days: 730)),
                    initialDate: from ?? DateTime.now(),
                  );
                  if (picked != null) setState(() => from = picked);
                },
                child: Text(from == null ? 'FROM DATE' : from!.toIso8601String().substring(0, 10)),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: OutlinedButton(
                onPressed: () async {
                  final picked = await showDatePicker(
                    context: context,
                    firstDate: DateTime.now().subtract(const Duration(days: 365)),
                    lastDate: DateTime.now().add(const Duration(days: 730)),
                    initialDate: to ?? (from ?? DateTime.now()),
                  );
                  if (picked != null) setState(() => to = picked);
                },
                child: Text(to == null ? 'TO DATE' : to!.toIso8601String().substring(0, 10)),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        _field('REASON', reason),
        _bigButton(
          label: 'SUBMIT LEAVE REQUEST',
          onPressed: () async {
            if (from == null || to == null) {
              await _alert(context, 'Missing dates', 'Please select from and to dates.');
              return;
            }
            await widget.model.submitLeaveRequest(from: from!, to: to!, reason: reason.text);
            reason.clear();
          },
          filled: true,
        ),
      ],
    );
  }
}

class _LeaveReviewPanel extends StatelessWidget {
  const _LeaveReviewPanel({required this.model});
  final FlipAttendModel model;

  @override
  Widget build(BuildContext context) {
    final rows = model.visibleLeaves;
    return ListView(
      children: [
        const Text('LEAVE APPROVALS', style: TextStyle(color: Colors.white, fontSize: 34, fontWeight: FontWeight.w900)),
        const SizedBox(height: 8),
        Text(
          'PENDING: ${model.pendingLeaveCount}',
          style: const TextStyle(color: Color(0xFF00FF7F), fontSize: 11, fontWeight: FontWeight.w800, letterSpacing: 2),
        ),
        const SizedBox(height: 16),
        ...rows.map((r) => _LeaveCard(model: model, request: r)),
      ],
    );
  }
}

class _LeaveCard extends StatelessWidget {
  const _LeaveCard({required this.model, required this.request});
  final FlipAttendModel model;
  final LeaveRequest request;

  @override
  Widget build(BuildContext context) {
    final pending = request.status == 'pending';
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(border: Border.all(color: const Color(0xFF333333))),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('${request.employeeName} • ${request.status.toUpperCase()}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900)),
          const SizedBox(height: 4),
          Text('${request.fromDate.substring(0, 10)} to ${request.toDate.substring(0, 10)}', style: const TextStyle(color: Color(0xFFBBBBBB))),
          const SizedBox(height: 4),
          Text(request.reason, style: const TextStyle(color: Color(0xFF999999))),
          if (pending) ...[
            const SizedBox(height: 8),
            Row(
              children: [
                ElevatedButton(
                  onPressed: () => model.reviewLeaveRequest(request.id, 'approved'),
                  child: const Text('APPROVE'),
                ),
                const SizedBox(width: 8),
                OutlinedButton(
                  onPressed: () => model.reviewLeaveRequest(request.id, 'rejected'),
                  child: const Text('REJECT'),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _CalendarPanel extends StatefulWidget {
  const _CalendarPanel({required this.model});
  final FlipAttendModel model;

  @override
  State<_CalendarPanel> createState() => _CalendarPanelState();
}

class _CalendarPanelState extends State<_CalendarPanel> {
  DateTime selected = DateTime.now();

  @override
  Widget build(BuildContext context) {
    final leaves = widget.model.visibleLeaves;
    final selectedLeaves = leaves.where((l) {
      final from = DateTime.tryParse(l.fromDate);
      final to = DateTime.tryParse(l.toDate);
      if (from == null || to == null) return false;
      final day = DateTime(selected.year, selected.month, selected.day);
      final start = DateTime(from.year, from.month, from.day);
      final end = DateTime(to.year, to.month, to.day);
      return !day.isBefore(start) && !day.isAfter(end);
    }).toList();
    return ListView(
      children: [
        const Text('CALENDAR', style: TextStyle(color: Colors.white, fontSize: 34, fontWeight: FontWeight.w900)),
        const SizedBox(height: 8),
        const Text(
          'Leave dates are marked through leave list below. Select a day to see impacted leaves.',
          style: TextStyle(color: Color(0xFF999999), fontSize: 11),
        ),
        const SizedBox(height: 12),
        CalendarDatePicker(
          initialDate: selected,
          firstDate: DateTime.now().subtract(const Duration(days: 365)),
          lastDate: DateTime.now().add(const Duration(days: 730)),
          onDateChanged: (d) => setState(() => selected = d),
        ),
        const SizedBox(height: 12),
        Text(
          'LEAVES ON ${selected.toIso8601String().substring(0, 10)}',
          style: const TextStyle(color: Color(0xFF00FF7F), fontSize: 10, letterSpacing: 2),
        ),
        const SizedBox(height: 8),
        if (selectedLeaves.isEmpty)
          const Text('No leave marked on selected date.', style: TextStyle(color: Color(0xFF777777))),
        ...selectedLeaves.map(
          (l) => ListTile(
            dense: true,
            leading: Icon(
              l.status == 'approved' ? Icons.event_available : Icons.pending_actions,
              color: l.status == 'approved' ? const Color(0xFF00FF7F) : Colors.orangeAccent,
            ),
            title: Text(l.employeeName, style: const TextStyle(color: Colors.white)),
            subtitle: Text(
              '${l.fromDate.substring(0, 10)} to ${l.toDate.substring(0, 10)} • ${l.status}',
              style: const TextStyle(color: Color(0xFF999999)),
            ),
          ),
        ),
      ],
    );
  }
}

class _ProfilePanel extends StatelessWidget {
  const _ProfilePanel({required this.model});
  final FlipAttendModel model;

  @override
  Widget build(BuildContext context) {
    final u = model.currentUser;
    if (u == null) return const SizedBox.shrink();
    return ListView(
      children: [
        const Text('PROFILE', style: TextStyle(color: Colors.white, fontSize: 34, fontWeight: FontWeight.w900)),
        const SizedBox(height: 12),
        if (u.faceImagePath != null && u.faceImagePath!.isNotEmpty)
          Container(
            height: 180,
            margin: const EdgeInsets.only(bottom: 12),
            decoration: BoxDecoration(
              border: Border.all(color: const Color(0xFF333333)),
              borderRadius: BorderRadius.circular(8),
              image: DecorationImage(
                image: FileImage(File(u.faceImagePath!)),
                fit: BoxFit.cover,
              ),
            ),
          )
        else
          const _NoticeBox(text: 'No registered profile face image found yet.'),
        _kv('Name', u.name),
        _kv('Employee ID', u.username),
        _kv('Email', u.email),
        _kv('Role', u.role),
        _kv('Company', u.companyName),
        _kv('Department', u.department.isEmpty ? 'Not set' : u.department),
        _kv('Designation', u.designation.isEmpty ? 'Not set' : u.designation),
        _kv('Work time', '${u.shiftStart} - ${u.shiftEnd}'),
        const SizedBox(height: 12),
        const Text(
          'Profile is read-only for employees. Admin can edit this in Members.',
          style: TextStyle(color: Color(0xFF888888)),
        ),
      ],
    );
  }
}

class _AdminOverviewPanel extends StatelessWidget {
  const _AdminOverviewPanel({required this.model});
  final FlipAttendModel model;

  @override
  Widget build(BuildContext context) {
    unawaited(model.refreshAdminDashboard());
    final snap = model.adminDashboardSnapshot;
    return ListView(
      children: [
        const Text('ADMIN DASHBOARD', style: TextStyle(color: Colors.white, fontSize: 34, fontWeight: FontWeight.w900)),
        const SizedBox(height: 14),
        Wrap(
          spacing: 10,
          runSpacing: 10,
          children: [
            _metricCard('Total Employees', '${snap?['totalEmployees'] ?? model.totalEmployees}'),
            _metricCard('Today Check-ins', '${snap?['checkInsToday'] ?? model.todayCheckins}'),
            _metricCard('On Leave Today', '${model.onLeaveToday}'),
            _metricCard('Pending Leaves', '${snap?['pendingLeaves'] ?? model.pendingLeaveCount}'),
            _metricCard('Unread Alerts', '${snap?['unreadCompanyNotifications'] ?? model.unreadNotificationCount}'),
            _metricCard('Active Members', '${model.companyUsers.length}'),
          ],
        ),
        const SizedBox(height: 16),
        const _NoticeBox(text: 'Admin quick actions: Approve leaves, edit member profile, review logs, send announcements.'),
      ],
    );
  }
}

class _SchedulePanel extends StatelessWidget {
  const _SchedulePanel({required this.model});
  final FlipAttendModel model;

  @override
  Widget build(BuildContext context) {
    final employees = model.companyUsers.where((u) => u.role != 'admin').toList();
    return ListView(
      children: [
        const Text('SHIFT SCHEDULE', style: TextStyle(color: Colors.white, fontSize: 34, fontWeight: FontWeight.w900)),
        const SizedBox(height: 10),
        ...employees.map((u) => ListTile(
              title: Text(u.name, style: const TextStyle(color: Colors.white)),
              subtitle: Text('${u.department} • ${u.designation}', style: const TextStyle(color: Color(0xFF888888))),
              trailing: Text('${u.shiftStart} - ${u.shiftEnd}', style: const TextStyle(color: Color(0xFF00FF7F))),
            )),
      ],
    );
  }
}

class _TeamInsightsPanel extends StatelessWidget {
  const _TeamInsightsPanel({required this.model});
  final FlipAttendModel model;

  @override
  Widget build(BuildContext context) {
    final employees = model.companyUsers.where((u) => u.role != 'admin').length;
    final checkedIn = model.visibleRecords.where((r) => r.type == 'check-in').length;
    return _EmployeeSimplePanel(
      title: 'TEAM INSIGHTS',
      subtitle: 'Productivity and attendance insights.',
      items: [
        'Employees tracked: $employees',
        'Total check-ins recorded: $checkedIn',
        'Leaves pending review: ${model.pendingLeaveCount}',
        'Use Reports to export data snapshot',
      ],
    );
  }
}

class _ReportsPanel extends StatelessWidget {
  const _ReportsPanel({required this.model});
  final FlipAttendModel model;

  @override
  Widget build(BuildContext context) {
    return _EmployeeSimplePanel(
      title: 'REPORTS',
      subtitle: 'Admin reporting center',
      items: const [
        'Attendance summary report',
        'Leave approval report',
        'Late check-in tracker',
        'Employee activity timeline',
        'Geo-location compliance overview',
      ],
    );
  }
}

class _AnnouncementsPanel extends StatelessWidget {
  const _AnnouncementsPanel({required this.model});
  final FlipAttendModel model;

  @override
  Widget build(BuildContext context) {
    return _EmployeeSimplePanel(
      title: 'ANNOUNCEMENTS',
      subtitle: 'Broadcast messages to your company team.',
      items: const [
        'Post holiday notices',
        'Publish policy updates',
        'Shift change announcements',
        'Urgent alert broadcast',
      ],
    );
  }
}

class _SupportPanel extends StatelessWidget {
  const _SupportPanel({required this.model});
  final FlipAttendModel model;

  @override
  Widget build(BuildContext context) {
    return _EmployeeSimplePanel(
      title: 'SUPPORT',
      subtitle: 'Help and issue reporting',
      items: const [
        'Raise technical support ticket',
        'Report face scan issue',
        'Report leave approval issue',
        'Contact HR / Admin',
      ],
    );
  }
}

class _EmployeeSimplePanel extends StatelessWidget {
  const _EmployeeSimplePanel({
    required this.title,
    required this.subtitle,
    required this.items,
  });

  final String title;
  final String subtitle;
  final List<String> items;

  @override
  Widget build(BuildContext context) {
    return ListView(
      children: [
        Text(title, style: const TextStyle(color: Colors.white, fontSize: 34, fontWeight: FontWeight.w900)),
        const SizedBox(height: 8),
        Text(subtitle, style: const TextStyle(color: Color(0xFF00FF7F), fontSize: 10, fontWeight: FontWeight.w800, letterSpacing: 2)),
        const SizedBox(height: 14),
        ...items.map(
          (x) => Container(
            margin: const EdgeInsets.only(bottom: 10),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(border: Border.all(color: const Color(0xFF333333))),
            child: Text(x, style: const TextStyle(color: Colors.white)),
          ),
        ),
      ],
    );
  }
}

Widget _metricCard(String label, String value) {
  return SizedBox(
    width: 180,
    child: Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(border: Border.all(color: const Color(0xFF333333))),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: const TextStyle(color: Color(0xFF888888), fontSize: 10)),
          const SizedBox(height: 6),
          Text(value, style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w900)),
        ],
      ),
    ),
  );
}

Widget _kv(String k, String v) {
  return Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Row(
      children: [
        SizedBox(width: 120, child: Text(k, style: const TextStyle(color: Color(0xFF888888)))),
        Expanded(child: Text(v, style: const TextStyle(color: Colors.white))),
      ],
    ),
  );
}

class _SetupPanel extends StatelessWidget {
  const _SetupPanel({required this.onRegisterFace});
  final Future<void> Function() onRegisterFace;

  @override
  Widget build(BuildContext context) {
    return ListView(
      children: [
        const Text('SECURITY\nSETUP', style: TextStyle(color: Colors.white, fontSize: 40, fontWeight: FontWeight.w900, height: 0.95)),
        const SizedBox(height: 16),
        const Text(
          'Account created. Final security step required:',
          style: TextStyle(color: Color(0xFF00FF7F), fontSize: 16, fontWeight: FontWeight.w800, fontStyle: FontStyle.italic),
        ),
        const SizedBox(height: 16),
        const _NoticeBox(
          text:
              'Position your face clearly in the scanner. We create your biometric template for future check-ins.',
        ),
        const SizedBox(height: 16),
        _bigButton(
          label: 'SCAN & ACTIVATE FACE ID',
          onPressed: () => onRegisterFace(),
          accent: true,
        ),
      ],
    );
  }
}

class _AuthPanel extends StatelessWidget {
  const _AuthPanel({required this.model, required this.onAuth});
  final FlipAttendModel model;
  final Future<void> Function(String type) onAuth;

  @override
  Widget build(BuildContext context) {
    final t = model.currentTime;
    final time = TimeOfDay.fromDateTime(t).format(context);
    final date = MaterialLocalizations.of(context).formatFullDate(t);
    final status = model.currentUserStatus;
    final narrow = MediaQuery.sizeOf(context).width < 500;
    final timeSize = narrow ? 48.0 : 72.0;
    final dateSize = narrow ? 14.0 : 18.0;

    return ListView(
      children: [
        Text(time, style: TextStyle(color: Colors.white, fontSize: timeSize, fontWeight: FontWeight.w900, height: 0.9)),
        Text(date, style: TextStyle(color: const Color(0xFF888888), fontSize: dateSize)),
        SizedBox(height: narrow ? 18 : 32),
        _authBig(
          label: 'CHECK IN',
          sub: status == 'check-in' ? 'ACTIVE_SESSION' : 'SHIFT_START',
          enabled: status != 'check-in',
          accent: true,
          onPressed: () => onAuth('check-in'),
        ),
        if (status == 'check-in') ...[
          const SizedBox(height: 12),
          _authBig(
            label: 'CHECK OUT',
            sub: 'SHIFT_END',
            enabled: true,
            accent: false,
            onPressed: () => onAuth('check-out'),
          ),
        ],
        const SizedBox(height: 18),
        const Text(
          'QUICK FEATURES',
          style: TextStyle(color: Color(0xFF888888), fontSize: 10, letterSpacing: 2, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 10,
          runSpacing: 10,
          children: _featureActions(),
        ),
      ],
    );
  }

  List<Widget> _featureActions() {
    final isAdmin = model.currentUser?.role == 'admin';
    final items = <({IconData icon, String label, FlipView view})>[
      (icon: Icons.person_outline, label: 'PROFILE', view: FlipView.profile),
      (icon: Icons.calendar_month_outlined, label: 'CALENDAR', view: FlipView.calendar),
      (icon: Icons.support_agent_outlined, label: 'SUPPORT', view: FlipView.support),
    ];
    if (isAdmin) {
      items.addAll([
        (icon: Icons.dashboard_outlined, label: 'DASHBOARD', view: FlipView.adminOverview),
        (icon: Icons.group_outlined, label: 'MEMBERS', view: FlipView.registry),
        (icon: Icons.badge_outlined, label: 'ENROLL', view: FlipView.register),
        (icon: Icons.event_available_outlined, label: 'LEAVES', view: FlipView.leaveReview),
        (icon: Icons.schedule_outlined, label: 'SCHEDULE', view: FlipView.schedule),
        (icon: Icons.assessment_outlined, label: 'REPORTS', view: FlipView.reports),
      ]);
    } else {
      items.addAll([
        (icon: Icons.event_note_outlined, label: 'LEAVE', view: FlipView.leaveRequest),
        (icon: Icons.receipt_long_outlined, label: 'MY LOGS', view: FlipView.myLogs),
        (icon: Icons.task_outlined, label: 'TASKS', view: FlipView.tasks),
        (icon: Icons.account_balance_wallet_outlined, label: 'PAYROLL', view: FlipView.payroll),
      ]);
    }
    return items
        .map(
          (x) => _featureTile(
            icon: x.icon,
            label: x.label,
            onTap: () => model.setView(x.view),
          ),
        )
        .toList();
  }

  Widget _featureTile({
    required IconData icon,
    required String label,
    required VoidCallback onTap,
  }) {
    return SizedBox(
      width: 120,
      child: OutlinedButton(
        onPressed: onTap,
        style: OutlinedButton.styleFrom(
          side: const BorderSide(color: Color(0xFF333333)),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, color: const Color(0xFF00FF7F), size: 18),
            const SizedBox(height: 6),
            Text(
              label,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: Colors.white),
            ),
          ],
        ),
      ),
    );
  }

  Widget _authBig({
    required String label,
    required String sub,
    required bool enabled,
    required bool accent,
    required VoidCallback onPressed,
  }) {
    return SizedBox(
      height: 88,
      child: OutlinedButton(
        onPressed: enabled ? onPressed : null,
        style: OutlinedButton.styleFrom(
          backgroundColor: enabled && accent ? const Color(0xFF00FF7F) : Colors.transparent,
          foregroundColor: enabled ? (accent ? Colors.black : Colors.white) : const Color(0xFF555555),
          side: BorderSide(color: enabled ? (accent ? const Color(0xFF00FF7F) : Colors.white) : const Color(0xFF333333), width: 2),
          alignment: Alignment.centerLeft,
          padding: const EdgeInsets.symmetric(horizontal: 20),
        ),
        child: Row(
          children: [
            Expanded(
              child: Text(label, style: TextStyle(fontSize: 24, fontWeight: FontWeight.w900, color: enabled ? null : const Color(0xFF555555))),
            ),
            Text(sub, style: TextStyle(fontSize: 9, fontWeight: FontWeight.w700, letterSpacing: 2, color: enabled ? null : const Color(0xFF555555))),
          ],
        ),
      ),
    );
  }
}

class _RegistryPanel extends StatefulWidget {
  const _RegistryPanel({required this.model});
  final FlipAttendModel model;

  @override
  State<_RegistryPanel> createState() => _RegistryPanelState();
}

class _RegistryPanelState extends State<_RegistryPanel> {
  String? editingId;
  final name = TextEditingController();
  final username = TextEditingController();
  final email = TextEditingController();
  final password = TextEditingController();
  final department = TextEditingController();
  final designation = TextEditingController();
  final shiftStart = TextEditingController();
  final shiftEnd = TextEditingController();
  final search = TextEditingController();
  String role = 'user';

  void _start(User u) {
    setState(() {
      editingId = u.id;
      name.text = u.name;
      username.text = u.username;
      email.text = u.email;
      password.text = '';
      department.text = u.department;
      designation.text = u.designation;
      shiftStart.text = u.shiftStart;
      shiftEnd.text = u.shiftEnd;
      role = u.role;
    });
  }

  void _cancel() {
    setState(() {
      editingId = null;
    });
  }

  Future<void> _save(User original) async {
    final pwd = password.text.isEmpty ? original.password : password.text;
    await widget.model.handleUpdateUser(User(
      id: original.id,
      username: username.text,
      email: email.text,
      name: name.text,
      role: role,
      companyName: original.companyName,
      department: department.text.trim(),
      designation: designation.text.trim(),
      shiftStart: shiftStart.text.trim().isEmpty ? original.shiftStart : shiftStart.text.trim(),
      shiftEnd: shiftEnd.text.trim().isEmpty ? original.shiftEnd : shiftEnd.text.trim(),
      password: pwd,
      faceDescriptor: original.faceDescriptor,
    ));
    _cancel();
  }

  @override
  void dispose() {
    name.dispose();
    username.dispose();
    email.dispose();
    password.dispose();
    department.dispose();
    designation.dispose();
    shiftStart.dispose();
    shiftEnd.dispose();
    search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final q = search.text.trim().toLowerCase();
    final users = widget.model.companyUsers.where((u) {
      if (q.isEmpty) return true;
      return u.name.toLowerCase().contains(q) ||
          u.username.toLowerCase().contains(q) ||
          u.email.toLowerCase().contains(q);
    }).toList();
    return ListView(
      children: [
        const Text('REGISTRY', style: TextStyle(color: Colors.white, fontSize: 36, fontWeight: FontWeight.w900)),
        const Text('SYSTEM IDENTITY MANAGEMENT', style: TextStyle(color: Color(0xFF00FF7F), fontSize: 10, fontWeight: FontWeight.w800, letterSpacing: 2)),
        const SizedBox(height: 20),
        TextField(
          controller: search,
          onChanged: (_) => setState(() {}),
          style: const TextStyle(color: Colors.white),
          decoration: const InputDecoration(
            hintText: 'Search members (name / id / email)',
            prefixIcon: Icon(Icons.search),
          ),
        ),
        const SizedBox(height: 8),
        ...users.map((u) {
          final edit = editingId == u.id;
          return Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              border: Border.all(color: edit ? const Color(0xFF00FF7F) : const Color(0xFF222222), width: 2),
              color: edit ? const Color(0xFF00FF7F).withValues(alpha: 0.06) : const Color(0xFF121212),
            ),
            child: edit
                ? Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _smallField('NAME', name),
                      _smallField('LOGIN ID', username),
                      _smallField('EMAIL', email, keyboard: TextInputType.emailAddress),
                      _smallField('NEW PASSWORD', password, obscure: true, hint: 'Leave blank to keep current'),
                      _smallField('DEPARTMENT', department),
                      _smallField('DESIGNATION', designation),
                      Row(
                        children: [
                          Expanded(child: _smallField('SHIFT START', shiftStart, hint: '09:30')),
                          const SizedBox(width: 8),
                          Expanded(child: _smallField('SHIFT END', shiftEnd, hint: '18:30')),
                        ],
                      ),
                      const Text('LEVEL', style: TextStyle(color: Color(0xFF888888), fontSize: 10)),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          Expanded(child: _roleChipBtn('EMPLOYEE', role == 'user', () => setState(() => role = 'user'))),
                          const SizedBox(width: 8),
                          Expanded(child: _roleChipBtn('ADMIN', role == 'admin', () => setState(() => role = 'admin'))),
                        ],
                      ),
                      Row(
                        children: [
                          IconButton(onPressed: () => _save(u), icon: const Icon(Icons.check, color: Colors.white)),
                          IconButton(onPressed: _cancel, icon: const Icon(Icons.close, color: Color(0xFF888888))),
                        ],
                      ),
                    ],
                  )
                : Row(
                    children: [
                      Icon(u.role == 'admin' ? Icons.shield_outlined : Icons.person_outline,
                          color: u.role == 'admin' ? const Color(0xFF00FF7F) : Colors.white70),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Text(u.name, style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w900)),
                                const SizedBox(width: 8),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                  color: u.role == 'admin' ? const Color(0xFF00FF7F) : const Color(0xFF333333),
                                  child: Text(
                                    u.role.toUpperCase(),
                                    style: TextStyle(
                                      fontSize: 9,
                                      fontWeight: FontWeight.w800,
                                      color: u.role == 'admin' ? Colors.black : const Color(0xFFAAAAAA),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            Text('ID: ${u.username} • ${u.email}', style: const TextStyle(color: Color(0xFF888888), fontSize: 10)),
                            Text('Shift: ${u.shiftStart} - ${u.shiftEnd}', style: const TextStyle(color: Color(0xFF777777), fontSize: 10)),
                          ],
                        ),
                      ),
                      IconButton(onPressed: () => _start(u), icon: const Icon(Icons.edit_outlined, color: Color(0xFF888888))),
                      if (u.id != widget.model.currentUser?.id)
                        IconButton(
                          onPressed: () async {
                            final ok = await showDialog<bool>(
                              context: context,
                              builder: (ctx) => AlertDialog(
                                backgroundColor: const Color(0xFF121212),
                                title: const Text('Confirm', style: TextStyle(color: Colors.white)),
                                content: Text('DEACTIVATE ${u.name}?', style: const TextStyle(color: Color(0xFFBBBBBB))),
                                actions: [
                                  TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('CANCEL')),
                                  TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('DELETE')),
                                ],
                              ),
                            );
                            if (ok == true) widget.model.handleDeleteUser(u.id);
                          },
                          icon: const Icon(Icons.delete_outline, color: Color(0xFF888888)),
                        ),
                    ],
                  ),
          );
        }),
      ],
    );
  }
}

class _LogsPanel extends StatefulWidget {
  const _LogsPanel({required this.model, this.myOnly = false});
  final FlipAttendModel model;
  final bool myOnly;

  @override
  State<_LogsPanel> createState() => _LogsPanelState();
}

class _LogsPanelState extends State<_LogsPanel> {
  final search = TextEditingController();

  @override
  void dispose() {
    search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final q = search.text.trim().toLowerCase();
    final records = widget.model.visibleRecords.where((r) {
      if (q.isEmpty) return true;
      return r.userName.toLowerCase().contains(q) || r.type.toLowerCase().contains(q);
    }).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                widget.myOnly ? 'MY\nLOGS' : 'SYSTEM\nLOGS',
                style: const TextStyle(color: Colors.white, fontSize: 36, fontWeight: FontWeight.w900, height: 0.95),
              ),
            ),
            if (!widget.myOnly)
              TextButton(
              onPressed: () async {
                final ok = await showDialog<bool>(
                  context: context,
                  builder: (ctx) => AlertDialog(
                    backgroundColor: const Color(0xFF121212),
                    title: const Text('Purge', style: TextStyle(color: Colors.white)),
                    content: const Text('Purge all data?', style: TextStyle(color: Color(0xFFBBBBBB))),
                    actions: [
                      TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('CANCEL')),
                      TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('PURGE')),
                    ],
                  ),
                );
                if (ok == true) widget.model.purgeRecords();
              },
              child: const Text('PURGE', style: TextStyle(color: Colors.redAccent, fontSize: 10, fontWeight: FontWeight.w900, decoration: TextDecoration.underline)),
            ),
          ],
        ),
        const SizedBox(height: 12),
        TextField(
          controller: search,
          onChanged: (_) => setState(() {}),
          style: const TextStyle(color: Colors.white),
          decoration: const InputDecoration(
            hintText: 'Search logs',
            prefixIcon: Icon(Icons.search),
          ),
        ),
        const SizedBox(height: 12),
        Expanded(
          child: records.isEmpty
              ? const Center(
                  child: Text('EMPTY REGISTRY', style: TextStyle(color: Color(0xFF666666), fontSize: 10, fontStyle: FontStyle.italic, letterSpacing: 3)),
                )
              : ListView.builder(
                  itemCount: records.length,
                  itemBuilder: (context, i) {
                    final r = records[i];
                    return _LogTile(record: r);
                  },
                ),
        ),
      ],
    );
  }
}

class _LogTile extends StatelessWidget {
  const _LogTile({required this.record});
  final AttendanceRecord record;

  @override
  Widget build(BuildContext context) {
    final dt = DateTime.tryParse(record.timestamp)?.toLocal() ?? DateTime.now();
    final date = MaterialLocalizations.of(context).formatMediumDate(dt);
    final time = TimeOfDay.fromDateTime(dt).format(context);
    final uri = Uri.parse('https://maps.google.com?q=${record.latitude},${record.longitude}');
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(border: Border.all(color: const Color(0xFF222222))),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(date, style: const TextStyle(color: Color(0xFF888888), fontSize: 10, fontWeight: FontWeight.w700, letterSpacing: 2)),
              Text('[${record.type.toUpperCase()}]',
                  style: TextStyle(
                    color: record.type == 'check-in' ? const Color(0xFF00FF7F) : Colors.orangeAccent,
                    fontSize: 10,
                    fontWeight: FontWeight.w800,
                  )),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(record.userName, style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w900)),
                    const SizedBox(height: 4),
                    Text('${record.latitude.toStringAsFixed(4)}, ${record.longitude.toStringAsFixed(4)}',
                        style: const TextStyle(color: Color(0xFF888888), fontSize: 10)),
                  ],
                ),
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(time, style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w700)),
                  TextButton(
                    onPressed: () => launchUrl(uri, mode: LaunchMode.externalApplication),
                    child: const Text('MAP', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w900, decoration: TextDecoration.underline)),
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Footer extends StatelessWidget {
  const _Footer({required this.model});
  final FlipAttendModel model;

  @override
  Widget build(BuildContext context) {
    final u = model.currentUser;
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          const Text('FaceAuth v2.1', style: TextStyle(color: Color(0xFF666666), fontSize: 9, fontWeight: FontWeight.w900, letterSpacing: 2)),
          if (u != null)
            Expanded(
              child: Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  Container(width: 6, height: 6, decoration: const BoxDecoration(color: Color(0xFF00FF7F), shape: BoxShape.circle)),
                  const SizedBox(width: 8),
                  Text('${u.role}: ${u.username}'.toUpperCase(),
                      style: const TextStyle(color: Color(0xFF00FF7F), fontSize: 9, fontWeight: FontWeight.w900, letterSpacing: 1)),
                  if (u.role == 'admin') ...[
                    const SizedBox(width: 14),
                    Text(
                      'EMP:${model.totalEmployees} | IN:${model.todayCheckins} | LEAVES:${model.pendingLeaveCount}',
                      style: const TextStyle(color: Color(0xFFAAAAAA), fontSize: 8, fontWeight: FontWeight.w700),
                    ),
                  ],
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _NoticeBox extends StatelessWidget {
  const _NoticeBox({required this.text});
  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        border: Border.all(color: const Color(0xFF00FF7F).withValues(alpha: 0.35)),
        color: const Color(0xFF00FF7F).withValues(alpha: 0.06),
      ),
      child: Text(text, style: const TextStyle(color: Color(0xFF00FF7F), fontSize: 10, fontWeight: FontWeight.w900, height: 1.4)),
    );
  }
}

Widget _field(String label, TextEditingController c, {bool obscure = false, TextInputType? keyboard}) {
  return Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(color: Color(0xFF888888), fontSize: 10, fontWeight: FontWeight.w800, letterSpacing: 2)),
        const SizedBox(height: 6),
        TextField(
          controller: c,
          obscureText: obscure,
          keyboardType: keyboard,
          style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 18),
          decoration: const InputDecoration(
            filled: true,
            fillColor: Color(0xFF121212),
            enabledBorder: OutlineInputBorder(borderSide: BorderSide(color: Color(0xFF333333), width: 2)),
            focusedBorder: OutlineInputBorder(borderSide: BorderSide(color: Color(0xFF00FF7F), width: 2)),
          ),
        ),
      ],
    ),
  );
}

Widget _smallField(String label, TextEditingController c,
    {bool obscure = false, TextInputType? keyboard, String? hint}) {
  return Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: TextField(
      controller: c,
      obscureText: obscure,
      keyboardType: keyboard,
      decoration: InputDecoration(
        labelText: label,
        hintText: hint,
        labelStyle: const TextStyle(color: Color(0xFF888888), fontSize: 10),
        hintStyle: const TextStyle(color: Color(0xFF555555), fontSize: 10),
      ),
      style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700),
    ),
  );
}

Widget _roleChipBtn(String label, bool on, VoidCallback tap) {
  return OutlinedButton(
    onPressed: tap,
    style: OutlinedButton.styleFrom(
      backgroundColor: on ? const Color(0xFF00FF7F) : Colors.transparent,
      foregroundColor: on ? Colors.black : const Color(0xFF888888),
      side: BorderSide(color: on ? const Color(0xFF00FF7F) : const Color(0xFF333333), width: 2),
      padding: const EdgeInsets.symmetric(vertical: 12),
    ),
    child: Text(label, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w900, letterSpacing: 1)),
  );
}

Widget _bigButton({
  required String label,
  required VoidCallback? onPressed,
  bool filled = false,
  bool accent = false,
}) {
  return SizedBox(
    width: double.infinity,
    child: ElevatedButton(
      onPressed: onPressed,
      style: ElevatedButton.styleFrom(
        backgroundColor: accent ? const Color(0xFF00FF7F) : (filled ? Colors.white : const Color(0xFF222222)),
        foregroundColor: accent ? Colors.black : (filled ? Colors.black : Colors.white),
        padding: const EdgeInsets.symmetric(vertical: 20),
        shape: const RoundedRectangleBorder(side: BorderSide.none),
      ),
      child: Text(label, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, letterSpacing: 1)),
    ),
  );
}

Future<void> _alert(BuildContext context, String title, String body) async {
  await showDialog<void>(
    context: context,
    builder: (ctx) => AlertDialog(
      backgroundColor: const Color(0xFF121212),
      title: Text(title, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900)),
      content: Text(body, style: const TextStyle(color: Color(0xFFB0B0B0))),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK', style: TextStyle(color: Color(0xFF00FF7F)))),
      ],
    ),
  );
}
