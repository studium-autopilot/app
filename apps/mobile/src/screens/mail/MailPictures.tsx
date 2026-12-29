import { base64Encode, type Mailbox, type MailAttachment, type MailMessage } from "@studium-autopilot/uni";
import { useEffect, useMemo, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { RADIUS, SPACE, useTheme } from "../../ui";
import { hasContent, onceEach, type Picture } from "./pictureLoads";
import { touch } from "./mailSession";

const sizeOf = (uri: string): Promise<{ width: number; height: number } | null> =>
  new Promise((resolve) =>
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      () => resolve(null),
    ),
  );

/**
 * The pictures sent inside the mail (a screenshot, a poster), under the text: they came with it, so showing them tells nobody
 * anything. A picture a mail only links to stays unloaded: its server would learn that and when the mail was read.
 */
export function MailPictures({
  mailbox,
  message,
  pictures,
  onOpen,
  onMissing,
}: {
  mailbox: Mailbox;
  message: MailMessage;
  pictures: readonly MailAttachment[];
  onOpen: (attachment: MailAttachment) => void;
  /** The picture can't be shown (it didn't come, or nothing here can draw it): it belongs among the attachments then. */
  onMissing: (attachment: MailAttachment) => void;
}) {
  const { colors } = useTheme();
  const [shown, setShown] = useState<readonly Picture[]>([]);
  const { folder, uid } = message.summary;
  // The parts say which pictures; the array is a new one with every read of the same mail.
  const parts = pictures.map((picture) => picture.part).join();
  const latest = useRef({ pictures, onMissing });
  latest.current = { pictures, onMissing };
  const load = useMemo(
    () =>
      onceEach(async (attachment) => {
        touch(mailbox);
        const result = await mailbox.attachment(folder, uid, attachment.part).catch(() => null);
        if (result?.kind !== "ok") return null;
        const uri = `data:${attachment.mimeType};base64,${base64Encode(result.value)}`;
        const size = await sizeOf(uri);
        return size && { attachment, uri, ...size };
      }),
    [mailbox, folder, uid],
  );
  useEffect(() => {
    let current = true;
    void (async () => {
      for (const attachment of latest.current.pictures) {
        const picture = await load(attachment);
        if (!current) return;
        if (!picture) latest.current.onMissing(attachment);
        else if (hasContent(picture))
          setShown((all) => [...all.filter((p) => p.attachment.part !== attachment.part), picture]);
      }
    })();
    return () => {
      current = false;
    };
  }, [load, parts]);
  if (!shown.length) return null;
  return (
    <View style={styles.pictures}>
      {shown.map(({ attachment, uri, width, height }) => (
        <Pressable
          key={attachment.part}
          onPress={() => onOpen(attachment)}
          accessibilityRole="button"
          accessibilityLabel={`Bild ${attachment.fileName}`}
          style={[styles.frame, { width, borderColor: colors.border }]}
        >
          <Image source={{ uri }} style={{ width: "100%", aspectRatio: width / height }} accessible={false} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pictures: { gap: SPACE.m },
  frame: {
    maxWidth: "100%",
    borderRadius: RADIUS.control,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
});
