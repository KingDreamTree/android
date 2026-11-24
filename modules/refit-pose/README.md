# RE:FIT Android pose detection

Local Expo module using MediaPipe Tasks Vision 0.10.32. It detects up to two people
on-device from an orientation-normalized JPEG and returns 33 landmarks per person.
The React Native screen rejects multiple people and applies the API's pose criteria.
The model runs after capture/selection, not as an automatic live-video shutter.
CPU inference is used so the same module can run on a physical phone and emulator.

Bundled model: Google's Pose Landmarker Lite, float16, version 1.

- Source: https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task
- SHA-256: `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`
- Documentation: https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker
- MediaPipe source/license: https://github.com/google-ai-edge/mediapipe (Apache-2.0)

Build a development client (`npm run android:local`) after changing Kotlin or dependencies.
Expo Go and the web preview do not contain this module and show an explicit error.
