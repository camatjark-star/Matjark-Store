"use client";

import { createContext, useContext, useMemo, useState, type FormEvent, type ReactNode } from "react";

type DeleteAction = (formData: FormData) => void | Promise<void>;
type SelectionContextValue = {
  selected: Set<string>;
  toggle: (id: string) => void;
};

const SelectionContext = createContext<SelectionContextValue | null>(null);

export function AdminBulkDeleteSelection({
  children,
  ids,
  idFieldName,
  itemLabel,
  allButtonLabel,
  allowDeleteAll,
  selectedAction,
  deleteAllAction,
  selectedConfirmationTemplate,
  deleteAllConfirmation,
  safetyNote,
}: {
  children: ReactNode;
  ids: string[];
  idFieldName: string;
  itemLabel: string;
  allButtonLabel: string;
  allowDeleteAll: boolean;
  selectedAction: DeleteAction;
  deleteAllAction: DeleteAction;
  selectedConfirmationTemplate: string;
  deleteAllConfirmation: string;
  safetyNote: string;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const value = useMemo<SelectionContextValue>(() => ({
    selected,
    toggle: (id) => setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    }),
  }), [selected]);
  const selectedIds = [...selected].filter((id) => ids.includes(id));

  function togglePage(checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  function confirmSelected(event: FormEvent<HTMLFormElement>) {
    const confirmation = selectedConfirmationTemplate.replace("{count}", String(selectedIds.length));
    if (!window.confirm(confirmation)) event.preventDefault();
  }

  function confirmAll(event: FormEvent<HTMLFormElement>) {
    if (window.prompt(`هذا الإجراء يشمل جميع ${itemLabel} في النظام. اكتب «${deleteAllConfirmation}» للتأكيد.`) !== deleteAllConfirmation) {
      event.preventDefault();
    }
  }

  if (!ids.length && !allowDeleteAll) return <>{children}</>;

  return (
    <SelectionContext.Provider value={value}>
      <section className="mt-4 rounded-2xl border border-[var(--line)] p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {ids.length ? (
            <label className="flex items-center gap-2 text-sm font-bold">
              <input
                type="checkbox"
                checked={ids.every((id) => selected.has(id))}
                onChange={(event) => togglePage(event.currentTarget.checked)}
              />
              تحديد عناصر الصفحة الحالية
            </label>
          ) : <span className="text-sm text-[var(--muted)]">لا توجد عناصر في هذه الصفحة.</span>}
          <div className="flex flex-wrap gap-2">
            {ids.length ? (
              <form action={selectedAction} onSubmit={confirmSelected}>
                {selectedIds.map((id) => <input key={id} type="hidden" name={idFieldName} value={id} />)}
                <button
                  disabled={!selectedIds.length}
                  className="rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  حذف المحدد ({selectedIds.length})
                </button>
              </form>
            ) : null}
            {allowDeleteAll ? (
              <form action={deleteAllAction} onSubmit={confirmAll}>
                <input type="hidden" name="delete_all" value="true" />
                <button className="rounded-lg bg-red-700 px-3 py-2 text-sm font-bold text-white">{allButtonLabel}</button>
              </form>
            ) : null}
          </div>
        </div>
        <p className="mt-2 text-xs text-[var(--muted)]">{safetyNote}</p>
      </section>
      {children}
    </SelectionContext.Provider>
  );
}

export function AdminBulkDeleteCheckbox({ id }: { id: string }) {
  const selection = useContext(SelectionContext);
  if (!selection) throw new Error("Bulk deletion checkbox must be inside AdminBulkDeleteSelection.");
  return (
    <input
      type="checkbox"
      aria-label="تحديد العنصر"
      checked={selection.selected.has(id)}
      onChange={() => selection.toggle(id)}
      className="h-4 w-4 shrink-0"
    />
  );
}
