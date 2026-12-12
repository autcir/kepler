# affectUI, vendored

Seven components from [affectUI](https://www.affectui.com) (MIT): avatar, badge, card, empty state,
segmented control, separator and skeleton. They are files, not a dependency: each `.tsx` here is the
registry file byte for byte, and `MANIFEST.json` records its sha256 and size.

- Refresh: `node scripts/vendor-affectui.mjs`, then look at the diff. `bun run affectui:check` fails
  when a file or the manifest drifted from the registry.
- Only the free items are fetched. The agent screens (Agent Inbox, Approval Card, Agent Tree) are Pro:
  the registry answers 401 without a paid key, and no key ever goes in the repo.
- `theme.css` maps affectUI's `--aui-*` tokens onto the Command Center's `--cc-*` theme, inside
  `.aui-scope` only. `theme.tsx` sets `data-theme` on that scope from `data-cc-mode`, because the web
  build never sets it on `<html>`.
- A screen opts in by wrapping its content in `<AffectUiScope>`. Today that is the Teams screen.

Do not edit a vendored `.tsx`: an edit is lost at the next refresh and hides what came from upstream.
Put Kepler's own styling in `theme.css` or in the view's stylesheet.
