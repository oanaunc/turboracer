# Afterlight Racing Festival 2.0.0

Submission record for December 22, 2026. Both stores use `com.oanarinaldi.afterlight`. The console links show the current approval and publication states.

| Store | Build | Release setting |
| --- | --- | --- |
| [App Store Connect](https://appstoreconnect.apple.com/apps/6818519420/distribution/reviewsubmissions/details/8098d629-4b29-4ec0-8400-7f0825f14371) | iOS 24 | Automatic release after review in 174 regions. Mainland China excluded. |
| [Google Play](https://play.google.com/console/u/0/developers/8359156760975569195/app/4974962365827548181/publishing) | Android 4 | Production rollout to 100% after review. Managed publishing is off. |

Apple received a new submission with the app and 31 non-consumables. The [review notes](review-notes.txt) explain what changed since build 21 and how to find the offers. Google received the production release, eight listing changes and the updated content questionnaire. The new rating discloses in-game purchases. The [IARC terms](https://web.iarcservices.com/terms) were accepted with authorization using the existing rating contact.

## What players can buy

Each of the 19 paid tracks and 12 full tuning packages is a permanent, one-time purchase at a US base price of $0.99. The game displays the price supplied by the local store. Players can earn the same unlocks with coins.

- **Events** offers the next locked road in route order. Palm Coast starts open.
- **Garage** offers all four tuning stages for one owned car. Tuning does not buy the car.
- **Settings → Restore purchases** refreshes purchases for the current store account. Race progress, earned cars and coins stay on the device. The two stores have separate purchase histories.

The [Apple submission snapshot](purchases/apple.json) and [Play product snapshot](purchases/google-play.json) record the product IDs and US prices. All 31 matched the game catalog and local StoreKit configuration. Apple had all 31 waiting for review at submission. Play had one active purchase option per product.

## Media

| Files | Contents |
| --- | --- |
| [Artwork](artwork/) | 1024 and 512 px icons, Play feature image and alternate header |
| [iPhone](iphone/), [smaller iPhone](iphone61/), [iPad](ipad/) | Eight screenshots each at 2868×1320, 2622×1206 and 2752×2064 |
| [Phone](phone16x9/), [7-inch tablet](tablet7wide/), [10-inch tablet](tablet10wide/) | Eight 16∶9 screenshots each, plus alternate layouts in `phone`, `tablet7` and `tablet10` |
| [iPhone preview](video/iPhone.mp4), [iPad preview](video/iPad.mp4), [Play trailer](video/Google-Play.mp4) | 21 seconds each, H.264 with AAC audio |
| [Apple reviewer walkthrough](video/Afterlight-2-Review.mp4) | 69 seconds. Offer screens start at 0∶30. Includes a prepared save, scripted driving and local test prices. No live transaction. |
| [Purchase images](purchases/) | One review screenshot per product and a separate restore screenshot |
| [Store description](description.txt) | English listing copy |

The Play listing links to the [unlisted gameplay trailer](https://youtu.be/SM9KgAyvayg). Playback and HD processing were verified. YouTube did not offer a monetization switch during upload. AI assistance was disclosed for the game assets and music. The reviewer walkthrough is separate from the public listing.

## Verification

Both packaged games contained the same 429 files as the local release. Neither included the local StoreKit configuration. The opening drive completed on the iPhone simulator and an Android 36 emulator, awarding 300 coins. The Android emulator ran split APKs generated from version 4 with bundletool.

| Check | Result |
| --- | --- |
| Web, `npm test` from `web` | 46 passed, including every unlock, route progression, restoration and preservation of coin purchases after a refund |
| iOS, AfterlightTests in the Afterlight scheme | 2 passed using Xcode StoreKit testing, including purchase and restore through WKWebView and a simulated refund |
| Android, `./gradlew :app:testDebugUnitTest :app:lintRelease` from `mobile/android` | 7 passed with a simulated BillingClient. Release lint found 0 errors and 9 warnings covering dependency updates, orientation, backups and icon shape. |

The Android emulator reported billing unavailable. No live or paid checkout was performed. Android checks ownership on the device through Play Billing and acknowledges completed purchases. There is no separate receipt server.

For a future store test, install the store-distributed build with an Apple sandbox or Play license tester account. Confirm the test environment before accepting payment. Buy Neon Harbor and tune the starter Meridian GT-S, then verify the coin balance is unchanged. Relaunch and restore with the same account. Verify a cancellation grants nothing and a pending purchase grants access only after confirmation. Refund a test item and check that coin-earned upgrades remain.

## Local signed builds

The following paths are relative to the project root and ignored by Git. The IPA is a local export of the archive used for the upload. The checksums identify these local files.

| File | SHA-256 |
| --- | --- |
| `build/published-2.0.0/signed24/Afterlight.ipa` | `18a46d6b0d99a5127a180eb676624e21d05c6a5f5397633d98854505d87f5b2f` |
| `build/published-2.0.0/Afterlight-2.0.0-4.aab` | `43b14bc4bc9745dff48e29e47e4ad4df880360788da637e11b70f56598efff2d` |

The temporary Apple API key was revoked. Temporary Play access and the Google service account key were removed, the temporary cloud project was shut down and both local temporary keys were deleted. The app signing credentials remain in place.
