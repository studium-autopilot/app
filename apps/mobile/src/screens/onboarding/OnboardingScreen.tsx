import {
  choosesThesisPart,
  familyOf,
  headedDegree,
  isOtherProgramme,
  OTHER_PROGRAMME,
  parseDecimalGrade,
  partSlot,
  partsOfPick,
  poChoices,
  poOfFamily,
  programmeOf,
  withPart,
  type ProgrammeFamily,
  type SemesterName,
} from "@studium-autopilot/core";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Linking, StyleSheet, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import { useActions, useSnapshot, type AnsweredTrack } from "../../state/store";
import { Button } from "../../ui/Button";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useReduceMotion } from "../../ui/useReduceMotion";
import { gradeDraft, targetHint } from "../../ui/gradeText";
import { requestableProgramme } from "../../services/programmeRequest";
import { useNow } from "../model/useNow";
import { deviceWord } from "../settings/deviceWord";
import { defaultStudyStart, partInSlot } from "../settings/profileChoices";
import type { StorageRoot } from "../settings/storageText";
import { useUniLogin } from "../settings/UniLoginForm";
import { FolderStep, useFolderPick } from "./FolderStep";
import { folderPath } from "./folderText";
import { heldTrack, obsidianFor } from "./heldTrack";
import { StackedFrame, WideFrame, type Anchor, type FrameParts } from "./OnboardingFrame";
import { OnboardingProgress } from "./OnboardingProgress";
import { OBSIDIAN_PULL_URL, type ObsidianAnswers } from "./obsidianLink";
import { furthestOf, neighbour, obsidianLeftOut, obsidianTaken, onboardingSteps, shownStep, stepCount, summarySteps, type OnboardingStep } from "./onboardingSteps";
import { welcomeOffersJoin, welcomeOffersObsidian } from "./joinText";
import { AboutStep, InterestsStep, LoginStep, PoStep, ProgrammeStep, StartStep, StorageStep, TrackStep } from "./OnboardingStepViews";
import { PartStep } from "./PartStep";
import { OnboardingSummary, type OnboardingDraft } from "./OnboardingSummary";
import { stepTitle } from "./stepTitle";
import { useObsidianLink } from "./useObsidianLink";
import { WelcomeStep } from "./WelcomeStep";

/** How far a step slides in from the side it comes from, and how long it takes. */
const SLIDE = 24;
const SLIDE_MS = 260;
/** The step's button on an iPad, where it follows the step instead of spanning the phone: a clear target, not a bar. */
const REGULAR_BUTTON = 240;

/**
 * First start, one decision per screen (`onboardingSteps`): welcome, Studiengang, the Nebenfach or second subject of a degree made
 * of parts (`PartStep`), Studienbeginn, Variante, Über dich (Vorname and
 * Zielnote, optional), interests, where the documents live, Uni-Login with "Später". The progress bar and the way back at the
 * top; the answers so far as "Deine Angaben" (`OnboardingSummary`), above the step on a phone and beside it on a wide iPad, each
 * row a way back to its step. The step's button at the bottom on a phone, under the step on an iPad (`OnboardingFrame`); on the
 * last step "Verbinden" in that place, "Später" under it on a phone and beside it on an iPad, under it where it doesn't fit.
 * What is stored when: the programme with its parts and each followed group at once, the storage place before the login (so the first
 * documents land there), Vorname and Zielnote as their step is left, Studienbeginn and Variante when the start completes. The
 * central data is fetched as the screen opens; without it (offline) the interests step stays away and Einstellungen › Quellen
 * und Interessen has the groups.
 * "Mein Studiengang fehlt" (Philip, 05.12.) stores the programme `other` at once like any pick, then holds the student on the
 * step until they named it; going on asks for it (`askForProgramme`), the Zielnote and the faculty's groups stay away.
 * Opened from Obsidian's "Angaben übernehmen" (`useObsidianLink`), the answers the link carries fill the steps, the welcome lists
 * them, and the short path leaves out what they answered and the interests (`obsidianLeftOut`); a row of "Deine Angaben" opens
 * its step again. The welcome's "Von Obsidian umsteigen" asks Obsidian for that link (`OBSIDIAN_PULL_URL`), so whoever installed
 * the app from Obsidian's call needn't go back there; without Obsidian on the device the welcome says so. The Windows app's
 * welcome has no "Von Obsidian umsteigen" (it registers no link Obsidian could answer with) and has "Ich nutze die App schon auf
 * einem anderen Gerät" where the build has the relay, which opens the code sheet (`/verbinden`, `JoinSheet`); `joinText.ts`.
 * On Android the storage step asks for the folder the documents go to (`FolderStep`), and its button picks one until a folder
 * with a grant is there: neither the demo nor a real login has a place for documents without it.
 */
