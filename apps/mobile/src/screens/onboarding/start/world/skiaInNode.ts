import type { SkImage, Skia as SkiaApi } from "@shopify/react-native-skia";

/** For tests: Skia as the web build has it. It runs the same drawing code as the phones' and needs no screen. */
export async function skiaInNode(): Promise<typeof SkiaApi> {
  const [{ default: CanvasKitInit }, { JsiSkApi }] = await Promise.all([
    import("canvaskit-wasm/bin/full/canvaskit"),
    import("@shopify/react-native-skia/lib/module/skia/web/JsiSkia"),
  ]);
  return JsiSkApi(await CanvasKitInit({})) as unknown as typeof SkiaApi;
}

/** How strong a picture is between two heights (0 top, 1 bottom), from clear (0) to covered (1). */
export function strength(image: SkImage, from: number, to: number): number {
  const [width, height] = [image.width(), image.height()];
  const pixels = image.readPixels() as Uint8Array;
  const rows = [Math.floor(from * height), Math.floor(to * height)] as const;
  let sum = 0;
  for (let at = rows[0] * width; at < rows[1] * width; at++) sum += pixels[at * 4 + 3] as number;
  return sum / 255 / ((rows[1] - rows[0]) * width);
}
