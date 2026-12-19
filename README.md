# lukk-docs

[Laravel PHP](https://stsepelin.github.io/lukk-docs/) and [Laravel Go](https://stsepelin.github.io/lukk-docs/go/) guides for Lukk, with one shared [Nuxt and TypeScript client](https://github.com/stsepelin/lukk-js). The site uses [VitePress](https://vitepress.dev).

## Run locally

```sh
npm ci
npm run docs:dev
```

Open the printed URL under `/lukk-docs/`. The **PHP / Go** switch opens the matching topic in the other edition. The URL determines the edition on every topic. When browser storage is available, the site remembers an explicit choice on return to the site entrance.

## Add a topic

1. Add `docs/topic.md` for [PHP](https://github.com/stsepelin/lukk) and `docs/go/topic.md` for [Go](https://github.com/stsepelin/lukk-go). Keep the filenames identical.
2. Add `/topic` once in `topics` in [the VitePress config](docs/.vitepress/config.mts). That list drives both sidebars and the index for AI assistants.
3. Keep backend instructions in the corresponding edition. For shared client examples, mark the section in the PHP page with `<!-- #region client -->` and `<!-- #endregion client -->`. In the Go page, use `<!--@include: ../topic.md#client-->`. A client-only page can include the entire file.
4. Use relative links such as `[Login](./authentication)` in shared sections. Use an absolute site path only when the destination is specific to one edition. Check the linked headings in both editions.

## Verify

```sh
npm run docs:build
npm run docs:preview
```

The build generates `docs/.vitepress/dist`, including `llms.txt` and `llms-full.txt`. It checks rendered switch destinations, the selected backend, internal links and heading IDs. Check search, mobile navigation, diagrams and examples in both editions before submitting changes. See [REVIEW.md](REVIEW.md).
