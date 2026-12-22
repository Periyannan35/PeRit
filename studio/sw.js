/**
 * ============================================================
 * PeRit — Perfect Ritardando
 * Hear the details. Feel the music.
 * ============================================================
 *
 * File: sw.js
 * Version: 1.2.0
 *
 * Progressive Web App Service Worker
 *
 * Features:
 * - Application shell caching
 * - Offline application loading
 * - External dependency caching
 * - Version-based cache management
 * - Safe application updates
 * - Network failure handling
 * - Privacy-conscious cache restrictions
 *
 * Requires HTTPS or localhost.
 *
 * ============================================================
 */

"use strict";

/* ============================================================
   APPLICATION CONFIGURATION
============================================================ */

const APP_VERSION = "2.0.1";

const APP_SCOPE = self.registration.scope;

const APP_ORIGIN = new URL(APP_SCOPE).origin;

const CACHE_PREFIX =
    "perit-studio-" +
    encodeURIComponent(APP_SCOPE) +
    "-";

const SHELL_CACHE =
    CACHE_PREFIX +
    "shell-" +
    APP_VERSION;

const DEPENDENCY_CACHE =
    CACHE_PREFIX +
    "dependencies-" +
    APP_VERSION;

const CURRENT_CACHES = new Set([
    SHELL_CACHE,
    DEPENDENCY_CACHE
]);

const DEBUG = false;

const DEPENDENCY_TIMEOUT = 12000;

/* ============================================================
   APPLICATION FILES

   Only these local application files are cached.

   Personal music files, exported WAV files, uploaded files
   and arbitrary network requests are not included.
============================================================ */

const SHELL_FILES = [
    "./index.html",
    "./style.css",
    "./audio-engine.js",
    "./visualizer.js",
    "./scene.js",
    "./app.js",
    "./manifest.webmanifest"
];

/* ============================================================
   EXTERNAL DEPENDENCIES

   Versions must match the script references in index.html.

   These dependencies are optional during installation.
   Failure to cache an external library must not prevent the
   main application shell from being installed.
============================================================ */

const EXTERNAL_DEPENDENCIES = [
    "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.2/gsap.min.js",
    "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"
];

/* ============================================================
   RESOLVED APPLICATION URLS
============================================================ */

function resolveAppURL(path) {
    return new URL(path, APP_SCOPE).href;
}

const INDEX_URL = resolveAppURL("./index.html");

const ROOT_URL = resolveAppURL("./");

const SHELL_URLS = SHELL_FILES.map(
    (path) => resolveAppURL(path)
);

const SHELL_URL_SET = new Set(
    SHELL_URLS
);

const DEPENDENCY_URL_SET = new Set(
    EXTERNAL_DEPENDENCIES
);

/* ============================================================
   DEBUG LOGGING
============================================================ */

function log(...messages) {

    if (DEBUG) {

        console.log(
            "[PeRit SW]",
            ...messages
        );
    }
}

function warn(...messages) {

    console.warn(
        "[PeRit SW]",
        ...messages
    );
}

/* ============================================================
   RESPONSE VALIDATION
============================================================ */

function isSuccessfulResponse(response) {

    return Boolean(
        response &&
        response.ok &&
        response.status === 200 &&
        response.type !== "opaque" &&
        response.type !== "opaqueredirect"
    );
}

function isExpectedContentType(url, response) {

    if (!response) {
        return false;
    }

    const contentType = (
        response.headers.get("content-type") || ""
    ).toLowerCase();

    const pathname =
        new URL(url).pathname.toLowerCase();

    /*
     * Prevent an HTML error page returned with HTTP 200
     * from accidentally replacing a JavaScript or CSS file.
     */

    if (pathname.endsWith(".html")) {

        return (
            contentType.includes("text/html") ||
            contentType.includes(
                "application/xhtml+xml"
            )
        );
    }

    if (pathname.endsWith(".js")) {

        return (
            contentType.includes("javascript") ||
            contentType.includes("ecmascript")
        );
    }

    if (pathname.endsWith(".css")) {

        return contentType.includes(
            "text/css"
        );
    }

    if (
        pathname.endsWith(".webmanifest")
    ) {

        return (
            contentType.includes(
                "application/manifest+json"
            ) ||
            contentType.includes(
                "application/json"
            ) ||
            contentType.includes(
                "application/octet-stream"
            ) ||
            contentType.includes(
                "text/plain"
            )
        );
    }

    return true;
}

