// Source-only review aid. No commercial inputs, browser tracking or authorization.
// Use with observations from a baseline and a simulated ad footprint.
export const widths = Object.freeze([360, 390, 768, 1440]);
export const states = Object.freeze(["empty", "delayed", "filled", "overlay"]);
const checks = ["answerPreserved", "controlsClear", "layoutStable", "taskCompleted",
  "focusPreserved", "navigationClear"];

export function reviewAdExperience(observations) {
  const missing = [], blocked = [];
  const samples = Array.isArray(observations) ? observations : [];
  for (const width of widths) {
    for (const state of states) {
      const matches = samples.filter(row => row?.width === width && row.state === state);
      if (matches.length !== 1) missing.push({width, state, check:"uniqueObservation"});
      for (const row of matches) {
        for (const check of checks) {
          if (row[check] === false) blocked.push({width, state, check});
          else if (row[check] !== true) missing.push({width, state, check});
        }
      }
    }
  }
  return {status:blocked.length ? "blocked" : missing.length ? "incomplete" : "ready for review",
    blocked, missing, releaseAuthorized:false};
}
