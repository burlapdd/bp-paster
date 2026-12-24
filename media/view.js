'use strict';

(() => {
	const vscode = acquireVsCodeApi();
	const element = (id) => document.getElementById(id);
	const text = element('text');

	/** What VS Code keeps for this view while it is hidden or the window reloads. */
	const ui = { scope: 'repo', repo: '', draft: '', ...vscode.getState() };

	/** The last lists from the extension. */
	let data;
	let shown = '';
	let copiedTimer;

	function remember(changes) {
		Object.assign(ui, changes);
		vscode.setState(ui);
	}

	/** The list on screen. With no folder open there is no repo, so it is the account's. */
	function current() {
		if (ui.scope === 'account' || !data.repos.length) {
			return data.account;
		}
		return data.repos.find((repo) => repo.key === ui.repo) ?? data.repos[0];
	}

	function entryItem(list, entry) {
		const item = document.createElement('li');

		const content = document.createElement('pre');
		content.textContent = entry.text;

		const time = document.createElement('time');
		const date = new Date(entry.createdAt);
		time.dateTime = date.toISOString();
		time.textContent = date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

		const copy = document.createElement('button');
		copy.type = 'button';
		copy.textContent = 'Copy';
		copy.dataset.copy = entry.id;
		copy.title = 'Copy to clipboard';
		copy.addEventListener('click', () => {
			vscode.postMessage({ type: 'copy', key: list.key, id: entry.id });
		});

		const remove = document.createElement('button');
		remove.type = 'button';
		remove.textContent = 'Delete';
		remove.addEventListener('click', () => {
			vscode.postMessage({ type: 'remove', key: list.key, id: entry.id });
		});

		const actions = document.createElement('div');
		actions.className = 'actions';
		actions.append(time, copy, remove);
		item.append(content, actions);
		return item;
	}

	function render() {
		const list = current();
		const isAccount = list === data.account;

		element('scope-repo').disabled = !data.repos.length;
		element('scope-repo').title = data.repos.length ? '' : 'Open a folder to use repo memory';
		element('scope-repo').setAttribute('aria-pressed', String(!isAccount));
		element('scope-account').setAttribute('aria-pressed', String(isAccount));

		const pick = !isAccount && data.repos.length > 1;
		element('where').textContent = isAccount ? 'Shown in every repo' : `Only in ${list.name}`;
		element('where').hidden = pick;
		element('repos').hidden = !pick;
		element('repos').replaceChildren(
			...data.repos.map((repo) => new Option(repo.name, repo.key, false, repo === list)),
		);

		element('empty').hidden = list.entries.length > 0;
		element('empty').textContent = 'Nothing saved here yet.';
		element('entries').replaceChildren(...list.entries.map((entry) => entryItem(list, entry)));
	}

	function setDraft(value) {
		remember({ draft: value });
		element('save').disabled = !value.trim();
	}

	function showCopied(id) {
		clearTimeout(copiedTimer);
		for (const button of document.querySelectorAll('[data-copy]')) {
			button.textContent = button.dataset.copy === id ? 'Copied' : 'Copy';
		}
		element('status').textContent = id ? 'Copied to clipboard' : '';
		if (id) {
			copiedTimer = setTimeout(showCopied, 1500);
		}
	}

	element('scope-repo').addEventListener('click', () => {
		remember({ scope: 'repo' });
		render();
	});
	element('scope-account').addEventListener('click', () => {
		remember({ scope: 'account' });
		render();
	});
	element('repos').addEventListener('change', (event) => {
		remember({ repo: event.target.value });
		render();
	});

	text.addEventListener('input', () => setDraft(text.value));
	text.addEventListener('keydown', (event) => {
		if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
			event.preventDefault();
			element('form').requestSubmit();
		}
	});
	element('form').addEventListener('submit', (event) => {
		event.preventDefault();
		if (data && text.value.trim()) {
			vscode.postMessage({ type: 'add', key: current().key, text: text.value });
		}
	});

	window.addEventListener('message', ({ data: message }) => {
		if (message.type === 'state') {
			// Skip a refresh that changes nothing: it would drop the focus and any selected text.
			const next = JSON.stringify(message);
			if (next !== shown) {
				shown = next;
				data = message;
				render();
			}
		} else if (message.type === 'added' && text.value === message.text) {
			// Only now is the text safe to clear.
			text.value = '';
			setDraft('');
		} else if (message.type === 'copied') {
			showCopied(message.id);
		}
	});

	text.value = ui.draft;
	setDraft(ui.draft);
	vscode.postMessage({ type: 'ready' });
})();
