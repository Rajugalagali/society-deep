import { useState } from "react";
import { apiSend } from "../api";
import { useFetch } from "../utils";
import Icon from "../components/Icons";
import {
  Button, EmptyState, Field, Input, LoadingBlock, Modal, PageHeader, useToast,
} from "../components/UI";

const emptyForm = { code: "", name: "", active: false, rtl: false };

export default function Languages() {
  const toast = useToast();
  const { data, loading, reload } = useFetch("/api/languages");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirming, setConfirming] = useState(null);

  const languages = data?.languages || [];

  const patch = async (language, body, message) => {
    try {
      await apiSend(`/api/languages/${language.id}`, body, "PATCH");
      if (message) toast(message);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const remove = async () => {
    if (!confirming) return;
    try {
      await apiSend(`/api/languages/${confirming.id}`, null, "DELETE");
      toast(`${confirming.name} removed`);
      setConfirming(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="page languages-page">
      <PageHeader
        title="Language"
        description="Enable languages residents and staff can use in the console."
      >
        <Button icon="plus" onClick={() => setCreating(true)}>Add Language</Button>
      </PageHeader>

      <div className="lang-note">
        <strong>Note:</strong> Enabling a language will not automatically change the language. You must have translations available in that language for it to work properly.
      </div>

      {loading && !data ? (
        <LoadingBlock rows={6} />
      ) : !languages.length ? (
        <EmptyState icon="globe" title="No languages" description="Add a language to make it available on the platform." />
      ) : (
        <div className="lang-panel">
          <div className="table-wrap">
            <table className="lang-table">
              <thead>
                <tr>
                  <th>Language code</th>
                  <th>Language name</th>
                  <th>Active</th>
                  <th>RTL</th>
                  <th className="right">Action</th>
                </tr>
              </thead>
              <tbody>
                {languages.map((language) => (
                  <tr key={language.id}>
                    <td>
                      <span className="lang-code">
                        <span className="lang-flag" aria-hidden="true">{language.flag}</span>
                        {language.code}
                      </span>
                    </td>
                    <td>{language.name}</td>
                    <td>
                      {language.default ? (
                        <span className="lang-default">Default Language</span>
                      ) : (
                        <input
                          type="checkbox"
                          checked={Boolean(language.active)}
                          onChange={() => patch(language, { active: !language.active })}
                          aria-label={`Active ${language.name}`}
                        />
                      )}
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        checked={Boolean(language.rtl)}
                        disabled={language.default}
                        onChange={() => patch(language, { rtl: !language.rtl })}
                        aria-label={`RTL ${language.name}`}
                      />
                    </td>
                    <td className="right">
                      {language.default ? (
                        <span className="lang-default">Default Language</span>
                      ) : (
                        <div className="lang-actions">
                          <button type="button" className="lang-update" onClick={() => setEditing(language)}>
                            <Icon name="edit" size={14} />
                            Update
                          </button>
                          <button
                            type="button"
                            className="lang-delete"
                            onClick={() => setConfirming(language)}
                            aria-label={`Delete ${language.name}`}
                          >
                            <Icon name="trash" size={14} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(creating || editing) && (
        <LanguageModal
          language={editing}
          onClose={() => { setCreating(false); setEditing(null); }}
          onDone={(message) => {
            toast(message);
            setCreating(false);
            setEditing(null);
            reload(true);
          }}
        />
      )}

      <Modal
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Remove language"
        subtitle="This language will no longer be available on the platform."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="dark" icon="trash" onClick={remove}>Remove</Button>
          </>
        }
      >
        <p className="confirm-copy">Remove <strong>{confirming?.name}</strong> ({confirming?.code})?</p>
      </Modal>
    </div>
  );
}

function LanguageModal({ language, onClose, onDone }) {
  const toast = useToast();
  const editing = Boolean(language);
  const [form, setForm] = useState({
    code: language?.code || emptyForm.code,
    name: language?.name || emptyForm.name,
    active: language ? Boolean(language.active) : emptyForm.active,
    rtl: language ? Boolean(language.rtl) : emptyForm.rtl,
  });
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };

  const submit = async () => {
    if (!form.code.trim()) return toast("Language code is required", "error");
    if (!form.name.trim()) return toast("Language name is required", "error");
    setSaving(true);
    try {
      const payload = {
        code: form.code.trim().toLowerCase(),
        name: form.name.trim(),
        active: form.active,
        rtl: form.rtl,
      };
      if (editing) await apiSend(`/api/languages/${language.id}`, payload, "PATCH");
      else await apiSend("/api/languages", payload);
      onDone(editing ? "Language updated" : "Language added");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? "Update Language" : "Add Language"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={saving || !form.code.trim() || !form.name.trim()}>
            {saving ? (editing ? "Saving…" : "Adding…") : (editing ? "Save" : "Add")}
          </Button>
        </>
      }
    >
      <div className="lang-form">
        <Field label="Language code">
          <Input
            placeholder="e.g. en, hi, mr"
            value={form.code}
            onChange={set("code")}
            disabled={editing}
          />
        </Field>
        <Field label="Language name">
          <Input placeholder="e.g. English" value={form.name} onChange={set("name")} />
        </Field>
        <label className="check-row">
          <input type="checkbox" checked={form.active} onChange={set("active")} />
          <span>Active</span>
        </label>
        <label className="check-row">
          <input type="checkbox" checked={form.rtl} onChange={set("rtl")} />
          <span>Right-to-left (RTL)</span>
        </label>
      </div>
    </Modal>
  );
}
