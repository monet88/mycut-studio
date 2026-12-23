import { ProjectSchema, type Project } from "../project";

export const LEGACY_PROJECT_SCHEMA_VERSION = 0;

/**
 * Normalizes a legacy (v0) or versioned project_config.json payload in memory
 * without mutating the input object or stamping schemaVersion on read.
 */
export function migrateV0LegacyProject(raw: unknown): Project {
  return ProjectSchema.parse(raw);
}
