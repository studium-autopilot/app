/** An id of `length` base-36 characters from the app's random source (`deps.random`, crypto-backed on the device). */
export function randomId(random: () => number, length = 12): string {
  let out = "";
  for (let i = 0; i < length; i++) out += Math.floor(random() * 36).toString(36);
  return out;
}
