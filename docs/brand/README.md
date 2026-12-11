# Brand

The EquityOS mark is a capital E drawn as an index: the spine is the rule set, the three arms are constituent
weights of different lengths, and the middle arm carries the accent color, the one weight a reader should be able
to check. The wordmark is IBM Plex Sans SemiBold, the interface typeface, converted to outlines so it renders the
same everywhere.

| File                             | Use                                    |
| -------------------------------- | -------------------------------------- |
| [`logo.svg`](logo.svg)           | Mark and wordmark on light backgrounds |
| [`logo-dark.svg`](logo-dark.svg) | Mark and wordmark on dark backgrounds  |
| [`mark.svg`](mark.svg)           | Mark alone on light backgrounds        |
| [`mark-dark.svg`](mark-dark.svg) | Mark alone on dark backgrounds         |

Colors come from `apps/web/src/styles/tokens.css`:

| Role            | Light     | Dark      |
| --------------- | --------- | --------- |
| Tile            | `#171714` | `#edede8` |
| Bars            | `#fafaf7` | `#0f100e` |
| Weight (accent) | `#93a8ff` | `#1d3fbf` |
| Wordmark        | `#171714` | `#edede8` |

Keep clear space around the mark of at least a quarter of its height, and do not recolor, rotate or outline it.
The browser icon in `apps/web/src/app/icon.svg` is the same mark and follows the system color scheme.