function canCacheResponse(url, response) {

    if (!isSuccessfulResponse(response)) {
        return false;
    }

    if (!isExpectedContentType(url, response)) {
        return false;
    }

    const cacheControl = (
        response.headers.get("cache-control") || ""
    ).toLowerCase();

    if (
        cacheControl.includes("no-store") ||
        cacheControl.includes("private")
    ) {
        return false;
    }

    /*
     * Only store responses from their expected URLs.
     * Unexpected redirects are not cached.
     */

    if (
        response.redirected ||
        (
            response.url &&
            response.url !== url
        )
    ) {
        return false;
    }

    return true;
}

/* ============================================================
   NETWORK FETCH WITH TIMEOUT

   Used for optional external resources.
============================================================ */

async function fetchWithTimeout(
    request,
    timeout = DEPENDENCY_TIMEOUT
) {

    if (
        typeof AbortController === "undefined"
    ) {

        return fetch(request);
    }

    const controller =
        new AbortController();

    const timer = setTimeout(() => {

        controller.abort();

    }, timeout);

    try {

        return await fetch(
            request,
            {
                signal: controller.signal
            }
        );

    } finally {

        clearTimeout(timer);
    }
}

/* ============================================================
   INSTALL APPLICATION SHELL

   Core application files are required for a successful
   installation.

   If any required resource fails to load, the installation
   fails instead of activating an incomplete application.
============================================================ */

async function installApplicationShell() {

    log(
        "Installing application shell",
        APP_VERSION
    );

    const cache = await caches.open(
        SHELL_CACHE
    );

    /*
     * Fetch every required resource before writing the
     * new version's application shell.
     */

    const resources = await Promise.all(

        SHELL_URLS.map(async (url) => {

            const request = new Request(
                url,
                {
                    method: "GET",
                    mode: "same-origin",
                    credentials: "omit",
                    cache: "reload"
                }
            );

            const response =
                await fetch(request);

            if (
                !canCacheResponse(
                    url,
                    response
                )
            ) {

                throw new Error(
                    "Invalid application resource: " +
                    url +
                    " (HTTP " +
                    response.status +
                    ")"
                );
            }

            return {
                url,
                response
            };
        })
    );

    /*
     * Store all successfully validated resources.
     */

    await Promise.all(

        resources.map(
            ({ url, response }) => {

                return cache.put(
                    url,
                    response
                );
            }
        )
    );

    log(
        "Application shell cached:",
        resources.length,
        "files"
    );
}

/* ============================================================
   CACHE OPTIONAL EXTERNAL DEPENDENCY
============================================================ */

async function cacheDependency(url) {

    if (
        !DEPENDENCY_URL_SET.has(url)
    ) {
        return false;
    }

    try {

        const cache = await caches.open(
            DEPENDENCY_CACHE
        );

        const existing =
            await cache.match(url);

        if (existing) {

            log(
                "Dependency already cached:",
                url
            );

            return true;
        }

        /*
         * Request readable CORS responses so invalid
         * and unsuccessful responses can be identified.
         */

        const request = new Request(
            url,
            {
                method: "GET",
                mode: "cors",
                credentials: "omit",
                cache: "reload",
                redirect: "error"
            }
        );

        const response =
            await fetchWithTimeout(
                request
            );

        if (
            !canCacheResponse(
                url,
                response
            )
        ) {

            warn(
                "Dependency response not cacheable:",
                url
            );

            return false;
        }

        await cache.put(
            url,
            response
        );

        log(
            "Dependency cached:",
            url
        );

        return true;

    } catch (error) {

        /*
         * External dependencies are optional.
         * A network or CDN failure should not block
         * installation of the core application.
         */

        warn(
            "Could not cache dependency:",
            url,
            error.message
        );

        return false;
    }
}

