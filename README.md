# BP Paster

A VS Code sidebar that remembers text for you. Save something once, then copy it back with one click.

## Use it

1. Click the clipboard icon in the activity bar.
2. Pick a memory:
   - **Repo**: only shows in the repo you have open. It is tied to the repo's folder, so it is the same list from any subfolder, but moving or renaming the repo folder starts a new one.
   - **Account**: shows in every repo. If Settings Sync is on, it follows your account to other computers.
3. Type or paste text and press Enter. Shift+Enter adds a line.
4. Press **Copy** on any entry. **Delete** removes it, with an Undo.

The button at the top of the panel opens the same view as an editor tab. If a window has several repos open, a menu picks which one you are looking at.

Saved text is not encrypted, so do not keep passwords or keys here.

## Install

```
npm run package
code --install-extension bp-paster-0.1.0.vsix
```

## Work on it

There is no build step and nothing to install. Press F5 to try it in a new window, and run `npm test` for the tests.

- `store.js`: the saved lists
- `extension.js`: the sidebar, the editor tab, and which repo is open
- `media/`: the page itself

## License

[MIT](LICENSE)
