import { countStatuses } from "./text.js";

export function renderJsonReport(results) {
  return JSON.stringify(
    {
      summary: countStatuses(results),
      results,
    },
    null,
    2,
  );
}
