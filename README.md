# Kurt Meehan Pro on GitHub Pages

The KM avatar on [kurtmeehanpro.github.io](https://kurtmeehanpro.github.io/) opens the [projects page](https://kurtmeehanpro.github.io/projects.html).

## Site files

- `index.html` displays the `avatar.png` splash screen.
- `projects.html` and `games.css` display the projects and GitHub profile. Visitors can filter by Games, AI Games and Demos, or Videos.
- `games.html` redirects old bookmarks to `projects.html`, preserving the query and fragment when JavaScript is enabled.
- `.nojekyll` tells GitHub Pages to serve the files without Jekyll processing.

## Russian Nesting Dolls

Place the web version of the 20-second film and its poster together in
`assets/videos/russian-nesting-dolls/` as `film.mp4` and `poster.jpg`.
The player uses native controls and loads the poster before playback.

## Anonymous portfolio counts

`assets/portfolio-analytics.js` sends only allowlisted project, page and event
names to the shared KM Analytics endpoint from the deployed splash and Projects
pages. No cookies or identifiers are sent. Cloudflare handles ordinary network
information on receipt. Reports are best effort and cannot block site behavior.
A page view is counted on each `pageshow`, including back/forward restoration.
Project links count normal, keyboard and middle-button activations. Context-menu
open/copy is intentionally not counted. While the film remains embedded,
`russian_nesting_dolls_click` counts the first actual playback start in each page
view (or the fallback MP4 link click); pauses/resumes and replays in that same
view do not increment it. If the film moves to YouTube, an approved link marked
`data-film-link` can emit the same event on activation, rather than playback;
analytics will not supply a YouTube view count. The Projects footer covers
portfolio analytics without changing the splash design.

Run the local mock harness with `python3 tests/portfolio_analytics.py` on macOS.
No requests are made to the live endpoint during testing.
