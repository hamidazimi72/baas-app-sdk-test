import type { Metadata } from 'next';

import { iranSans } from '@/assets/fonts/local-fonts';
import { AppHeader } from '@/components/molecule/headers/app-header/app-header';
import { MbaasProvider } from '@/sdk/mbaas-provider';

import '@/assets/styles/global.css';

const appTitle = 'BaaS Web SDK';
const titleSuffix = `${appTitle} (${process.env.NEXT_PUBLIC_APP_ENV})`;

export const metadata: Metadata = {
	title: {
		default: `صفحه اصلی | ${titleSuffix}`,
		template: `%s | ${titleSuffix}`,
	},
	description: 'Shared BAAS UI components and SDK proxy workspace',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
	return (
		<html lang='fa' dir='rtl' suppressHydrationWarning>
			<body className={`${iranSans.className} flex min-h-dvh flex-col`} suppressHydrationWarning>
				<AppHeader title={appTitle} />
				<MbaasProvider>{children}</MbaasProvider>
			</body>
		</html>
	);
}
