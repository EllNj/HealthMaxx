# Workout Live Activities

## Status

The source and iOS target configuration are implemented. TypeScript tests and disposable iOS
project generation can run on Windows. Swift compilation, signing, and real-device behavior
have not been verified. Cloud builds are paused at the user's request.

Requires a newly built native app and iOS 17 or later. Expo Go and existing IPAs do not contain
this target. Other platforms and older iOS versions retain the normal workout screen and rest timer.

## Behavior

- The workout screen publishes the pending sets and the same visible targets used for notifications.
- Lock Screen and Dynamic Island show the next exercise, set number, reps, weight, and rest timer.
- The system renders the timer from an absolute date: countdown before zero, elapsed time after zero.
- Log set is available only when both reps and weight are known. Zero weight means bodyweight.
- A successful save advances to the next suggestion and starts its rest countdown. Network or
  authentication failure leaves the suggestion available to retry and displays an error.
- Foregrounding the app refreshes workout queries and adopts a newer native rest timer without
  scheduling another notification. Finishing, discarding, signing out, or disabling the feature ends it.
- The preference is remembered. iPhone Settings can independently disable Live Activities.

## Native wiring and data

`@bacons/apple-targets` 3.0.0 generates the widget target without upgrading Expo SDK 54.
The `_shared` sources are included in both targets; React bridge and engine code compile only
in the app. `LiveActivityIntent` runs in the app process, including when the UI is not open.

Workout logging does not rely on an App Group or remote pushes. The separate food-sharing feature
adds an App Group that the widget may inherit. The workout snapshot remains in app-private
UserDefaults. The current access token is stored in the app's Keychain with
`WhenUnlockedThisDeviceOnly`; there is no refresh token or service-role credential in the widget.
Lock Screen interaction may require device authentication. Expired credentials require reopening
the app. Set saves use normal Supabase row-level authorization and first check session ownership
and that it has not ended.

Each suggested action has a stable UUID used as the set's primary key. Repeated taps are guarded
while saving, and uncertain-response retries use an ignore-duplicate insert for that UUID.
This does not provide an atomic uniqueness guarantee against simultaneous edits on another device.
Activity content includes visible workout details, never authentication data.

## Local checks

```powershell
npx.cmd tsc --noEmit
npx.cmd eslint . --no-cache
node --test scripts/next-set.test.cjs
node scripts/validate-live-activity.cjs
```

The last command generates an ignored disposable project under `.expo/` and checks target/source
wiring; it does not compile Swift or prove the signing setup works.

When Expo login is ready, a simulator build can check native compilation:

```powershell
eas.cmd build --platform ios --profile simulator
```

That output is for an iOS simulator, not an iPhone IPA. The existing `preview` profile builds for
devices and needs the appropriate signing setup. Free-account sideloading of the additional
extension still needs validation; this change does not establish App Store membership is required.
The target generator currently warns that `ios.appleTeamId` is missing; the real signing team
must be supplied when device signing is set up. Do not use a placeholder team identifier.

## Device verification before release

1. Enable Live Activities, start a workout, and verify every next-set field matches the screen.
2. Lock the phone and wait past rest zero; verify countdown then elapsed time.
3. Log a suggested set; verify exactly one database row, next target, and one rest notification.
4. Tap rapidly and retry after an interrupted response; check for duplicate rows.
5. Reopen the workout; verify the saved checkmark and correct timer without duplicate notifications.
6. Change targets, skip/adjust rest, and complete sets out of order; verify content updates.
7. Try missing targets, bodyweight, pounds, and an extra set row.
8. Try offline, expired authentication, and a locked phone; verify no false saved state.
9. Finish/discard, disable the preference, and sign out; verify the activity ends.
10. Check cold launch, force-quit behavior, Large Text, and both Dynamic Island and non-Island iPhones.
