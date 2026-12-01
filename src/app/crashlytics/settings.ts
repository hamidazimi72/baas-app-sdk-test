import type { CrashlyticsConfig } from 'baas-web-sdk';

export const panelEnabled =
	process.env.NODE_ENV === 'development' || process.env.NEXT_PUBLIC_CRASHLYTICS_TEST_PANEL === 'true';
export const fixturePath = '/crashlytics-test.js';

export const defaults = {
	appVersion: '1.0.0',
	buildNumber: 'crashlytics-test',
	autoCapture: true,
	treatUnhandledAsFatal: false,
	ignore: '',
	allow: '',
};
export type Settings = typeof defaults;
const storageKey = 'app:crashlytics-test:settings';

export function readSettings(): Settings {
	const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? '{}') ?? {};
	return Object.fromEntries(
		Object.entries(defaults).map(([key, fallback]) => [
			key,
			typeof saved[key] === typeof fallback ? saved[key] : fallback,
		]),
	) as Settings;
}

function patterns(input: string) {
	return input
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean)
		.map((line) => {
			if (!line.startsWith('/') || line.lastIndexOf('/') === 0) return line;
			const end = line.lastIndexOf('/');
			// A path such as /assets/scripts is a substring. /pattern/flags is a RegExp.
			return /^[dgimsuvy]*$/.test(line.slice(end + 1)) ? new RegExp(line.slice(1, end), line.slice(end + 1)) : line;
		});
}

export function sdkConfig(settings: Settings): CrashlyticsConfig {
	if (!settings.appVersion.trim()) throw new Error('نسخهٔ برنامه را وارد کنید.');
	if (settings.buildNumber.length > 50) throw new Error('شمارهٔ ساخت حداکثر ۵۰ نویسه است.');
	return {
		appVersion: settings.appVersion.trim(),
		buildNumber: settings.buildNumber.trim() || undefined,
		autoCapture: settings.autoCapture,
		treatUnhandledAsFatal: settings.treatUnhandledAsFatal,
		ignoreErrors: patterns(settings.ignore),
		allowUrls: patterns(settings.allow),
	};
}

export function saveSettings(settings: Settings) {
	sdkConfig(settings);
	sessionStorage.setItem(storageKey, JSON.stringify(settings));
}
