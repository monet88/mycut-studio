## Agent skills

### Issue tracker
Issues and specs live in GitHub Issues of `monet88/mycut-studio` via `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels
Use the five canonical triage labels. See `docs/agents/triage-labels.md`.

### Domain docs
Single-context: read `GLOSSARY.md` and `docs/adr/`. See `docs/agents/domain.md`.

### Build, test & runtime traps
- Commands, prerequisites, and Windows runtime pitfalls (`ELECTRON_RUN_AS_NODE=1`, `NODE_ENV=production`, port `9223`, 3.5s `qe()` cleanup): see `docs/DEVELOPMENT.md` (§1, §3, §7).
- Test suites, network isolation, and CI pipeline: see `docs/TESTING.md` (§1).
- Use `rg` directly when searching `src/backend/server.cjs` (5 MB bundle).
- Official CatCut 1.0.3 1:1 UI reference chunks live in `catcut-clone/dist/assets/` and `extracted/ui/assets/` (`index-JcJKhAqs.js` is 5.2 MB; inspect with `rg` or targeted Python slices rather than whole-file reads).
