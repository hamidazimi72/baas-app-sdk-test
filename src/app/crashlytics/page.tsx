'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { notFound } from 'next/navigation';
import type { CrashlyticsSdk } from 'baas-web-sdk';
import { useMbaasSdk } from '@/sdk';
import OptionsPanel from './options-panel';
import { readQueue } from './queue';
import type { QueueSnapshot } from './queue';
import { fixturePath, panelEnabled, readSettings } from './settings';

type BrowserCase = 'window' | 'promise';
declare global {
	interface Window {
		runCrashlyticsBrowserTest?: (test: BrowserCase) => number | undefined;
	}
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
	return (
		<section className='space-y-4 rounded-xl bg-surface-primary p-5 shadow-sm'>
			<div className='space-y-1'>
				<h2 className='text-lg font-semibold'>{title}</h2>
				<p className='text-sm leading-6 text-text-secondary'>{description}</p>
			</div>
			{children}
		</section>
	);
}

function Button({
	children,
	onClick,
	disabled,
	primary = false,
}: {
	children: ReactNode;
	onClick: () => void;
	disabled?: boolean;
	primary?: boolean;
}) {
	return (
		<button
			type='button'
			disabled={disabled}
			onClick={onClick}
			className={`rounded-md border px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-45 ${
				primary
					? 'border-primary bg-primary text-white hover:opacity-90'
					: 'border-divider/50 hover:bg-surface-secondary'
			}`}
		>
			{children}
		</button>
	);
}

