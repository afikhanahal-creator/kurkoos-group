# The stores

Not started. Nothing here is a statement that the app complies. Read the live rules on the day of the work: they change every year.

## Before any code: decisions of the owner

1. A company account at Apple and at Google, in the company's name. Claude does not open accounts, pay or accept terms.
2. **How the course is sold.** It is sold outside the app, by a person, with mentoring. Digital content that is used inside an app touches the stores' payment rules (Apple 3.1). Ask Apple before building, and have no price or purchase link inside the app until it is clear.
3. Who answers reviews and support, and a privacy policy page that names what is kept about a student.

## Apple

- [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/). 4.2: more than a repackaged website. Our case for it: offline chapters, notifications, tools, a simulator, a deal file.
- 5.1.1(v): an app in which an account can be created must let a person delete it in the app. Our accounts are opened by the office, so ask; a request for deletion inside the app is the safe way.
- An account for the reviewer with a demo course, privacy answers, screenshots, a support address.
- Capacitor 8 needs Xcode 26 and iOS 15 ([support policy](https://capacitorjs.com/docs/v8/main/reference/support-policy)). A build needs a Mac.

## Google

- New apps and updates must target Android 16, API 36, since 31 August 2026 ([target level](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en)).
- Data safety form, content rating, privacy policy, account deletion, and a testing period before production. Check the current length and number of testers in Play Console.

## Release, once those are decided

Development → internal test → outside testers → the owner's written yes → submission → answers to the review → watching the first week. Signing keys stay in the company's own safe place, never in this repository: it is public.
