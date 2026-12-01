import { CrashlyticsSdk, HttpError } from 'baas-web-sdk';
import type { CoreSdk, CrashReport, RequestOptions } from 'baas-web-sdk';
import { readQueue, removeLabQueue } from './queue';
import type { LabKey } from './queue';

// Each trace describes observed transport calls in order; the second number is the report count.
export const cases = {
	single: ['200 · یک گزارش', '200/1', 0],
	batch: ['200 · ارسال گروهی', '200/2', 0],
	bad: ['400 · گزارش نامعتبر', '400/1', 0],
	indexed: ['400 · گروه با اندیس نامعتبر', '400/2 200/1', 0],
	unindexed: ['400 · جداسازی گزارش نامعتبر', '400/2 400/1 200/1', 0],
	refresh: ['401 · بازیابی توکن', '401/1 refresh 200/1', 0],
	refreshFailed: ['401 · شکست بازیابی توکن', '401/1 refresh', 1],
	forbidden: ['403 · سرویس غیرفعال', '403/1', 0],
	quota: ['403 · سهمیه تکمیل شده', '403/1', 0],
	large: ['413 · کوچک‌سازی یک گزارش', '413/1 200/1', 0],
	largeAgain: ['413 · رد دوبارهٔ گزارش', '413/1 413/1', 0],
	largeBatch: ['413 · تقسیم گروه', '413/2 200/1 200/1', 0],
	rate: ['429 · زمان تلاش مجدد', '429/1', 1],
	unavailable: ['503 · صف تلاش مجدد', '503/1', 1],
	network: ['قطع شبکه هنگام ارسال', 'network/1', 1],
	noToken: ['رسیدن توکن پس از ثبت', '200/1', 0],
} as const;
export type LabCase = keyof typeof cases;

function responseCode(test: LabCase, reports: CrashReport[], first: boolean) {
	switch (test) {
		case 'bad':
			return 400;
		case 'indexed':
			return reports.length > 1 ? 400 : 200;
		case 'unindexed':
			return reports.some((r) => r.custom_keys?.item === 0) ? 400 : 200;
		case 'refresh':
		case 'refreshFailed':
			return first ? 401 : 200;
		case 'forbidden':
		case 'quota':
			return 403;
		case 'large':
			return first ? 413 : 200;
		case 'largeAgain':
			return 413;
		case 'largeBatch':
			return reports.length > 1 ? 413 : 200;
		case 'rate':
			return 429;
		case 'unavailable':
			return 503;
		case 'network':
			return 0;
		default:
			return 200;
	}
}

export async function runDeliveryCase(test: LabCase) {
	if (!navigator.onLine) throw new Error('برای اجرای شبیه‌ساز انتقال، مرورگر را Online کنید.');
	const key: LabKey = `__crash_panel_fixture__:${crypto.getRandomValues(new Uint32Array(4)).join('-')}`;
	const trace: string[] = [];
	const requests: { path: string; status: number; reports: CrashReport[] }[] = [];
	let token: string | null = test === 'noToken' ? null : 'fixture-installation';
	let tokenAvailable: (() => void) | undefined;
	const core = {
		apiKey: key,
		identityRevisionKey: key + ':revision',
		isCrashlyticsConfigured: () => true,
		getAnalyticsSessionId: () => 'fixture-session',
		onIdentityCleared: () => () => {},
		onInstallationTokenAvailable: (listener: () => void) => {
			tokenAvailable = listener;
			return () => {
				tokenAvailable = undefined;
			};
		},
		getInstallationToken: async () => token,
		refreshInstallationToken: async () => {
			trace.push('refresh');
			if (test === 'refreshFailed') throw new Error('Fixture refresh failed');
			token = 'fixture-refreshed';
			return {
				success: true,
				data: { token, installationId: 'fixture', expiresAt: Date.now() + 86400000, status: 'active' },
			};
		},
		requestCrashlytics: async <T>(request: RequestOptions): Promise<T> => {
			const body = request.body as CrashReport | { reports: CrashReport[] };
			const reports = 'reports' in body ? body.reports : [body];
			const expectedPath = reports.length === 1 ? '/api/v1/crashes' : '/api/v1/crashes/batch';
			if (
				request.method !== 'POST' ||
				request.url !== expectedPath ||
				request.headers?.Authorization !== 'Bearer ' + token
			) {
				throw new Error('Unexpected request');
			}
			const status = responseCode(test, reports, !requests.length);
			trace.push(`${status || 'network'}/${reports.length}`);
			requests.push({ path: request.url, status, reports });
			if (!status) throw new TypeError('Fixture network failure');
			if (status !== 200)
				throw new HttpError(
					status,
					{
						code: test === 'quota' ? 'QUOTA_EXCEEDED' : test === 'forbidden' ? 'SERVICE_DISABLED' : undefined,
						message: test === 'indexed' ? 'reports[0]: invalid sample' : 'Fixture response',
					},
					'Fixture response',
					status === 429 ? '60' : null,
				);
			return {} as T;
		},
	} satisfies Pick<
		CoreSdk,
		| 'apiKey'
		| 'identityRevisionKey'
		| 'isCrashlyticsConfigured'
		| 'getAnalyticsSessionId'
		| 'onIdentityCleared'
		| 'onInstallationTokenAvailable'
		| 'getInstallationToken'
		| 'refreshInstallationToken'
		| 'requestCrashlytics'
	>;

	// The package types the constructor with the concrete Core class. Only its public delivery boundary is doubled.
	const sdk = new CrashlyticsSdk(core as unknown as CoreSdk, { appVersion: 'lab', autoCapture: false });
	try {
		await sdk.flush();
		sdk.log('Synthetic test context '.repeat(60));
		const grouped = ['batch', 'indexed', 'unindexed', 'largeBatch'].includes(test);
		for (let item = 0; item < (grouped ? 2 : 1); item++) {
			const reason = item === 0 ? new Error('Fixture A') : new TypeError('Fixture B');
			await sdk.recordException(reason, { customKeys: { item } });
		}
		await sdk.flush();
		if (test === 'noToken') {
			if (trace.length || (await readQueue(key)).reports.length !== 1)
				throw new Error('گزارش تا رسیدن توکن در صف نماند.');
			token = 'fixture-installation';
			tokenAvailable?.();
		}
		if (test === 'quota' || test === 'forbidden') await sdk.recordException(new RangeError('After 403'));
		await sdk.flush();
		const queue = await readQueue(key);
		const [, expectedTrace, expectedQueue] = cases[test];
		const retryAt = queue.reports[0]?.nextAttempt ?? 0;
		const backoff = ['rate', 'unavailable', 'network'].includes(test);
		const compacted =
			test !== 'large' ||
			JSON.stringify(requests[1]?.reports ?? []).length < JSON.stringify(requests[0]?.reports ?? []).length;
		const passed =
			trace.join(' ') === expectedTrace &&
			queue.reports.length === expectedQueue &&
			(!backoff || retryAt > Date.now()) &&
			compacted;
		return { passed, trace: trace.join(' → '), expectedTrace, queued: queue.reports.length, retryAt, requests };
	} finally {
		sdk.destroy();
		await removeLabQueue(key);
		localStorage.removeItem(core.identityRevisionKey);
	}
}
