'use client';

import { useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { notFound } from 'next/navigation';
import type { CrashlyticsSdk } from 'baas-web-sdk';
import { useMbaasSdk } from '@/sdk';
import LabPanel from './lab-panel';
import OptionsPanel from './options-panel';
import { readQueue } from './queue';
import { fixturePath, panelEnabled } from './settings';

type BrowserCase = 'window' | 'promise' | 'ignored';
declare global {
	interface Window {
		runCrashlyticsBrowserTest?: (test: BrowserCase) => void;
	}
}

function subscribeConsent(update: () => void) {
	window.addEventListener('storage', update);
	window.addEventListener('crash-panel-consent', update);
	return () => {
		window.removeEventListener('storage', update);
		window.removeEventListener('crash-panel-consent', update);
	};
}

function Panel({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
	return (
		<section className='space-y-3 rounded-xl bg-surface-primary p-5 shadow-sm'>
			<h2 className='text-lg font-semibold'>{title}</h2>
			<p className='text-sm leading-6 text-text-secondary'>{hint}</p>
			<div className='flex flex-wrap items-end gap-2'>{children}</div>
		</section>
	);
}

function Action({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
	return (
		<button
			type='button'
			disabled={disabled}
			onClick={onClick}
			className='rounded-md border border-divider/50 px-3 py-2 text-sm font-medium hover:bg-surface-secondary disabled:cursor-not-allowed disabled:opacity-45'
		>
			{children}
		</button>
	);
}

function LivePanel({ apiKey }: { apiKey: string }) {
	const { crashes, core, crashError, initializationError, isInitialized, stopCrashTest } = useMbaasSdk();
	const consent = useSyncExternalStore(
		subscribeConsent,
		() => {
			if (!apiKey) return null;
			try {
				return localStorage.getItem('mbaas:crashlytics:' + apiKey + ':consent') !== 'off';
			} catch {
				return null;
			}
		},
		() => null,
	);
	const [message, setMessage] = useState('');
	const [busy, setBusy] = useState(false);
	const [scriptReady, setScriptReady] = useState(false);
	const [snapshot, setSnapshot] = useState<Awaited<ReturnType<typeof readQueue>> | null>(null);
	const [customKey, setCustomKey] = useState('test_screen');
	const [customValue, setCustomValue] = useState('crash-panel');
	const [valueType, setValueType] = useState('string');
	const [log, setLog] = useState('Starting manual Crashlytics test');
	const [user, setUser] = useState('test-user-001');
	const waiting = busy || !crashes;
	const blocked = waiting || consent !== true;

	async function perform(operation: (sdk: CrashlyticsSdk) => string | Promise<string>) {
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
	function toggle(enabled: boolean) {
		void perform(async (sdk) => {
			await sdk.setCrashCollectionEnabled(enabled);
			window.dispatchEvent(new Event('crash-panel-consent'));
			setSnapshot(null);
			return enabled ? 'جمع‌آوری روشن شد.' : 'جمع‌آوری خاموش شد. صف و زمینهٔ موقت پاک شدند.';
		});
	}
	function browserTest(test: BrowserCase) {
		window.runCrashlyticsBrowserTest?.(test);
		setMessage('خطای مرورگر ایجاد شد. Console و با توجه به فیلترها و رضایت، صف یا Network را بررسی کنید.');
	}
	async function inspectQueue() {
		setBusy(true);
		try {
			setSnapshot(await readQueue(apiKey));
			setMessage('وضعیت فعلی صف خوانده شد.');
		} catch (error) {
			setMessage(String(error));
		} finally {
			setBusy(false);
		}
	}
	const inputClass = 'block w-full rounded-md border border-divider/50 px-2 py-1.5';
	return (
		<>
			<Script
				src={fixturePath}
				onReady={() => setScriptReady(true)}
				onError={() => setMessage('بارگذاری فایل خطاهای مرورگر ناموفق بود.')}
			/>
			<div className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-divider/40 bg-surface-primary p-4 text-sm'>
				<p>
					{!core
						? 'برای تست با سرویس، API Key وب را وارد کنید.'
						: crashError ||
							(!core.isCrashlyticsConfigured()
								? 'آدرس Crashlytics در build این SDK تنظیم نشده است.'
								: crashes
									? 'نمونهٔ Crashlytics فعال است.'
									: 'نمونهٔ Crashlytics فعال نیست.')}
					{core &&
						(initializationError
							? ' راه‌اندازی Core ناموفق بود. وضعیت توکن را بررسی کنید.'
							: isInitialized
								? ' Core آماده است.'
								: ' در انتظار راه‌اندازی Core. ثبت محلی پیش از دریافت توکن ممکن است.')}
					{consent !== null && ` جمع‌آوری ${consent ? 'روشن' : 'خاموش'} است.`}
				</p>
				<Link href='/config' className='text-primary underline'>
					تنظیم API Key
				</Link>
			</div>
			<div role='status' aria-live='polite' className='text-sm text-text-primary'>
				{message}
			</div>
			<div className='grid gap-4 md:grid-cols-2'>
				<Panel
					title='ثبت دستی'
					hint='گزارش دستی با handled=true و mechanism=manual ساخته می‌شود. گزارش fatal تا بارگذاری بعدی در صف می‌ماند.'
				>
					<Action
						disabled={blocked}
						onClick={() =>
							void perform(async (sdk) => {
								await sdk.recordException(new Error('Manual non-fatal'), { customKeys: { test_case: 'manual' } });
								return 'ثبت دستی فراخوانی شد. ارسال non-fatal با تأخیر کوتاه زمان‌بندی می‌شود.';
							})
						}
					>
						ثبت non-fatal
					</Action>
					<Action
						disabled={blocked}
						onClick={() =>
							void perform(async (sdk) => {
								await sdk.recordException(new Error('Manual fatal'), {
									fatal: true,
									customKeys: { test_case: 'fatal' },
								});
								return 'ثبت fatal فراخوانی شد. صف را بخوانید، سپس صفحه را بارگذاری مجدد کنید.';
							})
						}
					>
						ثبت fatal
					</Action>
					<Action
						disabled={blocked}
						onClick={() =>
							void perform(async (sdk) => {
								await sdk.recordException(new TypeError('Batch A'));
								await sdk.recordException(new RangeError('Batch B'));
								await sdk.flush();
								return 'دو گزارش متفاوت ثبت و flush فراخوانی شد. مسیر batch را در Network بررسی کنید.';
							})
						}
					>
						آزمایش batch
					</Action>
				</Panel>
				<Panel
					title='خطاهای خودکار مرورگر'
					hint='این دکمه‌ها خطای واقعی تولید می‌کنند. در حالت توسعه ممکن است پنجرهٔ خطای Next.js باز شود. برای تست فیلتر پیام، ResizeObserver loop را در ignoreErrors وارد کنید.'
				>
					{(['window', 'promise', 'ignored'] as const).map((test, i) => (
						<Action key={test} disabled={waiting || !scriptReady} onClick={() => browserTest(test)}>
							{['خطای window.error', 'Promise ردشده', 'خطای ResizeObserver'][i]}
						</Action>
					))}
					<Action
						disabled={waiting}
						onClick={() => {
							window.dispatchEvent(new ErrorEvent('error', { message: 'Script error.' }));
							setMessage('رویداد Script error. بدون فایل و شیء خطا فرستاده شد. انتظار می‌رود گزارشی ساخته نشود.');
						}}
					>
						منبع نامعلوم
					</Action>
				</Panel>
				<Panel
					title='رضایت و چرخهٔ عمر'
					hint='خاموش‌کردن جمع‌آوری صف همین API Key و زمینهٔ موقت را پاک می‌کند. توقف نمونه شنونده‌ها را آزاد می‌کند. برای شروع دوباره، صفحه را بارگذاری مجدد کنید.'
				>
					<Action disabled={waiting || consent !== true} onClick={() => toggle(false)}>
						خاموش‌کردن جمع‌آوری
					</Action>
					<Action disabled={waiting || consent !== false} onClick={() => toggle(true)}>
						روشن‌کردن جمع‌آوری
					</Action>
					<Action
						disabled={waiting || consent !== false}
						onClick={() =>
							void perform(async (sdk) => {
								await sdk.recordException(new Error('Consent off probe'));
								await sdk.flush();
								return 'ثبت با رضایت خاموش آزمایش شد. انتظار می‌رود صف خالی بماند و درخواستی ایجاد نشود.';
							})
						}
					>
						آزمایش ثبت هنگام خاموشی
					</Action>
					<Action
						disabled={waiting}
						onClick={() => {
							stopCrashTest();
							setMessage('نمونه متوقف شد.');
						}}
					>
						توقف نمونه
					</Action>
					<Action disabled={busy} onClick={() => window.location.reload()}>
						بارگذاری مجدد
					</Action>
				</Panel>
				<Panel
					title='صف و ارسال'
					hint='برای تست آفلاین، پس از آماده‌شدن Core در DevTools حالت Offline را انتخاب کنید، خطا ثبت کنید و صف را بخوانید. با Online شدن، SDK دوباره برای ارسال اقدام می‌کند.'
				>
					<Action
						disabled={blocked}
						onClick={() =>
							void perform(async (sdk) => {
								await sdk.flush();
								return 'تلاش ارسال گزارش‌های آماده تمام شد. پذیرش سرور را با پاسخ 200 در Network بررسی کنید.';
							})
						}
					>
						ارسال گزارش‌های آماده (flush)
					</Action>
					<Action disabled={!apiKey || busy} onClick={() => void inspectQueue()}>
						خواندن صف IndexedDB
					</Action>
					{snapshot && (
						<div className='w-full text-sm'>
							<p>
								در صف {snapshot.reports.length} · حذف‌شده {snapshot.dropped}
							</p>
							<ul className='max-h-44 overflow-auto'>
								{snapshot.reports.map(({ report, attempts, nextAttempt }) => (
									<li key={report.crash_id}>
										<bdi>
											{report.mechanism} · {report.fatal ? 'fatal' : 'non-fatal'}
										</bdi>{' '}
										· تعداد تلاش {attempts}
										{nextAttempt > 0 && ` · تلاش بعدی ${new Date(nextAttempt).toLocaleTimeString('fa-IR')}`}
									</li>
								))}
							</ul>
						</div>
					)}
				</Panel>
			</div>
			<Panel
				title='زمینهٔ گزارش'
				hint='از دادهٔ ساختگی استفاده کنید. برای بررسی پاک‌شدن هویت، یک گزارش fatal با شناسه بسازید، شناسه را پاک کنید و پس از بارگذاری مجدد payload را ببینید.'
			>
				<div className='grid w-full gap-4 text-sm sm:grid-cols-2'>
					<div className='space-y-2'>
						<label>
							شناسهٔ کاربر آزمایشی
							<input
								className={inputClass}
								dir='ltr'
								value={user}
								maxLength={128}
								onChange={(e) => setUser(e.target.value)}
							/>
						</label>
						<Action
							disabled={blocked || !user.trim()}
							onClick={() =>
								void perform((sdk) => {
									sdk.setUserId(user);
									return 'شناسه برای گزارش‌های بعدی تنظیم شد.';
								})
							}
						>
							تنظیم شناسه
						</Action>
						<Action
							disabled={blocked}
							onClick={() =>
								void perform(async (sdk) => {
									await sdk.clearUserId();
									return 'پاک‌سازی شناسه از طریق Core مشترک انجام شد.';
								})
							}
						>
							پاک‌کردن شناسه
						</Action>
					</div>
					<div className='space-y-2'>
						<label>
							متن log
							<input className={inputClass} value={log} onChange={(e) => setLog(e.target.value)} />
						</label>
						<Action
							disabled={blocked || !log.trim()}
							onClick={() =>
								void perform((sdk) => {
									sdk.log(log);
									return 'log به SDK داده شد. گزارش بعدی را بررسی کنید.';
								})
							}
						>
							افزودن log
						</Action>
					</div>
					<div className='flex flex-wrap items-end gap-2 sm:col-span-2'>
						<label>
							کلید
							<input
								className={inputClass}
								dir='ltr'
								value={customKey}
								onChange={(e) => setCustomKey(e.target.value)}
							/>
						</label>
						<label>
							نوع
							<select
								className={inputClass}
								value={valueType}
								onChange={(e) => {
									setValueType(e.target.value);
									setCustomValue(
										e.target.value === 'boolean' ? 'true' : e.target.value === 'number' ? '1' : 'crash-panel',
									);
								}}
							>
								{['string', 'number', 'boolean'].map((t) => (
									<option key={t}>{t}</option>
								))}
							</select>
						</label>
						<label>
							مقدار
							{valueType === 'boolean' ? (
								<select className={inputClass} value={customValue} onChange={(e) => setCustomValue(e.target.value)}>
									<option>true</option>
									<option>false</option>
								</select>
							) : (
								<input
									className={inputClass}
									dir='ltr'
									value={customValue}
									onChange={(e) => setCustomValue(e.target.value)}
								/>
							)}
						</label>
						<Action
							disabled={blocked || !customKey.trim()}
							onClick={() =>
								void perform((sdk) => {
									if (valueType === 'number' && (!customValue.trim() || !Number.isFinite(Number(customValue))))
										throw new Error('عدد متناهی وارد کنید.');
									sdk.setCustomKey(
										customKey,
										valueType === 'boolean'
											? customValue === 'true'
											: valueType === 'number'
												? Number(customValue)
												: customValue,
									);
									return 'کلید به SDK داده شد. custom_keys گزارش بعدی را بررسی کنید.';
								})
							}
						>
							افزودن کلید
						</Action>
					</div>
				</div>
			</Panel>
			<OptionsPanel />
		</>
	);
}

export default function CrashlyticsPage() {
	const { core } = useMbaasSdk();
	if (!panelEnabled) notFound();
	return (
		<main className='min-h-screen bg-surface-secondary p-4 text-text-primary md:p-8'>
			<div className='mx-auto max-w-5xl space-y-4'>
				<header className='flex items-center justify-between gap-4'>
					<h1 className='text-2xl font-semibold'>آزمایش Crashlytics</h1>
					<Link href='/' className='text-sm text-primary underline'>
						صفحهٔ اصلی
					</Link>
				</header>
				<LivePanel key={core?.apiKey ?? ''} apiKey={core?.apiKey ?? ''} />
				<LabPanel />
				<details className='rounded-xl bg-surface-primary p-5 text-sm shadow-sm'>
					<summary className='cursor-pointer font-semibold'>بررسی نتیجه در DevTools</summary>
					<p className='mt-3 leading-6'>
						برای ارسال واقعی، سرویس Crashlytics باید برای اپ فعال باشد و SDK نصب‌شده با
						<code dir='ltr'> SDK_CRASHLYTICS_BASE_URL </code>
						در زمان build خودش ساخته شده باشد. این endpoint را در config صفحه یا env برنامه وارد نکنید. API Key وب
						برای کلاینت است و نباید با کلید محرمانهٔ سمت سرور جایگزین شود یا به‌عنوان secret تلقی شود. Core مشترک
						برنامه Installation Token را می‌سازد. Crashlytics دستگاه را ثبت نمی‌کند. اگر init مربوط به Core شکست
						بخورد، گزارش‌ها تا آماده‌شدن توکن محلی صف می‌شوند.
					</p>
					<ul className='mt-3 list-disc space-y-2 pr-5 leading-6'>
						<li>
							در Network گزینهٔ Preserve log را روشن کنید. یک گزارش به POST /api/v1/crashes و چند گزارش آماده به /batch
							می‌روند. وجود Authorization: Bearer را بررسی کنید. پاسخ دقیق 200 یعنی backend گزارش را پذیرفته و در صف
							پردازش قرار داده است.
						</li>
						<li>
							در Payload زمان‌ها، crash_id، نسخه‌ها، stacktrace، handled، mechanism، fatal و در صورت فعال بودن Analytics
							روی همان Core، session_id را بررسی کنید. ثبت دستی handled=true و mechanism=manual دارد. window.error و
							unhandledrejection با handled=false و mechanism مخصوص خود می‌آیند. page_url بدون query و fragment است.
							فیلترهای ignoreErrors و allowUrls فقط روی capture خودکار اثر دارند. برای نگاشت فایل و شمارهٔ خط،
							source map همان build را در کنسول سرویس بارگذاری کنید.
						</li>
						<li>
							در Application → IndexedDB → mbaas-crashlytics → queues، آرایهٔ reports مربوط به API Key جاری را ببینید.
							دو خطا از یک کلاس و فریم اول در ۶۰ ثانیه تکراری‌اند. سقف ثبت پنج خطای تازه در دقیقه است.
						</li>
						<li>
							گزارش non-fatal بعد از حدود یک ثانیه برای ارسال زمان‌بندی می‌شود. flush تلاش فوری برای گزارش due است و
							backoff را دور نمی‌زند. گزارش fatal این اجرا پس از بارگذاری بعدی ارسال می‌شود. برای آزمون pagehide،
							non-fatal ثبت کنید و پیش از ارسال زمان‌بندی‌شده صفحه را ترک کنید. در Network حداکثر یک درخواست keepalive
							با بدنهٔ ۶۴ KiB را بررسی کنید.
						</li>
						<li>
							صف تا ۲۰ گزارش، ۵ MiB و ۷۲ ساعت نگه می‌دارد. در سرریز ابتدا non-fatal قدیمی حذف می‌شود. زمینه تا ۶۴ کلید
							(مجموع UTF-8 کلید و مقدار هر مورد حداکثر ۱۰۲۴ بایت) و ۱۰۰ log یا ۶۴ KiB نگه می‌دارد. مقدار کلید باید رشته،
							boolean یا عدد finite باشد. متن خطا و log را پیش از ثبت از دادهٔ حساس پاک کنید.
						</li>
					</ul>
				</details>
				<details className='rounded-xl bg-surface-primary p-5 text-sm shadow-sm'>
					<summary className='cursor-pointer font-semibold'>معنای پاسخ‌های ارسال</summary>
					<div className='mt-3 overflow-x-auto'>
						<table className='w-full text-right'>
							<thead>
								<tr>
									<th className='p-2'>پاسخ</th>
									<th className='p-2'>رفتار SDK</th>
									<th className='p-2'>سناریوی شبیه‌ساز</th>
								</tr>
							</thead>
							<tbody className='divide-y divide-divider/30'>
								<tr>
									<td className='p-2'>400</td>
									<td className='p-2'>
										گزارش نامعتبر حذف می‌شود. در batch، گزارش مشکل‌دار جدا و گزارش‌های سالم دوباره فرستاده می‌شوند.
									</td>
									<td className='p-2'>400 منفرد، batch با اندیس، batch بدون اندیس</td>
								</tr>
								<tr>
									<td className='p-2'>401</td>
									<td className='p-2'>
										یک بار refresh توکن انجام می‌شود. در شکست، گزارش در صف می‌ماند و ارسال همان نمونه متوقف می‌شود.
									</td>
									<td className='p-2'>refresh موفق و ناموفق</td>
								</tr>
								<tr>
									<td className='p-2'>403</td>
									<td className='p-2'>
										صف پاک می‌شود و ارسال همان نمونه متوقف می‌شود. code می‌تواند SERVICE_DISABLED یا QUOTA_EXCEEDED
										باشد.
									</td>
									<td className='p-2'>سرویس غیرفعال و سهمیه</td>
								</tr>
								<tr>
									<td className='p-2'>413</td>
									<td className='p-2'>batch نصف می‌شود. گزارش منفرد یک بار فشرده و دوباره ارسال می‌شود.</td>
									<td className='p-2'>تقسیم batch، فشرده‌سازی و رد دوباره</td>
								</tr>
								<tr>
									<td className='p-2'>429</td>
									<td className='p-2'>زمان تلاش مجدد در صف نگه‌داری می‌شود.</td>
									<td className='p-2'>Retry-After و backoff</td>
								</tr>
								<tr>
									<td className='p-2'>503 یا خطای شبکه</td>
									<td className='p-2'>گزارش برای تلاش مجدد در صف می‌ماند.</td>
									<td className='p-2'>سرویس در دسترس نیست و قطع شبکه</td>
								</tr>
							</tbody>
						</table>
					</div>
					<p className='mt-3 leading-6'>
						ردیف‌های شبیه‌ساز با یک API Key ساختگی، صف موقت IndexedDB و پاسخ ساختگی اجرا می‌شوند. آن‌ها انتقال واقعی به
						backend را آزمایش نمی‌کنند. برای تأیید backend از پنل بالایی و Network مرورگر استفاده کنید.
					</p>
				</details>
			</div>
		</main>
	);
}
