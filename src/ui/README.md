# Weekly UI kit

The building blocks for every Weekly screen. They come from the app as it
already looks (Geist, ink on a warm page, round checks, ring borders), so new
screens match the old ones without copying class strings around.

- **Use it:** `import { Button, Dialog, Field, Input } from '../ui'`
- **See it:** run `npm run dev` and open [`/ui`](http://localhost:5173/ui). The gallery shows every piece in light and dark. It is left out of production builds.
- **Check it:** `npm test` runs `tests/ui-kit.test.mjs`, which enforces the rules below.

## What's in it

| Group | Pieces |
| --- | --- |
| Actions | `Button`, `IconButton`, `Chip`, `buttonClass()` for links that look like buttons |
| Forms | `Field` (label, hint, error), `Input`, `Textarea`, `Select`, `Checkbox`, `Switch`, `SegmentedControl` |
| Overlays | `Dialog`, `Popover` with `MenuItem`, `MenuLabel`, `MenuSeparator`; `ToastCard` |
| Display | `Heading`, `SectionLabel`, `Badge`, `Dot`, `Kbd`, `Divider`, `Surface`, `EmptyState`, `Spinner` |
| Icons | Everything in `components/icons.tsx`, re-exported |
| Recipes | `styles.ts`: variant and size class maps, `LAYER` for z-index, `cn()` |

## Rules

1. **Colors come from tokens.** Use `bg-surface`, `text-muted`, `ring-rule-strong`, `text-danger` and the rest of the tokens in `src/index.css`. Don't use raw hex values or Tailwind's own palette (`red-600`). A new color needs a token in all four theme blocks, plus a contrast pair in `tests/look.test.mjs`.
2. **Touch first.** Every control is at least 44px (`h-11`) on phones. Only the `lg:` breakpoint (1024px, the board layout) may make it smaller.
3. **Pick a variant before you reach for `className`.** `className` is for layout: margin, width, grid placement. Changing color or height through it fights the recipe, because without tailwind-merge the CSS order decides which class wins and the order in the string doesn't count. If you need a new look in more than one place, add a variant to `styles.ts`.
4. **One primary button per view.** Use secondary for everything else, ghost inside toolbars and menus, and danger only for deleting or other actions that can't be undone.
5. **Name what has no text.** `IconButton` requires `label`. A `Checkbox`, `Switch` or `Dot` without visible text takes `aria-label` or `label`.
6. **Focus shows as a ring.** The global accent outline (`:focus-visible` in `index.css`) or `ring-2 ring-accent` on fields. Never a border color, which `tests/input-focus-style.test.mjs` checks.
7. **Stack with `LAYER`.** Overlays use `LAYER.popover`, `LAYER.dialog` and so on, not new z-index numbers.

## Recipes

```tsx
// A form in a dialog: Enter submits, focus is trapped and Escape closes it.
<Dialog
  open={open}
  onClose={close}
  onSubmit={save}
  busy={saving}
  title="Rename week"
  footer={<>
    <Button onClick={close}>Cancel</Button>
    <Button type="submit" variant="primary" loading={saving}>Save</Button>
  </>}
>
  <Field label="Name" error={error}>
    <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
  </Field>
</Dialog>

// A menu from an icon button. Items close the menu after they run.
<Popover trigger={(props) => <IconButton {...props} label="Open menu"><MoreIcon /></IconButton>}>
  <MenuItem onClick={wrapUp}>Wrap up the week</MenuItem>
  <MenuSeparator />
  <MenuItem danger onClick={remove}>Delete account</MenuItem>
</Popover>

// A link that looks like a button.
<a href="/login" className={buttonClass({ variant: 'primary', size: 'md' })}>Sign in</a>
```

## Adding to the kit

Add a piece when the same markup is needed in a second place, not before.

1. Put the class strings in `styles.ts` if they have variants or sizes, and the component in the file for its group (`Controls.tsx`, `Display.tsx`, or a new file for a new group).
2. Type its props on the native element (`ComponentPropsWithRef<'button'>`), so `ref`, `disabled` and `aria-*` pass through.
3. Export it from `index.ts`, and show it in `gallery/Gallery.tsx`. The tests fail if it is missing from the gallery.
4. Run `npm run test:all`.

## Moving existing screens over

The older screens in `src/components` still use the global classes `.primary-btn`, `.secondary-btn`, `.icon-btn`, `.chip` and `.field`, and some dialogs write their own markup. Move them to the kit as you touch them. Once nothing uses those classes, delete them from `index.css`. The plain hard-coded reds in `AuthScreen` and `DeleteAccountDialog` should become `text-danger` and `<Button variant="danger">`.
