/*
  Every piece of the UI kit on one page, in the current theme.
  Open /ui while `npm run dev` runs. It is not part of the production build.
  Add a new component here when you add it to the kit.
*/
import { useState, type ReactNode } from 'react'
import { useTheme, type ThemeMode } from '../../hooks/useTheme'
import {
  Badge, BellIcon, Button, CalendarIcon, Checkbox, Chip, CloseIcon, Dialog, Divider, Dot, EmptyState,
  Field, Heading, IconButton, Input, Kbd, MenuItem, MenuLabel, MenuSeparator, MoreIcon, PlusIcon,
  Popover, RepeatIcon, SectionLabel, SegmentedControl, Select, Spinner, Surface, Switch, Textarea,
  ToastCard, buttonClass, ChevronLeftIcon, ChevronRightIcon, CheckIcon,
  type ButtonVariant, type Size, type Tone,
} from '..'

const COLORS = [
  ['bg', 'Page'], ['surface', 'Cards, dialogs'], ['ink', 'Text, primary fills'], ['muted', 'Secondary text'],
  ['faint', 'Placeholders, idle checks'], ['rule', 'Dividers'], ['rule-strong', 'Control borders'],
  ['accent', 'Now, done, selected'], ['accent-soft', 'Accent background'], ['warn', 'Important, still open'],
  ['warn-soft', 'Warn background'], ['danger', 'Delete, errors'], ['danger-soft', 'Danger background'],
] as const

const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'ghost', 'accent', 'danger']
const SIZES: Size[] = ['sm', 'md', 'lg']
const TONES: Tone[] = ['neutral', 'accent', 'warn', 'danger']
const ICONS = { PlusIcon, CloseIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, BellIcon, RepeatIcon, CalendarIcon, MoreIcon }

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-rule pt-8">
      <div className="grid gap-1">
        <Heading level={2} size="section">{title}</Heading>
        {note && <p className="max-w-prose text-[14px] text-muted">{note}</p>}
      </div>
      {children}
    </section>
  )
}

function Row({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      {label && <SectionLabel>{label}</SectionLabel>}
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  )
}

