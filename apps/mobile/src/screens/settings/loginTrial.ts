import { createContext } from "react";

/**
 * Only on the branch trial/tabs: true around "Ersten Start ansehen (Test)". iOS takes a user name with a password for a login: it
 * offers the saved one over the keyboard and asks "Passwort sichern?" once the fields go, and "Sichern" would put an invented
 * login beside the student's own in their Passwords app.
 */
export const LoginTrialContext = createContext(false);
