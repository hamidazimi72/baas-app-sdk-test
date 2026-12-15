'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import Link from 'next/link';
import { ArrowLeft, Save, Settings, Trash2 } from 'lucide-react';

import { PrimaryButton } from '@/components/atom/buttons';
import { PrimaryInput } from '@/components/atom/inputs';
import { getEnvironmentMbaasConfig, readMbaasConfig, writeMbaasConfig } from '@/sdk/mbaas-config-storage';
import type { MbaasConfig } from '@/sdk/mbaas-config-storage';

type ConfigField = keyof MbaasConfig;

const fields: Array<{ key: ConfigField; label: string; placeholder: string }> = [
	{ key: 'apiKey', label: 'API key', placeholder: 'Enter your API key' },
];

export default function ConfigPage() {
	const [config, setConfig] = useState<MbaasConfig>(getEnvironmentMbaasConfig);
	const [saved, setSaved] = useState(false);
	const [clearing, setClearing] = useState(false);
	const [clearError, setClearError] = useState('');
	const [clearRequested, setClearRequested] = useState(false);

	useEffect(() => setConfig(readMbaasConfig()), []);

	const update = (key: ConfigField, value: string) => {
		setSaved(false);
		setConfig((current) => ({ ...current, [key]: value }));
	};

	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const normalizedConfig = { apiKey: config.apiKey.trim() };
		writeMbaasConfig(normalizedConfig);
		setConfig(normalizedConfig);
		setSaved(true);
	};

	const clearSiteData = async () => {
		setClearRequested(false);
		if (!window.isSecureContext) {
			setClearError('برای پاک‌کردن داده‌ها، برنامه باید از طریق HTTPS یا localhost باز شود.');
			return;
		}
		if (
			!window.confirm(
				'داده‌های ذخیره‌شده، تنظیمات، کش و کوکی‌ها پاک می‌شوند و ممکن است از حساب خارج شوید. کوکی‌های زیردامنه‌های همین دامنه نیز ممکن است پاک شوند. ادامه می‌دهید؟',
			)
		)
			return;

		setClearError('');
		setClearing(true);
		try {
			const response = await fetch('/api/clear-site-data', { method: 'POST', cache: 'no-store' });
			if (!response.ok) throw new Error('Clear site data request failed');
			setConfig(readMbaasConfig());
			setSaved(false);
			setClearRequested(true);
		} catch {
			setClearError('درخواست پاک‌کردن داده‌ها انجام نشد. اتصال خود را بررسی و دوباره تلاش کنید.');
		} finally {
			setClearing(false);
		}
	};

	return (
		<main className='min-h-screen bg-surface-secondary p-4 md:p-8'>
			<div className='mx-auto max-w-lg'>
				<section className='rounded-xl bg-surface-primary p-4 shadow-sm md:p-8'>
					<div className='flex flex-wrap items-start justify-between gap-4'>
						<div>
							<div className='flex items-center gap-3'>
								<span className='rounded-lg bg-primary/10 p-2 text-primary'>
									<Settings size={22} />
								</span>
								<h1 className='text-2xl font-semibold text-text-primary'>تنظیمات وب اپلیکیشن</h1>
							</div>
							<p className='mt-3 text-sm text-text-secondary'>کلید API مورد استفاده SDK را وارد کنید.</p>
						</div>
						<Link href='/' className='flex items-center gap-2 text-sm text-primary hover:underline'>
							صفحه اصلی
							<ArrowLeft size={16} />
						</Link>
					</div>

					<form onSubmit={submit} className='mt-8 space-y-5'>
						<div className='grid grid-cols-1 gap-6' dir='ltr'>
							{fields.map((field) => (
								<PrimaryInput
									key={field.key}
									label={field.label}
									placeholder={field.placeholder}
									value={config[field.key]}
									onChange={(value) => update(field.key, value)}
									ltr
									required
								/>
							))}
						</div>

						<div className='flex flex-wrap items-center gap-4 border-t border-divider/30 pt-5'>
							<PrimaryButton type='submit' startIcon={<Save size={17} />}>
								ذخیره تنظیمات
							</PrimaryButton>
							{saved && <p className='text-sm text-success'>تنظیمات با موفقیت در مرورگر ذخیره شد.</p>}
						</div>
					</form>

					<div className='mt-8 space-y-3 border-t border-divider/30 pt-5'>
						<h2 className='text-lg font-semibold text-text-primary'>داده‌های سایت</h2>
						<p className='text-sm text-text-secondary'>
							پاک‌کردن اطلاعات ذخیره‌شده در مرورگر، تنظیمات، کش و کوکی‌ها؛ ممکن است از حساب خارج شوید.
						</p>
						<PrimaryButton
							type='button'
							color='danger'
							startIcon={<Trash2 size={17} />}
							onClick={clearSiteData}
							disabled={clearing}
						>
							{clearing ? 'در حال پاک‌کردن…' : 'پاک‌کردن داده‌های سایت'}
						</PrimaryButton>
						{clearError && (
							<p role='alert' className='text-sm text-danger'>
								{clearError}
							</p>
						)}
						{clearRequested && (
							<p role='status' className='text-sm text-success'>
								درخواست پاک‌کردن داده‌ها به مرورگر ارسال شد.
							</p>
						)}
					</div>
				</section>
			</div>
		</main>
	);
}
