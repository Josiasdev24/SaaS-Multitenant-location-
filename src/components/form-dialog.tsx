import type { FormEvent, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BUTTON_CLASS, BUTTON_OUTLINE_CLASS, INPUT_CLASS } from "@/components/kit";
import type { Option } from "@/lib/labels";

export function FormDialog({
  open,
  onOpenChange,
  title,
  onSubmit,
  busy,
  submitLabel = "Enregistrer",
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  onSubmit: (form: FormData) => void;
  busy?: boolean;
  submitLabel?: string;
  children: ReactNode;
}) {
  function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSubmit(new FormData(e.currentTarget));
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handle} className="grid gap-4 md:grid-cols-2">
          {children}
          <div className="flex justify-end gap-2 md:col-span-2">
            <button
              type="button"
              className={BUTTON_OUTLINE_CLASS}
              onClick={() => onOpenChange(false)}
            >
              Annuler
            </button>
            <button type="submit" disabled={busy} className={BUTTON_CLASS}>
              {busy ? "Enregistrement…" : submitLabel}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TextField({
  label,
  name,
  wide,
  ...props
}: { label: string; name: string; wide?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={wide ? "md:col-span-2" : undefined}>
      <label htmlFor={name} className="label-caps">
        {label}
      </label>
      <input id={name} name={name} className={INPUT_CLASS} {...props} />
    </div>
  );
}

export function SelectField({
  label,
  name,
  options,
  wide,
  placeholder,
  ...props
}: {
  label: string;
  name: string;
  options: Option[];
  wide?: boolean;
  placeholder?: string;
} & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={wide ? "md:col-span-2" : undefined}>
      <label htmlFor={name} className="label-caps">
        {label}
      </label>
      <select id={name} name={name} className={INPUT_CLASS} {...props}>
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
