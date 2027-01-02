import type { SkPaint, SkPicture, Skia as SkiaApi } from "@shopify/react-native-skia";

export type Api = typeof SkiaApi;
export type Canvas = ReturnType<ReturnType<Api["PictureRecorder"]>["beginRecording"]>;

export function record(api: Api, draw: (canvas: Canvas, paint: SkPaint) => void): SkPicture {
  const recorder = api.PictureRecorder();
  // The ground of a week lies above its near edge: without bounds of its own a recording ends there, and was skipped whole.
  const canvas = recorder.beginRecording({ x: -1000, y: -3000, width: 4000, height: 4000 });
  const paint = api.Paint();
  paint.setAntiAlias(true);
  draw(canvas, paint);
  return recorder.finishRecordingAsPicture();
}
