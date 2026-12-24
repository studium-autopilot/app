import { createContext } from "react";

/**
 * Only on the branch trial/tabs: true around "Ersten Start ansehen (Test)". iOS takes any hidden field for a login's password,
 * whatever its content type (seen on iOS 27.2): it asks "Passwort sichern?" once the field goes, and "Sichern" would put an
 * invented login beside the student's own in their Passwords app. So the trial's field is an open one that holds only dots.
 */
export const LoginTrialContext = createContext(false);

/** What the trial's password field keeps of a typed text: its length, which is all the first start shows of it. */
export const dotsFor = (text: string) => "•".repeat(text.length);
