/** Whether a room text means an online session ("online per Zoom", "MS Teams", a link). Whole words only: "Onlinekurs-Raum 3" is a room. */
const ONLINE = /\b(?:online|zoom|webex|teams|bigbluebutton|bbb)\b|https?:\/\//i;

export function isOnlineRoom(room: string | undefined): boolean {
  return room !== undefined && ONLINE.test(room);
}
