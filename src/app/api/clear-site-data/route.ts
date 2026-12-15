export async function POST(request: Request) {
	const origin = request.headers.get('origin');
	const host = request.headers.get('host');
	const fetchSite = request.headers.get('sec-fetch-site');

	try {
		if (!origin || !host || new URL(origin).host !== host || (fetchSite && fetchSite !== 'same-origin')) {
			return new Response(null, { status: 403 });
		}
	} catch {
		return new Response(null, { status: 403 });
	}

	return new Response(null, {
		status: 204,
		headers: {
			'Clear-Site-Data': '"cache", "cookies", "storage"',
			'Cache-Control': 'no-store',
		},
	});
}
