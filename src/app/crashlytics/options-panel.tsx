import { useEffect, useState } from 'react';
import { defaults, readSettings, saveSettings } from './settings';

export default function OptionsPanel() {
	const [settings, setSettings] = useState(defaults);
	const [error, setError] = useState('');
	useEffect(() => {
		try {
			setSettings(readSettings());
		} catch {
			setError('تنظیمات ذخیره‌شده خوانده نشد. تنظیمات جدید را اعمال کنید.');
		}
	}, []);
	return (
		<details className='rounded-xl bg-surface-primary p-5 shadow-sm'>
			<summary className='cursor-pointer font-semibold'>تنظیمات ثبت و فیلترها</summary>
			<form
				className='mt-4 grid gap-4 sm:grid-cols-2'
				onSubmit={(event) => {
					event.preventDefault();
					try {
						saveSettings(settings);
						window.location.reload();
					} catch (failure) {
						setError(failure instanceof Error ? failure.message : String(failure));
					}
				}}
			>
				{(['appVersion', 'buildNumber'] as const).map((key) => (
					<label key={key} className='grid gap-1 text-sm'>
						{key === 'appVersion' ? 'نسخهٔ برنامه' : 'شمارهٔ ساخت (اختیاری)'}
						<input
							dir='ltr'
							className='rounded-md border p-2'
							required={key === 'appVersion'}
							maxLength={key === 'buildNumber' ? 50 : undefined}
							value={settings[key]}
							onChange={(e) => setSettings({ ...settings, [key]: e.target.value })}
						/>
					</label>
				))}
				{(['autoCapture', 'treatUnhandledAsFatal'] as const).map((key) => (
					<label key={key} className='flex items-center gap-2 text-sm'>
						<input
							type='checkbox'
							checked={settings[key]}
							onChange={(e) => setSettings({ ...settings, [key]: e.target.checked })}
						/>
						{key === 'autoCapture' ? 'ثبت خودکار خطاهای مرورگر' : 'طبقه‌بندی خطاهای خودکار به‌عنوان fatal'}
					</label>
				))}
				{(['ignore', 'allow'] as const).map((key) => (
					<label className='grid gap-1 text-sm' key={key}>
						{key === 'ignore' ? 'حذف پیام‌های مطابق (ignoreErrors)' : 'منابع مجاز (allowUrls)'}
						<textarea
							dir='ltr'
							rows={2}
							className='rounded-md border p-2'
							value={settings[key]}
							placeholder={key === 'ignore' ? 'ResizeObserver loop' : 'crashlytics-test.js'}
							onChange={(e) => setSettings({ ...settings, [key]: e.target.value })}
						/>
					</label>
				))}
				<p className='text-sm text-text-secondary sm:col-span-2'>
					در هر خط یک زیررشته یا /pattern/i وارد کنید. فیلد خالی یعنی بدون فیلتر. منبع دو خطای واقعی مرورگر
					crashlytics-test.js است. فیلترها فقط برای ثبت خودکار اعمال می‌شوند.
				</p>
				<div className='flex gap-3'>
					<button className='rounded-md bg-primary px-4 py-2 text-white'>اعمال و بارگذاری مجدد</button>
					<button type='button' className='rounded-md border px-3' onClick={() => setSettings(defaults)}>
						پیش‌فرض‌ها
					</button>
				</div>
				{error && <p role='alert'>{error}</p>}
			</form>
		</details>
	);
}