export default function CrashlyticsPage() {
	const { core, crashes, crashError, isInitialized, initializationError } = useMbaasSdk();
	const [enabled, setEnabled] = useState<boolean | null>(null);
	const [fixtureReady, setFixtureReady] = useState(false);
	const [autoCapture, setAutoCapture] = useState(true);
	const [busy, setBusy] = useState(false);
	const [batchRunning, setBatchRunning] = useState(false);
	const [batchProgress, setBatchProgress] = useState(0);
	const [message, setMessage] = useState('');
	const [manualMessage, setManualMessage] = useState('نمونه خطای دستی Crashlytics');
	const [fatal, setFatal] = useState(true);
	const [queue, setQueue] = useState<QueueSnapshot | null>(null);
	const [queueError, setQueueError] = useState('');
	const batchRunId = useRef(0);

	useEffect(() => {
		try {
			setAutoCapture(readSettings().autoCapture);
		} catch {
			setAutoCapture(true);
		}
	}, []);

	useEffect(() => {
		let active = true;
		if (!crashes) {
			setEnabled(null);
			return;
		}
		void readQueue()
			.then((snapshot) => {
				if (!active) return;
				setQueue(snapshot);
				setEnabled(snapshot.collectionEnabled);
			})
			.catch((error: unknown) => {
				if (!active) return;
				setQueueError(error instanceof Error ? error.message : String(error));
			});
		return () => {
			active = false;
		};
	}, [crashes]);

	if (!panelEnabled) notFound();

	const unavailable = !crashes || busy || enabled !== true;
	async function perform(operation: (sdk: CrashlyticsSdk) => Promise<string> | string) {
		if (!crashes || busy) return;
		setBusy(true);
		try {
			setMessage(await operation(crashes));
		} catch (error) {
			setMessage(error instanceof Error ? error.message : String(error));
		} finally {
			setBusy(false);
		}
	}
	async function toggleCollection(next: boolean) {
		if (!crashes || busy) return;
		setBusy(true);
		setMessage(next ? 'در حال فعال‌کردن دریافت خطا…' : 'در حال غیرفعال‌کردن و پاک‌کردن صف…');
		try {
			await crashes.setCrashCollectionEnabled(next);
			setEnabled(next);
			setQueue(await readQueue());
			setMessage(
				next
					? 'دریافت و ثبت خطا فعال شد. تنظیمات زمینه را دوباره اعمال کنید.'
					: 'دریافت خطا غیرفعال شد و صف و زمینهٔ موقت پاک شدند.',
			);
		} catch (error) {
			setMessage(error instanceof Error ? error.message : String(error));
		} finally {
			setBusy(false);
		}
	}
	async function inspectQueue() {
		if (busy) return;
		setBusy(true);
		setQueueError('');
		try {
			const snapshot = await readQueue();
			setQueue(snapshot);
			setEnabled(snapshot.collectionEnabled);
			setMessage('صف محلی خوانده شد.');
		} catch (error) {
			setQueueError(error instanceof Error ? error.message : String(error));
		} finally {
			setBusy(false);
		}
	}
	async function triggerAutomaticError(test: BrowserCase) {
		if (!crashes || busy || enabled !== true || !fixtureReady || !autoCapture) return false;
		setBusy(true);
		setQueueError('');
		try {
			const before = await readQueue();
			const previousIds = new Set(before.reports.map(({ report }) => report.crash_id));
			const waitingAutomaticBefore = before.reports.filter(
				({ report, attempts }) => !report.handled && attempts === 0,
			).length;
			const index = window.runCrashlyticsBrowserTest?.(test);
			await new Promise((resolve) => window.setTimeout(resolve, 500));
			const after = await readQueue();
			setQueue(after);
			setEnabled(after.collectionEnabled);
			const added = after.reports.some(({ report }) => !previousIds.has(report.crash_id));
			const waitingAutomaticAfter = after.reports.filter(
				({ report, attempts }) => !report.handled && attempts === 0,
			).length;
			const reachedAutomaticThreshold = waitingAutomaticBefore < 5 && waitingAutomaticAfter >= 5;
			const sentAtAutomaticThreshold = waitingAutomaticBefore >= 4 && after.reports.length === 0;
			const accepted = added || reachedAutomaticThreshold || sentAtAutomaticThreshold;
			setMessage(
				accepted
					? sentAtAutomaticThreshold
						? `خطای خودکار ${index ?? ''} آستانهٔ ۵ گزارش را کامل کرد و ارسال خودکار شروع شد.`
						: `خطای خودکار ${index ?? ''} ثبت شد؛ ${after.reports.length} گزارش در صف است.`
					: 'گزارش تازه‌ای به صف اضافه نشد. SDK خطای تکراری تا ۱۰ ثانیه یا بیش از ۱۰ گزارش در ۱۰ ثانیه را رد می‌کند؛ فیلترهای ثبت خودکار را هم بررسی کنید.',
			);
			return accepted;
		} catch (error) {
			setMessage(error instanceof Error ? error.message : String(error));
			return false;
		} finally {
			setBusy(false);
		}
	}
	async function runAutomaticBatch() {
		if (batchRunning || !crashes || enabled !== true || !autoCapture || !fixtureReady) return;
		try {
			const startingQueue = await readQueue();
			setQueue(startingQueue);
			if (startingQueue.reports.length > 0) {
				setMessage(
					'برای آزمون دقیق آستانهٔ ۵ خطای خودکار، ابتدا صف را خالی کنید؛ خاموش‌کردن و دوباره روشن‌کردن دریافت خطا صف را پاک می‌کند.',
				);
				return;
			}
		} catch (error) {
			setMessage(error instanceof Error ? error.message : String(error));
			return;
		}
		const runId = batchRunId.current + 1;
		batchRunId.current = runId;
		setBatchRunning(true);
		setBatchProgress(0);
		let added = 0;
		try {
			for (let index = 0; index < 5; index++) {
				if (batchRunId.current !== runId) return;
				const accepted = await triggerAutomaticError('window');
				if (!accepted) break;
				added++;
				setBatchProgress(added);
				if (added < 5) await new Promise((resolve) => window.setTimeout(resolve, 1_500));
			}
			if (batchRunId.current === runId) {
				setMessage(
					added === 5
						? '۵ خطای خودکار یکتا ساخته شد. SDK با رسیدن به آستانه، ارسال خودکار را شروع می‌کند؛ پاسخ و درخواست را در Network بررسی کنید.'
						: `${added} خطای خودکار از ۵ خطا ثبت شد. اجرا به‌خاطر محدودیت SDK یا فیلتر ثبت خودکار متوقف شد.`,
				);
			}
		} finally {
			if (batchRunId.current === runId) setBatchRunning(false);
		}
	}
	function stopAutomaticBatch() {
		batchRunId.current++;
		setBatchRunning(false);
		setMessage(`اجرای دسته متوقف شد؛ ${batchProgress} خطا تا اینجا ثبت شده است.`);
	}
	function recordManualError() {
		if (!crashes || busy || batchRunning || enabled !== true || !manualMessage.trim()) return;
		const previousIds = new Set((queue?.reports ?? []).map(({ report }) => report.crash_id));
		void crashes.recordException(new Error(manualMessage.trim()), { fatal });
		setMessage(`خطای دستی (${fatal ? 'fatal' : 'non-fatal'}) ثبت شد و تلاش فوری برای ارسال آغاز شد.`);
		window.setTimeout(() => {
			void readQueue()
				.then((snapshot) => {
					setQueue(snapshot);
					setEnabled(snapshot.collectionEnabled);
					const queued = snapshot.reports.some(({ report }) => !previousIds.has(report.crash_id));
					setMessage(
						queued
							? 'گزارش دستی هنوز در صف است؛ ارسال ناموفق بود یا شبکه در دسترس نیست.'
							: 'پس از تلاش فوری، گزارش در صف نماند؛ ممکن است ارسال شده باشد یا محافظت تکرار/محدودیت نرخ آن را رد کرده باشد.',
					);
				})
				.catch((error: unknown) => setMessage(error instanceof Error ? error.message : String(error)));
		}, 500);
	}

	return (
		<>
			<Script
				src={fixturePath}
				onReady={() => setFixtureReady(true)}
				onError={() => setMessage('فایل تولید خطای مرورگر بارگذاری نشد.')}
			/>
			<main className='min-h-screen bg-surface-secondary p-4 text-text-primary md:p-8'>
				<div className='mx-auto max-w-5xl space-y-5'>
					<header className='flex flex-wrap items-center justify-between gap-4'>
						<div>
							<p className='text-sm text-text-secondary'>محیط توسعهٔ SDK</p>
							<h1 className='text-2xl font-semibold'>Crashlytics</h1>
						</div>
						<Link href='/' className='text-sm text-primary underline'>
							صفحهٔ اصلی
						</Link>
					</header>

					<section className='grid gap-3 md:grid-cols-3' aria-label='وضعیت Crashlytics'>
						<div className='rounded-xl border border-divider/40 bg-surface-primary p-4'>
							<p className='text-sm text-text-secondary'>نمونهٔ SDK</p>
							<p className='mt-1 font-medium'>{crashes ? 'آماده' : crashError || 'در حال راه‌اندازی'}</p>
						</div>
						<div className='rounded-xl border border-divider/40 bg-surface-primary p-4'>
							<p className='text-sm text-text-secondary'>رضایت دریافت خطا</p>
							<p className='mt-1 font-medium'>{enabled === null ? 'نامشخص' : enabled ? 'فعال' : 'غیرفعال'}</p>
						</div>
						<div className='rounded-xl border border-divider/40 bg-surface-primary p-4'>
							<p className='text-sm text-text-secondary'>Core</p>
							<p className='mt-1 font-medium'>
								{!core
									? 'API Key تنظیم نشده'
									: initializationError
										? 'راه‌اندازی ناموفق'
										: isInitialized
											? 'آماده'
											: 'در حال راه‌اندازی'}
							</p>
						</div>
					</section>

					{!core && (
						<p className='rounded-lg border border-divider/40 bg-surface-primary p-4 text-sm'>
							برای شروع، API Key وب را در{' '}
							<Link href='/config' className='text-primary underline'>
								تنظیمات
							</Link>{' '}
							وارد کنید.
						</p>
					)}
					{core && !core.isCrashlyticsConfigured() && (
						<p role='alert' className='rounded-lg border border-divider/40 bg-surface-primary p-4 text-sm'>
							آدرس Crashlytics در build فعلی SDK تنظیم نشده است.
						</p>
					)}
					{message && (
						<p
							role='status'
							aria-live='polite'
							className='rounded-lg border border-divider/40 bg-surface-primary p-4 text-sm'
						>
							{message}
						</p>
					)}

					<Section
						title='دریافت خطا'
						description='این کلید رضایت، دریافت خطا را موقتاً برای این API Key خاموش یا روشن می‌کند. خاموش‌کردن، صف گزارش‌ها و زمینهٔ موقت را پاک می‌کند.'
					>
						<div className='flex flex-wrap items-center gap-3'>
							<Button
								primary={enabled !== true}
								disabled={!crashes || busy || batchRunning || enabled === true}
								onClick={() => void toggleCollection(true)}
							>
								فعال‌کردن دریافت خطا
							</Button>
							<Button
								disabled={!crashes || busy || batchRunning || enabled !== true}
								onClick={() => void toggleCollection(false)}
							>
								غیرفعال‌کردن و پاک‌کردن صف
							</Button>
							<span className='text-sm text-text-secondary'>
								وضعیت فعلی: {enabled === null ? 'در انتظار تنظیم' : enabled ? 'فعال' : 'غیرفعال'}
							</span>
						</div>
					</Section>

					<Section
						title='ثبت دستی خطا'
						description='برای خطایی که برنامه گرفته یا مدیریت کرده است، یک Error واقعی ثبت کنید. ثبت دستی handled=true است و SDK فوراً برای ارسال آن تلاش می‌کند؛ اگر ارسال نشود در صف می‌ماند.'
					>
						<div className='grid gap-3 sm:grid-cols-[1fr_auto]'>
							<label className='grid gap-1 text-sm'>
								متن خطا
								<input
									className='rounded-md border border-divider/50 bg-surface-primary px-3 py-2'
									value={manualMessage}
									maxLength={300}
									onChange={(event) => setManualMessage(event.target.value)}
								/>
							</label>
							<label className='flex items-end gap-2 pb-2 text-sm'>
								<input type='checkbox' checked={fatal} onChange={(event) => setFatal(event.target.checked)} />
								گزارش fatal
							</label>
						</div>
						<div className='flex flex-wrap items-center gap-3'>
							<Button
								primary
								disabled={unavailable || batchRunning || !manualMessage.trim()}
								onClick={recordManualError}
							>
								ثبت خطای دستی
							</Button>
							<span className='text-xs text-text-secondary'>
								اگر می‌خواهید حتماً در صف بماند، مرورگر را Offline کنید و سپس ثبت کنید.
							</span>
						</div>
					</Section>

					<Section
						title='خطای خودکار مرورگر'
						description='این دکمه‌ها رویداد واقعی خطای مدیریت‌نشده می‌سازند؛ فراخوانی دستی recordException ندارند و گزارش به‌صورت handled=false در صف قرار می‌گیرد. ارسال خودکار ۵ دقیقه بعد یا با رسیدن تعداد خطاهای خودکارِ منتظر به ۵ انجام می‌شود.'
					>
						<div className='flex flex-wrap gap-2'>
							<Button
								disabled={unavailable || batchRunning || !fixtureReady || !autoCapture}
								onClick={() => void triggerAutomaticError('window')}
							>
								ایجاد خطای window.error
							</Button>
							<Button
								disabled={unavailable || batchRunning || !fixtureReady || !autoCapture}
								onClick={() => void triggerAutomaticError('promise')}
							>
								ایجاد Promise ردشده
							</Button>
							<Button
								primary
								disabled={unavailable || batchRunning || !fixtureReady || !autoCapture}
								onClick={() => void runAutomaticBatch()}
							>
								ثبت تدریجی ۵ خطای یکتا
							</Button>
							{batchRunning && <Button onClick={stopAutomaticBatch}>توقف ({batchProgress}/۵)</Button>}
						</div>
						<p className='text-xs text-text-secondary'>
							برای آزمون ارسال خودکار، مرورگر را Online نگه دارید و اجرای ۵تایی را شروع کنید؛ SDK با گزارش پنجم ارسال را
							آغاز می‌کند. برای دیدن صفِ ۵تایی بدون پاسخ موفق سرور، مرورگر را Offline کنید. هر خطا stack یکتا دارد و
							فاصلهٔ ۱٫۵ ثانیه‌ای زیر سقف ۱۰ گزارش در ۱۰ ثانیه است. اگر Offline بودید، پس از Online شدن flush را بزنید؛
							خطاهایی که هنوز تلاش ارسال نداشته‌اند با flush قابل ارسال‌اند.
						</p>
						{!autoCapture && (
							<p className='text-xs text-text-secondary'>
								ثبت خودکار خاموش است؛ آن را از تنظیمات پایین صفحه روشن و صفحه را دوباره بارگذاری کنید.
							</p>
						)}
						{!fixtureReady && <p className='text-xs text-text-secondary'>در حال بارگذاری ابزار تولید خطا…</p>}
					</Section>

					<Section
						title='صف و ارسال'
						description='صف در IndexedDB مرورگر و بین تب‌های همین دامنه مشترک است؛ ظرفیت آن ۱۰۰۰ گزارش یا ۵ MiB است و هنگام پرشدن، قدیمی‌ترین گزارش‌های non-fatal زودتر حذف می‌شوند. هر درخواست حداکثر ۲۰ گزارش دارد. flush گزارش‌های واجد شرایط را بدون انتظار برای تایمر می‌فرستد، اما فاصلهٔ retry را دور نمی‌زند.'
					>
						<div className='flex flex-wrap gap-2'>
							<Button disabled={busy} onClick={() => void inspectQueue()}>
								خواندن صف محلی
							</Button>
							<Button
								disabled={unavailable}
								onClick={() =>
									void perform(async (sdk) => {
										await sdk.flush();
										setQueue(await readQueue());
										return 'ارسال گزارش‌های مجاز بررسی شد؛ گزارش‌های در فاصلهٔ retry هنوز در صف می‌مانند.';
									})
								}
							>
								تلاش برای ارسال (flush)
							</Button>
							<Button disabled={busy || batchRunning} onClick={() => window.location.reload()}>
								بارگذاری دوباره
							</Button>
						</div>
						{queueError && (
							<p role='alert' className='text-sm'>
								{queueError}
							</p>
						)}
						{queue && (
							<div className='space-y-2 text-sm'>
								<p>گزارش‌های صف: {queue.reports.length}</p>
								{queue.reports.length === 0 ? (
									<p className='text-text-secondary'>صف خالی است.</p>
								) : (
									<ul className='max-h-64 space-y-2 overflow-auto'>
										{queue.reports.map(({ report, attempts, nextAttempt }) => (
											<li key={report.crash_id} className='rounded-md border border-divider/40 p-3'>
												<p className='font-medium'>
													{report.exception_class}: {report.exception_message}
												</p>
												<p className='mt-1 text-xs text-text-secondary'>
													<span dir='ltr'>{report.mechanism}</span> ·{' '}
													{report.handled ? 'مدیریت‌شده' : 'خودکار/مدیریت‌نشده'} ·{' '}
													{report.fatal ? 'fatal' : 'non-fatal'} · تلاش ارسال: {attempts}
													{nextAttempt > 0 && ` · تلاش بعدی: ${new Date(nextAttempt).toLocaleString('fa-IR')}`}
												</p>
											</li>
										))}
									</ul>
								)}
							</div>
						)}
					</Section>

					<OptionsPanel />
					<details className='rounded-xl bg-surface-primary p-5 text-sm shadow-sm'>
						<summary className='cursor-pointer font-semibold'>یادداشت‌های تست</summary>
						<ul className='mt-3 list-disc space-y-2 pr-5 leading-6 text-text-secondary'>
							<li>
								برای مشاهدهٔ گزارش دستی در صف، مرورگر را Offline کنید، خطای دستی ثبت کنید و «خواندن صف محلی» را بزنید.
							</li>
							<li>
								خطای خودکار ۵ دقیقه بعد یا به‌محض رسیدن تعداد خطاهای خودکارِ ارسال‌نشده به ۵ ارسال می‌شود؛ خطاهای منتظر
								retry در این شمارش نیستند.
							</li>
							<li>
								سرور حداکثر ۲۰ گزارش برای هر دستگاه در دقیقه می‌پذیرد؛ پس از قطعی طولانی ممکن است پاسخ 429 دریافت شود.
								Retry-After فقط گزارش‌های همان درخواست را به تأخیر می‌اندازد و ارسال گزارش‌های دیگر را متوقف نمی‌کند.
							</li>
							<li>
								ثبت خودکار خطاهای مدیریت‌نشده را از تنظیمات پایین صفحه می‌توان خاموش کرد؛ ثبت دستی همچنان مستقل است، مگر
								رضایت دریافت خطا غیرفعال شود.
							</li>
							<li>درخواست واقعی سرویس را در Network بررسی کنید. پاسخ 200 یعنی سرور گزارش را پذیرفته است.</li>
							<li>در متن خطا، log و کلیدهای سفارشی اطلاعات شخصی یا محرمانه قرار ندهید.</li>
						</ul>
					</details>
				</div>
			</main>
		</>
	);
}
