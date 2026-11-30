import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import {
  Compartment,
  EditorState,
  StateField,
  type Range,
} from "@codemirror/state";
import { Decoration, EditorView, keymap } from "@codemirror/view";
import { parser } from "@lezer/markdown";
import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";

// Style the source in place so editing prose never reserializes untouched Markdown.
function formatDocument(state: EditorState) {
  const source = state.doc.toString();
  const styles: Range<Decoration>[] = [];
  const markers: Range<Decoration>[] = [];
  const hide = (from: number, to: number) =>
    markers.push(Decoration.replace({}).range(from, to));
  parser.parse(source).iterate({
    enter({ name, from, to, node }) {
      if (name.startsWith("ATXHeading")) {
        const line = state.doc.lineAt(from);
        styles.push(
          Decoration.line({
            class: "threat-heading",
            attributes: {
              role: "heading",
              "aria-level": name.slice(-1),
            },
          }).range(line.from),
        );
      } else if (
        name === "HeaderMark" &&
        node.parent?.name.startsWith("ATXHeading")
      ) {
        hide(from, source[to] === " " ? to + 1 : to);
      } else if (
        name === "EmphasisMark" ||
        (name === "CodeMark" && node.parent?.name === "InlineCode")
      ) {
        hide(from, to);
      } else if (
        [
          "StrongEmphasis",
          "Emphasis",
          "InlineCode",
          "Link",
          "CodeText",
        ].includes(name)
      ) {
        styles.push(
          Decoration.mark({ class: "threat-" + name }).range(from, to),
        );
      }
    },
  });
  return {
    decorations: Decoration.set([...styles, ...markers], true),
    markers: Decoration.set(markers, true),
  };
}

const formattedMarkdown = StateField.define({
  create: formatDocument,
  update: (value, transaction) =>
    transaction.docChanged ? formatDocument(transaction.state) : value,
  provide: (field) => [
    EditorView.decorations.from(field, (format) => format.decorations),
    EditorView.atomicRanges.of((view) => view.state.field(field).markers),
  ],
});
const editability = new Compartment();

export function ThreatModelEditor({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView>(null);
  const [initialValue] = useState(value);
  const emitChange = useEffectEvent(onChange);
  useLayoutEffect(() => {
    const useCRLF =
      initialValue.includes("\r\n") &&
      !initialValue.replaceAll("\r\n", "").includes("\n");
    const view = new EditorView({
      parent: mount.current!,
      doc: initialValue,
      selection: {
        anchor: initialValue.match(/^#{1,6}[ \t]+/)?.[0].length ?? 0,
      },
      extensions: [
        formattedMarkdown,
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": "Threat model" }),
        editability.of([]),
        EditorState.changeFilter.of(
          (tr) =>
            !tr.docChanged ||
            tr.newDoc.length <= 100000 ||
            tr.newDoc.length < tr.startState.doc.length,
        ),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const source = update.state.doc.toString();
            emitChange(useCRLF ? source.replaceAll("\n", "\r\n") : source);
          }
        }),
      ],
    });
    editor.current = view;
    view.focus();
    return () => {
      editor.current = null;
      view.destroy();
    };
  }, [initialValue]);
  useLayoutEffect(() => {
    editor.current?.dispatch({
      effects: editability.reconfigure([
        EditorState.readOnly.of(disabled),
        EditorView.editable.of(!disabled),
      ]),
    });
  }, [disabled]);
  return (
    <div ref={mount} className="repository-context-body threat-model-editor" />
  );
}