/* ============================================================
   INSTALL EXTERNAL DEPENDENCIES
============================================================ */

async function installDependencies() {

    const results = await Promise.all(

        EXTERNAL_DEPENDENCIES.map(
            (url) => cacheDependency(url)
        )
    );

    const successful =
        results.filter(Boolean).length;

    log(
        "Dependencies cached:",
        successful,
        "of",
        EXTERNAL_DEPENDENCIES.length
    );
}

/* ============================================================
   SERVICE WORKER INSTALLATION
============================================================ */

self.addEventListener(
    "install",
    (event) => {

        event.waitUntil(

            (async () => {

                try {

                    await installApplicationShell();

                    await installDependencies();

                    log(
                        "Installation complete:",
                        APP_VERSION
                    );

                    /*
                     * Do not force skipWaiting here.
                     *
                     * Existing application tabs may still
                     * be using an earlier version.
                     *
                     * The browser can activate this version
                     * after those tabs are closed.
                     */

                } catch (error) {

                    warn(
                        "Installation failed:",
                        error
                    );

                    /*
                     * Reject installation so a previously
                     * functioning service worker can remain
                     * active.
                     */

                    throw error;
                }

            })()
        );
    }
);

/* ============================================================
   OUTDATED CACHE CLEANUP

   Only cache names belonging to this PeRit installation
   are eligible for removal.
============================================================ */

async function removeOutdatedCaches() {

    const names = await caches.keys();

    const outdated = names.filter(
        (name) => {

            return (
                name.startsWith(
                    CACHE_PREFIX
                ) &&
                !CURRENT_CACHES.has(name)
            );
        }
    );

    await Promise.all(

        outdated.map(
            async (name) => {

                try {

                    const deleted =
                        await caches.delete(
                            name
                        );

                    if (deleted) {

                        log(
                            "Removed outdated cache:",
                            name
                        );
                    }

                } catch (error) {

                    warn(
                        "Unable to remove cache:",
                        name,
                        error.message
                    );
                }
            }
        )
    );
}

/* ============================================================
   SERVICE WORKER ACTIVATION
============================================================ */

self.addEventListener(
    "activate",
    (event) => {

        event.waitUntil(

            (async () => {

                await removeOutdatedCaches();

                /*
                 * Take control of eligible application pages.
                 */

                await self.clients.claim();

                log(
                    "Service worker active:",
                    APP_VERSION
                );

                await notifyClients({

                    type: "PERIT_SW_ACTIVATED",

                    version: APP_VERSION
                });

            })()
        );
    }
);

/* ============================================================
   PRIVACY AND REQUEST FILTERING
============================================================ */

function shouldIgnoreRequest(request, url) {

    /*
     * Never intercept uploads, form submissions or
     * other requests that modify remote resources.
     */

    if (request.method !== "GET") {
        return true;
    }

    /*
     * Do not intercept local file, data or blob URLs.
     */

    if (
        url.protocol !== "https:" &&
        url.protocol !== "http:"
    ) {
        return true;
    }

    /*
     * Avoid interfering with media seeking and partial
     * content requests.
     */

    if (
        request.headers.has("range")
    ) {
        return true;
    }

    /*
     * Never handle authenticated application requests.
     */

    if (
        request.headers.has(
            "authorization"
        )
    ) {
        return true;
    }

    /*
     * The application does not cache audio or video.
     */

    if (
        request.destination === "audio" ||
        request.destination === "video"
    ) {
        return true;
    }

    /*
     * Only explicitly allowed application files and
     * external dependencies are eligible for caching.
     */

    if (url.origin !== APP_ORIGIN) {

        return !DEPENDENCY_URL_SET.has(
            url.href
        );
    }

    return false;
}

/* ============================================================
   SAFE CACHE LOOKUP
============================================================ */

