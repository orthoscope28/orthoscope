import raw from "./anatomyEducation.json";

/**
 * Educational notes for anatomy structures. Copied from
 * configs/anatomy_education.json at build time so the static educational
 * edition can show them without a server route.
 *
 * Review status: not medically reviewed. Show the disclaimer wherever these
 * notes appear.
 */
export interface AnatomyEducationReference {
  label: string;
  url?: string;
}

export interface AnatomyEducationEntry {
  common_name: string;
  location: string;
  function: string;
  articulations: string[];
  biomechanics: string | null;
  imaging_examples: string;
  learning_activities: string;
  references: AnatomyEducationReference[];
}

interface AnatomyEducationFile {
  schema_version?: number;
  review_status?: string;
  disclaimer?: string;
  source_policy?: string;
  entries: Record<string, AnatomyEducationEntry>;
}

const DATA = raw as unknown as AnatomyEducationFile;

export const ANATOMY_EDUCATION: Record<string, AnatomyEducationEntry> = DATA.entries ?? {};

export const ANATOMY_EDUCATION_DISCLAIMER =
  DATA.disclaimer ??
  "Educational notes are general anatomy summaries. They have not been medically reviewed and are not a clinical reference.";

export const ANATOMY_EDUCATION_REVIEW_STATUS = DATA.review_status ?? "not_medically_reviewed";

export function educationFor(id: string): AnatomyEducationEntry | null {
  return ANATOMY_EDUCATION[id] ?? null;
}
