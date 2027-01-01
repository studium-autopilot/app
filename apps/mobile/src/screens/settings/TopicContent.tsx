import { insideDesktopApp } from "../../native/desktopPlatform";
import { useActions, useSnapshotSelector } from "../../state/store";
import { AboutSettings } from "./AboutSettings";
import { AppearancePicker } from "./AppearancePicker";
import { AssistantSettings } from "./AssistantSettings";
import { DataSettings } from "./DataSettings";
import { LoginSettings } from "./LoginSettings";
import { NotificationSettings } from "./NotificationSettings";
import { NotionSettings } from "./NotionSettings";
import { ProfileSettings } from "./ProfileSettings";
import { RowGroup, SettingRow } from "../../ui";
import { SourcesSettings } from "./SourcesSettings";
import { ZoomRow } from "./ZoomRow";
import type { TopicId } from "./topics";

/**
 * Darstellung: three previews of the app in miniature, Hell, Dunkel and Automatisch, and under them in the same group the switch
 * to the app's own colours, which repaints the previews with the page. In the Windows app a second group sizes the window
 * (`ZoomRow`).
 */
function AppearanceSettings() {
  const settings = useSnapshotSelector((s) => s.settings);
  const actions = useActions();
  return (
    <>
      <RowGroup>
        <AppearancePicker
          value={settings.appearance}
          onChange={(appearance) => void actions.settings.setAppearance(appearance)}
        />
        {/* The template's colours are the default; the switch names the other design, so on means a change from it. */}
        <SettingRow
          symbol="paintpalette"
          title="Farben wie das App-Symbol"
          detail="Kobaltblau statt Elfenbein"
          active={settings.colourSet === "app"}
          toggle={{
            value: settings.colourSet === "app",
            onChange: (on) => void actions.settings.setColourSet(on ? "app" : "obsidian"),
          }}
        />
      </RowGroup>
      {insideDesktopApp() ? <ZoomRow /> : null}
    </>
  );
}

/** A topic's groups of rows, the same on the iPhone's page and beside the iPad's list. */
export function TopicContent({ id }: { id: TopicId }) {
  switch (id) {
    case "angaben":
      return <ProfileSettings />;
    case "quellen":
      return <SourcesSettings />;
    case "mitteilungen":
      return <NotificationSettings />;
    case "uni-login":
      return <LoginSettings />;
    case "ki":
      return <AssistantSettings />;
    case "notion":
      return <NotionSettings />;
    case "daten":
      return <DataSettings />;
    case "darstellung":
      return <AppearanceSettings />;
    case "ueber":
      return <AboutSettings />;
  }
}