async function readCache(
    cacheName,
    url
) {

    try {

        const cache =
            await caches.open(
                cacheName
            );

        const cached =
            await cache.match(url);

        return cached || null;

    } catch (error) {

        warn(
            "Cache lookup failed:",
            error.message
        );

        return null;
    }
}

/* ============================================================
   SAFE CACHE STORAGE
============================================================ */

async function writeCache(
    cacheName,
    url,
    response
) {

    if (
        !canCacheResponse(
            url,
            response
        )
    ) {
        return false;
    }

    try {

        const cache =
            await caches.open(
                cacheName
            );

        await cache.put(
            url,
            response.clone()
        );

        return true;

    } catch (error) {

        /*
         * A full or restricted storage system should not
         * prevent a network response from being returned.
         */

        warn(
            "Cache storage failed:",
            url,
            error.message
        );

        return false;
    }
}

/* ============================================================
   APPLICATION SHELL STRATEGY

   Cache first:
   1. Return the installed application version if available.
   2. Otherwise request the missing resource.
   3. Store the resource if it passes validation.

   Updates are managed through APP_VERSION.
============================================================ */

async function serveApplicationResource(
    request,
    url
) {

    const cached = await readCache(
        SHELL_CACHE,
        url
    );

    if (cached) {

        log(
            "Shell cache hit:",
            url
        );

        return cached;
    }

    try {

        const networkRequest =
            new Request(
                url,
                {
                    method: "GET",
                    mode: "same-origin",
                    credentials: "omit",
                    cache: "no-cache"
                }
            );

        const response =
            await fetch(networkRequest);

        if (
            canCacheResponse(
                url,
                response
            )
        ) {

            await writeCache(
                SHELL_CACHE,
                url,
                response
            );
        }

        return response;

    } catch (error) {

        warn(
            "Application resource unavailable:",
            url
        );

        return unavailableResponse(
            "Application resource unavailable."
        );
    }
}

/* ============================================================
   EXTERNAL DEPENDENCY STRATEGY

   The application uses pinned library versions.
   Cached dependency files can therefore be reused rather
   than downloading them repeatedly.
============================================================ */

async function serveDependency(
    request,
    url
) {

    const cached = await readCache(
        DEPENDENCY_CACHE,
        url
    );

    if (cached) {

        log(
            "Dependency cache hit:",
            url
        );

        return cached;
    }

    try {

        /*
         * Fetch an inspectable CORS response first.
         */

        const readableRequest =
            new Request(
                url,
                {
                    method: "GET",
                    mode: "cors",
                    credentials: "omit",
                    cache: "no-cache",
                    redirect: "error"
                }
            );

        const response =
            await fetchWithTimeout(
                readableRequest
            );

        if (
            canCacheResponse(
                url,
                response
            )
        ) {

            await writeCache(
                DEPENDENCY_CACHE,
                url,
                response
            );

            return response;
        }

        if (!response.ok) {

            throw new Error(
                "Dependency HTTP error: " +
                response.status
            );
        }

        return response;

    } catch (error) {

        log(
            "Dependency CORS fetch failed:",
            url
        );

        /*
         * Fall back to the browser's original script
         * request when readable CORS fetching fails.
         *
         * Opaque responses are not stored.
         */

        try {

            const response =
                await fetchWithTimeout(
                    request
                );

            if (
                canCacheResponse(
                    url,
                    response
                )
            ) {

                await writeCache(
                    DEPENDENCY_CACHE,
                    url,
                    response
                );
            }

            return response;

        } catch (fallbackError) {

            warn(
                "External dependency unavailable:",
                url
            );

            /*
             * An unavailable external library should fail
             * as a script resource, not return HTML content.
             */

            return unavailableResponse(
                "External library unavailable."
            );
        }
    }
}

/* ============================================================
   APPLICATION NAVIGATION

   Only the application root and index.html are treated
   as PeRit application entry points.

   Other pages on the same domain are left untouched.
============================================================ */

