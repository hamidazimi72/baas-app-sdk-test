// A real script URL gives the two browser events a predictable origin for allowUrls.
window.runCrashlyticsBrowserTest = function (scenario) {
	if (scenario === 'window') {
		window.setTimeout(() => {
			throw new Error('Crash panel window.error');
		}, 0);
	} else if (scenario === 'promise') {
		void Promise.reject(new Error('Crash panel unhandledrejection'));
	} else if (scenario === 'ignored') {
		window.setTimeout(() => {
			throw new Error('ResizeObserver loop test');
		}, 0);
	}
};
