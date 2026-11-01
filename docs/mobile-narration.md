# Acervo Play: external native narration integration

## Delivery status

This repository remains a TanStack Start web application. `browser-narrator.ts` is the foreground device-speech adapter used by the reader. `mobile-narration.ts` defines and validates an external native contract; it is **not installed, detected, or activated by the reader**. No Android/iOS project, signed binary, Capacitor plugin, or verified lock-screen playback is included. Contract tests use a mock port and are not native-device acceptance tests.

## Native integration still required

Use a separate native container project. Do not export the SSR server bundle as a static native app or embed server secrets. Keep the web service deployed and use a trusted origin allowlist for any WebView bridge. Connect the reader's commands to `MobileNarrationPort` only after implementing and verifying that port; retain browser speech for ordinary browser sessions. Do not fall back to browser speech while presenting background playback as active.

- Android: native TTS with installed non-network voices; native-owned queue in a foreground media playback service, audio focus, media session/notification actions, appropriate current OS service permissions and lifecycle handling.
- iOS: installed system voices via AVSpeechSynthesizer, AVAudioSession configured for playback and background audio capability; native-owned queue, interruption/route handling and lock-screen controls.
- A basic per-utterance TTS bridge or Media Session metadata alone is insufficient: JavaScript can be suspended before it sends the next chunk/page.
- No AI service, audio generation credit, silent looping media, or screen-awake substitute.

## Queue, access and privacy

1. Extract the complete text queue using `prepareMobileChunks` only from the reader's already-authorized PDF.js document. It preserves the existing text/chunk convention, including skipping image-only pages. Show cancellable preparation and handle large PDFs without silently loading a partial queue as a full book.
2. Associate every queue with profile ID, book ID, a fresh playback session ID and page/chunk/UTF-16 character offsets. `startAt` supports the same resume/tapped-word position as browser speech. Pass no access token, signed URL, public file link or account credentials in the queue.
3. `validUntil` must come from the existing verified reader access lease: earlier of subscription expiry or seven days since online validation. Native code must enforce expiry independently during playback and before resume/seek, not rely on delayed JavaScript checks. The TypeScript validator is not an authorization mechanism: the native app must obtain/verify access through a trusted authenticated flow and bind any persisted lease to the active identity. Clock rollback must not extend access.
4. Store queue/progress in profile-isolated native storage. On logout, identity change, access revocation when online or expiry, stop playback and remove authorized text/queue data. Never replay another profile's session. No server schema or access-policy changes were made here.
5. Queue ownership transfers atomically only after validating capabilities, local voice and lease. Reject partial/failed handoffs; prevent both engines speaking concurrently. Native code must own pause/resume/seek/rate/voice changes and subsequent pages while the WebView sleeps.

## Progress and lifecycle reconciliation

Native events and `state(sessionId)` carry monotonic sequence numbers and canonical positions. `acceptMobileState` filters mismatched/stale events and positions outside the supplied queue. On foreground return, obtain the current native state before writing browser progress; update the displayed page and word, local IndexedDB character offset and existing owner-scoped online page/chunk progress. Do not overwrite newer native progress with the web reader's old page. Completed/expired/error states stop the UI and must not trigger a new playback session automatically.

Native playback should survive WebView suspension, not require a navigation effect to send another chunk. Define explicitly whether leaving the reader stops it; identity/logout always stops it. Preserve annotation drag handling as distinct from word-tap playback. Web reading analytics remain foreground-only; do not count suspended browser timers as verified background listening time.

## Acceptance before enabling

Test signed builds on real Android and iOS devices with installed Portuguese voices. Verify at least: screen lock across several chunks and pages; lock-screen/headset pause/resume; app switching; calls and audio-focus interruptions; voice/rate changes; tapped-word seek; accurate foreground reconciliation; logout/profile isolation; blocked/expired access and offline lease expiry; offline installed voice; image-only/large PDFs; process termination and explicit restart policy. Force-quit, battery restrictions and OS interruptions may stop playback; do not promise uninterrupted execution under every condition.

Compilation/signing requires external Android/iOS tooling. Store distribution separately requires the owner's developer accounts and store review. Home-screen installation of the existing web app does not enable this native implementation.