function isApplicationNavigation(
    request,
    url
) {

    if (
        request.mode !== "navigate"
    ) {
        return false;
    }

    if (
        url.origin !== APP_ORIGIN
    ) {
        return false;
    }

    const rootPath =
        new URL(ROOT_URL).pathname;

    const indexPath =
        new URL(INDEX_URL).pathname;

    return (
        url.pathname === rootPath ||
        url.pathname === indexPath
    );
}

async function serveNavigation(request) {

    /*
     * Serve the installed shell first to keep HTML,
     * CSS and JavaScript on the same cached version.
     */

    const cachedIndex =
        await readCache(
            SHELL_CACHE,
            INDEX_URL
        );

    if (cachedIndex) {

        log(
            "Serving cached application shell."
        );

        return cachedIndex;
    }

    /*
     * The cache may have been cleared by the device
     * or the browser's storage management system.
     */

    try {

        const networkRequest =
            new Request(
                INDEX_URL,
                {
                    method: "GET",
                    mode: "same-origin",
                    credentials: "omit",
                    cache: "no-cache"
                }
            );

        const response =
            await fetch(networkRequest);

        if (
            canCacheResponse(
                INDEX_URL,
                response
            )
        ) {

            await writeCache(
                SHELL_CACHE,
                INDEX_URL,
                response
            );

            return response;
        }

        /*
         * Preserve a valid network HTML response even
         * when its cache directives prevent storage.
         */

        if (
            response.ok &&
            isExpectedContentType(
                INDEX_URL,
                response
            )
        ) {

            return response;
        }

        /*
         * Fall back to the browser's original navigation.
         */

        return await fetch(request);

    } catch (error) {

        warn(
            "Navigation unavailable:",
            error.message
        );

        return offlinePage();
    }
}

/* ============================================================
   GENERIC RESOURCE FAILURE RESPONSE
============================================================ */

function unavailableResponse(message) {

    return new Response(
        message,
        {
            status: 503,

            statusText:
                "Service Unavailable",

            headers: {

                "Content-Type":
                    "text/plain; charset=utf-8",

                "Cache-Control":
                    "no-store"
            }
        }
    );
}

/* ============================================================
   PE RIT OFFLINE FALLBACK PAGE

   Displayed only if both the application shell and
   the network are unavailable.
============================================================ */

