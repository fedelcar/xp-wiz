# XP Wiz

Tracks Flying Blue XP (status points) per status year: completed, scheduled and planned
entries, card XP synced from Splitpal, and how close you are to each tier.

Setup and deployment: see [SETUP.md](SETUP.md).

## Why the header sits lower in the installed iPhone app

When XP Wiz is added to an iPhone Home Screen (iOS 26 or later), iOS blurs roughly the
top 36 px of the page, just under the clock, so anything there looks soft. In that mode
only, headers get extra top room so their text starts below the blur:

- `--top-room` is `0` everywhere, and `1.25rem` (20 px) only when
  `@supports (-webkit-touch-callout: none)` and `display-mode: standalone` both match
  (`app/globals.css`).
- `.screen-top` adds it to the normal 16 px top padding: 16 + 20 = 36 px. It's used by the
  header and by the full-screen add/edit form on phones.
- The sign-in page already starts 40 px down, so it needs nothing extra.

The page still scrolls under the clock with iOS's own blur. Don't add a solid fixed strip
across the top: it hides the blur but looks like a bar cutting off the content. The strip
behind the clock shows the body's background, which is the same page colour the header
sits on, in light and dark mode.

If the title still looks soft on a phone, adjust `--top-room`.
