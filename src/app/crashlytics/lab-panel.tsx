'use client';

import { useState } from 'react';
import { cases, runDeliveryCase } from './delivery-lab';
import type { LabCase } from './delivery-lab';

export default function LabPanel() {
	const [selected, setSelected] = useState<LabCase>('single');
	const [running, setRunning] = useState(false);
	const [results, setResults] = useState<
		{ test: LabCase; result?: Awaited<ReturnType<typeof runDeliveryCase>>; error?: string }[]
	>([]);
	async function run(tests: LabCase[]) {
		setRunning(true);
		setResults([]);
		try {
			for (const test of tests) {
				try {
					const result = await runDeliveryCase(test);
					setResults((previous) => [...previous, { test, result }]);
				} catch (error) {
					setResults((previous) => [
						...previous,
						{ test, error: error instanceof Error ? error.message : String(error) },
					]);
				}
			}
		} finally {
			setRunning(false);
		}
	}
	return (
		<section className='space-y-4 rounded-xl bg-surface-primary p-5 shadow-sm'>
			<h2 className='text-lg font-semibold'>آزمایش محلی پاسخ سرور</h2>
			<p className='text-sm text-text-secondary'>
				SDK هر سناریو را با صف موقت جداگانه و پاسخ شبیه‌سازی‌شده اجرا می‌کند. ترتیب درخواست‌ها و تعداد گزارش‌های
				باقی‌مانده با نتیجهٔ مورد انتظار مقایسه می‌شوند. این بخش بدون API Key کار می‌کند.
			</p>
			<div className='flex flex-wrap items-end gap-3'>
				<label className='grid gap-1 text-sm'>
					سناریوی ارسال
					<select
						disabled={running}
						className='rounded-md border p-2'
						value={selected}
						onChange={(event) => setSelected(event.target.value as LabCase)}
					>
						{Object.entries(cases).map(([id, [label]]) => (
							<option key={id} value={id}>
								{label}
							</option>
						))}
					</select>
				</label>
				<button
					className='rounded-md bg-primary px-4 py-2 text-white'
					disabled={running}
					onClick={() => void run([selected])}
				>
					اجرای سناریو
				</button>
				<button
					className='rounded-md border px-4 py-2'
					disabled={running}
					onClick={() => void run(Object.keys(cases) as LabCase[])}
				>
					اجرای همهٔ پاسخ‌ها
				</button>
			</div>
			<p role='status' className='text-sm'>
				{running
					? 'در حال آزمایش…'
					: results.length
						? `${results.filter((row) => row.result?.passed).length} از ${results.length} آزمایش مطابق انتظار بود.`
						: ''}
			</p>
			{results.map(({ test, result, error }) => (
				<details key={test} className='rounded-md border border-divider/40 p-3 text-sm'>
					<summary className='cursor-pointer'>
						{cases[test][0]} · {result?.passed ? 'مطابق انتظار' : 'نیاز به بررسی'}
					</summary>
					{result ? (
						<div className='mt-3 space-y-2'>
							<p>
								پاسخ / تعداد گزارش در هر درخواست <bdi>{result.trace || '—'}</bdi>
							</p>
							<p>
								ترتیب مورد انتظار <bdi>{result.expectedTrace}</bdi> · گزارش باقی‌مانده {result.queued}
							</p>
							{result.retryAt > 0 && <p>زمان مجاز تلاش مجدد {new Date(result.retryAt).toLocaleTimeString('fa-IR')}</p>}
							<pre dir='ltr' className='max-h-64 overflow-auto bg-surface-secondary p-3 text-left'>
								{JSON.stringify(result.requests, null, 2)}
							</pre>
						</div>
					) : (
						<p>{error}</p>
					)}
				</details>
			))}
		</section>
	);
}
