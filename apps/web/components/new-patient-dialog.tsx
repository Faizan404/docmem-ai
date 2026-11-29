"use client";

import type { Patient, Sex } from "@docmem/shared-types";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button, Field, Input } from "@/components/ui/primitives";
import { errorMessage, useCreatePatientMutation } from "@/store/api";

const SEXES: { value: Sex; label: string }[] = [
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
  { value: "other", label: "Other" },
];

export function NewPatientDialog({
  open,
  onClose,
  onCreated,
  initialName = "",
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (p: Patient) => void;
  initialName?: string;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="New patient" description="Name and phone number are enough to start a visit.">
      {open && <Form onClose={onClose} onCreated={onCreated} initialName={initialName} />}
    </Dialog>
  );
}

function Form({
  onClose,
  onCreated,
  initialName,
}: {
  onClose: () => void;
  onCreated: (p: Patient) => void;
  initialName: string;
}) {
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState("");
  const [age, setAge] = useState("");
  const [sex, setSex] = useState<Sex | null>(null);
  const [allergies, setAllergies] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [createPatient, { isLoading: busy }] = useCreatePatientMutation();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const p = await createPatient({
        name,
        phone,
        age: age ? Number(age) : null,
        sex,
        allergies: allergies
          .split(",")
          .map((a) => a.trim())
          .filter(Boolean),
      }).unwrap();
      onCreated(p);
    } catch (err) {
      setError(errorMessage(err, "Couldn't save the patient. Try again."));
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="Full name">
        {(p) => <Input {...p} autoFocus value={name} onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Field label="Phone number" hint="Used to send the patient their prescription on WhatsApp.">
        {(p) => (
          <Input {...p} type="tel" inputMode="tel" placeholder="0300 1234567" value={phone} onChange={(e) => setPhone(e.target.value)} />
        )}
      </Field>
      <div className="grid grid-cols-[7rem_1fr] gap-4">
        <Field label="Age">
          {(p) => (
            <Input {...p} inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, "").slice(0, 3))} />
          )}
        </Field>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-semibold">Sex</legend>
          <div className="flex h-11 rounded-field border border-rule-strong bg-sheet p-1">
            {SEXES.map((s) => (
              <label
                key={s.value}
                className="flex flex-1 cursor-pointer items-center justify-center rounded-[6px] text-sm font-semibold text-ink-soft has-checked:bg-pen-wash has-checked:text-pen has-focus-visible:outline-2 has-focus-visible:outline-pen"
              >
                <input
                  type="radio"
                  name="sex"
                  className="sr-only"
                  checked={sex === s.value}
                  onChange={() => setSex(s.value)}
                />
                {s.label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <Field label="Known allergies" hint="Separate with commas. Leave empty if none.">
        {(p) => <Input {...p} placeholder="Penicillin, Sulfa" value={allergies} onChange={(e) => setAllergies(e.target.value)} />}
      </Field>
      {error && (
        <p role="alert" className="rounded-field bg-critical-wash px-3.5 py-2.5 text-sm text-critical">
          {error}
        </p>
      )}
      <div className="mt-2 flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" busy={busy} disabled={busy}>
          Add patient
        </Button>
      </div>
    </form>
  );
}
