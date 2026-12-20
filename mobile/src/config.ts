declare const __FEED_URL__: string;
declare const __FEED_FILES_URL__: string;
declare const __HAS_PUSH__: boolean;
declare const __APP_VERSION__: string;

// Set at build time from TRADEXIUM_FEED_URL and TRADEXIUM_FEED_FILES_URL; empty when the build has no feed.
export const feedUrl = __FEED_URL__;
export const feedFilesUrl = __FEED_FILES_URL__ || __FEED_URL__;

// Set from TRADEXIUM_PUSH=1 once the app is built with Firebase and APNs credentials: registering
// for push without them stops the Android app.
export const hasPush = __HAS_PUSH__;

export const appVersion = __APP_VERSION__;