export function OnboardingScreen() {
  const actions = useActions();
  const { study, interests, ready, onboarded, settings } = useSnapshot();
  const { today } = useNow();
  const { regular, wide } = useLayout();
  const reduce = useReduceMotion();
  const [wanted, setWanted] = useState<OnboardingStep>("welcome");
  const [furthest, setFurthest] = useState<OnboardingStep>("welcome");
  const [studyStart, setStudyStart] = useState<SemesterName>(defaultStudyStart(today));
  /** The Variante picked in its step, with the PO it was picked for (`heldTrack`). */
  const [picked, setPicked] = useState<AnsweredTrack | null>(null);
  const [storage, setStorage] = useState<StorageRoot | null>(null);
  const folder = useFolderPick();
  const [firstName, setFirstName] = useState("");
  const [targetGrade, setTargetGrade] = useState("");
  /** "Mein Studiengang fehlt": its name from the university's list, which the programme step's button waits for (`MissingProgramme`). */
  const [missingName, setMissingName] = useState(() => requestableProgramme(settings.programmeRequest?.programme ?? "") ?? "");
  const [motion] = useState(() => new Animated.Value(1));
  const [direction, setDirection] = useState<1 | -1>(1);
  /** The answers from Obsidian, null without a link; the steps of them the student opened again stay in the path. */
  const [fromObsidian, setFromObsidian] = useState<ObsidianAnswers | null>(null);
  const [opened, setOpened] = useState<readonly OnboardingStep[]>([]);
  /** "Von Obsidian umsteigen" found no app for Obsidian's links on this device. */
  const [noObsidian, setNoObsidian] = useState(false);
  const tracks = study.catalog.tracks;
  const other = isOtherProgramme(study.profile);
  // Picked, the programme step holds the student until they named the programme (Philip, 05.12.).
  const missingUnnamed = other && requestableProgramme(missingName) === null;
  const programmeId = programmeOf(study.profile);
  // A Variante belongs to its PO: one picked or brought from Obsidian for another PO is no answer while this one is held.
  const track = heldTrack(programmeId, picked, fromObsidian);
  const obsidian = obsidianFor(programmeId, fromObsidian);
  const taken = obsidian ? obsidianTaken(obsidian) : [];
  const family = other ? undefined : familyOf(programmeId);
  // The POs the study start leaves open: the step asks only where there are two.
  const pos = family ? poChoices(family, studyStart, today) : [];
  // A degree made of parts: its second part is a step of its own, where the thesis goes a choice for later (Einstellungen).
  const degree = other ? null : headedDegree(study.profile);
  const slot = degree && partSlot(degree.frame);
  const thesisLater = degree !== null && choosesThesisPart(degree.frame);
  const steps = onboardingSteps({
    part: slot !== null,
    pos: pos.length,
    tracks: thesisLater ? 1 : tracks.length,
    groups: interests.groups.length,
    leftOut: obsidian ? obsidianLeftOut(obsidian, opened) : [],
    outside: !interests.inDepartment,
  });
  const step = shownStep(steps, wanted);
  const count = stepCount(steps, step);
  const grade = parseDecimalGrade(targetGrade, study.catalog.grades);
  // "Später" tapped twice, or after "Verbinden" already finished: the start completes once.
  const finishing = useRef(false);
  const finish = () => {
    if (finishing.current) return;
    finishing.current = true;
    // A programme with one Variante has nothing to choose. The store checks the PO against this start in the same write, and keeps
    // the Variante only under the PO it was answered for: this closure may be the one a sign-in started with, from before an
    // Obsidian link changed the programme, and a start tap's move may still be on its way.
    const chosen = track ?? (tracks.length === 1 && tracks[0] ? tracks[0].id : "open");
    void actions.completeOnboarding({ studyStart, track: chosen === "open" ? "open" : { id: chosen, of: programmeId } }).finally(() => {
      finishing.current = false;
    });
  };
  // Held here, not in the step: "Verbinden" is the step's button, pinned where Weiter is.
  const login = useUniLogin(() => finish());
  useObsidianLink((answers) => {
    setFromObsidian(Object.keys(answers).length ? answers : null);
    setOpened([]);
    if (answers.studyStart) setStudyStart(answers.studyStart);
    // The link's Variante, held for the link's programme (`heldTrack`), replaces one picked before it.
    if (answers.track) setPicked(null);
    if (answers.firstName) setFirstName(answers.firstName);
    if (answers.targetGrade !== undefined) setTargetGrade(gradeDraft(answers.targetGrade, study.catalog.grades));
    if (answers.userName) login.prefill(answers.userName);
    // A link while the screen is open starts over at the welcome, which lists what came.
    setDirection(-1);
    setWanted("welcome");
    setFurthest("welcome");
  });

  // Only at the first start: while the store loads, every launch shows this screen for a moment (the guard knows no student yet),
  // and a fetch from there ran at each launch, held back the launch's full refresh and filled the refresh log with "Von dir".
  useEffect(() => {
    if (ready && !onboarded) void actions.refresh("central");
  }, [actions, ready, onboarded]);
  // Each step slides in a little from the side it comes from; under Reduce Motion it fades in place.
  useEffect(() => {
    motion.setValue(0);
    Animated.timing(motion, { toValue: 1, duration: SLIDE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [step, motion]);

  /** Vorname and Zielnote, both optional, stored as their step is left either way, as Einstellungen' sheets store them. */
  const storeAbout = () => {
    const name = firstName.trim() || undefined;
    if (name !== study.profile.firstName) void actions.answerFirstStart({ firstName: name });
    if (!other && grade.kind === "grade" && grade.value !== study.profile.targetGrade) void actions.answerFirstStart({ targetGrade: grade.value });
  };
  const goTo = (next: OnboardingStep) => {
    // By the whole sequence: a row of "Deine Angaben" may open a step the short path left out.
    const forward = next !== step && furthestOf(step, next) === next;
    // Not past the programme step, by Weiter or a row of "Deine Angaben", while "Mein Studiengang fehlt" has no name.
    if (forward && step === "programme" && missingUnnamed) return;
    // Going on asks for it: kept on the device and sent once online (`services/programmeRequest.ts`); the Windows app only keeps it.
    if (forward && step === "programme" && other) void actions.askForProgramme(missingName);
    if (step === "about") storeAbout();
    // Before the login, so the first documents already land in the chosen place.
    if (forward && step === "storage" && storage) void actions.setDocumentStorage(storage);
    setDirection(forward ? 1 : -1);
    setWanted(next);
    setFurthest((reached) => furthestOf(reached, next));
  };
  /** A row of "Deine Angaben": its step, also one the short path left out, which then stays in it. */
  const open = (next: OnboardingStep) => {
    if (!steps.includes(next)) setOpened((before) => [...before, next]);
    goTo(next);
  };
  /**
   * The programme, with the parts of the degree it heads (the stored ones that still fit it kept, `partsOfPick`); a single
   * programme clears them. Another programme, also another PO, asks its own Variante (`heldTrack`).
   */
  const pickProgramme = (programme: string, parts = partsOfPick(study.profile, programme)) => void actions.answerFirstStart({ programme, parts });
  /** The part step's pick, its PO by the study start as the programme step's; null is "Mein Fach fehlt". */
  const pickPart = (subject: ProgrammeFamily | null) => {
    if (!degree) return;
    const part = subject ? poOfFamily(subject, partInSlot(degree) ?? "", studyStart, today) : null;
    pickProgramme(programmeId, withPart(degree, part));
  };
  /**
   * The PO follows the study start, except one the student chose in the PO step while the new start allows it (`poForStart`); in
   * a degree made of parts each part's. The store moves it inside its write, from the PO the tap before left: this render's PO may
   * be one a write still on its way replaces.
   */
  const changeStart = (start: SemesterName) => {
    setStudyStart(start);
    if (family) void actions.followFirstStart(studyStart, start);
  };
  const go = (by: 1 | -1) => {
    const next = neighbour(steps, step, by);
    if (next) goTo(next);
  };

  const body =
    step === "welcome" ? (
      <WelcomeStep fromObsidian={fromObsidian !== null} noObsidian={noObsidian} />
    ) : step === "programme" ? (
      <ProgrammeStep
        onPicked={(picked) => pickProgramme(poOfFamily(picked, programmeId, studyStart, today))}
        missing={{ picked: other, onPick: () => pickProgramme(OTHER_PROGRAMME), name: missingName, onName: setMissingName }}
      />
    ) : step === "part" ? (
      degree ? <PartStep degree={degree} onPicked={pickPart} /> : null
    ) : step === "start" ? (
      <StartStep value={studyStart} onChange={changeStart} />
    ) : step === "po" ? (
      family ? <PoStep family={family} choices={pos} value={programmeId} start={studyStart} onChange={pickProgramme} /> : null
    ) : step === "track" ? (
      <TrackStep value={track ?? "open"} onChange={(id) => setPicked({ id, of: programmeId })} />
    ) : step === "about" ? (
      <AboutStep name={firstName} onName={setFirstName} grade={targetGrade} onGrade={setTargetGrade} hint={targetHint(study.catalog.grades)} gradeProblem={grade.kind === "invalid"} withGrade={!other} />
    ) : step === "interests" ? (
      <InterestsStep />
    ) : step === "storage" && folder ? (
      <FolderStep folder={folder} />
    ) : step === "storage" ? (
      // Without a pick the files stay on the device, so that is what the step shows; only a pick is stored.
      <StorageStep value={storage ?? "device"} onChange={setStorage} />
    ) : (
      <LoginStep fields={login.fields} remedy={login.remedy} />
    );
  const buttonStyle = regular ? styles.regularButton : null;
  // Obsidian answers with the link that `useObsidianLink` takes; openURL fails when no app handles obsidian:// here.
  const pull = () => {
    setNoObsidian(false);
    Linking.openURL(OBSIDIAN_PULL_URL).catch(() => setNoObsidian(true));
  };
  const action =
    step === "login" ? (
      <View style={regular ? styles.besideButtons : styles.stackedButtons}>
        <Button label="Verbinden" variant="main" wide={!regular} style={buttonStyle} {...login.connect} />
        <Button label="Später" variant="quiet" wide={!regular} onPress={finish} />
      </View>
    ) : step === "welcome" && fromObsidian === null ? (
      // A third button takes a line of its own under the row: beside the two it ran out of a wide window.
      <View style={regular ? styles.welcomeButtons : styles.stackedButtons}>
        <View style={regular ? styles.besideButtons : styles.stackedButtons}>
          <Button label="Los geht’s" variant="main" wide={!regular} style={buttonStyle} onPress={() => go(1)} />
          {welcomeOffersObsidian(desktopScreens()) ? <Button label="Von Obsidian umsteigen" variant="quiet" wide={!regular} onPress={pull} /> : null}
        </View>
        {welcomeOffersJoin(desktopScreens(), settings.relay) ? (
          <Button
            label="Ich nutze die App schon auf einem anderen Gerät"
            variant="quiet"
            wide={!regular}
            style={regular ? styles.underRow : null}
            onPress={() => router.push("/verbinden")}
          />
        ) : null}
      </View>
    ) : step === "storage" && folder && folder.state?.kind !== "ready" ? (
      <Button label="Ordner wählen" variant="main" wide={!regular} style={buttonStyle} disabled={folder.state === null} onPress={() => void folder.pick()} />
    ) : (
      <Button
        label={step === "welcome" ? "Los geht’s" : "Weiter"}
        variant="main"
        wide={!regular}
        style={buttonStyle}
        disabled={(step === "about" && grade.kind === "invalid" && !other) || (step === "programme" && missingUnnamed)}
        onPress={() => go(1)}
      />
    );
  const draft: OnboardingDraft = {
    studyStart,
    track: track ?? "open",
    firstName,
    targetGrade: grade.kind === "grade" ? grade.value : null,
    storage: storage ?? "device",
    ...(folder ? { folder: folder.state?.kind === "ready" ? folderPath(folder.state.uri) : "" } : {}),
    missingName,
  };
  // A wide iPad keeps its two columns from the welcome on, so the step's column stays where the welcome stood.
  const beside = wide;
  const parts: FrameParts = {
    onBack: step === "welcome" ? null : () => go(-1),
    progress: count ? <OnboardingProgress index={count.index} count={count.count} /> : null,
    title: stepTitle(step, deviceWord() === "PC", slot?.role),
    body,
    action,
    summary:
      step === "welcome" && !taken.length ? null : (
        <OnboardingSummary steps={summarySteps(steps, step, furthest, beside, taken)} current={beside ? step : null} draft={draft} onOpen={open} />
      ),
    motion: {
      opacity: motion,
      transform: [{ translateX: reduce ? 0 : motion.interpolate({ inputRange: [0, 1], outputRange: [direction * SLIDE, 0] }) }],
    },
  };
  if (beside) return <WideFrame parts={parts} welcome={step === "welcome"} />;
  return <StackedFrame parts={parts} anchor={anchorOf(step, regular)} />;
}

/**
 * Where a stacked step stands. On a phone at the bottom, over Weiter, except the Studiengang: its degrees switch lists of 2 to
 * 10 rows, and a list that grew upward would move the switch under the finger (design.md: switching never moves the control);
 * and the part step, a list as long as the subjects that combine, read from the top as the Studiengang's.
 * On an iPad, whose button follows the step, from the top; the welcome in the middle.
 */
function anchorOf(step: OnboardingStep, regular: boolean): Anchor {
  if (regular) return step === "welcome" ? "centre" : "top";
  return step === "programme" || step === "part" ? "top" : "bottom";
}

const styles = StyleSheet.create({
  regularButton: { minWidth: REGULAR_BUTTON },
  // Side by side while they fit, the next one under where it doesn't (large text on an iPad: "Von Obsidian umsteigen" beside
  // "Los geht’s"). Across the column, so the wrap and a label's second line measure against its width, not the row's own.
  besideButtons: { alignSelf: "stretch", flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.s },
  stackedButtons: { alignSelf: "stretch", gap: SPACE.xs },
  welcomeButtons: { gap: SPACE.xs },
  // A quiet button's text stands in by its padding: pulled back by it, the line starts where the column and "Los geht’s" do.
  underRow: { alignSelf: "flex-start", marginLeft: -SPACE.s },
});
