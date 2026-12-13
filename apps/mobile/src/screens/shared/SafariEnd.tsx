import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { useTheme } from "../../ui/useTheme";

/** The end of a row that opens a page outside the app (a website, the textbook): `safari` in `faint`, where a chevron would say "in the app". */
export function SafariEnd() {
  const { colors } = useTheme();
  return <Icon name="safari" size={ICON.symbol} color={colors.faint} />;
}
