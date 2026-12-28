# Blocking Instagram and YouTube during focus

Checked 28 Dec 2026 against Apple's and Google's own pages. "In the repo" was read from the code, not run on a phone.

## Short answer

- **Website: no.** No browser lets a page block another app. The Block apps sheet now says so.
- **iPhone app: yes, with Apple's approval first.** The code is in the repo. Only the account holder can ask.
- **Android app: yes, by covering the blocked app** with our own screen. Two permissions the student turns on by hand.

## iPhone

| Part | Job | In the repo |
|---|---|---|
| [Family Controls](https://developer.apple.com/documentation/familycontrols) | Asks the owner of the phone for permission. Works for one person on their own phone, no parent needed ([since iOS 16](https://developer.apple.com/videos/play/wwdc2022/110336/)) | `ios/App/App/Shield/` |
| [App picker](https://developer.apple.com/documentation/familycontrols/familyactivitypicker) | The student picks apps. Blueberry gets a sealed token, never the app's name | same |
| [Managed Settings](https://developer.apple.com/documentation/managedsettings) | Puts the shield over the picked apps | same |
| [Device Activity](https://developer.apple.com/documentation/deviceactivity) | Runs on a schedule, so the shield lifts on time even if Blueberry is closed | `ios/App/ShieldMonitor/` |

**The approval** ([Apple's page](https://developer.apple.com/documentation/familycontrols/requesting-the-family-controls-entitlement)):

1. The Account Holder asks for the Family Controls entitlement, before any distribution.
2. The same request goes in for each Screen Time extension. We have three: ShieldMonitor, ShieldConfig, ShieldAction. That makes four requests.
3. When Apple approves, the developer site shows "Assigned". Check it lists every way we ship.

Apple's page gives no waiting time. Development builds can use the capability before approval. We cannot pre-pick Instagram: because of the sealed tokens, the student chooses it in Apple's picker.

## Android

There is no shield like Apple's for an ordinary app. The repo's version sees which app came to the front and covers it.

| Permission | Why | Catch |
|---|---|---|
| [Usage access](https://developer.android.com/reference/android/app/usage/UsageStatsManager) | See which app is open | The student turns it on in Settings; an app cannot pop up a normal prompt |
| Draw over other apps | Show our screen on top | Also turned on in Settings, and [Play tells apps to send people there](https://support.google.com/googleplay/android-developer/answer/16558241) |
| [Foreground service, special use](https://developer.android.com/develop/background-work/services/fgs/service-types) | Keep watching during a session | Declared in Play Console with a written reason that Google reviews |

**We should stay off the Accessibility API.** [Play's rules](https://support.google.com/googleplay/android-developer/answer/10964491) keep the accessibility tool label for apps made for people with disabilities. Other apps need a declaration, a video and an in-app consent screen, and Play asks for a narrower permission where one will do. The repo already avoids it, and avoids asking to see every installed app.

A student can turn either permission off mid session, so Android blocking is a strong nudge, not a lock.

## Not confirmed

- How long Apple takes, or whether a study app is approved.
- Whether Play asks for anything extra for usage access. Its sensitive permissions page does not mention it.
- That either build works on a real phone. The iPhone one also needs a Mac.

## Next steps, in order

1. Andrew: send Apple's four requests, since the wait is out of our hands.
2. Test the Android build on a real phone.
3. Write the Play declaration and record its video.
