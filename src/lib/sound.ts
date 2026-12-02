// Soft synthesized sound effects (Web Audio, no files).

let ctx: AudioContext | null = null;
let enabled = true;

export function setSound(on: boolean) {
	enabled = on;
}

/** Call from a user gesture (iPad won't play audio until one happens). */
export function unlockAudio() {
	try {
		if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
		if (ctx.state === 'suspended') ctx.resume();
	} catch {}
}

function tone(
	freq: number,
	start: number,
	dur: number,
	opts: { type?: OscillatorType; gain?: number; to?: number } = {}
) {
	const c = ctx!;
	const t = c.currentTime + start;
	const o = c.createOscillator();
	o.type = opts.type ?? 'sine';
	o.frequency.setValueAtTime(freq, t);
	if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
	const f = c.createBiquadFilter();
	f.type = 'lowpass';
	f.frequency.value = 2400;
	const g = c.createGain();
	g.gain.setValueAtTime(0.0001, t);
	g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.12, t + 0.015);
	g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
	o.connect(f).connect(g).connect(c.destination);
	o.start(t);
	o.stop(t + dur + 0.05);
}

function ready() {
	if (!enabled) return false;
	unlockAudio();
	return !!ctx;
}

/** Tiny tick when a choice is touched. */
export function tapSound() {
	if (!ready()) return;
	tone(1400, 0, 0.04, { gain: 0.03 });
}

/** Two rising bell-ish notes. */
export function correctSound() {
	if (!ready()) return;
	tone(659.25, 0, 0.35, { gain: 0.11 }); // E5
	tone(1318.5, 0, 0.25, { gain: 0.02 });
	tone(987.77, 0.09, 0.5, { gain: 0.11 }); // B5
	tone(1975.5, 0.09, 0.3, { gain: 0.015 });
}

/** A low, gentle "hmm": two soft falling notes, no buzzer. */
export function wrongSound() {
	if (!ready()) return;
	tone(311.13, 0, 0.22, { type: 'triangle', gain: 0.09 }); // Eb4
	tone(246.94, 0.13, 0.38, { type: 'triangle', gain: 0.09, to: 233 }); // B3, sagging
}

/** Little arpeggio when the quiz is finished. */
export function finishSound() {
	if (!ready()) return;
	[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.11, 0.7, { gain: 0.09 }));
	tone(1567.98, 0.5, 0.9, { gain: 0.03 });
}
