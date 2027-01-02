import { LoadSkiaWeb } from "@shopify/react-native-skia/lib/module/web";
import canvasKit from "canvaskit-wasm/bin/full/canvaskit.wasm";

/**
 * Skia in the browser and in the Windows app is WebAssembly (8 MB), and has to be there before a module that draws with it is
 * evaluated. So await this first and `import()` that module after it. Only the first start draws with Skia, and only it may load
 * this; once the app is set up nothing of it is fetched.
 */
export async function loadSkia(): Promise<void> {
  await LoadSkiaWeb({ locateFile: () => canvasKit });
}
