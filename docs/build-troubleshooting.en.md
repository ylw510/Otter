# Build troubleshooting

## Chrome extension build

Paths: `extension/`; root wrappers: `npm run install:extension`, `build:extension`, `pack:extension` (same behavior as `./otter-extension.sh` on Linux/macOS).

### Recommended environment

- **Node.js 22.12+** (matches CI)
- Dependencies live under **`extension/node_modules`**. Run root-level `npm` scripts from the **repository root**, or use scripts inside `extension/package.json` when working from `extension/`.

### Common issues

#### 1. `npm ci` / `npm install` errors or missing scripts

- Confirm working directory: root scripts use `npm --prefix extension`. Avoid mixing two inconsistent `node_modules` trees from the wrong folder.
- If the lockfile does not match `package.json`, follow your team’s policy (e.g. `npm install` inside `extension/` and commit lockfile updates).

#### 2. `npm run pack:extension` fails on Windows

On **Windows**, packing uses **PowerShell** and .NET `System.IO.Compression` (see `extension/scripts/pack-zip.mjs`). Ensure:

- `powershell` is available (default on Windows).
- Prefer simple output paths; the script escapes `'` in paths—if something still fails, retry with a plain ASCII path.

#### 3. Linux/macOS: `zip: command not found`

On non-Windows platforms the pack step shells out to the **`zip`** utility (Info-ZIP). Install it if missing, e.g. Debian/Ubuntu: `sudo apt install zip`; macOS usually includes it.

#### 4. `sharp` install failures

`sharp` downloads prebuilt binaries per platform. Check proxy/firewall/mirror settings; rare environments may need local build prerequisites per `sharp` docs.

#### 5. Which folder to load in Chrome?

- Root **`npm run build:extension`** (or `pack`): default unpacked output is **`build/extension/`**.
- **`npm run build` only inside `extension/`**: output is **`extension/dist/`**. Load the matching folder in `chrome://extensions`.
