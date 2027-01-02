/**
 * What the mirror needs from the platform (`AppStoreDeps.mirror`): HTTP out. The device passes expo/fetch
 * (`native/expoDeps.ts`), the web harness and the app tests the stand-in server (`native/webMirror.ts`). Absent: this build has
 * no mirror, and Einstellungen shows none.
 */
import type { MirrorFetch } from "../../native/mirrorHttp";

export interface MirrorDeps {
  fetch: MirrorFetch;
  /**
   * The Windows app's main process, which sends the documents, asks the student about a new address in its own window; false when they
   * said no. Absent elsewhere, where the sheet is all there is between the student and the address.
   */
  confirm?(address: string): Promise<boolean>;
  /**
   * The stand-in server: demo mode may push to it. Never to a real one, where the demo's invented files would take the place of
   * the student's.
   */
  standIn?: boolean;
}
