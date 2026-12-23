import type { Project } from "../project";
import { LEGACY_PROJECT_SCHEMA_VERSION, migrateV0LegacyProject } from "./0000-legacy";
import { CURRENT_PROJECT_SCHEMA_VERSION, migrateProjectToV1 } from "./0001";

export {
  CURRENT_PROJECT_SCHEMA_VERSION,
  LEGACY_PROJECT_SCHEMA_VERSION,
  migrateProjectToV1,
  migrateV0LegacyProject,
};

export function getProjectSchemaVersion(raw: unknown): number {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return LEGACY_PROJECT_SCHEMA_VERSION;
  }
  const value = (raw as { schemaVersion?: unknown }).schemaVersion;
  if (value === undefined) {
    return LEGACY_PROJECT_SCHEMA_VERSION;
  }
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new TypeError(`Invalid project schemaVersion: ${String(value)}`);
  }
  return value;
}

export function normalizeProjectOnRead(raw: unknown): Project {
  return migrateV0LegacyProject(raw);
}

export function migrateProjectForWrite(raw: unknown): Project {
  const normalized = migrateV0LegacyProject(raw);
  return migrateProjectToV1(normalized);
}
