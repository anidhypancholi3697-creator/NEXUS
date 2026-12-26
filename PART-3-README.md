# AI Nexus — Part 3: Universal Plugin System

This update adds a manifest-only plugin library to the Phase 1–2 app.

## Features
- Plugin Library screen
- Import `.ainexus.json` or `.json` manifest files
- Manifest schema validation and duplicate-ID protection
- 64 KB import size limit
- Installed plugin metadata saved locally in browser/app storage
- Enable / disable plugin records
- Uninstall plugin records
- Example manifest at `examples/plugins/sample-research.ainexus.json`

## Install into the existing GitHub repository

1. Download and extract the Part 3 update ZIP.
2. Upload/overwrite its `src/App.tsx`, `src/styles.css`, and `src/types.ts` in your existing repository.
3. Add the `examples` folder and `PART-3-README.md` (optional but useful).
4. Commit changes to `main`.
5. Open Actions and run **Build AI Nexus APK**. The existing workflow will build the updated app.

## Test the plugin installer

After installing the new APK, open **Plugin Library → Import plugin** and choose:
`examples/plugins/sample-research.ainexus.json`

The sample will appear in the plugin list. You can enable, disable, and uninstall its manifest.

## Security and scope

This is deliberately a manifest-only installer. Imported files are parsed as JSON metadata; arbitrary JavaScript, native binaries, scripts, or executable plugin payloads are never run. This prevents a downloaded plugin from silently executing code on the device.

Enabling a manifest only marks its metadata as enabled in this phase. It does not establish a real Gemini, OpenAI, Anthropic, or other provider connection. Part 4 will implement trusted provider adapters and secure authentication. Provider API keys must not be placed in plugin files, APK source, or a public GitHub repository.
