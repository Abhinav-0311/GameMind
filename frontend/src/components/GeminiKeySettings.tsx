"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";

export default function GeminiKeySettings({ configured, onChange }: {
  configured: boolean;
  onChange: (configured: boolean) => void;
}) {
  const [key, setKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function update(value: string | null) {
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.updateGeminiKey(value);
      setKey("");
      onChange(value !== null);
      setNotice(value === null ? "Key removed." : "Key saved. Starting a Design Agent run uses your Gemini quota.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update your Gemini key.");
    } finally {
      setSaving(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void update(key.trim());
  }

  return (
    <section className="panel mb-6 rounded-3xl p-6" aria-labelledby="gemini-key-heading">
      <h2 id="gemini-key-heading" className="text-xl font-semibold">Your Gemini API key</h2>
      <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">
        {configured ? "Your account has a saved key." : "Add a key to run Gemini in Design Agent."}
        {" "}Saving a key makes no model requests.
      </p>
      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={save}>
        <label className="grid w-full max-w-sm gap-1 text-sm font-medium">
          {configured ? "Replacement key" : "API key"}
          <input
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
            type="password"
            autoComplete="off"
            minLength={20}
            maxLength={512}
            required
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
        </label>
        <button className="btn-primary" type="submit" disabled={!key.trim() || saving}>
          {saving ? "Updating…" : "Save key"}
        </button>
        {configured && <button className="btn-secondary" type="button" disabled={saving} onClick={() => void update(null)}>
          Remove key
        </button>}
      </form>
      {notice && <p role="status" className="mt-3 text-sm">{notice}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-[var(--danger-text)]">{error}</p>}
    </section>
  );
}
