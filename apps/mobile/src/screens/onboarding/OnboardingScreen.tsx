import {
  familyOf,
  headedDegree,
  OTHER_PROGRAMME,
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
import { Linking } from "react-native";
import { shallowEqual, useActions, useSnapshotSelector, type AnsweredTrack } from "../../state/store";
import { gradeDraft, useLayout } from "../../ui";
import { requestableProgramme } from "../../services/programmeRequest";
import { useNow } from "../model/useNow";
import { defaultStudyStart, partInSlot } from "../settings/profileChoices";
import type { StorageRoot } from "../settings/storageText";
import { useUniLogin } from "../settings/UniLoginForm";
import { noteStart } from "../../runtime/arrival";
import { useFolderPick } from "./FolderStep";
import { folderPath } from "./folderText";
import { heldTrack, obsidianFor } from "./heldTrack";
import { choosesThesisLater } from "./planModel";
import { OnboardingAction } from "./OnboardingAction";
import { OnboardingBody } from "./OnboardingBody";
import { OnboardingFrame } from "./OnboardingFrame";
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
import { createStorageChoice, shownPlace } from "./storageChoice";
import { useObsidianLink } from "./useObsidianLink";
import { useStepMotion } from "./useStepMotion";
import { startDesign } from "./startDesign";
import { TrialStart } from "./trial/TrialStart";

/**
 * First start, one decision per screen (`onboardingSteps`): welcome, Studiengang, the Nebenfach or second subject of a degree made
 * of parts (`PartStep`), Studienbeginn, Variante, Über dich (Vorname and
 * Zielnote, optional), interests, on Android the folder for the documents, Uni-Login with "Später". How it looks is the frame's
 * (`OnboardingFrame`): the app's own pieces on a stage, the question, the answers so far as "Deine Angaben" under it, each row
 * a way back to its step, and the step's button at the foot; the end is `ArrivalCover`'s.
 * What is stored when: the programme with its parts and each followed group at once, the place for the documents as it is picked on
 * the login's page and before anything is signed in (so the first documents land there), Vorname and Zielnote as their step is
 * left, Studienbeginn and Variante when the start completes. The central data is fetched as the screen opens; without it
 * (offline) the interests step stays away and Einstellungen › Quellen und Interessen has the groups.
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
  const { regular } = useLayout();
  const [wanted, setWanted] = useState<OnboardingStep>("welcome");
  const [furthest, setFurthest] = useState<OnboardingStep>("welcome");
  const [studyStart, setStudyStart] = useState<SemesterName>(defaultStudyStart(today));
  /** The Variante picked in its step, with the PO it was picked for (`heldTrack`). */
  const [picked, setPicked] = useState<AnsweredTrack | null>(null);
  /** The place for the documents while its pick is being stored; then, and before one, what is stored counts. */
  const [storing, setStoring] = useState<StorageRoot | null>(null);
  const [place] = useState(() => createStorageChoice((root) => actions.settings.setDocumentStorage(root)));
  const folder = useFolderPick();
  const [firstName, setFirstName] = useState("");
  const [targetGrade, setTargetGrade] = useState("");
  /** "Mein Studiengang fehlt": its name from the university's list, which the programme step's button waits for (`MissingProgramme`). */
  const [missingName, setMissingName] = useState(
    () => requestableProgramme(settings.programmeRequest?.programme ?? "") ?? "",
  );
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
  const thesisLater = !other && choosesThesisLater(study.profile);
  const steps = onboardingSteps({
    part: slot !== null,
    pos: poPicks.length ? 2 : 1,
    tracks: thesisLater ? 1 : tracks.length,
    groups: onboardingGroups(interests.groups, interests.departments).length,
    leftOut: obsidian ? obsidianLeftOut(obsidian, opened) : [],
    outside: !interests.hasDepartmentGroups,
    folder: folder !== null,
  });
  const step = shownStep(steps, wanted);
  const motion = useStepMotion(step, direction);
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
  const [ending, setEnding] = useState(false);
  const finish = () => {
    if (finishing.current) return;
    finishing.current = true;
    setEnding(true);
    noteStart(firstName.trim());
    const chosen = track ?? (tracks.length === 1 && tracks[0] ? tracks[0].id : "open");
    void actions.study
      .completeOnboarding({ studyStart, track: chosen === "open" ? "open" : { id: chosen, of: catalogId } })
      .finally(() => {
        finishing.current = false;
        setEnding(false);
      });
  };
  // Held here, not in the step: "Verbinden" is the step's button, pinned where Weiter is.
  const login = useUniLogin(() => finish(), {
    before: async () => {
      noteStart(firstName.trim());
      await place.settled();
    },
  });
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

  const pickStorage = (root: StorageRoot) => {
    setStoring(root);
    place.pick(root);
    void place.settled().then(() => setStoring((now) => (now === root ? null : now)));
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
      storage={shownPlace(storing, settings.documentStorage)}
      signingIn={login.connect.busy || ending}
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
      onStorage={pickStorage}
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
    ...(folder ? { folder: folder.state?.kind === "ready" ? folderPath(folder.state.uri) : "" } : {}),
    missingName,
  };
  const answered = summarySteps(steps, step, furthest, taken);
  if (startDesign() !== "today")
    return (
      <TrialStart
        design={startDesign()}
        motion={motion}
        start={{
          step,
          steps,
          today,
          unanswered,
          other,
          programmeId,
          degree,
          role: slot?.role,
          partnerId,
          studyStart,
          poPicks,
          track: track ?? "open",
          withGrade: !other && !mixedScales,
          grade,
          gradeScale: study.catalog.grades,
          firstName,
          targetGrade,
          missingName,
          storage: shownPlace(storing, settings.documentStorage),
          busy: login.connect.busy || ending,
          folder,
          login,
          relay: settings.relay,
          fromObsidian: fromObsidian !== null,
          noObsidian,
          taken,
          held:
            (step === "about" && grade.kind === "invalid" && !other && !mixedScales) ||
            (step === "programme" && programmeOpen),
          pickProgramme: (family) => pickProgramme(poOfFamily(family, programmeId, studyStart, today)),
          pickOther: () => pickProgramme(OTHER_PROGRAMME),
          setMissingName,
          pickPart,
          changeStart,
          pickTrack: (id) => setPicked({ id, of: catalogId }),
          setFirstName,
          setTargetGrade,
          pickStorage,
          goTo,
          open,
          finish,
          pull,
        }}
      />
    );
  return (
    <OnboardingFrame
      flow={{
        step,
        count: stepCount(steps, step),
        unanswered,
        started: step === "start" || answered.includes("start"),
        withGrade: !other && !mixedScales,
        fromObsidian: fromObsidian !== null,
        draft,
        title: stepTitle(step, slot?.role),
        body,
        action,
        summary:
          step === "welcome" && !taken.length ? null : (
            <OnboardingSummary steps={answered} draft={draft} onOpen={open} />
          ),
        onBack: step === "welcome" ? null : () => go(-1),
        motion,
      }}
    />
  );
}
