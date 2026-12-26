'use client';

import { Bug, Settings } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { StatusBadge } from '@/components/atom/badges';

const appEnv = process.env.NEXT_PUBLIC_APP_ENV;

const links = [
	{ href: '/crashlytics', label: 'گزارش کرش', icon: Bug, hidden: appEnv === 'PROD' },
	{ href: '/config', label: 'تنظیمات', icon: Settings },
].filter((link) => !link.hidden);

export function AppHeader({ title }: { title: string }) {
	const pathname = usePathname();
	const Title = pathname === '/' ? 'h1' : 'span';

	return (
		<header className='border-b border-divider/20 bg-surface-primary px-4 md:px-8'>
			<nav aria-label='ناوبری اصلی' className='mx-auto flex max-w-6xl flex-wrap items-center gap-2 py-2'>
				<div className='flex items-center gap-2 max-[400px]:basis-full sm:me-4'>
					<Title dir='ltr' className='whitespace-nowrap text-base font-semibold text-text-primary sm:text-xl'>
						<Link
							href='/'
							aria-current={pathname === '/' ? 'page' : undefined}
							className='block py-2 hover:text-primary'
						>
							{title}
						</Link>
					</Title>
					{/* <StatusBadge
						label={appEnv?.toLowerCase()}
						size='sm'
						dot={false}
						tone={appEnv === 'PROD' ? 'success' : 'warning'}
						boxProps={{ dir: 'ltr', className: appEnv === 'PROD' ? 'text-success-80' : 'text-warning-80' }}
					/> */}
				</div>
				{links.map(({ href, label, icon: Icon }) => (
					<Link
						key={href}
						href={href}
						aria-current={pathname === href ? 'page' : undefined}
						className='flex items-center gap-1 rounded-lg px-1 py-2.5 text-sm font-medium text-text-secondary transition-colors last:ms-auto hover:bg-surface-secondary hover:text-primary aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary sm:gap-2 sm:px-3'
					>
						<Icon size={18} aria-hidden='true' />
						{label}
					</Link>
				))}
			</nav>
		</header>
	);
}
