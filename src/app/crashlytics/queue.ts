import type { CrashReport } from 'baas-web-sdk';

type QueueEntry = { report: CrashReport; nextAttempt: number; attempts: number; bytes: number; created: number };
type Queue = { reports: QueueEntry[]; dropped: number };

// The SDK creates the database and store. An inspection before first use must not create either.
async function openQueue() {
	return new Promise<IDBDatabase | null>((resolve, reject) => {
		const open = indexedDB.open('mbaas-crashlytics');
		let missing = false;
		open.onupgradeneeded = () => {
			missing = true;
			open.transaction?.abort();
		};
		open.onsuccess = () => resolve(open.result);
		open.onerror = () => (missing ? resolve(null) : reject(open.error));
	});
}

export async function readQueue(apiKey: string): Promise<Queue> {
	const empty = { reports: [], dropped: 0 };
	const db = await openQueue();
	if (!db) return empty;
	try {
		return await new Promise<Queue>((resolve, reject) => {
			const tx = db.transaction('queues', 'readonly');
			const request = tx.objectStore('queues').get('mbaas:crashlytics:' + apiKey);
			tx.oncomplete = () => resolve(request.result ?? empty);
			tx.onabort = () => reject(tx.error);
		});
	} finally {
		db.close();
	}
}

// Only generated lab scopes can be removed. The live application's queue is read-only here.
export type LabKey = `__crash_panel_fixture__:${string}`;
export async function removeLabQueue(key: LabKey) {
	const db = await openQueue();
	if (!db) return;
	try {
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction('queues', 'readwrite');
			tx.objectStore('queues').delete('mbaas:crashlytics:' + key);
			tx.oncomplete = () => resolve();
			tx.onabort = () => reject(tx.error);
		});
	} finally {
		db.close();
	}
}
