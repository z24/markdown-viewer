# Markdown Viewer

**A personal fork of [simov/markdown-viewer](https://github.com/simov/markdown-viewer) tailored for reading local Markdown files.** It keeps all upstream features and adds local file linking, hover previews, active Table of Contents tracking, and broken link checks.

For full upstream documentation (themes, compiler options, and origin controls), see [README.upstream.md](README.upstream.md) and [firefox.md](firefox.md).

## New Features

- Local `file:///` links: Allows inline and reference `file:///` links in local documents (using `markdown-it`), while keeping remote pages, network shares (`file://server/...`), and unsafe URLs blocked.
- Line-range hover preview: Hovering a local link with `#L<n>` or `#L<start>-L<end>` opens a tooltip showing those lines (capped at 40 lines or 12,000 characters, skips binary files).
- Image hover preview: Hovering a local image link (`.png`, `.jpg`, `.gif`, `.webp`, `.avif`, `.svg`, etc.) previews it scaled to fit, with filename and pixel dimensions in the header.
- Plain-text line jump: Clicking a local `#L<n>` or `#L<start>-L<end>` link to a plain-text file selects and scrolls straight to those lines in the browser's plain-text view.
- Active Table of Contents highlight: Highlights the current heading in the Table of Contents as you scroll and keeps the active item in view.
- Broken link indicator: Flags missing same-page `#heading` targets and undefined reference links (`[text][missing]`, `[missing][]`) with a red wavy underline and hover tooltip.
- Heading and fragment fixes: Decodes URL-encoded `#fragment` targets and preserves anchor and Table of Contents links on headings with custom attributes.
