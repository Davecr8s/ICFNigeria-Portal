'use client';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button } from '@/ui/button';
import { Field } from '@/ui/field';
import { Icon } from '@/ui/icons';
import { completeLink, longestLink, readLink } from '@/website/pages/links';
import type { Doc } from '@/website/pages/rich';
import { tidyPaste } from './paste';

/** The formatting that `src/website/pages/rich.ts` allows, and nothing else. */
const extensions = [
  StarterKit.configure({
    heading: { levels: [3, 4] },
    code: false,
    codeBlock: false,
    horizontalRule: false,
    strike: false,
    underline: false,
    dropcursor: false,
    gapcursor: false,
    trailingNode: false,
    link: {
      openOnClick: false,
      autolink: false,
      isAllowedUri: (address) => readLink(address) !== undefined,
      HTMLAttributes: { target: null, rel: null },
    },
  }),
];

/** One box to write in, with its own row of buttons that stays in view while the text is long. */
export function RichField({
  id,
  label,
  hint,
  error,
  value,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  value: Doc;
  onChange: (value: Doc) => void;
}) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  const editor = useEditor({
    extensions,
    content: value,
    // The security policy allows no styles from scripts: they are in the stylesheet of the website.
    injectCSS: false,
    immediatelyRender: false,
    editorProps: {
      transformPastedHTML: tidyPaste,
      attributes: () => ({
        id,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': `${id}-label`,
        class: 'website-writing',
      }),
    },
    // A plain copy: React does not send the editor's own objects, which have no prototype, to the server.
    onUpdate: ({ editor: changed }) =>
      onChange(JSON.parse(JSON.stringify(changed.getJSON())) as Doc),
  });
  return (
    <div className="grid gap-1.5">
      <span
        id={`${id}-label`}
        className="text-ink font-semibold"
        onClick={() => editor?.commands.focus()}
      >
        {label}
      </span>
      {hint && (
        <p id={`${id}-hint`} className="text-muted text-sm">
          {hint}
        </p>
      )}
      <div
        role="group"
        aria-labelledby={`${id}-label`}
        aria-describedby={describedBy || undefined}
        className={`rounded-control border bg-white ${error ? 'border-danger border-2' : 'border-control'}`}
      >
        {editor ? <Toolbar editor={editor} writing={id} /> : <div className="min-h-13" />}
        <EditorContent editor={editor} />
      </div>
      {error && (
        <p
          id={`${id}-error`}
          className="text-danger flex items-start gap-1.5 text-sm font-semibold"
        >
          <Icon name="warning" />
          {error}
        </p>
      )}
    </div>
  );
}

const draw = (path: string) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="size-5"
  >
    <path d={path} />
  </svg>
);

type Tool = {
  name: string;
  sign: ReactNode;
  on?: boolean;
  off?: boolean;
  run: () => void;
};

