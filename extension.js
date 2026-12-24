'use strict';

const { randomBytes } = require('node:crypto');
const vscode = require('vscode');
const { ACCOUNT, Store, repoKey } = require('./store');

const VIEW = 'bpPaster.view';
const TAB = 'bpPaster.tab';

/** The nearest folder at or above `folder` that holds `.git`, or `folder` itself. */
async function findRepoRoot(folder) {
	for (let dir = folder; ; ) {
		try {
			await vscode.workspace.fs.stat(vscode.Uri.joinPath(dir, '.git'));
			return dir;
		} catch {
			const parent = vscode.Uri.joinPath(dir, '..');
			if (parent.path === dir.path) {
				return folder;
			}
			dir = parent;
		}
	}
}

/** The repos open in this window. Two folders of the same repo count once. */
async function openRepos() {
	const folders = vscode.workspace.workspaceFolders ?? [];
	const roots = await Promise.all(folders.map((folder) => findRepoRoot(folder.uri)));
	const repos = new Map();
	for (const root of roots) {
		const name = root.path.split('/').filter(Boolean).pop() ?? root.toString();
		repos.set(repoKey(root), { key: repoKey(root), name });
	}
	return [...repos.values()];
}

function html(webview, extensionUri) {
	const nonce = randomBytes(16).toString('base64');
	const media = (file) => webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', file));
	return `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
	<link rel="stylesheet" href="${media('view.css')}">
	<title>BP Paster</title>
</head>
<body>
	<div class="scopes" role="group" aria-label="Which memory to use">
		<button type="button" id="scope-repo">Repo</button>
		<button type="button" id="scope-account">Account</button>
	</div>
	<p id="where"></p>
	<select id="repos" aria-label="Repo" hidden></select>
	<form id="form">
		<textarea id="text" rows="4" aria-label="Text to save" placeholder="Type or paste text. Enter saves, Shift+Enter adds a line."></textarea>
		<button type="submit" id="save">Save</button>
	</form>
	<p id="empty" hidden></p>
	<ul id="entries" aria-label="Saved text"></ul>
	<div id="status" role="status"></div>
	<script nonce="${nonce}" src="${media('view.js')}"></script>
</body>
</html>`;
}

function activate(context) {
	const store = new Store(context.globalState);
	context.globalState.setKeysForSync([ACCOUNT]);

	/** Every open copy of the view: the sidebar and any editor tabs. */
	const webviews = new Set();

	async function refresh() {
		const repos = await openRepos();
		// Read the lists after the wait, so that a slow refresh cannot show old entries.
		const state = {
			type: 'state',
			account: { key: ACCOUNT, entries: store.list(ACCOUNT) },
			repos: repos.map((repo) => ({ ...repo, entries: store.list(repo.key) })),
		};
		for (const webview of webviews) {
			webview.postMessage(state);
		}
	}

	async function handle(webview, message) {
		switch (message.type) {
			case 'ready':
				await refresh();
				break;
			case 'add':
				await store.add(message.key, message.text);
				webview.postMessage({ type: 'added', text: message.text });
				await refresh();
				break;
			case 'copy': {
				const entry = store.find(message.key, message.id);
				if (entry) {
					await vscode.env.clipboard.writeText(entry.text);
					webview.postMessage({ type: 'copied', id: entry.id });
				}
				break;
			}
			case 'remove': {
				const entry = await store.remove(message.key, message.id);
				await refresh();
				if (entry && (await vscode.window.showInformationMessage('Saved text deleted.', 'Undo'))) {
					await store.restore(message.key, entry);
					await refresh();
				}
				break;
			}
		}
	}

	/** Fills a sidebar view or an editor tab, and keeps it up to date until it closes. */
	function attach(host) {
		const { webview } = host;
		webview.options = {
			enableScripts: true,
			localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'media')],
		};
		webviews.add(webview);
		host.onDidDispose(() => webviews.delete(webview));
		webview.onDidReceiveMessage((message) =>
			handle(webview, message).catch((error) =>
				vscode.window.showErrorMessage(`BP Paster: ${error.message}`),
			),
		);
		webview.html = html(webview, context.extensionUri);
	}

	function attachTab(panel) {
		panel.iconPath = vscode.Uri.joinPath(context.extensionUri, 'media', 'icon.svg');
		attach(panel);
	}

	context.subscriptions.push(
		vscode.window.registerWebviewViewProvider(VIEW, { resolveWebviewView: attach }),
		vscode.window.registerWebviewPanelSerializer(TAB, {
			async deserializeWebviewPanel(panel) {
				attachTab(panel);
			},
		}),
		vscode.commands.registerCommand('bpPaster.openInTab', () => {
			attachTab(vscode.window.createWebviewPanel(TAB, 'BP Paster', vscode.ViewColumn.Active));
		}),
		vscode.workspace.onDidChangeWorkspaceFolders(refresh),
		// Another window may have changed the lists while this one was in the background.
		vscode.window.onDidChangeWindowState((state) => state.focused && refresh()),
	);
}

module.exports = { activate };
