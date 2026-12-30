/** How often each watched item is looked up. */
export const checkInterval = 5 * 60 * 1000;

/** Pause between two TTC pages, so that the app does not burden the site. */
export const pageDelay = 5 * 1000;

/** TTC shows ten listings on a page. */
export const maxListings = 100;

/** How often the app looks for new scans from the game. */
export const scanPollInterval = 5 * 1000;

/** Scanned listings are shown for this long. The add-on keeps them as long. */
export const scanLifetime = 24 * 60 * 60 * 1000;

/** Older scans are shown without a notification. */
export const scanAlertAge = 60 * 60 * 1000;