export default function Gallery() {
  const { theme, setTheme } = useTheme()
  const [checked, setChecked] = useState(true)
  const [switchOn, setSwitchOn] = useState(true)
  const [view, setView] = useState<'week' | 'month'>('week')
  const [filter, setFilter] = useState('open')
  const [dialog, setDialog] = useState<null | 'info' | 'confirm' | 'form'>(null)
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [toastShown, setToastShown] = useState(true)
  const emailError = email && !email.includes('@') ? 'Enter an email address, like you@example.com.' : undefined

  return (
    <div className="mx-auto grid max-w-[960px] gap-10 px-4 pt-8 pb-24 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <p className="text-[14px] font-medium text-muted">Weekly · src/ui</p>
          <Heading level={1} size="display">UI kit</Heading>
        </div>
        <SegmentedControl<ThemeMode>
          label="Theme"
          value={theme}
          onChange={setTheme}
          options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]}
        />
      </header>

      <Section title="Color" note="Tokens from src/index.css. Use them as Tailwind colors: bg-surface, text-muted, ring-rule-strong. Never use raw hex or Tailwind's palette (red-600) in components.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {COLORS.map(([name, use]) => (
            <div key={name} className="flex items-center gap-3">
              <span className="size-10 flex-none rounded-xl ring-1 ring-rule ring-inset" style={{ background: `var(--${name})` }} />
              <span className="grid min-w-0">
                <code className="text-[13px] font-semibold">{name}</code>
                <span className="truncate text-[12px] text-muted">{use}</span>
              </span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Type" note="Geist only. Headings choose their outline level and their size separately.">
        <div className="grid gap-3">
          <Heading level={3} size="display">Display · This week</Heading>
          <Heading level={3} size="title">Title · Week 51</Heading>
          <Heading level={3} size="section">Section · Wrap up the week</Heading>
          <Heading level={3} size="subsection">Subsection · Still open from earlier</Heading>
          <p className="text-[16px]">Body · Type a task in plain words, drag it to the day that suits.</p>
          <p className="text-[14px] text-muted">Secondary · 15–21 Dec</p>
          <SectionLabel>Section label</SectionLabel>
        </div>
      </Section>

      <Section title="Button" note="One primary per view. Secondary for everything else, ghost inside toolbars, danger only for deleting. Sizes are 44px tall on phones and shrink from 1024px.">
        {VARIANTS.map((variant) => (
          <Row key={variant} label={variant}>
            {SIZES.map((size) => (
              <Button key={size} variant={variant} size={size}>{variant === 'danger' ? 'Delete' : 'Save'} · {size}</Button>
            ))}
            <Button variant={variant} disabled>Disabled</Button>
          </Row>
        ))}
        <Row label="With icon, loading, full width, as a link">
          <Button variant="primary" icon={<PlusIcon />}>Add task</Button>
          <Button loading>Saving</Button>
          <a href="#top" className={buttonClass({ variant: 'ghost' })}>A link styled as a button</a>
        </Row>
        <div className="max-w-sm"><Button variant="primary" size="lg" fullWidth>Continue</Button></div>
      </Section>

      <Section title="Icon button" note="Always pass label; it becomes the accessible name and the tooltip.">
        <Row>
          <IconButton label="Previous week"><ChevronLeftIcon className="size-5" /></IconButton>
          <IconButton label="Next week"><ChevronRightIcon className="size-5" /></IconButton>
          <IconButton label="More" variant="secondary"><MoreIcon /></IconButton>
          <IconButton label="Add" variant="primary"><PlusIcon /></IconButton>
          <IconButton label="Close" round size="sm"><CloseIcon /></IconButton>
        </Row>
      </Section>

      <Section title="Icons" note="Stroke icons in currentColor, 16px by default. Size them with className.">
        <Row>
          {Object.entries(ICONS).map(([name, Icon]) => (
            <span key={name} title={name} className="grid size-11 place-items-center rounded-xl ring-1 ring-rule ring-inset">
              <Icon className="size-5" />
            </span>
          ))}
        </Row>
      </Section>

      <Section title="Fields" note="Wrap a control in Field: it links the label, hint and error for screen readers. Outline on the page, filled on a surface.">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Email" hint="We only use it to sign you in." error={emailError} required>
            <Input type="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} />
          </Field>
          <Field label="Repeat">
            <Select defaultValue="weekly">
              <option value="daily">Every day</option>
              <option value="weekly">Every week</option>
              <option value="monthly">Every month</option>
            </Select>
          </Field>
          <Field label="Note" className="sm:col-span-2">
            <Textarea placeholder="Anything to remember" />
          </Field>
          <Surface className="grid gap-3 p-4 sm:col-span-2">
            <Field label="Filled, on a surface">
              <Input variant="filled" placeholder="Call the dentist fri 9am" />
            </Field>
            <Field label="Small" hideLabel>
              <Input size="sm" variant="filled" placeholder="Small, label hidden" />
            </Field>
          </Surface>
        </div>
      </Section>

      <Section title="Choices">
        <Row label="Checkbox">
          <Checkbox checked={checked} onCheckedChange={setChecked} label="Renew passport" />
          <Checkbox checked={!checked} onCheckedChange={(next) => setChecked(!next)} size="sm" label="Small, for dense rows" />
          <Checkbox checked onCheckedChange={() => {}} disabled label="Disabled" />
        </Row>
        <div className="max-w-sm">
          <Switch checked={switchOn} onCheckedChange={setSwitchOn} label="Reminders" description="A notification when a task is due." />
        </div>
        <Row label="Segmented control">
          <SegmentedControl label="View" value={view} onChange={setView} options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
        </Row>
        <Row label="Chips">
          {['open', 'done', 'important'].map((value) => (
            <Chip key={value} pressed={filter === value} onClick={() => setFilter(value)}>{value[0].toUpperCase() + value.slice(1)}</Chip>
          ))}
          <Chip icon={<PlusIcon className="size-3.5" />}>Action chip</Chip>
        </Row>
      </Section>

      <Section title="Status">
        <Row label="Badge">
          {TONES.map((tone) => <Badge key={tone} tone={tone}>{tone}</Badge>)}
          <Badge tone="warn">Moved 3×</Badge>
          <Badge icon={<BellIcon className="size-3" />}>09:30</Badge>
        </Row>
        <Row label="Dot">
          {TONES.map((tone) => <Dot key={tone} tone={tone} label={tone} />)}
        </Row>
        <Row label="Kbd, spinner">
          <span className="flex gap-1"><Kbd>⌘</Kbd><Kbd>K</Kbd></span>
          <Kbd>?</Kbd>
          <Spinner label="Loading" />
          <Spinner className="size-6 text-accent" />
        </Row>
      </Section>

      <Section title="Surfaces">
        <div className="grid gap-4 sm:grid-cols-2">
          <Surface className="p-5">
            <Heading size="subsection">Flat surface</Heading>
            <p className="mt-1 text-[14px] text-muted">A card on the page.</p>
          </Surface>
          <Surface elevation="floating" className="p-5">
            <Heading size="subsection">Floating surface</Heading>
            <p className="mt-1 text-[14px] text-muted">Menus, popovers, the drag preview.</p>
          </Surface>
          <Surface className="sm:col-span-2">
            <EmptyState title="Nothing planned for Friday" action={<Button size="sm" icon={<PlusIcon />}>Add a task</Button>}>
              Drag a task here or type one with "fri" in it.
            </EmptyState>
          </Surface>
        </div>
        <Divider />
      </Section>

      <Section title="Popover and menu" note="Escape closes and returns focus; arrow keys move between items.">
        <Row>
          <Popover trigger={(props) => <IconButton {...props} label="Open menu" variant="secondary"><MoreIcon /></IconButton>} align="start">
            <MenuLabel>This week</MenuLabel>
            <MenuItem icon={<CalendarIcon />}>Wrap up the week</MenuItem>
            <MenuItem shortcut="?">Keyboard shortcuts</MenuItem>
            <MenuItem shortcut="B">Backlog</MenuItem>
            <MenuSeparator />
            <MenuItem danger>Delete account</MenuItem>
          </Popover>
          <Popover
            trigger={(props) => <Button {...props}>Small form</Button>}
            align="start"
            className="w-72 p-4"
          >
            {(close) => (
              <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); close() }}>
                <Field label="Time"><Input type="time" variant="filled" defaultValue="09:00" /></Field>
                <Button type="submit" variant="primary">Set reminder</Button>
              </form>
            )}
          </Popover>
        </Row>
      </Section>

      <Section title="Dialog" note="Traps focus, Escape and backdrop close it, focus returns to the opener. busy blocks closing while a request runs.">
        <Row>
          <Button onClick={() => setDialog('info')}>Information</Button>
          <Button variant="danger" onClick={() => setDialog('confirm')}>Confirm a delete</Button>
          <Button onClick={() => setDialog('form')}>Form</Button>
        </Row>
        <Dialog
          open={dialog === 'info'}
          onClose={() => setDialog(null)}
          title="Keyboard shortcuts"
          footer={<Button variant="primary" onClick={() => setDialog(null)}>Got it</Button>}
        >
          <p className="text-[15px] text-muted">Press <Kbd>N</Kbd> to add a task and <Kbd>T</Kbd> to go to today.</p>
        </Dialog>
        <Dialog
          open={dialog === 'confirm'}
          onClose={() => setDialog(null)}
          title="Delete this task?"
          description="It is removed from every week. This cannot be undone."
          busy={busy}
          footer={
            <>
              <Button disabled={busy} onClick={() => setDialog(null)}>Cancel</Button>
              <Button
                variant="danger"
                loading={busy}
                onClick={() => {
                  setBusy(true)
                  window.setTimeout(() => { setBusy(false); setDialog(null) }, 1200)
                }}
              >
                Delete
              </Button>
            </>
          }
        />
        <Dialog
          open={dialog === 'form'}
          onClose={() => setDialog(null)}
          onSubmit={() => setDialog(null)}
          title="Rename week"
          footer={<><Button onClick={() => setDialog(null)}>Cancel</Button><Button type="submit" variant="primary">Save</Button></>}
        >
          <Field label="Name"><Input autoFocus defaultValue="Week 51" /></Field>
        </Dialog>
      </Section>

      <Section title="Toast" note="The look only. components/Toast.tsx places it and runs the timer.">
        <Row>
          {toastShown ? (
            <ToastCard message="Task deleted" action={{ label: 'Undo', run: () => {} }} onDismiss={() => setToastShown(false)} />
          ) : (
            <Button size="sm" onClick={() => setToastShown(true)}>Show again</Button>
          )}
        </Row>
      </Section>
    </div>
  )
}
