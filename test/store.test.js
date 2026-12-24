'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ACCOUNT, Store, repoKey } = require('../store');

/** A Memento that keeps JSON, as VS Code does. */
function memento() {
	const values = new Map();
	return {
		get: (key, fallback) => (values.has(key) ? JSON.parse(values.get(key)) : fallback),
		update: async (key, value) => void values.set(key, JSON.stringify(value)),
	};
}

const texts = (store, key) => store.list(key).map((entry) => entry.text);

test('lists entries newest first and keeps the text exactly', async () => {
	const store = new Store(memento());
	await store.add(ACCOUNT, 'first');
	await store.add(ACCOUNT, '  two\n\tlines <b>&amp;</b> 🎉\n');
	assert.deepEqual(texts(store, ACCOUNT), ['  two\n\tlines <b>&amp;</b> 🎉\n', 'first']);
});

test('keeps repos and the account apart', async () => {
	const store = new Store(memento());
	await store.add('repo:a', 'in a');
	await store.add('repo:b', 'in b');
	await store.add(ACCOUNT, 'everywhere');
	assert.deepEqual(texts(store, 'repo:a'), ['in a']);
	assert.deepEqual(texts(store, 'repo:b'), ['in b']);
	assert.deepEqual(texts(store, ACCOUNT), ['everywhere']);
});

test('survives a restart', async () => {
	const saved = memento();
	await new Store(saved).add('repo:a', 'still here');
	assert.deepEqual(texts(new Store(saved), 'repo:a'), ['still here']);
});

test('ignores blank text', async () => {
	const store = new Store(memento());
	assert.equal(await store.add(ACCOUNT, ' \n\t'), undefined);
	assert.deepEqual(store.list(ACCOUNT), []);
});

test('removes one entry and restores it in place, once', async () => {
	const saved = memento();
	const store = new Store(saved);
	await saved.update(ACCOUNT, [
		{ id: '3', text: 'new', createdAt: 3 },
		{ id: '2', text: 'middle', createdAt: 2 },
		{ id: '1', text: 'old', createdAt: 1 },
	]);
	for (const [id, rest] of [['1', ['new', 'middle']], ['2', ['new', 'old']], ['3', ['middle', 'old']]]) {
		const entry = await store.remove(ACCOUNT, id);
		assert.deepEqual(texts(store, ACCOUNT), rest);
		await store.restore(ACCOUNT, entry);
		await store.restore(ACCOUNT, entry);
		assert.deepEqual(texts(store, ACCOUNT), ['new', 'middle', 'old']);
	}
	assert.equal(await store.remove(ACCOUNT, 'missing'), undefined);
});

test('repo keys ignore case for local Windows paths only', () => {
	assert.equal(repoKey('file:///c%3A/Dev/App', 'win32'), repoKey('file:///c%3a/dev/app', 'win32'));
	assert.notEqual(repoKey('file:///Dev/App', 'linux'), repoKey('file:///dev/app', 'linux'));
	assert.notEqual(repoKey('vscode-vfs://github/A', 'win32'), repoKey('vscode-vfs://github/a', 'win32'));
});
