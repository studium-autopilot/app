import {
  choosesThesisPart,
  familyOf,
  headedDegree,
  isOtherProgramme,
  parseDecimalGrade,
  partSlot,
  partsOfPick,
  poOfFamily,
  programmeOf,
  withPart,
  type ProgrammeFamily,
  type ProgrammeId,
  type SemesterName,
} from "@studium-autopilot/core";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Linking } from "react-native";
import { shallowEqual, useActions, useSnapshotSelector, type AnsweredTrack } from "../../state/store";
import { gradeDraft, useLayout, useReduceMotion } from "../../ui";
import { requestableProgramme } from "../../services/programmeRequest";
import { useNow } from "../model/useNow";
import { deviceWord } from "../settings/deviceWord";
import { defaultStudyStart, partInSlot } from "../settings/profileChoices";
import type { StorageRoot } from "../settings/storageText";
import { useUniLogin } from "../settings/UniLoginForm";
import { useFolderPick } from "./FolderStep";
import { folderPath } from "./folderText";
import { heldTrack, obsidianFor } from "./heldTrack";
import { anchorOf, OnboardingAction } from "./OnboardingAction";
import { OnboardingBody } from "./OnboardingBody";
import { StackedFrame, WideFrame, type FrameParts } from "./OnboardingFrame";
import { OnboardingProgress } from "./OnboardingProgress";
import { OBSIDIAN_PULL_URL, type ObsidianAnswers } from "./obsidianLink";
import {
  crossesProgramme,
  furthestOf,
  neighbour,
  obsidianLeftOut,
  obsidianTaken,
  onboardingGroups,
  onboardingSteps,
  shownStep,
  stepCount,
  summarySteps,
  type OnboardingStep,
} from "./onboardingSteps";
import { buildPoPicks } from "./OnboardingStepViews";
import { OnboardingSummary, type OnboardingDraft } from "./OnboardingSummary";
import { stepTitle } from "./stepTitle";
import { useObsidianLink } from "./useObsidianLink";

