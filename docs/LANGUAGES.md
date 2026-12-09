# Interface language · Windows 0.6.56

Settings → General → Language supports Korean, English, Japanese, and Simplified Chinese. Korean remains the default on existing devices. Only UI text changes; task titles, notes, category and section names, attachments, data IDs, shortcuts and saved dates retain their original values. Myth names and sidebar captions stay English.

`src/i18n.ts` owns a device-local `ui.language` setting, serialized writes, latest-selection protection, rollback on write failure and a close flush. `document.lang` and date/weekday formatting follow this setting. The root subscribes without remounting the app, preserving selection and edits during a language change. Settings keeps its fixed dialog geometry.

`src/locales/ui.json` contains Korean-source keys with English, Japanese and Simplified Chinese translations. Use explicit `tr(source, ...values)` calls for UI messages; never translate task/category names or notes. Placeholder values are inserted as plain React text. Preserve proper names and file paths. Unknown service/OS error messages can remain in their original language.

`tools/i18n/build-catalog.mjs` regenerates the catalog from the indexed migration inventory, translation rows and extra messages. `translate-ui.mjs` records the initial source migration, not a build-time DOM translation layer. New UI should use explicit message keys and update the catalog and coverage check.

Quick input accepts Korean commands plus `@today`, `@tomorrow`, `@aftertomorrow`, `@今日`, `@明日`, `@明後日`, `@今天`, `@明天`, `@后天`. Suggestions can insert the canonical Korean commands; the resulting dates are identical. Category names after `#` remain user-authored text.

The shared Mac UI can reuse these messages and the `ui.language` bridge setting. Native operating-system dialogs are managed by each platform and may use the operating-system language.
