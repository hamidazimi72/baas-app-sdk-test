'use client';

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import Link from 'next/link';
import { ArrowLeft, Bug, CircleAlert, ShieldCheck } from 'lucide-react';
import { CrashlyticsSdk } from 'baas-web-sdk';

import { PrimaryButton } from '@/components/atom/buttons';
import { useMbaasSdk } from '@/sdk';

const APP_VERSION = '1.0.0';
const BUILD_NUMBER = 'crashlytics-test';

export default function CrashlyticsPage() {
	const { core, isInitialized, initializationError } = useMbaasSdk();
	const [crashes, setCrashes] = useState<CrashlyticsSdk | null>(null);
	const [message, setMessage] = useState('');
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		if (!core || !isInitialized || !core.isCrashlyticsConfigured()) return;

		const instance = new CrashlyticsSdk(core, { appVersion: APP_VERSION, buildNumber: BUILD_NUMBER });
		instance.setCustomKey('test_screen', 'crashlytics');
		setCrashes(instance);

		return () => {
			instance.destroy();
			setCrashes((current) => (current === instance ? null : current));
		};
	}, [core, isInitialized]);

	const record = async (fatal: boolean, testCase = `fatal-${fatal}`) => {
		if (!crashes) return;
		setBusy(true);
		const error = new Error(`Crashlytics manual test (${testCase})`);
		setMessage(`در حال ثبت خطای آزمایشی با fatal=${fatal}…`);
		try {
			crashes.setCustomKey('test_case', testCase);
			crashes.log(`Manual Crashlytics test (${testCase})`);
			await crashes.recordException(error, {
				fatal,
				customKeys: { test_case: testCase },
			});
			await crashes.flush();
			setMessage(`خطای آزمایشی با fatal=${fatal} ثبت شد و ارسال فوری درخواست شد. وضعیت نهایی را در Network بررسی کنید.`);
		} catch (error) {
			setMessage(`ثبت خطا ناموفق بود: ${error instanceof Error ? error.message : String(error)}`);
		} finally {
			setBusy(false);
		}
	};

	const setCollection = async (enabled: boolean) => {
		if (!crashes) return;
		setBusy(true);
		try {
			await crashes.setCrashCollectionEnabled(enabled);
			setMessage(`جمع‌آوری Crashlytics ${enabled ? 'روشن' : 'خاموش'} شد.`);
		} catch (error) {
			setMessage(`تغییر وضعیت جمع‌آوری ناموفق بود: ${error instanceof Error ? error.message : String(error)}`);
		} finally {
			setBusy(false);
		}
	};

	const ready = Boolean(crashes);
	const status = initializationError
		? `مقداردهی اولیهٔ Core ناموفق بود: ${initializationError.message}`
		: !core
			? 'ابتدا API key را از صفحهٔ تنظیمات وارد کنید.'
			: !isInitialized
				? 'در انتظار آماده‌شدن Core و Installation Token…'
				: !core.isCrashlyticsConfigured()
					? 'این نسخهٔ SDK با SDK_CRASHLYTICS_BASE_URL ساخته نشده است.'
					: ready
						? 'Crashlytics آمادهٔ دریافت تست است.'
						: 'در حال آماده‌سازی Crashlytics…';

	return (
		<main className='min-h-screen bg-surface-secondary p-4 md:p-8'>
			<div className='mx-auto max-w-3xl space-y-4'>
				<section className='rounded-xl bg-surface-primary p-5 shadow-sm md:p-8'>
					<div className='flex flex-wrap items-start justify-between gap-4'>
						<div>
						<div className='flex items-center gap-3'>
							<span className='rounded-lg bg-primary/10 p-2 text-primary'><Bug size={22} /></span>
							<h1 className='text-2xl font-semibold text-text-primary'>آزمایش Crashlytics</h1>
						</div>
						<p className='mt-3 text-sm text-text-secondary'>ثبت خطاهای آزمایشی با SDK و بررسی ارسال آن‌ها به سرویس BaaS.</p>
						</div>
						<Link href='/' className='flex items-center gap-2 text-sm text-primary hover:underline'>
							صفحه اصلی <ArrowLeft size={16} />
						</Link>
					</div>

					<div className='mt-6 flex items-start gap-3 rounded-lg border border-divider/30 bg-surface-secondary p-4 text-sm text-text-secondary'>
						<ShieldCheck className='mt-0.5 shrink-0 text-primary' size={18} />
						<p>{status} از شناسهٔ کاربری واقعی یا اطلاعات شخصی در گزارش‌ها استفاده نکنید.</p>
					</div>

					<div className='mt-6 space-y-5'>
						<Panel title='خطای کنترل‌شده' description='یک استثنا مستقیماً به Crashlytics داده می‌شود؛ گزینهٔ fatal فقط طبقه‌بندی گزارش را تعیین می‌کند و مرورگر را متوقف نمی‌کند.'>
							<div className='flex flex-wrap gap-3'>
								<PrimaryButton type='button' disabled={!ready || busy} onClick={() => void record(false)}>ارسال با fatal=false</PrimaryButton>
								<PrimaryButton type='button' disabled={!ready || busy} onClick={() => void record(true)}>ارسال با fatal=true</PrimaryButton>
							</div>
						</Panel>

						<Panel title='سناریوهای خطای دستی' description='این نمونه‌ها به‌صورت Error ساخته و مستقیماً با crashes.recordException ثبت می‌شوند؛ هیچ خطای کنترل‌نشده‌ای در مرورگر ایجاد نمی‌شود.'>
							<div className='flex flex-wrap gap-3'>
								<PrimaryButton type='button' variant='outline' color='secondary' disabled={!ready || busy} onClick={() => void record(false, 'window-error-example')}>ثبت نمونهٔ window.error با fatal=false</PrimaryButton>
								<PrimaryButton type='button' variant='outline' color='secondary' disabled={!ready || busy} onClick={() => void record(false, 'unhandled-rejection-example')}>ثبت نمونهٔ Promise با fatal=false</PrimaryButton>
							</div>
						</Panel>

						<Panel title='رضایت جمع‌آوری' description='خاموش‌کردن جمع‌آوری، صف محلی را طبق رفتار SDK پاک می‌کند.'>
							<div className='flex flex-wrap gap-3'>
								<PrimaryButton type='button' variant='outline' color='secondary' disabled={!ready || busy} onClick={() => void setCollection(false)}>خاموش‌کردن جمع‌آوری</PrimaryButton>
								<PrimaryButton type='button' variant='outline' color='secondary' disabled={!ready || busy} onClick={() => void setCollection(true)}>روشن‌کردن جمع‌آوری</PrimaryButton>
							</div>
						</Panel>
					</div>

					{message && (
						<div role='status' aria-live='polite' className='mt-6 flex items-start gap-2 rounded-lg border border-divider/30 p-4 text-sm text-text-primary'>
							<CircleAlert className='mt-0.5 shrink-0 text-primary' size={18} />{message}
						</div>
					)}
					<p className='mt-5 text-xs text-text-secondary'>برای تأیید ارسال، در DevTools → Network درخواست‌های <code dir='ltr'>POST /api/v1/crashes</code> یا <code dir='ltr'>POST /api/v1/crashes/batch</code> و پاسخ سرور را بررسی کنید. SDK ممکن است چند گزارش آماده را به‌صورت batch بفرستد.</p>
				</section>
			</div>
		</main>
	);
}

function Panel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
	return (
		<section className='rounded-lg border border-divider/30 p-4'>
			<h2 className='font-medium text-text-primary'>{title}</h2>
			<p className='mt-1 mb-4 text-sm text-text-secondary'>{description}</p>
			{children}
		</section>
	);
}