/** How far a step slides in from the side it comes from, and how long it takes. */
const SLIDE = 24;
const SLIDE_MS = 260;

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
 * No programme is preselected (Philip, 23.12.): the step holds the student until they picked one.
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
  const { study, interests, ready, onboarded, settings } = useSnapshotSelector(
    (s) => ({
      study: s.study,
      interests: s.interests,
      ready: s.ready,
      onboarded: s.onboarded,
      settings: s.settings,
    }),
    shallowEqual,
  );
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
  const [missingName, setMissingName] = useState(
    () => requestableProgramme(settings.programmeRequest?.programme ?? "") ?? "",
  );
  const [motion] = useState(() => new Animated.Value(1));
  const [direction, setDirection] = useState<1 | -1>(1);
  /** The answers from Obsidian, null without a link; the steps of them the student opened again stay in the path. */
  const [fromObsidian, setFromObsidian] = useState<ObsidianAnswers | null>(null);
  const [opened, setOpened] = useState<readonly OnboardingStep[]>([]);
  /** "Von Obsidian umsteigen" found no app for Obsidian's links on this device. */
  const [noObsidian, setNoObsidian] = useState(false);
  const tracks = study.catalog.tracks;
  const other = isOtherProgramme(study.profile);
  const mixedScales = Boolean(study.catalog.composition?.parts.some((part) => part.scale));
  // The programme step holds the student until they picked a programme, or named the one they miss (Philip, 05.12., 23.12.).
  const unanswered = study.profile.programme === undefined;
  const programmeOpen = unanswered || (other && requestableProgramme(missingName) === null);
  const programmeId = programmeOf(study.profile);
  const catalogId = study.catalog.id;
  // A Variante belongs to its catalog (PO or composed degree): one picked or brought from Obsidian for another is no answer here.
  const track = heldTrack(catalogId, picked, fromObsidian);
  const obsidian = obsidianFor(catalogId, fromObsidian);
  const taken = obsidian ? obsidianTaken(obsidian) : [];
  const family = other ? undefined : familyOf(programmeId);
  const degree = other ? null : headedDegree(study.profile);
  const slot = degree && partSlot(degree.frame);
  const partnerId = degree ? partInSlot(degree) : undefined;
  /**
   * The programme, with the parts of the degree it heads (the stored ones that still fit it kept, `partsOfPick`); a single
   * programme clears them. Another programme, also another PO, asks its own Variante (`heldTrack`).
   */
  const pickProgramme = (programme: string, parts = partsOfPick(study.profile, programme)) =>
    void actions.study.answerFirstStart({ programme, parts });
  const pickPartnerPo = (po: ProgrammeId) => {
    if (degree) pickProgramme(programmeId, withPart(degree, po));
  };
  const poPicks = buildPoPicks({
    programmeId,
    partnerId,
    other,
    studyStart,
    today,
    onHead: pickProgramme,
    onPartner: pickPartnerPo,
  });
  const thesisLater = degree !== null && choosesThesisPart(degree.frame);
  const steps = onboardingSteps({
    part: slot !== null,
    pos: poPicks.length ? 2 : 1,
    tracks: thesisLater ? 1 : tracks.length,
    groups: onboardingGroups(interests.groups, interests.departments).length,
    leftOut: obsidian ? obsidianLeftOut(obsidian, opened) : [],
    outside: !interests.hasDepartmentGroups,
  });
  const step = shownStep(steps, wanted);
  const count = stepCount(steps, step);
  const grade = parseDecimalGrade(targetGrade, study.catalog.grades);
  const scaleKind = study.catalog.grades.kind ?? "grade";
  const prevScaleKind = useRef(scaleKind);
  useEffect(() => {
    if (prevScaleKind.current === scaleKind) return;
    prevScaleKind.current = scaleKind;
    setTargetGrade((current) => (parseDecimalGrade(current, study.catalog.grades).kind === "invalid" ? "" : current));
  }, [scaleKind, study.catalog.grades]);
  // "Später" tapped twice, or after "Verbinden" already finished: the start completes once.
  const finishing = useRef(false);
  const finish = () => {
    if (finishing.current) return;
    finishing.current = true;
    const chosen = track ?? (tracks.length === 1 && tracks[0] ? tracks[0].id : "open");
    void actions.study
      .completeOnboarding({ studyStart, track: chosen === "open" ? "open" : { id: chosen, of: catalogId } })
      .finally(() => {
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
    if (ready && !onboarded) void actions.account.refresh("central");
  }, [actions, ready, onboarded]);
  // Each step slides in a little from the side it comes from; under Reduce Motion it fades in place.
  useEffect(() => {
    motion.setValue(0);
    Animated.timing(motion, {
      toValue: 1,
      duration: SLIDE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [step, motion]);

  /** Vorname and Zielnote, both optional, stored as their step is left either way, as Einstellungen' sheets store them. */
  const storeAbout = () => {
    const name = firstName.trim() || undefined;
    if (name !== study.profile.firstName) void actions.study.answerFirstStart({ firstName: name });
    if (other || mixedScales || grade.kind === "invalid") return;
    const next = grade.kind === "grade" ? grade.value : undefined;
    if (next !== study.profile.targetGrade) void actions.study.answerFirstStart({ targetGrade: next });
  };
  const goTo = (next: OnboardingStep) => {
    // By the whole sequence: a row of "Deine Angaben" may open a step the short path left out.
    const forward = next !== step && furthestOf(step, next) === next;
    const leavingProgramme = crossesProgramme(step, next);
    // Not past the programme step while it is open; `open` leads there first.
    if (leavingProgramme && programmeOpen) return;
    // Going on asks for it: kept on the device and sent once online (`services/programmeRequest.ts`); the Windows app only keeps it.
    if (leavingProgramme && other) void actions.study.askForProgramme(missingName);
    if (step === "about") storeAbout();
    // Before the login, so the first documents already land in the chosen place.
    if (forward && step === "storage" && storage) void actions.settings.setDocumentStorage(storage);
    setDirection(forward ? 1 : -1);
    setWanted(next);
    setFurthest((reached) => furthestOf(reached, next));
  };
  /** A row of "Deine Angaben": its step, also one the short path left out, which then stays in it. */
  const open = (next: OnboardingStep) => {
    // Answers from Obsidian without a programme list later steps on the welcome: the programme comes first.
    if (crossesProgramme(step, next) && programmeOpen) return goTo("programme");
    if (!steps.includes(next)) setOpened((before) => [...before, next]);
    goTo(next);
  };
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
    if (family) void actions.study.followFirstStart(studyStart, start);
  };
  const go = (by: 1 | -1) => {
    const next = neighbour(steps, step, by);
    if (next) goTo(next);
  };

  const body = (
    <OnboardingBody
      step={step}
      fromObsidian={fromObsidian !== null}
      noObsidian={noObsidian}
      other={other}
      unanswered={unanswered}
      mixedScales={mixedScales}
      programmeId={programmeId}
      studyStart={studyStart}
      today={today}
      degree={degree}
      poPicks={poPicks}
      track={track ?? "open"}
      firstName={firstName}
      targetGrade={targetGrade}
      gradeScale={study.catalog.grades}
      gradeProblem={grade.kind === "invalid"}
      missingName={missingName}
      storage={storage ?? "device"}
      folder={folder}
      loginFields={login.fields}
      loginRemedy={login.remedy}
      onPickProgramme={pickProgramme}
      onPickPart={pickPart}
      onChangeStart={changeStart}
      onPickTrack={(id) => setPicked({ id, of: catalogId })}
      onFirstName={setFirstName}
      onTargetGrade={setTargetGrade}
      onMissingName={setMissingName}
      onStorage={setStorage}
    />
  );
  // Obsidian answers with the link that `useObsidianLink` takes; openURL fails when no app handles obsidian:// here.
  const pull = () => {
    setNoObsidian(false);
    Linking.openURL(OBSIDIAN_PULL_URL).catch(() => setNoObsidian(true));
  };
  const action = (
    <OnboardingAction
      step={step}
      regular={regular}
      fromObsidian={fromObsidian}
      relay={settings.relay}
      loginConnect={login.connect}
      folder={folder}
      continueDisabled={
        (step === "about" && grade.kind === "invalid" && !other && !mixedScales) ||
        (step === "programme" && programmeOpen)
      }
      onGo={go}
      onFinish={finish}
      onPullObsidian={pull}
    />
  );
  const draft: OnboardingDraft = {
    studyStart,
    track: track ?? "open",
    firstName,
    targetGrade: !other && !mixedScales && grade.kind === "grade" ? grade.value : null,
    storage: storage ?? "device",
    ...(folder ? { folder: folder.state?.kind === "ready" ? folderPath(folder.state.uri) : "" } : {}),
    missingName,
  };
  // A wide iPad keeps its two columns from the welcome on, so the step's column stays where the welcome stood.
  const beside = wide;
  const parts: FrameParts = {
    onBack: step === "welcome" ? null : () => go(-1),
    progress: count ? <OnboardingProgress index={count.index} count={count.count} /> : null,
    fieldToTop: step === "programme",
    title: stepTitle(step, deviceWord() === "PC", slot?.role),
    body,
    action,
    summary:
      step === "welcome" && !taken.length ? null : (
        <OnboardingSummary
          steps={summarySteps(steps, step, furthest, beside, taken)}
          current={beside ? step : null}
          draft={draft}
          onOpen={open}
        />
      ),
    motion: {
      opacity: motion,
      transform: [
        { translateX: reduce ? 0 : motion.interpolate({ inputRange: [0, 1], outputRange: [direction * SLIDE, 0] }) },
      ],
    },
  };
  if (beside) return <WideFrame parts={parts} welcome={step === "welcome"} />;
  return <StackedFrame parts={parts} anchor={anchorOf(step, regular)} />;
}
