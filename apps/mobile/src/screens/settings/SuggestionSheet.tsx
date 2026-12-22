import {
  isOtherProgramme,
  listedProgrammeOf,
  programmeOf,
  SUGGESTION_LIMITS,
  suggestionBody,
  type SuggestionChannel,
  type SuggestionInput,
  type SuggestionKind,
} from "@studium-autopilot/core";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { requestableProgramme } from "../../services/programmeRequest";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import {
  Button,
  ChoiceChips,
  MenuRow,
  RowGroup,
  Segmented,
  SheetScreen,
  SPACE,
  TextField,
  Txt,
  useToast,
} from "../../ui";
import { ProgrammePicker } from "./ProgrammePicker";
import { inAppText } from "./programmeText";
import {
  isSuggestionKind,
  lengthProblem,
  SUGGESTION_CHANNELS,
  SUGGESTION_KINDS,
  suggestionResultText,
} from "./suggestionText";
import { goBack } from "../../runtime/navigation";
import { useAsyncAction } from "../../runtime/useAsyncAction";

/** The group pull-down's choice for a source of nobody in the list. */
const OTHER_GROUP = "andere";

/**
 * "Fehlt etwas?": one request to the developer, a missing source, feature or programme, sent from inside the app without a name
 * (15's design, Philip's decisions of 09.11.). Opened with a kind and, for a source, a group. The sheet shows exactly what goes
 * out, a source or a feature with the student's programme; nothing is queued, so it keeps the text until a request arrived. A
 * missing programme starts empty under its own question, and the student's own doesn't go along (Philip, 16.11.: prefilled with
 * it, the field sent the student's programme where the missing one belongs). Both are picked from the university's programmes,
 * never typed (Philip, 12.12.); a missing one the app has after all leads to Studiengang instead of a request.
 */
export function SuggestionSheet() {
  const params = useLocalSearchParams<{ kind?: string; group?: string }>();
  const { study, interests, settings } = useSnapshotSelector(
    (s) => ({ study: s.study, interests: s.interests, settings: s.settings }),
    shallowEqual,
  );
  const actions = useActions();
  const toast = useToast();
  // The list's name of the student's programme; one the app doesn't have as this device asked for it, else none.
  const ownProgramme = isOtherProgramme(study.profile)
    ? (requestableProgramme(settings.programmeRequest?.programme ?? "") ?? "")
    : (listedProgrammeOf(programmeOf(study.profile))?.name ?? "");
  const [kind, setKind] = useState<SuggestionKind>(isSuggestionKind(params.kind) ? params.kind : "feature");
  const [programme, setProgramme] = useState(ownProgramme);
  const [missingProgramme, setMissingProgramme] = useState("");
  /** A programme picked as missing that the app has: the sheet says so and asks nothing. */
  const [inApp, setInApp] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [group, setGroup] = useState<string>(params.group ?? OTHER_GROUP);
  const [channel, setChannel] = useState<SuggestionChannel | null>(null);
  const [where, setWhere] = useState("");
  const { busy, run, alive } = useAsyncAction();
  const sending = busy !== null;
  const [problem, setProblem] = useState<string | null>(null);
  const input: Omit<SuggestionInput, "appVersion"> = {
    kind,
    text,
    programme: kind === "programme" ? missingProgramme : programme,
    ...(kind === "source"
      ? { group: group === OTHER_GROUP ? undefined : group, channel: channel ?? undefined, where }
      : {}),
  };
  // A field still empty keeps "Senden" off; one too long says so under itself.
  const ready = suggestionBody(input).kind === "ok";
  const send = async () => {
    if (sending || !ready) return;
    setProblem(null);
    const done = await run("run", () => actions.study.sendSuggestion(input)).catch(() => null);
    if (!alive() || (done && !done.ran)) return;
    if (!done) return setProblem("Das ging gerade nicht. Versuch es gleich noch einmal.");
    const said = suggestionResultText(done.value);
    if (said) return setProblem(said);
    toast({ text: "Danke, ist angekommen." });
    goBack("/einstellungen");
  };
  const groupOptions = [
    ...interests.groups.map((g) => ({ key: g.name, label: g.name })),
    { key: OTHER_GROUP, label: "Andere" },
  ];
  return (
    <SheetScreen
      title="Fehlt etwas?"
      closeLabel="Abbrechen"
      keyboard
      gap={SPACE.l}
      action={{ label: "Senden", onPress: () => void send(), disabled: !ready || sending }}
    >
      <Segmented<SuggestionKind> value={kind} onChange={setKind} options={SUGGESTION_KINDS} />
      {kind === "source" ? (
        <>
          {interests.groups.length ? (
            <RowGroup>
              <MenuRow title="Gruppe" value={group} options={groupOptions} onChange={setGroup} />
            </RowGroup>
          ) : null}
          <ChoiceChips label="Wo" value={channel} onChange={setChannel} options={SUGGESTION_CHANNELS} />
          <TextField
            label="Link oder Name"
            value={where}
            onChangeText={setWhere}
            autoCapitalize="none"
            autoCorrect={false}
            problem={lengthProblem(where, SUGGESTION_LIMITS.where)}
          />
        </>
      ) : null}
      {kind === "programme" ? (
        <ProgrammePicker
          label="Welcher Studiengang fehlt?"
          value={missingProgramme}
          onPick={(picked) => {
            setInApp(picked.inApp ? picked.name : null);
            setMissingProgramme(picked.inApp ? "" : picked.name);
          }}
          autoFocus={params.kind === "programme"}
        />
      ) : null}
      {kind === "programme" && inApp ? (
        <>
          <Txt variant="meta" tone="muted">
            {inAppText(inApp)}
          </Txt>
          <Button
            label="Studiengang wählen"
            icon="graduationcap"
            variant="quiet"
            small
            onPress={() => router.replace("/studiengang")}
          />
        </>
      ) : null}
      <TextField
        label={kind === "feature" ? "Was fehlt dir?" : "Anmerkung"}
        value={text}
        onChangeText={setText}
        multiline
        lines={4}
        autoFocus={kind === "feature"}
        problem={lengthProblem(text, SUGGESTION_LIMITS.text)}
      />
      {kind === "programme" ? null : (
        <ProgrammePicker
          label="Studiengang"
          value={programme}
          onPick={(picked) => setProgramme(picked.name)}
          clear={{ label: "Nicht mitsenden", onPress: () => setProgramme("") }}
          markInApp={false}
        />
      )}
      {problem ? (
        <Txt variant="meta" tone="warn">
          {problem}
        </Txt>
      ) : null}
      <Txt variant="meta" tone="muted">
        Geht ohne deinen Namen an den Entwickler. Schreib keine persönlichen Daten hinein. Antworten kann die App nicht.
      </Txt>
    </SheetScreen>
  );
}
