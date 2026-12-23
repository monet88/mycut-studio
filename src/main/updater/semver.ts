const STRICT_SEMVER_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

export function compareSemver(a: string, b: string): number {
  const cleanA = a.replace(/^v/, "").split("-")[0] ?? "";
  const cleanB = b.replace(/^v/, "").split("-")[0] ?? "";
  const partsA = cleanA.split(".").map(Number);
  const partsB = cleanB.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (partsA[i] || 0) - (partsB[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function isValidSemver(version: string): boolean {
  return STRICT_SEMVER_RE.test(version);
}
