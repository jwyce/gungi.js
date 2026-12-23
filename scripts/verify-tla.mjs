import { spawn } from 'node:child_process';
import {
	copyFileSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'tsup';

const specs = readdirSync('specs')
	.filter((file) => file.endsWith('.tla.ts'))
	.sort();
if (!specs.length) throw new Error('No specs/*.tla.ts found');

const tla = join(import.meta.dirname, '../node_modules/tla/dist/cli.js');
const cache = 'node_modules/.cache';
mkdirSync(cache, { recursive: true });
const scratch = mkdtempSync(join(cache, 'tla-gungi-'));
const dir = join(scratch, 'specs');

async function prepare() {
	// Keep the specs' relative imports intact. Only ascii() uses picocolors.
	// Its CommonJS initialization cannot run in the checker.
	await build({
		config: false,
		entry: {
			'src/gungi/gungi': 'src/gungi/gungi.ts',
			traces: 'specs/traces.ts',
		},
		splitting: false,
		outDir: scratch,
		silent: true,
		platform: 'node',
		target: 'es2022',
		format: ['esm'],
		noExternal: ['picocolors'],
		esbuildPlugins: [
			{
				name: 'omit-terminal-styling',
				setup(builder) {
					builder.onLoad({ filter: /picocolors\.js$/ }, () => ({
						contents: 'export default {}',
					}));
				},
			},
		],
	});
	mkdirSync(dir, { recursive: true });
	// Materialize the draft and repetition graphs once per run. TLA-ts then
	// explores their edges without having to replay each prefix in its JS realm.
	const traces = await import(pathToFileURL(join(scratch, 'traces.js')));
	const data = Object.entries(traces).map(
		([name, value]) => `export const ${name} = ${JSON.stringify(value)};`
	);
	writeFileSync(join(dir, 'traces.js'), data.join('\n'));
	for (const file of specs) copyFileSync(join('specs', file), join(dir, file));
}

async function verify(file) {
	const start = performance.now();
	const child = spawn(
		process.execPath,
		[tla, join(dir, file), '-noTE', '-workers', '1', '-frame', '-strictThrows'],
		{ stdio: ['ignore', 'pipe', 'pipe'] }
	);
	let output = '';
	for (const stream of [child.stdout, child.stderr]) {
		stream.setEncoding('utf8').on('data', (chunk) => {
			output += chunk;
		});
	}
	const code = await new Promise((resolve, reject) => {
		child.on('error', reject);
		child.on('close', resolve);
	});
	const count = output.match(
		/([\d,]+) distinct states found, 0 states left on queue\./
	)?.[1];
	const skipped = output.includes('calls no ');
	const ok =
		code === 0 &&
		Number(count?.replaceAll(',', '')) > 1 &&
		!skipped &&
		!/parse error/i.test(output);
	const seconds = ((performance.now() - start) / 1000).toFixed(1);
	console.log(
		`[${ok ? 'PASS' : 'FAIL'}] ${file} (${seconds}s, ${count ?? '?'} distinct states)${skipped ? ' — skipped export' : ''}`
	);
	if (!ok) {
		console.error(output);
		process.exitCode = 1;
	}
}

try {
	await prepare();
	// Each TLA-ts process has its own JS realm and a single TLC worker.
	const concurrency = Math.min(3, availableParallelism(), specs.length);
	async function worker() {
		for (let file = specs.shift(); file; file = specs.shift())
			await verify(file);
	}
	await Promise.all(Array.from({ length: concurrency }, worker));
} finally {
	rmSync(scratch, { recursive: true, force: true });
}
