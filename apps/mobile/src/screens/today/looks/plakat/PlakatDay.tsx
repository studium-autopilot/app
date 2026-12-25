import { useEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { atLuminance, FIELD_LUMINANCE, headTop, RADIUS, SPACE, useLayout, useTheme, type Theme } from "../../../../ui";
import type { Day } from "../dayTypes";
import type { LookProps } from "../lookProps";
import { ChangesFoot } from "./ChangesFoot";
import { DaysAhead } from "./DaysAhead";
import { NoPlan } from "./NoPlan";
import { PlakatHead } from "./PlakatHead";
import { PlakatLead } from "./PlakatLead";
import { Programme } from "./Programme";
import { programmeOf } from "./programmeRows";
import { RegistrationStrip } from "./RegistrationStrip";
import { RibbonBand } from "./RibbonBand";
import { ribbonOf } from "./ribbon";
import { usePoster } from "./usePoster";
import { WhatWaits } from "./WhatWaits";

/**
 * "Plakat": one thing fills the upper half in its own deep colour, up to the screen's edge, as a poster does: a huge number, its
 * name, its door, the day as a ribbon, and at its foot what changed. Under it only type: the next dates as large days, then what
 * there is to read and to learn as large figures.
 */
export function PlakatDay({ day, name, semester, onField }: LookProps) {
  const theme = useTheme();
  const { margin } = useLayout();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const poster = usePoster();
  const field = fieldColour(day, theme);
  const [height, setHeight] = useState(window.height);
  useEffect(() => onField({ colour: field, height }), [onField, field, height]);
  useEffect(() => () => onField(null), [onField]);
  const top = headTop(insets.top, false);
  const far = day.moment === "far";
  const ribbon = day.lead && !far && !poster.large ? ribbonOf(day, poster) : null;
  const programme = day.lead && !far ? programmeOf(day, ribbon) : [];
  const attached = day.registrations.length > 0;
  return (
    <View style={{ gap: SPACE.l }}>
      <View
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
        style={{ marginHorizontal: -margin, marginTop: -top }}
      >
        {/* A long pull shows the field's colour above it, not the page's. */}
        <View style={[styles.above, { backgroundColor: field }]} />
        <View style={[styles.field, attached ? null : styles.end, { backgroundColor: field }]}>
          <View
            style={{
              paddingTop: top,
              paddingHorizontal: poster.side,
              paddingBottom: poster.short ? SPACE.m : SPACE.l,
              gap: poster.short ? SPACE.s : SPACE.m,
            }}
          >
            <PlakatHead day={day} name={name} semester={semester} field={field} />
            {day.lead ? <PlakatLead day={day} lead={day.lead} field={field} /> : <NoPlan day={day} field={field} />}
            {far ? <DaysAhead day={day} field={field} /> : null}
            {ribbon ? <RibbonBand ribbon={ribbon} field={field} /> : null}
            {programme.length ? <Programme rows={programme} field={field} /> : null}
          </View>
          <ChangesFoot day={day} rows={programme} field={field} />
        </View>
        {day.registrations.map((item, i) => (
          <RegistrationStrip key={item.key} item={item} last={i === day.registrations.length - 1} />
        ))}
      </View>
      <WhatWaits day={day} />
    </View>
  );
}

/** The colour of what the poster is about: the class's own, red for an exam, the calendar's blue in a break, slate for another day. */
export function fieldColour(day: Day, { colors, eventKinds, scheme }: Theme): string {
  const { lead, moment } = day;
  if (!lead || (moment === "soon" && !lead.exam)) return colors.stage;
  const own = moment === "far" ? eventKinds.uni : lead.exam ? colors.bad : lead.colour;
  return atLuminance(own, FIELD_LUMINANCE[scheme]);
}

const styles = StyleSheet.create({
  above: { position: "absolute", left: 0, right: 0, top: -600, height: 601 },
  field: { overflow: "hidden" },
  end: { borderBottomLeftRadius: RADIUS.overlay, borderBottomRightRadius: RADIUS.overlay },
});
