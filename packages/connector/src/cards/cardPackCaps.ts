/**
 * The card pack's size: 2,000 links (`MAX_LINKS`) with one of these and a text pack each fit R2's free 10 GB beside the files and
 * the relay (docs/connector.md › Limits). A card of 135 characters takes 64 bytes of it before it was
 * learnt and 112 after (German prose, measured), so it holds some 9,000 to 15,000 of them.
 */
export const MAX_CARD_PACK_BYTES = 1_000_000;
