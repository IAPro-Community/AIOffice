# AIOffice Desktop — third-party notices

AIOffice source code is licensed under the MIT License in the `LICENSE` file.

Desktop installers include Electron, Chromium, Node.js, the NPM CLI, `electron-updater`, `node-pty`, and their runtime dependencies. Their package license and notice files are distributed with the installed application under `resources/app.asar/node_modules/<package>/` or `resources/npm/`. Electron and Chromium notices are included alongside the Electron runtime in `resources/` (including `LICENSE`, `LICENSES.chromium.html`, and `LICENSES.chromium-*.html` when provided by the Electron release).

The office screen and the phone page are bundled JavaScript files that include three.js (MIT, © three.js authors), xterm.js and its fit addon (MIT, © The xterm.js authors and SourceLair Private Company) and qrcode-generator (MIT, © Kazuhiko Arase). The local terminal uses `node-pty` (MIT, © Christopher Jeffrey and Microsoft Corporation), `@xterm/headless` and `@xterm/addon-serialize` (MIT, © The xterm.js authors), shipped unpacked under `resources/app.asar.unpacked/node_modules/`.

Each dependency remains under its own license. The package sources and their complete third-party notices are available from the package registry and the Electron distribution; these files are not replaced by the AIOffice MIT license.
