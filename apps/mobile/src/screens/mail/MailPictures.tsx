import { base64Encode, type Mailbox, type MailAttachment, type MailMessage } from "@studium-autopilot/uni";
import { useEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { RADIUS, SPACE, useTheme } from "../../ui";
import { touch } from "./mailSession";

/** What every platform's image view can draw. */
const DRAWN = /^image\/(?:png|jpe?g|gif|webp)$/;
/** Loaded without a tap, so all of a mail's pictures together stay small (encoded size); larger ones wait among the attachments. */
const PICTURES_MAX_BYTES = 3_000_000;
/** A line or a dot of a mail's layout, or a counting pixel: nothing to look at. */
const TINY = 24;

/** The pictures that belong to the text, as many as may load by themselves; the rest and the `missing` ones are attachments like any other. */
export function splitPictures(
  attachments: readonly MailAttachment[],
  missing: ReadonlySet<string>,
): {
  pictures: MailAttachment[];
  files: MailAttachment[];
} {
  const pictures: MailAttachment[] = [];
  const files: MailAttachment[] = [];
  let bytes = 0;
  for (const attachment of attachments) {
    const fits = bytes + attachment.encodedSize <= PICTURES_MAX_BYTES;
    if (attachment.inline && !missing.has(attachment.part) && DRAWN.test(attachment.mimeType) && fits) {
      bytes += attachment.encodedSize;
      pictures.push(attachment);
    } else files.push(attachment);
  }
  return { pictures, files };
}

interface Picture {
  attachment: MailAttachment;
  uri: string;
  width: number;
  height: number;
}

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
  useEffect(() => {
    let current = true;
    void (async () => {
      for (const attachment of latest.current.pictures) {
        if (!current) return;
        touch(mailbox);
        const result = await mailbox.attachment(folder, uid, attachment.part).catch(() => null);
        const uri = result?.kind === "ok" ? `data:${attachment.mimeType};base64,${base64Encode(result.value)}` : null;
        const size = uri && (await sizeOf(uri));
        if (!current) return;
        if (!uri || !size) {
          latest.current.onMissing(attachment);
          continue;
        }
        if (Math.min(size.width, size.height) < TINY) continue;
        setShown((all) => [...all.filter((p) => p.attachment.part !== attachment.part), { attachment, uri, ...size }]);
      }
    })();
    return () => {
      current = false;
    };
  }, [mailbox, folder, uid, parts]);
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
