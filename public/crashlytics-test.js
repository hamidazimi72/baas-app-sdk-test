// Give every fixture a distinct error class and source line for the SDK's crash-loop protection.
const windowErrors = [
	function windowFailure01() {
		const error = new Error('Crash test window 01');
		error.name = 'CrashTestWindow01';
		throw error;
	},
	function windowFailure02() {
		const error = new Error('Crash test window 02');
		error.name = 'CrashTestWindow02';
		throw error;
	},
	function windowFailure03() {
		const error = new Error('Crash test window 03');
		error.name = 'CrashTestWindow03';
		throw error;
	},
	function windowFailure04() {
		const error = new Error('Crash test window 04');
		error.name = 'CrashTestWindow04';
		throw error;
	},
	function windowFailure05() {
		const error = new Error('Crash test window 05');
		error.name = 'CrashTestWindow05';
		throw error;
	},
];

const promiseErrors = [
	function promiseFailure01() {
		const error = new Error('Crash test promise 01');
		error.name = 'CrashTestPromise01';
		return Promise.reject(error);
	},
	function promiseFailure02() {
		const error = new Error('Crash test promise 02');
		error.name = 'CrashTestPromise02';
		return Promise.reject(error);
	},
	function promiseFailure03() {
		const error = new Error('Crash test promise 03');
		error.name = 'CrashTestPromise03';
		return Promise.reject(error);
	},
	function promiseFailure04() {
		const error = new Error('Crash test promise 04');
		error.name = 'CrashTestPromise04';
		return Promise.reject(error);
	},
	function promiseFailure05() {
		const error = new Error('Crash test promise 05');
		error.name = 'CrashTestPromise05';
		return Promise.reject(error);
	},
];

let windowIndex = 0;
let promiseIndex = 0;

window.runCrashlyticsBrowserTest = function (scenario) {
	if (scenario === 'window') {
		const index = windowIndex++ % windowErrors.length;
		window.setTimeout(windowErrors[index], 0);
		return index + 1;
	}
	if (scenario === 'promise') {
		const index = promiseIndex++ % promiseErrors.length;
		void promiseErrors[index]();
		return index + 1;
	}
};
