import { currentTrialDays } from "../lib/pricing";

export function useTrialDays(): number {
  return currentTrialDays();
}
