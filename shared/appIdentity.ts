// WHICH APP THIS BUILD IS — ArtLux Show, ArtLux Calibrator, or the combined app it grew out of.
//
// A BUILD fact, not a launch fact (suite plan §3, plans/artlux-suite-show-calibrator.md): the build sets
// `ARTLUX_APP` and electron.vite.config.ts writes it into every bundle as the literal `__ARTLUX_APP__`,
// so the bundler can DROP what the other app owns — a condition on a literal folds away, and the code
// behind it never ships. Every window of one install agrees by construction; there is no flag to forget.
//
//   suite       today's ArtLux: one app, calibration authoring behind the `--calibrate` launch profile.
//               The default, so `npm run dev` and the existing `npm run package` are unchanged until the
//               two products ship.
//   show        ArtLux Show: builds and runs shows. PLAYS calibrations (live and from a file) but carries
//               none of the authoring — no wizards, no camera, no OpenCV. `--calibrate` means nothing.
//   calibrator  ArtLux Calibrator: aligns the projectors of a venue. Always an authoring launch, and
//               only the workspace that alignment needs.
//
// ⚠ To make the bundler drop code, test `__ARTLUX_APP__` ITSELF at the site (`if (__ARTLUX_APP__ !==
// 'show')`): the define replaces that identifier with a literal in the module being built, so the
// condition folds there. A value imported from here also works for behaviour, but whether the bundler
// can see through the import is its business, not a guarantee.

declare global {
  /** Replaced at build time with 'suite' | 'show' | 'calibrator' (electron.vite.config.ts `define`). */
  const __ARTLUX_APP__: ArtluxApp;
  /** Replaced at build time with 'stable' | 'dev' (electron.vite.config.ts `define`). */
  const __ARTLUX_CHANNEL__: ArtluxChannel;
}

export type ArtluxApp = 'suite' | 'show' | 'calibrator';

/** The app this build is. Outside a vite build (a tsx script, a unit check) it is the combined app. */
export const ARTLUX_APP: ArtluxApp = typeof __ARTLUX_APP__ !== 'undefined' ? __ARTLUX_APP__ : 'suite';

// WHICH LINE THIS BUILD COMES FROM — orthogonal to the app above (docs/BRANCHES.md).
//   stable  `main`, released from `v*` tags. Every build before channels existed, and the default.
//   dev     the development line (the `dev` branch), built locally — never published.
//           A SEPARATE INSTALLED APP, "ArtLux Dev": its own appId, install folder, userData (so its own
//           prefs and single-instance lock) and no update feed — scripts/package-app.cjs --channel=dev.
//           It installs BESIDE stable and never updates into it, or it into stable.
export type ArtluxChannel = 'stable' | 'dev';

/** The line this build comes from. Outside a vite build it is stable. */
export const ARTLUX_CHANNEL: ArtluxChannel = typeof __ARTLUX_CHANNEL__ !== 'undefined' ? __ARTLUX_CHANNEL__ : 'stable';

/** The name an operator sees: window titles, the menu, dialogs, the machine log. A dev build always says
 *  so, so nobody runs a show on it believing it is the stable app. */
export const APP_DISPLAY_NAME: string =
  ARTLUX_CHANNEL === 'dev' ? 'ArtLux Dev'
    : ARTLUX_APP === 'show' ? 'ArtLux Show' : ARTLUX_APP === 'calibrator' ? 'ArtLux Calibrator' : 'ArtLux';

/** This build can PRODUCE a calibration (wizards, camera, OpenCV, recalibration). Show cannot. */
export const HAS_CALIBRATION_AUTHORING: boolean = ARTLUX_APP !== 'show';
