// The section of the survey on the page of the strategy cards. `strategies.ts` loads this file when the section comes near the view.

import surveyJson from "../../../docs/research/survey.json?raw";
import { parseSurvey } from "./survey-model.ts";
import { mountSurvey } from "./survey-section.ts";

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`The page has no element "${id}".`);
  return el as T;
};

mountSurvey(parseSurvey(surveyJson), {
  lead: $("sv-lead"),
  tiles: $("sv-tiles"),
  classes: $("sv-classes"),
  statuses: $("sv-statuses"),
  count: $("sv-count"),
  rows: $("sv-rows"),
});