function Toolbar({ editor, writing }: { editor: Editor; writing: string }) {
  const [linking, setLinking] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const state = useEditorState({
    editor,
    selector: ({ editor: now }) => ({
      heading: now.isActive('heading', { level: 3 }),
      small: now.isActive('heading', { level: 4 }),
      bold: now.isActive('bold'),
      italic: now.isActive('italic'),
      bullets: now.isActive('bulletList'),
      numbers: now.isActive('orderedList'),
      quote: now.isActive('blockquote'),
      link: now.isActive('link'),
      // Not everywhere: a point of a list cannot be a heading or hold a quote.
      mayHead: now.can().toggleHeading({ level: 3 }),
      mayQuote: now.can().toggleBlockquote(),
      undo: now.can().undo(),
      redo: now.can().redo(),
    }),
  });
  const chain = () => editor.chain().focus();
  const tools: Tool[] = [
    {
      name: 'Heading',
      sign: <span className="font-display text-lg font-bold">H</span>,
      on: state.heading,
      off: !state.mayHead,
      run: () => chain().toggleHeading({ level: 3 }).run(),
    },
    {
      name: 'Small heading',
      sign: <span className="font-display text-sm font-bold">H</span>,
      on: state.small,
      off: !state.mayHead,
      run: () => chain().toggleHeading({ level: 4 }).run(),
    },
    {
      name: 'Bold',
      sign: <strong className="text-lg">B</strong>,
      on: state.bold,
      run: () => chain().toggleBold().run(),
    },
    {
      name: 'Italic',
      sign: <em className="text-lg font-semibold">I</em>,
      on: state.italic,
      run: () => chain().toggleItalic().run(),
    },
    {
      name: 'List with dots',
      sign: draw('M8 5h9M8 10h9M8 15h9M3.5 5h.01M3.5 10h.01M3.5 15h.01'),
      on: state.bullets,
      run: () => chain().toggleBulletList().run(),
    },
    {
      name: 'List with numbers',
      sign: draw('M9 5h8M9 10h8M9 15h8M3 4l1.2-.8V8M2.8 12h2.4l-2.4 4h2.6'),
      on: state.numbers,
      run: () => chain().toggleOrderedList().run(),
    },
    {
      name: 'Quote',
      sign: draw('M3 4v12M8 6h9M8 10h9M8 14h5'),
      on: state.quote,
      off: !state.mayQuote,
      run: () => chain().toggleBlockquote().run(),
    },
    {
      name: 'Link',
      sign: draw(
        'M8.5 11.5a3 3 0 004.3 0l2.8-2.8a3 3 0 00-4.3-4.3L10 5.7M11.5 8.5a3 3 0 00-4.3 0l-2.8 2.8a3 3 0 004.3 4.3l1.3-1.3',
      ),
      on: state.link,
      run: () => setLinking(true),
    },
    {
      name: 'Undo',
      sign: draw('M7 4L3 8l4 4M3 8h8.5a4.5 4.5 0 010 9H8'),
      off: !state.undo,
      run: () => chain().undo().run(),
    },
    {
      name: 'Redo',
      sign: draw('M13 4l4 4-4 4M17 8H8.5a4.5 4.5 0 000 9H12'),
      off: !state.redo,
      run: () => chain().redo().run(),
    },
  ];

  /** One stop for the Tab key. The arrows move inside, as in any toolbar. */
  function move(event: KeyboardEvent) {
    const to = {
      ArrowRight: (current + 1) % tools.length,
      ArrowLeft: (current + tools.length - 1) % tools.length,
      Home: 0,
      End: tools.length - 1,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setCurrent(to);
    row.current?.querySelectorAll('button')[to]?.focus();
  }

  return (
    <div className="website-tools border-line rounded-t-control border-b bg-white">
      <div
        ref={row}
        role="toolbar"
        aria-label="Formatting"
        aria-controls={writing}
        onKeyDown={move}
        className="flex flex-wrap gap-1 p-1"
      >
        {tools.map(({ name, sign, on, off, run }, index) => (
          <button
            key={name}
            type="button"
            title={name}
            aria-label={name}
            aria-pressed={on}
            aria-disabled={off || undefined}
            tabIndex={index === current ? 0 : -1}
            // Keeps the selected words selected.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setCurrent(index);
              if (!off) run();
            }}
            className="rounded-control text-ink hover:bg-line aria-pressed:bg-ink aria-disabled:text-control grid size-11 place-items-center aria-pressed:text-white"
          >
            {sign}
          </button>
        ))}
      </div>
      {linking && (
        <LinkRow
          editor={editor}
          close={() => {
            setLinking(false);
            editor.commands.focus();
          }}
        />
      )}
    </div>
  );
}

function LinkRow({ editor, close }: { editor: Editor; close: () => void }) {
  const id = useId();
  const before = (editor.getAttributes('link').href as string | undefined) ?? '';
  const [typed, setTyped] = useState(before);
  const [wrong, setWrong] = useState(false);

  function apply() {
    const href = readLink(completeLink(typed));
    if (!href) return setWrong(true);
    if (!before && editor.state.selection.empty)
      editor.commands.insertContent({
        type: 'text',
        text: typed.trim(),
        marks: [{ type: 'link', attrs: { href } }],
      });
    else editor.chain().extendMarkRange('link').setLink({ href }).run();
    close();
  }

  return (
    <div
      role="group"
      aria-label="Link"
      className="border-line grid gap-3 border-t p-3"
      onKeyDown={(event) => {
        if (event.key === 'Escape') close();
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
          event.preventDefault();
          apply();
        }
      }}
    >
      <Field
        id={id}
        label="Where the link leads"
        hint="A page of this website such as /events, an address with https://, or an email address."
        error={
          wrong ? 'This address cannot be used. Check it, and use https and not http.' : undefined
        }
        value={typed}
        maxLength={longestLink}
        autoComplete="off"
        spellCheck={false}
        autoFocus
        onChange={(event) => setTyped(event.target.value)}
      />
      <div className="flex flex-wrap gap-3">
        <Button onClick={apply}>Set link</Button>
        {before && (
          <Button
            variant="secondary"
            onClick={() => {
              editor.chain().extendMarkRange('link').unsetLink().run();
              close();
            }}
          >
            Remove link
          </Button>
        )}
        <Button variant="secondary" onClick={close}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
