import type { CrashReport } from 'baas-web-sdk';

type QueueRecord = {
	report: CrashReport;
	nextAttemptAt: number;
	attempts: number;
	createdAt: number;
};

export type QueueEntry = {
	report: CrashReport;
	nextAttempt: number;
	attempts: number;
};

export type QueueSnapshot = {
	reports: QueueEntry[];
	collectionEnabled: boolean;
};

const databaseName = 'mbaas-crash-reports';
const reportsStoreName = 'reports';
const metadataStoreName = 'metadata';
const collectionEnabledKey = 'collection_enabled';

// Read the SDK's own database without creating it when no Crashlytics instance has initialized yet.
function openQueue() {
	return new Promise<IDBDatabase | null>((resolve, reject) => {
		const request = indexedDB.open(databaseName);
		let missing = false;
		request.onupgradeneeded = () => {
			missing = true;
			request.transaction?.abort();
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => (missing ? resolve(null) : reject(request.error));
		request.onblocked = () => reject(new Error('پایگاه‌دادهٔ Crashlytics در تب دیگری در حال تغییر است.'));
	});
}

export async function readQueue(): Promise<QueueSnapshot> {
	const db = await openQueue();
	if (!db) return { reports: [], collectionEnabled: true };
	try {
		return await new Promise<QueueSnapshot>((resolve, reject) => {
			const tx = db.transaction([reportsStoreName, metadataStoreName], 'readonly');
			const reportsRequest = tx.objectStore(reportsStoreName).getAll() as IDBRequest<QueueRecord[]>;
			const enabledRequest = tx.objectStore(metadataStoreName).get(collectionEnabledKey) as IDBRequest<
				boolean | undefined
			>;
			let records: QueueRecord[] = [];
			let collectionEnabled = true;
			reportsRequest.onsuccess = () => {
				records = reportsRequest.result ?? [];
			};
			enabledRequest.onsuccess = () => {
				collectionEnabled = enabledRequest.result !== false;
			};
			tx.oncomplete = () =>
				resolve({
					reports: records
						.sort((first, second) => first.createdAt - second.createdAt)
						.map(({ report, nextAttemptAt, attempts }) => ({ report, nextAttempt: nextAttemptAt, attempts })),
					collectionEnabled,
				});
			tx.onerror = () => reject(tx.error ?? new Error('خواندن صف Crashlytics ناموفق بود.'));
			tx.onabort = () => reject(tx.error ?? new Error('خواندن صف Crashlytics لغو شد.'));
		});
	} finally {
		db.close();
	}
}
