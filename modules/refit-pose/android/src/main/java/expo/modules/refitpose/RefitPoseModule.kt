package expo.modules.refitpose

import android.graphics.BitmapFactory
import android.net.Uri
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Only normalized app-private JPEGs reach this module. No photos leave the device. */
class RefitPoseModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("RefitPose")
    AsyncFunction("detect") { uri: String ->
      val context = appContext.reactContext ?: error("앱이 준비되지 않았어요.")
      val parsed = Uri.parse(uri)
      require(parsed.scheme == "file" || parsed.scheme == "content") { "기기의 사진만 검사할 수 있어요." }
      val bitmap = context.contentResolver.openInputStream(parsed).use { stream ->
        BitmapFactory.decodeStream(stream) ?: error("사진을 읽을 수 없어요.")
      }
      try {
        val options = PoseLandmarker.PoseLandmarkerOptions.builder()
          .setBaseOptions(BaseOptions.builder().setModelAssetPath("pose_landmarker_lite.task").build())
          .setRunningMode(RunningMode.IMAGE)
          .setNumPoses(2)
          .build()
        PoseLandmarker.createFromOptions(context, options).use { detector ->
          val image = BitmapImageBuilder(bitmap).build()
          try {
            detector.detect(image).landmarks().map { pose ->
              pose.map { point ->
                mapOf("x" to point.x(), "y" to point.y(), "z" to point.z(),
                  "visibility" to point.visibility().orElse(0f))
              }
            }
          } finally { image.close() }
        }
      } finally { bitmap.recycle() }
    }
  }
}