function offlinePage() {

    const html = `<!DOCTYPE html>
<html lang="en">

<head>

    <meta charset="UTF-8">

    <meta
        name="viewport"
        content="width=device-width, initial-scale=1"
    >

    <meta
        name="theme-color"
        content="#000000"
    >

    <title>PeRit — Offline</title>

    <style>

        * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
        }

        :root {
            color-scheme: dark;
        }

        body {

            min-height: 100vh;
            min-height: 100dvh;

            display: flex;

            align-items: center;

            justify-content: center;

            padding: 24px;

            background:
                radial-gradient(
                    ellipse at 15% 15%,
                    rgba(182, 156, 255, 0.08),
                    transparent 55%
                ),
                radial-gradient(
                    ellipse at 85% 85%,
                    rgba(255, 138, 216, 0.09),
                    transparent 55%
                ),
                #000000;

            color: #f4f7fb;

            font-family:
                -apple-system,
                BlinkMacSystemFont,
                "Segoe UI",
                sans-serif;
        }

        .offline-card {

            width: min(100%, 440px);

            padding: 40px 28px;

            text-align: center;

            background:
                rgba(17, 22, 32, 0.94);

            border: 1px solid
                rgba(255, 255, 255, 0.08);

            border-radius: 26px;

            box-shadow:
                0 25px 80px
                rgba(0, 0, 0, 0.35);
        }

        .brand {

            font-size: 38px;

            font-weight: 800;

            letter-spacing: -1.6px;

            color: #c4b5fd;
        }

        .tagline {

            margin-top: 8px;

            font-size: 13px;

            color: #8f9daf;
        }

        .wave {

            display: block;

            width: 120px;

            height: 64px;

            margin: 32px auto;
        }

        h1 {

            font-size: 22px;

            font-weight: 650;

            letter-spacing: -0.5px;
        }

        .description {

            margin-top: 14px;

            font-size: 14px;

            line-height: 1.75;

            color: #9caabd;
        }

        .retry {

            display: inline-flex;

            align-items: center;

            justify-content: center;

            min-height: 48px;

            margin-top: 28px;

            padding: 0 32px;

            border: none;

            border-radius: 14px;

            background: #c4b5fd;

            color: #1a102a;

            text-decoration: none;

            font-size: 14px;

            font-weight: 700;

            cursor: pointer;
        }

        .retry:hover {

            background: #ceb6ff;
        }

        .retry:focus-visible {

            outline:
                3px solid #ff8ad8;

            outline-offset: 5px;
        }

        .footer {

            margin-top: 28px;

            font-size: 11px;

            color: #738197;
        }

    </style>

</head>

<body>

    <main class="offline-card">

        <div class="brand">
            PeRit
        </div>

        <p class="tagline">
            Hear the details. Feel the music.
        </p>

        <svg
            class="wave"
            viewBox="0 0 120 64"
            fill="none"
            aria-hidden="true"
        >

            <defs>

                <linearGradient
                    id="water"
                    x1="0"
                    y1="0"
                    x2="120"
                    y2="64"
                    gradientUnits="userSpaceOnUse"
                >

                    <stop
                        stop-color="#c4b5fd"
                    />

                    <stop
                        offset="0.5"
                        stop-color="#81d9ff"
                    />

                    <stop
                        offset="1"
                        stop-color="#ff8ad8"
                    />

                </linearGradient>

            </defs>

            <path
                d="M5 32
                   H17
                   L25 21
                   L35 44
                   L48 7
                   L61 57
                   L74 17
                   L85 40
                   L96 32
                   H115"
                stroke="url(#water)"
                stroke-width="5"
                stroke-linecap="round"
                stroke-linejoin="round"
            />

        </svg>

        <h1>
            You're offline
        </h1>

        <p class="description">

            PeRit's application files are not
            available in this browser's cache.

            Reconnect to the internet and open
            PeRit again to prepare it for
            offline use.

        </p>

        <a
            class="retry"
            href="./index.html"
        >
            Try again
        </a>

        <p class="footer">

            PeRit · Perfect Ritardando

        </p>

    </main>

</body>

</html>`;

    return new Response(
        html,
        {
            status: 503,

            statusText: "Offline",

            headers: {

                "Content-Type":
                    "text/html; charset=utf-8",

                "Cache-Control":
                    "no-store",

                "Content-Security-Policy":
                    "default-src 'none'; " +
                    "style-src 'unsafe-inline'; " +
                    "base-uri 'none'; " +
                    "form-action 'none'"
            }
        }
    );
}

/* ============================================================
   MAIN NETWORK REQUEST HANDLER
============================================================ */

self.addEventListener(
    "fetch",
    (event) => {

        const request =
            event.request;

        let url;

        try {

            url = new URL(
                request.url
            );

        } catch (error) {

            return;
        }

        /*
         * Leave unrelated requests to the browser.
         */

        if (
            shouldIgnoreRequest(
                request,
                url
            )
        ) {
            return;
        }

        /*
         * Application navigation.
         */

        if (
            isApplicationNavigation(
                request,
                url
            )
        ) {

            event.respondWith(
                serveNavigation(request)
            );

            return;
        }

        /*
         * Local application resources.
         */

        if (
            SHELL_URL_SET.has(
                url.href
            ) &&
            request.mode !== "navigate"
        ) {

            event.respondWith(
                serveApplicationResource(
                    request,
                    url.href
                )
            );

            return;
        }

        /*
         * Approved external JavaScript libraries.
         */

        if (
            DEPENDENCY_URL_SET.has(
                url.href
            ) &&
            request.destination === "script" &&
            request.mode !== "same-origin"
        ) {

            event.respondWith(
                serveDependency(
                    request,
                    url.href
                )
            );

            return;
        }

        /*
         * All other requests use normal browser behavior.
         *
         * No arbitrary media files, user uploads or
         * unrelated website resources are cached.
         */
    }
);

