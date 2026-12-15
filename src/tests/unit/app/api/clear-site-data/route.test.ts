import { describe, expect, it } from 'vitest';

import { POST } from '@/app/api/clear-site-data/route';

describe('clear site data endpoint', () => {
	it('requests browser data removal for a same-origin request', async () => {
		const response = await POST(
			new Request('https://example.com/api/clear-site-data', {
				method: 'POST',
				headers: { host: 'example.com', origin: 'https://example.com', 'sec-fetch-site': 'same-origin' },
			}),
		);

		expect(response.status).toBe(204);
		expect(response.headers.get('clear-site-data')).toBe('"cache", "cookies", "storage"');
		expect(response.headers.get('cache-control')).toBe('no-store');
	});

	it('rejects cross-origin and missing-origin requests without clearing data', async () => {
		const invalidHeaders: Record<string, string>[] = [
			{ host: 'example.com', origin: 'https://other.example.com' },
			{ host: 'example.com', origin: 'https://example.com', 'sec-fetch-site': 'cross-site' },
			{ host: 'example.com' },
		];
		for (const headers of invalidHeaders) {
			const response = await POST(new Request('https://example.com/api/clear-site-data', { method: 'POST', headers }));
			expect(response.status).toBe(403);
			expect(response.headers.has('clear-site-data')).toBe(false);
		}
	});
});
