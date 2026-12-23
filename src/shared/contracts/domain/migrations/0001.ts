import { ProjectSchema, type Project } from "../project";

export const CURRENT_PROJECT_SCHEMA_VERSION = 1;

/**
 * Pure, idempotent migration 0000-legacy -> 0001.
 * Stamps optional schemaVersion: 1 for writes while preserving unknown keys
 * and any future schemaVersion > 1 without downgrading.
 */
export function migrateProjectToV1(project: Project): Project {
  const parsed = ProjectSchema.parse(project);
  const version = parsed.schemaVersion ?? 0;
  if (version >= CURRENT_PROJECT_SCHEMA_VERSION) {
    return parsed;
  }
  return {
    ...parsed,
    schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION,
  };
}
