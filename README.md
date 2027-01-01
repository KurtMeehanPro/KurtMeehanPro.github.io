# Kurt Meehan Pro on GitHub Pages

The KM avatar on [kurtmeehanpro.github.io](https://kurtmeehanpro.github.io/) opens the [projects page](https://kurtmeehanpro.github.io/projects.html).

## Site files

- `index.html` displays the `avatar.png` splash screen.
- `projects.html` and `games.css` display the projects and GitHub profile. Visitors can filter by Games, AI Games and Demos, Education, or Videos. Beta shows projects marked with `data-status="beta"` across categories.
- `games.html` redirects old bookmarks to `projects.html`, preserving the query and fragment when JavaScript is enabled.
- `.nojekyll` tells GitHub Pages to serve the files without Jekyll processing.

## Russian Nesting Dolls

Place the web version of the 20-second film and its poster together in
`assets/videos/russian-nesting-dolls/` as `film.mp4` and `poster.jpg`.
Choose Play anywhere on the poster, or focus the button and press Enter or
Space. After playback starts, native controls handle pause, fullscreen and
replay. Returning to Projects restores the poster. The next Play starts from
the beginning. If `assets/film-player.js` is unavailable, the video retains
its native controls.

## Anonymous portfolio counts

`assets/portfolio-analytics.js` sends only allowlisted project, page and event
names to the shared KM Analytics endpoint from the deployed splash and Projects
pages. No cookies or identifiers are sent. Cloudflare handles ordinary network
information on receipt. Reports are best effort and cannot block site behavior.
A page view is counted on each `pageshow`, including back/forward restoration.
Tracked links count primary clicks, keyboard activations and middle clicks.
The Dots and Dashes card reports `dots_and_dashes_click` under `portfolio / projects`
on trusted activation. Filtering and returning to Projects do not count as clicks.
The Code card opens the GitHub profile and reports `code_click` under
`portfolio / projects`. Filtering, history navigation, canceled activations
and context-menu actions add no Code clicks.

The embedded film reports `russian_nesting_dolls_click` once per view when
the browser confirms playback requested by the Play button. Failed or
interrupted starts, restored media events, pauses, buffering and replays
add no counts. Native fallback playback without a confirmed button request
is unmeasured. The fallback MP4 link and any future approved video link
marked `data-film-link` count as link activations.
The Projects footer covers portfolio analytics without changing the splash design.

Run the local mock harness with `python3 tests/portfolio_analytics.py` on macOS.
No requests are made to the live endpoint during testing.
