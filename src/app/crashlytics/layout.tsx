import type { Metadata } from 'next';

export const metadata: Metadata = {
	title: 'گزارش کرش',
};

export default function CrashlyticsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
	return children;
}
