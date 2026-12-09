<script lang="ts">
	// Apple Pencil scratch ink over the quiz. Only pointerType "pen" draws; fingers and
	// mice behave normally. A quick pen tap (barely moves) still counts as a tap, so the
	// Pencil can pick answers too. Ink is cleared whenever `clearKey` changes.
	// With `fingers` on (the "write on card" toggle), touch and mouse draw too.
	import { onMount } from 'svelte';

	let {
		clearKey,
		strokes = $bindable([]),
		fingers = false
	}: { clearKey: unknown; strokes?: string[]; fingers?: boolean } = $props();

	const TAP_SLOP = 6; // px a pen can wander and still be a tap
	let host: HTMLDivElement;
	let active: {
		id: number;
		pts: number[];
		idx: number;
		moved: boolean;
		x0: number;
		y0: number;
	} | null = null;
	let suppressClickUntil = 0;

	$effect(() => {
		clearKey;
		strokes = [];
		active = null;
	});

	function local(e: PointerEvent) {
		const r = host.getBoundingClientRect();
		return [e.clientX - r.left, e.clientY - r.top];
	}

	function path(p: number[]) {
		let d = `M${p[0]} ${p[1]}`;
		for (let i = 2; i < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`;
		return d;
	}

	onMount(() => {
		const down = (e: PointerEvent) => {
			if (e.pointerType !== 'pen' && !fingers) return;
			if (
				fingers &&
				e.pointerType !== 'pen' &&
				(e.target as HTMLElement).closest?.('header, button, a')
			)
				return;
			const [x, y] = local(e);
			active = {
				id: e.pointerId,
				pts: [x, y, x + 0.1, y],
				idx: -1,
				moved: false,
				x0: e.clientX,
				y0: e.clientY
			};
		};
		const move = (e: PointerEvent) => {
			if (!active || e.pointerId !== active.id) return;
			if (!active.moved) {
				if (Math.hypot(e.clientX - active.x0, e.clientY - active.y0) < TAP_SLOP) return;
				active.moved = true;
				active.idx = strokes.length;
				strokes.push('');
			}
			const evs = e.getCoalescedEvents?.() ?? [];
			for (const ev of evs.length ? evs : [e]) active.pts.push(...local(ev));
			strokes[active.idx] = path(active.pts);
		};
		const up = (e: PointerEvent) => {
			if (!active || e.pointerId !== active.id) return;
			if (active.moved) suppressClickUntil = performance.now() + 500;
			active = null;
		};
		// A pen stroke that starts on a button must not also press it.
		const click = (e: MouseEvent) => {
			if (performance.now() < suppressClickUntil) {
				e.preventDefault();
				e.stopPropagation();
				suppressClickUntil = 0;
			}
		};
		// Safari scrolls the page on a Pencil drag unless the touchmove is cancelled.
		const touchmove = (e: TouchEvent) => {
			if (fingers && active) {
				e.preventDefault();
				return;
			}
			for (const t of Array.from(e.touches)) {
				if ((t as Touch & { touchType?: string }).touchType === 'stylus') {
					e.preventDefault();
					return;
				}
			}
		};
		window.addEventListener('pointerdown', down, true);
		window.addEventListener('pointermove', move, true);
		window.addEventListener('pointerup', up, true);
		window.addEventListener('pointercancel', up, true);
		window.addEventListener('click', click, true);
		window.addEventListener('touchmove', touchmove, { passive: false, capture: true });
		return () => {
			window.removeEventListener('pointerdown', down, true);
			window.removeEventListener('pointermove', move, true);
			window.removeEventListener('pointerup', up, true);
			window.removeEventListener('pointercancel', up, true);
			window.removeEventListener('click', click, true);
			window.removeEventListener('touchmove', touchmove, true);
		};
	});
</script>

<div class="ink" bind:this={host} aria-hidden="true">
	<svg>
		{#each strokes as d, i (i)}
			<path {d} />
		{/each}
	</svg>
</div>

<style>
	.ink {
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 50;
	}
	svg {
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	path {
		fill: none;
		stroke: #3b4fd8;
		stroke-width: 3;
		stroke-linecap: round;
		stroke-linejoin: round;
		opacity: 0.85;
	}
</style>
