'use strict';

const { randomUUID } = require('node:crypto');

/** Key of the list shared by every repo. This is the only key Settings Sync carries. */
const ACCOUNT = 'account';

/** Key of a repo's own list. Windows paths ignore case, so the key does too. */
function repoKey(rootUri, platform = process.platform) {
	const uri = rootUri.toString();
	const ignoreCase = platform === 'win32' && uri.startsWith('file:');
	return `repo:${ignoreCase ? uri.toLowerCase() : uri}`;
}

/**
 * Lists of saved text on top of a VS Code Memento. Each list is one key, newest first.
 * Entries are `{ id, text, createdAt }`, and the text is kept exactly as it was entered.
 */
class Store {
	constructor(memento) {
		this.memento = memento;
	}

	list(key) {
		return this.memento.get(key, []);
	}

	find(key, id) {
		return this.list(key).find((entry) => entry.id === id);
	}

	async add(key, text) {
		if (!text.trim()) {
			return undefined;
		}
		const entry = { id: randomUUID(), text, createdAt: Date.now() };
		await this.memento.update(key, [entry, ...this.list(key)]);
		return entry;
	}

	/** Removes an entry and returns it, so that the caller can offer to restore it. */
	async remove(key, id) {
		const entry = this.find(key, id);
		if (entry) {
			await this.memento.update(key, this.list(key).filter((other) => other.id !== id));
		}
		return entry;
	}

	/** Puts a removed entry back in its place by date. */
	async restore(key, entry) {
		const entries = this.list(key);
		if (entries.some((other) => other.id === entry.id)) {
			return;
		}
		const older = entries.findIndex((other) => other.createdAt <= entry.createdAt);
		const at = older === -1 ? entries.length : older;
		await this.memento.update(key, [...entries.slice(0, at), entry, ...entries.slice(at)]);
	}
}

module.exports = { ACCOUNT, Store, repoKey };
