/**
 * `Linking.openURL` in the web export (`index.js`). In the web harness nothing opens: the harness log gets `opened: <url>`. Inside
 * the Windows app the page asks for a new window, as react-native-web's own `openURL` does, which the main process never opens:
 * it hands a web or mail link to the student's browser or mail program and refuses everything else
 * (`apps/desktop/src/main/window.ts#openOutside`). Its own file, without react-native-web, so it is tested in Node (`openUrl.test.mjs`).
 */
export function openUrlOf({ insideDesktopApp, open, log }) {
  return async (url) => {
    if (insideDesktopApp()) return open(url);
    log(`opened: ${url}`);
  };
}
