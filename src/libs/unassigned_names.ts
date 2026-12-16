import { getSynonymOnly } from "../../db/mdd";
import type { Synonym } from "../../db/mdd_model";

/** Rows per page of the old build-time pages at /explore/synonyms/N/. */
export const LEGACY_PAGE_SIZE = 50;

/** Names without an accepted MDD species, minus the ID-zero placeholders of older releases. */
export function getUnassignedNames(): Synonym[] {
  return getSynonymOnly().filter((name) => name.synId > 0);
}
