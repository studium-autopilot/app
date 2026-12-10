/**
 * What the mirror needs from the platform (`AppStoreDeps.mirror`, docs/mirror.md): HTTP out. The device passes expo/fetch
 * (`native/expoDeps.ts`), the web harness and the app tests the stand-in server (`native/webMirror.ts`). Absent: this build has
 * no mirror, and Einstellungen shows none.
 */
import type { MirrorFetch } from "../../native/mirrorHttp";

export interface MirrorDeps {
  fetch: MirrorFetch;
  /**
   * The stand-in server: demo mode may push to it. Never to a real one, where the demo's invented files would take the place of
   * the student's.
   */
  standIn?: boolean;
}
