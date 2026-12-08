# Shared AR Lab: setup and current limits

This experimental activity starts from **Natural pH Indicator: Red Cabbage → Virtual → Host a room / Join room**. The host can open the room at the beginning of the lesson; their shared bench appears at **Cup A: calamansi**. Guests can join immediately and view the shared bench without completing the host's lesson steps. The activity shares a mat-relative visual layout and Cup A movement; it does not share pouring, chemistry, progress or grades. Each participant needs a compatible camera, 3D view and the same printed A4 mat. The host remains responsible for the lesson and safety checks. A guest who leaves the room returns to their own local lesson.

## Prepare before class

1. On each device, open LAB-ot from its **HTTPS** origin while online, accept the camera permission, start the red-cabbage lesson in Virtual Mode and open the 3D camera overlay once. Wait for the app to finish loading. On the lesson overview, select Virtual and use **Print this lesson's AR mat**; print it at 100% on A4. Keep the app and lesson available on the devices for the class.
2. The service worker precaches the shell, lesson data and eligible JavaScript chunks; optional physics engines are cached on first use. Preparing a device is not proof that its browser retained all assets. Check the prepared lesson on that device before relying on it offline.
3. Put the laptop and devices on the same local network. The helper runs on a laptop with Node.js 22 or later and the repository installed. It is separate from the PWA and does not need Supabase or an internet connection to run.

## Start and join

On the laptop, set the exact HTTPS app origin, without a path or trailing slash, then start the helper. For example, in PowerShell:

```powershell
$env:SHARED_AR_ORIGINS = 'https://your-labot-host.example'
npm run shared-ar:helper
```

Use the app's real origin in place of the example. Multiple allowed origins can be separated by commas. `localhost` and `127.0.0.1` app origins are allowed for local development. The helper prints its local IPv4 addresses and port (default `43871`; `SHARED_AR_PORT` changes it). Choose the address on the network shared with the participants. Windows may require a firewall rule for inbound connections; client isolation on a school network can prevent the connection even when every device has Wi-Fi.

On the lesson overview, choose **Virtual** and **Host a room**, then enter the helper address. The room stays open as the host progresses. The host can copy the displayed invitation link; a guest opens it, chooses **Join room**, enters a display name and confirms. The link fills in the helper address and six-digit code. Alternatively, a guest can choose **Join room** from the lesson overview and enter those details manually. The helper address is remembered on each device for next time. An invitation made from a `localhost` app or helper address is not usable by another phone; use a shared HTTPS app origin and the laptop's local-network address.

The host approves each guest, adjusts the bench on the mat at Cup A and gives a turn. The person with the turn can drag on the mat or use the directional buttons. A reconnecting participant receives the latest room snapshot while their membership remains active; after its timeout they must leave and join again for host approval. The host can end the room and continue the saved lesson on one phone.

If prompted, allow the browser's local-network access as well as camera access. HTTPS camera access and permission-gated HTTPS-to-local HTTP connections depend on the browser and its settings. The production CSP permits HTTP connections for this helper because a private IP is chosen at runtime; the app validates entered helper addresses as private IPv4 literals. This broadens `connect-src`, and browser mixed-content and local-network rules still apply. An unavailable helper, unsupported 3D or failed tracking should be handled by ending/leaving the room and passing the host's phone, using its normal 3D or 2D lesson.

## Privacy, security and verification

The helper keeps names, random session credentials, layout and room membership only in memory, with a small room limit and expiry; restarting it ends its rooms. Camera images and lesson events stay on each device. **The local HTTP connection is not encrypted:** anyone able to observe local traffic may read room messages and credentials. Use a trusted local network; room codes select a room and are not a security boundary. Do not enter personal or sensitive information as a display name. Host approval and per-session credentials restrict ordinary room actions, but do not protect against a network observer.

**PASSED — local connection smoke test:** a Windows laptop on Ethernet and a TECNO KJ8 (Android 14, Chrome 158.0.8127.107) on Wi-Fi, with internet and mobile data available. The phone loaded the production preview through USB port forwarding to its `localhost`; room messages used the local network. The phone hosted a room, approved a laptop guest, and the laptop received the current layout from the actual helper. An earlier disposable HTTP prototype exchanged moves in both directions. These checks did not test the deployed HTTPS origin, a printed mat, or offline operation.

**COULD-NOT-RUN:** fresh lobby creation with internet unavailable from before creation; classroom Wi-Fi without client isolation; phone hotspot with mobile data off; deployed HTTPS-to-helper browser permissions and CSP on the phone; two-phone opposite-side mat alignment; physical tracking loss/recovery; and one-phone offline continuation. Record these again as PASSED, FAILED or COULD-NOT-RUN when the equipment and network are available. Until verified, treat Shared AR as experimental and prepare the one-phone fallback.
