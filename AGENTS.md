<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Store optional book covers as `books.cover_path` in the existing private books bucket; render them through the shared BookCover component using expiring signed URLs so subscription access policies remain authoritative.
- Search book text locally through the reader's already-authorized PDF.js document, caching extracted text only while the search is open; this preserves private-file access and supports validated offline books without new services.
- Reuse the shared Brand component across entry and authenticated pages; keep existing storage and service-worker keys during presentation rebrands so saved reading data remains accessible.
- Store personal text highlights in owner-scoped book_highlights with normalized page rectangles; use PDF.js TextLayer for selection so zoom preserves placement and PDF files remain unchanged.
- Resolve text taps against TextLayer word ranges and seek device utterances by character offset; do not treat dragged selections as playback commands, preserving annotation behavior.
- Apply reader brightness only to the rendered PDF canvas so navigation and narration highlights remain legible and book files are unchanged.
- Resolve notification expiry through an authenticated server function; family profiles inherit their verified owner's subscription, while administrators receive no expiry alerts.
- Keep the local notification worker separate from app-shell caching; local reminders require the app open, and background push must not be claimed until a push provider is linked.
- Create per-profile new-book inbox entries atomically with a database INSERT trigger; owner-only reads and read receipts require subscription access, while device delivery uses the existing notification worker and polling.
- Change account access through an authenticated admin-verified server function, protecting administrators from lockout; owner deactivation also gates family access through the existing access policy.
- Grant or revoke the admin role only through authenticated admin-verified server functions with rules in `admin-access`; admins cannot demote themselves, the last admin is kept, family profiles are never promoted, and admin accounts must be demoted before deletion, preventing lockout and accidental privilege loss.
- Keep foreground browser device speech behind `browser-narrator`; external mobile narration must satisfy the native-owned queue contract in `mobile-narration` before reader integration, because WebView suspension prevents JavaScript-driven background playback. Use only device voices with boundary tracking and no AI audio services.
- Manage the reader's screen wake lock in `useScreenAwake` from narration playback state, releasing on pause/unmount and reacquiring on foreground return; browser denial must not interrupt speech or imply support for manual screen locking.
- Keep offline PDFs and device narration character offsets in IndexedDB scoped by verified profile and book; preserve legacy stores and keys so existing reading data remains accessible.
- Limit offline reader access to the earlier of subscription expiry or seven days since online validation; offline files remain device-local and progress syncs on reconnect.
- Generate the app-shell worker with vite-plugin-pwa, registering only in production outside preview contexts; preserve the notification worker and use NetworkFirst for navigation.
- Read last user logins from Auth through an authenticated, server-verified admin function; return only profile identity and login timestamps so privileged account details never reach the browser.
- Track reading in idempotent session snapshots with unique viewed pages and active foreground seconds, queue snapshots per profile in IndexedDB for reconnect, and expose aggregated readings only through an authenticated admin-verified function; this avoids duplicate time and cross-profile disclosure.
- Keep public subscription campaign amounts in the shared subscription-offer module; checkout and post-payment account creation must remain unavailable until a compatible recurring provider confirms payment server-side, preventing simulated purchases and unpaid access.
- Keep legal policies and pricing as public top-level routes with a shared public shell and footer; describe the service without exposing private books, and derive displayed offer amounts from the campaign module.
- Keep homepage book previews in an explicit editorial metadata-only module; public previews use BookCover with CDN-hosted image-only copies of catalog covers and no private storage paths and reuse SubscriptionOffer so browsing never grants PDF access.
- Payment claims use random device-held tokens stored hashed server-side, verified provider transactions and matching buyer email; sandbox never extends profile access, and payment renewals never override admin blocking. Auth profile triggers never trust access metadata or bootstrap roles; admin account creation sets owner and expiry explicitly after creating Auth users.
- Keep the Android reader in the isolated mobile/android-app TanStack Start SPA package using the existing Cloud identity and RLS; exclude web commerce and privileged keys so mobile work cannot change checkout or duplicate users. Store native sessions and queued progress through the Keystore-backed adapter with no plaintext fallback; browser checks remain memory-only. Wrap Capacitor plugin proxies in plain adapters (they answer `then`, so resolving a promise with one never settles) and bound Keystore calls with timeouts that surface errors to sign-in. Do not enable offline PDFs without verified owner expiry and encrypted device-file storage.
- Regenerate Android web assets and plugin registration with Capacitor sync after the independent mobile build; preserve native backup/transfer exclusions and keep release signing material outside the repository to prevent session migration or credential exposure.
- Build production AABs only through the manual `android-release.yml` workflow on main in the protected `android-production` environment: SHA-pinned actions, frozen bun installs, tests before Gradle, upload key from environment secrets via `ACERVO_UPLOAD_*` variables deleted after use, and versionCode/versionName passed as Gradle properties; Gradle refuses unsigned release tasks, so debug-signed or secret-leaking bundles never reach Play.
- Android launcher and splash use vector XML from the shared BrandMark paths; regenerate density PNGs only through mobile/android-app/brand/generate_native_brand.py so native art stays consistent with the web brand.
