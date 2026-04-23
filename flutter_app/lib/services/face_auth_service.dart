import 'dart:async';
import 'dart:io';
import 'dart:math';

import 'package:camera/camera.dart';
import 'package:google_mlkit_face_detection/google_mlkit_face_detection.dart';

import '../mlkit_camera_utils.dart';

/// ML Kit face landmarks as a compact signature. Uses the camera **image
/// stream** with NV21/BGRA (required on Android) — JPEG stills often fail detection.
class FaceAuthService {
  FaceDetector? _detector;
  static const _poseMinYaw = 14.0;

  Future<void> loadModels() async {
    await close();
    _detector = FaceDetector(
      options: FaceDetectorOptions(
        performanceMode: FaceDetectorMode.accurate,
        enableLandmarks: true,
        minFaceSize: 0.12,
      ),
    );
  }

  Future<void> close() async {
    await _detector?.close();
    _detector = null;
  }

  List<double> _descriptorFromFace(Face face) {
    final box = face.boundingBox;
    final w = max(box.width, 1.0);
    final left = box.left;
    final top = box.top;
    final out = <double>[];
    for (final type in FaceLandmarkType.values) {
      final lm = face.landmarks[type];
      if (lm != null) {
        out.add((lm.position.x - left) / w);
        out.add((lm.position.y - top) / w);
      } else {
        out.add(0);
        out.add(0);
      }
    }
    return out;
  }

  Face? _pickLargest(List<Face> faces) {
    if (faces.isEmpty) return null;
    faces.sort((a, b) => b.boundingBox.longestSide.compareTo(a.boundingBox.longestSide));
    return faces.first;
  }

  bool _matchesPose(Face face, String pose) {
    final yaw = face.headEulerAngleY ?? 0.0;
    switch (pose) {
      case 'front':
        return yaw.abs() <= 10.0;
      case 'left':
        return yaw >= _poseMinYaw;
      case 'right':
        return yaw <= -_poseMinYaw;
      default:
        return true;
    }
  }

  Future<void> _safeStopStream(CameraController controller) async {
    if (!controller.value.isStreamingImages) return;
    try {
      await controller.stopImageStream();
    } catch (_) {}
  }

  Future<List<double>?> descriptorFromFilePath(String path) async {
    final detector = _detector;
    if (detector == null) return null;
    try {
      final input = InputImage.fromFilePath(path);
      final faces = await detector.processImage(input);
      final face = _pickLargest(faces);
      if (face == null) return null;
      return _descriptorFromFace(face);
    } catch (_) {
      return null;
    }
  }

  /// iOS: JPEG still often works with ML Kit from path.
  Future<List<double>?> _descriptorFromTakePicture(CameraController controller) async {
    if (_detector == null || !controller.value.isInitialized) return null;
    try {
      final file = await controller.takePicture();
      return descriptorFromFilePath(file.path);
    } catch (_) {
      return null;
    }
  }

  /// Android / fallback: one short burst from the preview stream (NV21 + rotation).
  Future<List<double>?> _descriptorFromImageStream(CameraController controller) async {
    final detector = _detector;
    if (detector == null || !controller.value.isInitialized) return null;

    await _safeStopStream(controller);

    final completer = Completer<List<double>?>();
    var frames = 0;
    const maxFrames = 50;
    var busy = false;

    Future<void> finishNull() async {
      if (completer.isCompleted) return;
      await _safeStopStream(controller);
      completer.complete(null);
    }

    Future<void> onFrame(CameraImage image) async {
      if (completer.isCompleted) return;
      try {
        final input = buildInputImageFromCameraImage(image, controller, controller.description);
        if (input != null) {
          final faces = await detector.processImage(input);
          final face = _pickLargest(faces);
          if (face != null && !completer.isCompleted) {
            await _safeStopStream(controller);
            completer.complete(_descriptorFromFace(face));
          }
        }
      } catch (_) {}
    }

    try {
      await controller.startImageStream((CameraImage image) {
        if (completer.isCompleted) return;
        frames++;
        if (frames > maxFrames) {
          unawaited(finishNull());
          return;
        }
        if (busy) return;
        busy = true;
        unawaited(() async {
          try {
            await onFrame(image);
          } finally {
            busy = false;
          }
        }());
      });
    } catch (_) {
      if (!completer.isCompleted) completer.complete(null);
    }

    return completer.future.timeout(
      const Duration(seconds: 9),
      onTimeout: () async {
        await _safeStopStream(controller);
        return null;
      },
    );
  }

  Future<List<double>?> getFaceDescriptorForPose(
    CameraController controller, {
    required String pose,
  }) async {
    final detector = _detector;
    if (detector == null || !controller.value.isInitialized) return null;

    await _safeStopStream(controller);

    final completer = Completer<List<double>?>();
    var frames = 0;
    const maxFrames = 90;
    var busy = false;

    Future<void> finishNull() async {
      if (completer.isCompleted) return;
      await _safeStopStream(controller);
      completer.complete(null);
    }

    Future<void> onFrame(CameraImage image) async {
      if (completer.isCompleted) return;
      try {
        final input = buildInputImageFromCameraImage(image, controller, controller.description);
        if (input != null) {
          final faces = await detector.processImage(input);
          final face = _pickLargest(faces);
          if (face != null && _matchesPose(face, pose) && !completer.isCompleted) {
            await _safeStopStream(controller);
            completer.complete(_descriptorFromFace(face));
          }
        }
      } catch (_) {}
    }

    try {
      await controller.startImageStream((CameraImage image) {
        if (completer.isCompleted) return;
        frames++;
        if (frames > maxFrames) {
          unawaited(finishNull());
          return;
        }
        if (busy) return;
        busy = true;
        unawaited(() async {
          try {
            await onFrame(image);
          } finally {
            busy = false;
          }
        }());
      });
    } catch (_) {
      if (!completer.isCompleted) completer.complete(null);
    }

    return completer.future.timeout(
      const Duration(seconds: 12),
      onTimeout: () async {
        await _safeStopStream(controller);
        return null;
      },
    );
  }

  List<double>? averageDescriptors(List<List<double>> descriptors) {
    if (descriptors.isEmpty) return null;
    final len = descriptors.first.length;
    if (len == 0 || descriptors.any((d) => d.length != len)) return null;
    final out = List<double>.filled(len, 0);
    for (final d in descriptors) {
      for (var i = 0; i < len; i++) {
        out[i] += d[i];
      }
    }
    for (var i = 0; i < len; i++) {
      out[i] /= descriptors.length;
    }
    return out;
  }

  Future<List<double>?> getFaceDescriptor(CameraController controller) async {
    if (_detector == null || !controller.value.isInitialized) return null;

    if (Platform.isIOS) {
      for (var i = 0; i < 2; i++) {
        final d = await _descriptorFromTakePicture(controller);
        if (d != null) return d;
        await Future<void>.delayed(const Duration(milliseconds: 120));
      }
    }

    return _descriptorFromImageStream(controller);
  }

  bool compareFaces(List<double> a, List<double> b) {
    if (a.isEmpty || b.isEmpty || a.length != b.length) return false;
    var sum = 0.0;
    for (var i = 0; i < a.length; i++) {
      final d = a[i] - b[i];
      sum += d * d;
    }
    final distance = sqrt(sum);
    return distance < 0.78;
  }
}
