/**
 * The sign-in pages' one script (docs/connector.md › Approving in the app), allowed by its hash in the pages' CSP and the same
 * bytes on every page: it reads what it needs from the page's markup and carries nothing of a request. Each page works without
 * it as before; it does two things plain HTML can't.
 *
 * On a phone, "In der App bestätigen" (`a[data-open]`) opens the app straight away and goes on to the wait page as the browser
 * steps back for the app, so the student taps once (Philip, 11.12.). No timer goes on without the app: a browser that asks
 * "In der App öffnen?" first would lose that question to the page changing under it. So that a launch the browser blocked or the
 * student cancelled never strands them on this page, a second tap follows the link to the wait page, whose "App öffnen" tries
 * again. On a computer the link goes to the wait page and its QR code, as without the script.
 *
 * The wait page (`[data-wait]`) asks again by script, and keeps `<meta http-equiv="refresh">` only for a browser without script
 * (`<noscript>`): a tap on "App öffnen" starts a navigation to the app's scheme, which cancels a pending meta refresh, so the
 * page never asked again after the student answered in the app (Philip, 11.12.: "Antwort kommt nicht an"). It also asks at once
 * when the student comes back to the browser. One reload at a time: of two at once, one would take the yes and the other end the
 * sign-in (`approvalWait.ts`). A page the browser kept and shows again on Back starts over.
 */

export const PAGE_SCRIPT =
  "(()=>{const d=document,computer=matchMedia('(hover:hover) and (pointer:fine)').matches;let gone=false,tried=false;" +
  "const go=(url,replace)=>{if(gone)return;gone=true;replace?location.replace(url):location.assign(url)};" +
  "const wait=d.querySelector('[data-wait]'),open=d.querySelector('a[data-open]');" +
  "addEventListener('pageshow',(event)=>{if(!event.persisted)return;gone=false;tried=false;if(wait)go(wait.dataset.wait,true)});" +
  "if(wait){const url=wait.dataset.wait;setTimeout(()=>go(url,true),Number(wait.dataset.refresh)*1000);" +
  "d.addEventListener('visibilitychange',()=>{if(d.visibilityState==='visible')go(url,true)})}" +
  "if(open&&!computer)open.addEventListener('click',(event)=>{event.preventDefault();if(tried)return go(open.href,false);tried=true;" +
  "location.href=open.dataset.open;d.addEventListener('visibilitychange',()=>go(open.href,false),{once:true})})})();";

/** `PAGE_SCRIPT`'s SHA-256 as the CSP names it (`pageScript.test.ts` holds the two together). */
export const PAGE_SCRIPT_HASH = "sha256-+wD3/49+sOX0PXf42BebCuuHlTwLwr4X3/c+6pI39Tk=";
