# cheddar UI

React + TypeScript + Vite frontend for cheddar.

## Stack

- [Tailwind CSS v4](https://tailwindcss.com) via `@tailwindcss/vite`
- [shadcn/ui](https://ui.shadcn.com) components (Base UI primitives) in `src/components/ui/`
- [Recharts](https://recharts.org) for the growth chart
- Geist Sans / Geist Mono, self-hosted via `@fontsource-variable`
- Oxlint for linting, Vitest for tests

## Scripts

```sh
npm run dev      # development server
npm run build    # type-check and build the static bundle
npm run lint     # oxlint
npm test         # vitest
```

## Theme

The cheddar colors live in `src/index.css`, mapped onto shadcn's semantic variables
(`--background`, `--primary`, `--accent`, `--sidebar-*`, ...). Extra palette colors
(`--cheddar-*`, `--gain`, `--loss`) are exposed as Tailwind colors, e.g. `text-gain`,
`bg-cheddar-deep`. There is a single light theme.

## Adding shadcn components

```sh
npx shadcn@latest add <component>
```

Components are generated into `src/components/ui/` and import `cn` from `@/lib/utils`.
The `@/` alias points at `src/`. If the CLI generates `import { cn } from "cn"`, change it to
`@/lib/utils`.
