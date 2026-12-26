import type { Metadata } from 'next';

export const metadata: Metadata = {
	title: 'تنظیمات',
};

export default function ConfigLayout({ children }: Readonly<{ children: React.ReactNode }>) {
	return children;
}
