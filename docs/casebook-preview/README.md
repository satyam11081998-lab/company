# MECE dashboard preview

This is a standalone design prototype for the India dashboard. It lives outside the Next.js routes and the public assets directory. It uses a fictional learner, sample progress, a fixed date and a worked example based on [IndiGo’s 29 October 2026 results](https://www.goindigo.in/content/dam/s6web/in/en/assets/documents/2026-27/Press_Release_29102026.pdf#page=2).

## Run locally

With the frontend dependencies installed, run these commands from the repository root.

```sh
node --test docs/casebook-preview/test.cjs
node docs/casebook-preview/serve.cjs
```

Open [the dashboard](http://127.0.0.1:4271/#/dashboard), [daily practice](http://127.0.0.1:4271/#/dashboard/daily) or [the skill constellation](http://127.0.0.1:4271/#/dashboard/skills). Set `PORT` to change the local port. Restart after editing. Running `node docs/casebook-preview/build.cjs` alone writes an ignored `dist/index.html` without starting a server.

## What to try

- Read the aviation brief and start the 15-minute case. Check the revenue calculation, write a recommendation and compare it with the worked example.
- Pick a range for station coffee sales. Change the number of kiosks or the share of passengers buying coffee and compare the result with the first estimate.
- Select a branch or point on the map. Use the arrow keys to explore, Enter to select and Escape to dismiss the tooltip. Motion can be paused.
- Expand the sidebar to open MECE’s existing sections and casebook primers. Those links leave the local prototype and follow the site’s usual sign-in and access rules.

## Data and assets

The exercises use local logic. They do not generate live cases, submit answers, spend credits, send feedback or update rankings. The first estimate is saved in session storage when available. Other practice drafts reset on reload. Iris offers sample shortcuts.

The café illustration was generated for this prototype. The build reuses the frontend’s fonts, Iris drawing and Lucide icons. The two editorial photographs load from the credited [Mint](https://www.livemint.com/news/india/indigo-launches-exclusive-fare-category-super-6e-for-special-services-11651664410127.html) and [India Rail Info](https://indiarailinfo.com/train/gallery/118811/748/52/1) sources. Requests omit the referrer. The exercises remain usable if an image fails. Check usage rights or replace the images with approved assets before production use.

For an offline build, set `CASEBOOK_PHOTO_DIR` to a local directory containing permitted copies named `indigo.jpg` and `station.jpg`. The build embeds those files in the ignored output. Keep the photo directory outside the checkout.
