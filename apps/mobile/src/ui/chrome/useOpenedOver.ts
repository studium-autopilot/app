import { useNavigationState, useRoute } from "expo-router/react-navigation";

/**
 * Whether the page was opened over another one: it isn't the own page of the tab it stands in (Prüfungen opened from Heute). Its
 * head then has the way back, and a page that starts further down than its top keeps the head in sight. A tab's own page is the
 * first of its stack's routes (`unstable_settings` of the tabs' layout).
 */
export function useOpenedOver(): boolean {
  const { key, name } = useRoute();
  return useNavigationState((stack) => stack.routeNames[0] !== name || stack.routes[0]?.key !== key);
}