/* ============================================================
   CLIENT NOTIFICATIONS
============================================================ */

async function notifyClients(message) {

    try {

        const windows =
            await self.clients.matchAll({

                type: "window",

                includeUncontrolled: true
            });

        windows.forEach((client) => {

            if (
                !client.url.startsWith(
                    APP_SCOPE
                )
            ) {
                return;
            }

            try {

                client.postMessage(message);

            } catch (error) {

                log(
                    "Client notification failed."
                );
            }
        });

    } catch (error) {

        log(
            "Unable to notify clients:",
            error.message
        );
    }
}

/* ============================================================
   CACHE STATUS INFORMATION
============================================================ */

async function getCacheStatus() {

    const shell = await caches.open(
        SHELL_CACHE
    );

    const dependencies =
        await caches.open(
            DEPENDENCY_CACHE
        );

    const shellChecks = await Promise.all(

        SHELL_URLS.map(
            async (url) => {

                const response =
                    await shell.match(url);

                return Boolean(response);
            }
        )
    );

    const dependencyChecks =
        await Promise.all(

            EXTERNAL_DEPENDENCIES.map(
                async (url) => {

                    const response =
                        await dependencies.match(
                            url
                        );

                    return Boolean(response);
                }
            )
        );

    return {

        version: APP_VERSION,

        scope: APP_SCOPE,

        shellFiles:
            SHELL_URLS.length,

        cachedShellFiles:
            shellChecks.filter(
                Boolean
            ).length,

        dependencies:
            EXTERNAL_DEPENDENCIES.length,

        cachedDependencies:
            dependencyChecks.filter(
                Boolean
            ).length,

        shellReady:
            shellChecks.every(Boolean),

        dependenciesReady:
            dependencyChecks.every(Boolean),

        fullyCached:
            shellChecks.every(Boolean) &&
            dependencyChecks.every(Boolean)
    };
}

/* ============================================================
   SERVICE WORKER MESSAGE HANDLER

   Allows the application to request version information,
   cache status or optional dependency caching.
============================================================ */

self.addEventListener(
    "message",
    (event) => {

        const data =
            event.data;

        if (
            !data ||
            typeof data !== "object"
        ) {
            return;
        }

        const source =
            event.source;

        if (
            !source ||
            !source.url ||
            !source.url.startsWith(
                APP_SCOPE
            )
        ) {
            return;
        }

        function reply(message) {

            try {

                if (
                    event.ports &&
                    event.ports[0]
                ) {

                    event.ports[0].postMessage(
                        message
                    );

                } else {

                    source.postMessage(
                        message
                    );
                }

            } catch (error) {

                log(
                    "Message reply failed:",
                    error.message
                );
            }
        }

        switch (data.type) {

            case "PERIT_GET_VERSION":

                reply({

                    type:
                        "PERIT_VERSION",

                    version:
                        APP_VERSION
                });

                break;

            case "PERIT_GET_CACHE_STATUS":

                event.waitUntil(

                    (async () => {

                        try {

                            const status =
                                await getCacheStatus();

                            reply({

                                type:
                                    "PERIT_CACHE_STATUS",

                                status
                            });

                        } catch (error) {

                            reply({

                                type:
                                    "PERIT_CACHE_ERROR",

                                message:
                                    "Cache status unavailable."
                            });
                        }

                    })()
                );

                break;

            case "PERIT_RETRY_DEPENDENCIES":

                event.waitUntil(

                    (async () => {

                        try {

                            await installDependencies();

                            const status =
                                await getCacheStatus();

                            reply({

                                type:
                                    "PERIT_CACHE_STATUS",

                                status
                            });

                        } catch (error) {

                            reply({

                                type:
                                    "PERIT_CACHE_ERROR",

                                message:
                                    "Unable to refresh dependencies."
                            });
                        }

                    })()
                );

                break;

            default:

                /*
                 * Ignore unsupported messages.
                 */

                break;
        }
    }
);

/* ============================================================
   END OF PE RIT SERVICE WORKER
============================================================ */