# Otter · Chrome extension

[中文](README.md) · [Installation and usage](../README.en.md)

Run `npm ci` in this directory to install dependencies. Use `npm run dev` for development or `npm run build` for a production build. Load the generated `dist/` folder in Chrome.

See the [root build and packaging instructions](../README.en.md#build-from-source) and the [icon generation guide](../docs/design-icons.md).

To build into a shared directory, set `EXTENSION_SHARED_ROOT` and run `npm run build:shared` or `npm run pack:shared`. The default shared directory is `/mnt/hgfs/Share`.
