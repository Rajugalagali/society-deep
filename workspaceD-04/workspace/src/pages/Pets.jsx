import { useMemo, useState } from "react";
import { apiSend } from "../api";
import { downloadCsv, fmtDate, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Avatar, Badge, Button, Card, Drawer, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, Select, StatCard, Tabs, useToast,
} from "../components/UI";

const SPECIES = ["Dog", "Cat", "Bird", "Other"];
const SPECIES_ICON = { Dog: "paw", Cat: "paw", Bird: "send", Other: "sparkles" };
const STATE_TONE = { Overdue: "red", "Due soon": "amber", "Up to date": "green", "None recorded": "gray", None: "gray" };

const emptyForm = {
  ownerId: "",
  name: "",
  species: "Dog",
  breed: "",
  colour: "",
  dob: "",
  regNo: "",
  microchip: "",
  photoUrl: "",
  neutered: false,
  notes: "",
  status: "Active",
};

const emptyVaccination = { name: "", date: "", nextDue: "", vet: "" };

export default function Pets() {
  const { role } = useRole();
  const toast = useToast();
  const [tab, setTab] = useState("Active");
  const [query, setQuery] = useState("");
  const [species, setSpecies] = useState("All");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [vaccinating, setVaccinating] = useState(false);
  const [vaccination, setVaccination] = useState(emptyVaccination);
  const { data, loading, reload } = useFetch("/api/pets");

  const pets = data?.pets || [];
  const owners = data?.owners || [];
  const summary = data?.summary || { total: 0, active: 0, dogs: 0, cats: 0, birds: 0, other: 0, dueSoon: 0, overdue: 0, vaccinated: 0 };
  const canManage = ["admin", "chairman"].includes(role.key);
  const canVaccinate = ["admin", "chairman"].includes(role.key);
  const isResident = ["resident", "tenant"].includes(role.key);

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    return pets.filter((pet) => {
      const matchTab = tab === "All" || (tab === "Active" ? pet.status === "Active" : true);
      const matchSpecies = species === "All" || pet.species === species;
      const matchSearch =
        !search ||
        `${pet.name} ${pet.ownerName} ${pet.unit} ${pet.breed} ${pet.colour} ${pet.regNo} ${pet.microchip}`
          .toLowerCase()
          .includes(search);
      return matchTab && matchSpecies && matchSearch;
    });
  }, [pets, tab, species, query]);

  const activeCount = summary.active;
  const openCreate = () => {
    setForm({ ...emptyForm, ownerId: isResident ? role.memberId || "" : "" });
    setCreating(true);
  };

  const openEdit = (pet) => {
    setForm({
      ownerId: pet.ownerId || "",
      name: pet.name || "",
      species: pet.species || "Dog",
      breed: pet.breed || "",
      colour: pet.colour || "",
      dob: pet.dob || "",
      regNo: pet.regNo || "",
      microchip: pet.microchip || "",
      photoUrl: pet.photoUrl || "",
      neutered: Boolean(pet.neutered),
      notes: pet.notes || "",
      status: pet.status || "Active",
    });
    setEditing(pet);
  };

  const savePet = async (event) => {
    event.preventDefault();
    if (!form.ownerId) return toast("Select the owner", "error");
    if (!form.name.trim()) return toast("Enter the pet name", "error");
    try {
      if (editing) {
        const updated = await apiSend(`/api/pets/${editing.id}`, form, "PATCH");
        toast(`${form.name} updated`);
        setEditing(null);
        setDetail((current) => (current && current.id === updated.id ? updated : current));
      } else {
        await apiSend("/api/pets", form);
        toast(`${form.name} registered`);
        setCreating(false);
      }
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const removePet = async (pet) => {
    try {
      await apiSend(`/api/pets/${pet.id}`, {}, "DELETE");
      toast(`${pet.name} deregistered`);
      if (detail?.id === pet.id) setDetail(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const openVaccination = () => {
    const next = new Date();
    next.setFullYear(next.getFullYear() + 1);
    setVaccination({ ...emptyVaccination, nextDue: next.toISOString().slice(0, 10) });
    setVaccinating(true);
  };

  const recordVaccination = async (event) => {
    event.preventDefault();
    if (!vaccination.name.trim()) return toast("Enter the vaccine name", "error");
    if (!vaccination.date) return toast("Select the vaccination date", "error");
    try {
      const updated = await apiSend(`/api/pets/${detail.id}/vaccinations`, vaccination);
      toast(`Vaccination recorded for ${detail.name}`);
      setVaccinating(false);
      setDetail(updated);
      setVaccination(emptyVaccination);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const removeVaccination = async (vacId) => {
    try {
      const updated = await apiSend(`/api/pets/${detail.id}/vaccinations/${vacId}`, {}, "DELETE");
      toast("Vaccination record removed");
      setDetail(updated);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const exportPets = () =>
    downloadCsv(
      "society-pets.csv",
      pets.map((pet) => ({
        "Pet name": pet.name,
        Species: pet.species,
        Breed: pet.breed,
        Colour: pet.colour,
        Age: pet.ageYears === null ? "" : `${pet.ageYears} yrs`,
        "Date of birth": pet.dob,
        Owner: pet.ownerName,
        Unit: pet.unit,
        "Registration no": pet.regNo,
        Microchip: pet.microchip,
        Neutered: pet.neutered ? "Yes" : "No",
        Status: pet.status,
      }))
    );

  const exportVaccinations = () =>
    downloadCsv(
      "society-pet-vaccinations.csv",
      pets.flatMap((pet) =>
        pet.vaccinations.length
          ? pet.vaccinations.map((v) => ({
              "Pet name": pet.name,
              Species: pet.species,
              Owner: pet.ownerName,
              Unit: pet.unit,
              Vaccine: v.name,
              "Given on": v.date,
              "Next due": v.nextDue,
              Vet: v.vet,
              State: v.state,
            }))
          : [
              {
                "Pet name": pet.name,
                Species: pet.species,
                Owner: pet.ownerName,
                Unit: pet.unit,
                Vaccine: "None recorded",
                "Given on": "",
                "Next due": "",
                Vet: "",
                State: "None recorded",
              },
            ]
      )
    );

  const importCsv = () => {
    downloadCsv("pet-import-template.csv", [
      {
        "Pet name": "Bruno",
        Species: "Dog",
        Breed: "Labrador",
        Colour: "Golden",
        "Date of birth": "2024-10-25",
        Owner: "Arjun Chopra",
        Unit: "A-203",
        "Registration no": "",
        Microchip: "",
        Neutered: "Yes",
      },
    ]);
    toast("Import template downloaded — fill it and share with the office");
  };

  const petForm = (
    <form id="pet-form" className="form-grid" onSubmit={savePet}>
      <Field label="Owner" className="span-2">
        <Select value={form.ownerId} onChange={(e) => setForm({ ...form, ownerId: e.target.value })} disabled={isResident} required>
          <option value="">Select an owner…</option>
          {owners.map((owner) => (
            <option key={owner.id} value={owner.id}>{owner.name} · {owner.unit}</option>
          ))}
        </Select>
      </Field>
      <Field label="Pet name">
        <Input placeholder="e.g. Bruno" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
      </Field>
      <Field label="Species">
        <Select value={form.species} onChange={(e) => setForm({ ...form, species: e.target.value })}>
          {SPECIES.map((item) => <option key={item}>{item}</option>)}
        </Select>
      </Field>
      <Field label="Breed">
        <Input placeholder="e.g. Labrador" value={form.breed} onChange={(e) => setForm({ ...form, breed: e.target.value })} />
      </Field>
      <Field label="Colour">
        <Input placeholder="e.g. Golden" value={form.colour} onChange={(e) => setForm({ ...form, colour: e.target.value })} />
      </Field>
      <Field label="Date of birth">
        <Input type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />
      </Field>
      <Field label="Registration no.">
        <Input placeholder="Auto-generated if blank" value={form.regNo} onChange={(e) => setForm({ ...form, regNo: e.target.value })} />
      </Field>
      <Field label="Microchip no." className="span-2">
        <Input placeholder="15-digit ISO 11784 number" value={form.microchip} onChange={(e) => setForm({ ...form, microchip: e.target.value })} />
      </Field>
      <Field label="Photo URL" className="span-2">
        <Input placeholder="https://…" value={form.photoUrl} onChange={(e) => setForm({ ...form, photoUrl: e.target.value })} />
      </Field>
      <div className="span-2 pet-toggles">
        <label className="poll-toggle">
          <input type="checkbox" checked={form.neutered} onChange={(e) => setForm({ ...form, neutered: e.target.checked })} />
          <span>Neutered / spayed</span>
        </label>
        {editing && (
          <label className="poll-toggle">
            <input
              type="checkbox"
              checked={form.status === "Inactive"}
              onChange={(e) => setForm({ ...form, status: e.target.checked ? "Inactive" : "Active" })}
            />
            <span>Mark inactive (moved out / deceased)</span>
          </label>
        )}
      </div>
    </form>
  );

  return (
    <div className="page">
      <PageHeader
        eyebrow="Community care"
        title="Pets"
        description="Register resident pets and keep vaccinations up to date."
      >
        <div className="page-head-actions">
          <Button variant="outline" icon="download" onClick={exportPets}>Export pets</Button>
          <Button variant="outline" icon="download" onClick={exportVaccinations}>Export vaccinations</Button>
          {canManage && <Button variant="outline" icon="download" onClick={importCsv}>Import CSV</Button>}
          {(canManage || isResident) && <Button icon="plus" onClick={openCreate}>Register pet</Button>}
        </div>
      </PageHeader>

      <div className="pet-stats">
        <StatCard label="Total pets" value={summary.total} tone="green" icon="paw" sub={`${activeCount} active`} />
        <StatCard label="Dogs" value={summary.dogs} tone="blue" icon="paw" />
        <StatCard label="Cats" value={summary.cats} tone="violet" icon="paw" />
        <StatCard label="Birds" value={summary.birds} tone="amber" icon="send" />
        <StatCard label="Other" value={summary.other} tone="gray" icon="sparkles" />
        <StatCard label="Due (30 days)" value={summary.dueSoon} tone="amber" icon="clock" />
        <StatCard label="Overdue" value={summary.overdue} tone="red" icon="alert" />
      </div>

      <Card bodyClass="flush">
        <div className="toolbar toolbar-wrap">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { key: "Active", label: "Active", count: activeCount },
              { key: "All", label: "All pets", count: summary.total },
            ]}
          />
          <div className="pet-filters">
            <label className="search-inline">
              <Icon name="search" size={15} />
              <input
                className="search-input"
                placeholder="Search pets or owners"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <Select value={species} onChange={(e) => setSpecies(e.target.value)} className="pet-species-filter">
              <option value="All">All species</option>
              {SPECIES.map((item) => <option key={item}>{item}</option>)}
            </Select>
          </div>
        </div>

        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={6} /></div>
        ) : !visible.length ? (
          <EmptyState icon="paw" title="No pets here" description="Registered pets matching this view will appear here." />
        ) : (
          <div className="table-wrap">
            <table className="table table-hover pet-table">
              <thead>
                <tr>
                  <th>Pet</th>
                  <th>Owner</th>
                  <th>Breed · Colour</th>
                  <th>Age</th>
                  <th>Reg. no.</th>
                  <th>Next vaccination</th>
                  <th>Status</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((pet) => (
                  <tr key={pet.id} onClick={() => setDetail(pet)} className="pet-row">
                    <td>
                      <div className="pet-name-cell">
                        <span className="pet-badge">
                          <Icon name={SPECIES_ICON[pet.species] || "paw"} size={16} />
                        </span>
                        <div>
                          <strong>{pet.name}</strong>
                          <span className="muted small">{pet.species}{pet.neutered ? " · Neutered" : ""}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="pet-owner-cell">
                        <Avatar name={pet.ownerName} size={26} />
                        <div>
                          <span>{pet.ownerName}</span>
                          <span className="muted small">{pet.unit}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span>{pet.breed || "—"}</span>
                      {pet.colour && <span className="muted small"> · {pet.colour}</span>}
                    </td>
                    <td className="pet-age-cell">
                      {pet.ageYears === null ? "—" : `${pet.ageYears} yrs`}
                      {pet.dob && <span className="muted small"> ({pet.dob})</span>}
                    </td>
                    <td className="mono small pet-nowrap">{pet.regNo}</td>
                    <td>
                      {pet.nextVaccination ? (
                        <div className="pet-vacc-cell">
                          <span className={pet.vaccineState === "Overdue" ? "text-red" : pet.vaccineState === "Due soon" ? "text-amber" : ""}>
                            {pet.vaccineState === "Overdue" ? `Was due ${fmtDate(pet.nextVaccination.nextDue)}` : fmtDate(pet.nextVaccination.nextDue)}
                          </span>
                          <Badge tone={STATE_TONE[pet.vaccineState]} dot>{pet.vaccineState}</Badge>
                        </div>
                      ) : (
                        <div className="pet-vacc-cell">
                          <span className="muted">None recorded</span>
                          {pet.overdueCount > 0 && <Badge tone="red" dot>Overdue</Badge>}
                        </div>
                      )}
                    </td>
                    <td><Badge tone={pet.status === "Active" ? "green" : "gray"}>{pet.status}</Badge></td>
                    <td className="right">
                      {canManage && (
                        <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                          <button className="icon-btn" onClick={() => openEdit(pet)} aria-label={`Edit ${pet.name}`}>
                            <Icon name="settings" size={16} />
                          </button>
                          <button className="icon-btn" onClick={() => removePet(pet)} aria-label={`Remove ${pet.name}`}>
                            <Icon name="close" size={16} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={creating || Boolean(editing)}
        onClose={() => { setCreating(false); setEditing(null); }}
        title={editing ? `Edit ${editing.name}` : "Register pet"}
        subtitle={editing ? "Update this pet's register entry." : "Add a resident pet to the society register."}
        footer={
          <>
            <Button variant="ghost" onClick={() => { setCreating(false); setEditing(null); }}>Cancel</Button>
            <Button type="submit" form="pet-form">{editing ? "Save changes" : "Register pet"}</Button>
          </>
        }
      >
        {petForm}
      </Modal>

      <Drawer
        open={Boolean(detail) && !creating && !editing}
        onClose={() => setDetail(null)}
        title={detail?.name}
        subtitle={detail ? `${detail.species} · ${detail.regNo}` : ""}
      >
        {detail && (
          <div className="pet-detail">
            <div className="pet-detail-head">
              <span className="pet-badge pet-badge-lg">
                <Icon name={SPECIES_ICON[detail.species] || "paw"} size={22} />
              </span>
              <div>
                <h3>{detail.name}</h3>
                <p className="muted small">
                  {[detail.breed, detail.colour].filter(Boolean).join(" · ") || "Breed not recorded"}
                </p>
              </div>
              <Badge tone={STATE_TONE[detail.vaccineState]} dot>{detail.vaccineState}</Badge>
            </div>

            <dl className="detail-grid">
              <div><dt>Owner</dt><dd>{detail.ownerName}</dd></div>
              <div><dt>Unit</dt><dd>{detail.unit || "—"}</dd></div>
              <div><dt>Date of birth</dt><dd>{detail.dob ? fmtDate(detail.dob) : "—"}</dd></div>
              <div><dt>Age</dt><dd>{detail.ageYears === null ? "—" : `${detail.ageYears} yrs`}</dd></div>
              <div><dt>Registration no.</dt><dd className="mono">{detail.regNo}</dd></div>
              <div><dt>Microchip</dt><dd className="mono">{detail.microchip || "Not recorded"}</dd></div>
              <div><dt>Neutered / spayed</dt><dd>{detail.neutered ? "Yes" : "No"}</dd></div>
              <div><dt>Registered on</dt><dd>{fmtDate(detail.registeredAt)}</dd></div>
            </dl>

            {detail.notes && <p className="pet-note">{detail.notes}</p>}

            <div className="pet-vacc-head">
              <h4>Vaccination history</h4>
              {canVaccinate && <Button size="sm" icon="plus" onClick={openVaccination}>Record vaccination</Button>}
            </div>

            {!detail.vaccinations.length ? (
              <EmptyState icon="shield" title="No vaccinations recorded" description="Add the first vaccination to start tracking due dates." />
            ) : (
              <ul className="vacc-list">
                {[...detail.vaccinations].sort((a, b) => (b.date || "").localeCompare(a.date || "")).map((v) => (
                  <li key={v.id} className="vacc-item">
                    <div>
                      <strong>{v.name}</strong>
                      <span className="muted small">
                        Given {fmtDate(v.date)}
                        {v.nextDue ? ` · next due ${fmtDate(v.nextDue)}` : ""}
                        {v.vet ? ` · ${v.vet}` : ""}
                      </span>
                    </div>
                    <div className="vacc-side">
                      <Badge tone={STATE_TONE[v.state] || "gray"} dot>{v.state}</Badge>
                      {canVaccinate && (
                        <button className="icon-btn" onClick={() => removeVaccination(v.id)} aria-label="Remove vaccination">
                          <Icon name="close" size={14} />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {(canManage || (isResident && detail.ownerId === role.memberId)) && (
              <div className="pet-detail-actions">
                <Button size="sm" variant="outline" onClick={() => openEdit(detail)}>Edit details</Button>
                {canManage && <Button size="sm" variant="danger" onClick={() => removePet(detail)}>Deregister pet</Button>}
              </div>
            )}
          </div>
        )}
      </Drawer>

      <Modal
        open={vaccinating}
        onClose={() => setVaccinating(false)}
        title="Record vaccination"
        subtitle={detail ? `${detail.name} · ${detail.regNo}` : ""}
        footer={
          <>
            <Button variant="ghost" onClick={() => setVaccinating(false)}>Cancel</Button>
            <Button type="submit" form="vaccination-form" icon="shield">Save record</Button>
          </>
        }
      >
        <form id="vaccination-form" className="form-grid" onSubmit={recordVaccination}>
          <Field label="Vaccine" className="span-2">
            <Input
              placeholder="e.g. Anti-rabies, DHPP booster"
              value={vaccination.name}
              onChange={(e) => setVaccination({ ...vaccination, name: e.target.value })}
              autoFocus
              required
            />
          </Field>
          <Field label="Given on">
            <Input type="date" value={vaccination.date} onChange={(e) => setVaccination({ ...vaccination, date: e.target.value })} required />
          </Field>
          <Field label="Next due">
            <Input type="date" value={vaccination.nextDue} onChange={(e) => setVaccination({ ...vaccination, nextDue: e.target.value })} />
          </Field>
          <Field label="Veterinarian / clinic" className="span-2">
            <Input
              placeholder="e.g. Paws & Claws Clinic"
              value={vaccination.vet}
              onChange={(e) => setVaccination({ ...vaccination, vet: e.target.value })}
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
