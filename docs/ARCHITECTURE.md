# Architecture

## Data flow
Facebook page -> content script -> local conservative classifier -> policy engine -> reversible local hide/restore UI.

If the user configures an API URL, the extension can send the text snippet and selected categories to that API. This is an explicit configuration; no remote provider is contacted by default.

## Extension
- Chrome Manifest V3 and TypeScript.
- Reads visible text from candidate feed units.
- Hides a candidate using a reversible CSS class; never deletes page content.
- When a unit holds several sibling blocks and exactly one of them independently
  triggers a hide, only that block is hidden (narrow target); single-block
  units, multi-match units, and remote verdicts without a local explanation
  keep unit-level hiding. Reveal always restores exactly the hidden target.
- Stores preferences in Chrome storage.
- Does not read private messages, passwords, cookies, or tokens.
- Uses a MutationObserver for newly inserted feed items.
- Facebook DOM selectors are not a stable API and require manual regression tests.

## API
- `GET /health`
- `POST /v1/classify`
- Validates request length and categories.
- Uses deterministic local rules in this starter; no external model SDK is currently called.

## Custom muted keywords (user layer)
- Stored in `chrome.storage.sync` under `tathabbutSettings.customBlockedTerms`; no network path.
- `extension/src/custom-terms.ts` owns normalization, de-duplication and matching. It imports the
  shared normalizer from `policy.ts` and adds only what a user keyword needs (ة → ه, lowercasing);
  it never edits a rule table, threshold or lexicon.
- The content script attaches the matched term to the local `Classification` (`customTerm`), so
  `decidePolicy` returns `HIDE` with reason `custom-term` and rule id `custom.term` through exactly
  the same path as a rule hit: narrowing, hide notice, Ajr card, manual reveal, re-hide, verdicts.
- A keyword outranks categories, threshold and the noise switch, and is still gated by the master
  `enabled` switch. Android is unaffected: the generated rule port and its drift gate read only the
  rule sources.

## Classification contract
Request:
```json
{
  "text": "the text snippet",
  "enabled_categories": ["harassment", "hate", "threats", "spam"]
}
```

Response:
```json
{
  "labels": [{"category": "harassment", "score": 0.86}],
  "provider": "local-heuristic"
}
```

Allowed categories:
- `harassment`: targeted personal insult or abuse.
- `hate`: hateful or dehumanizing attack against an identity group.
- `threats`: threat of physical harm.
- `spam`: repetitive or deceptive promotional content.

Misinformation is not in the active category list because verifying claims requires evidence and provenance, not merely a sentence.

## Future external provider requirements
Before adding a provider: server-side secrets, timeouts, payload limits, rate limits, strict schema validation, retention notice, prompt-injection tests, and diverse false-positive evaluation.
