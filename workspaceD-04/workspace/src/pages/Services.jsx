import { useEffect, useMemo, useState } from "react";
import { apiSend } from "../api";
import { downloadCsv, inr, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Avatar, Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, Select, StatCard, TableWrap, useToast,
} from "../components/UI";

const STATUS_TONE = { Available: "green", "On leave": "amber", Inactive: "gray" };
const PRICE_UNITS = ["Per Month", "Per Hour", "Per Visit", "Per Session", "Per Kg", "Per Unit", "Per Walk", "Per Event", "Complimentary"];
const CATEGORIES = ["Repairs", "Home care", "Domestic help", "Lifestyle", "Health", "Transport", "Other"];
const SERVICE_ICONS = [
  "droplet", "bolt", "tool", "spray", "wind", "broom", "shirt", "car", "chef", "baby",
  "paw", "yoga", "dumbbell", "stethoscope", "test-tube", "bus", "wifi", "newspaper",
];

const emptyProvider = { serviceId: "", name: "", phone: "", price: "", priceUnit: "Per Visit", dailyHelp: "No", status: "Available" };
const emptyService = { name: "", category: "Repairs", icon: "tool", description: "" };

export default function Services() {
  const { role } = useRole();
  const toast = useToast();
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState("All");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [serviceForm, setServiceForm] = useState(emptyService);
  const [providerForm, setProviderForm] = useState(emptyProvider);
  const { data, loading, reload } = useFetch("/api/services");

  const services = data?.services || [];
  const providers = data?.providers || [];
  const summary = data?.summary || { services: 0, providers: 0, available: 0, onLeave: 0, dailyHelp: 0, verified: 0 };
  const canManage = ["admin", "chairman", "accountant"].includes(role.key);

  const categories = useMemo(() => {
    const map = new Map();
    services.forEach((service) => {
      const entry = map.get(service.category) || { name: service.category, count: 0, jobs: 0 };
      entry.count += 1;
      entry.jobs += service.jobs || 0;
      map.set(service.category, entry);
    });
    return [...map.values()];
  }, [services]);

  const activeService = category === "All" ? null : services.find((s) => s.id === category) || null;

  useEffect(() => {
    if (!data) return;
    if (category !== "All" && !services.some((s) => s.id === category)) setCategory("All");
  }, [data, category, services]);

  const visibleProviders = useMemo(() => {
    const search = query.trim().toLowerCase();
    return providers.filter((provider) => {
      const inCategory = category === "All" || provider.serviceId === category;
      const matchStatus = status === "All" || provider.status === status;
      const matchSearch =
        !search || `${provider.name} ${provider.service} ${provider.phone}`.toLowerCase().includes(search);
      return inCategory && matchStatus && matchSearch;
    });
  }, [providers, category, query, status]);

  const categoryProviders = activeService
    ? providers.filter((provider) => provider.serviceId === activeService.id)
    : [];

  const openAddProvider = (serviceId = "") => {
    setProviderForm({ ...emptyProvider, serviceId: serviceId || services[0]?.id || "" });
    setEditing({ mode: "create" });
  };

  const openEditProvider = (provider) => {
    setProviderForm({
      serviceId: provider.serviceId,
      name: provider.name,
      phone: provider.phone,
      price: provider.price,
      priceUnit: provider.priceUnit,
      dailyHelp: provider.dailyHelp,
      status: provider.status,
    });
    setEditing({ mode: "edit", provider });
  };

  const saveProvider = async (event) => {
    event.preventDefault();
    if (!providerForm.serviceId) return toast("Select a service", "error");
    if (!providerForm.name.trim() || !providerForm.phone.trim()) return toast("Name and phone are required", "error");
    try {
      if (editing.mode === "edit") {
        await apiSend(`/api/service-providers/${editing.provider.id}`, providerForm, "PATCH");
        toast(`${providerForm.name} updated`);
      } else {
        await apiSend("/api/service-providers", providerForm);
        toast(`${providerForm.name} added`);
      }
      setEditing(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const saveService = async (event) => {
    event.preventDefault();
    if (!serviceForm.name.trim()) return toast("Service name is required", "error");
    try {
      const service = await apiSend("/api/services", serviceForm);
      toast(`${service.name} category added`);
      setAdding(false);
      setServiceForm(emptyService);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const removeProvider = async (provider) => {
    try {
      await apiSend(`/api/service-providers/${provider.id}`, {}, "DELETE");
      toast(`${provider.name} removed`);
      setEditing(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const toggleAvailability = async (provider) => {
    const next = provider.status === "Available" ? "On leave" : "Available";
    try {
      await apiSend(`/api/service-providers/${provider.id}`, { status: next }, "PATCH");
      toast(`${provider.name} marked ${next.toLowerCase()}`);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const exportRows = () =>
    downloadCsv(
      "service-providers.csv",
      visibleProviders.map((provider) => ({
        "Contact person": provider.name,
        Service: provider.service,
        "Contact number": provider.phone,
        Status: provider.status,
        "Daily help availability": provider.dailyHelp,
        Price: provider.price,
        Unit: provider.priceUnit,
        Rating: provider.rating,
      }))
    );

  return (
    <div className="page">
      <PageHeader
        eyebrow="Community services"
        title="Services"
        description="Vetted plumbers, electricians, domestic help and more — one directory for every household in the society."
      >
        {canManage && (
          <Button icon="plus" onClick={() => openAddProvider()} disabled={!services.length}>
            Add service provider
          </Button>
        )}
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Service categories" value={summary.services} tone="green" icon="sparkles" sub="Across the society" />
        <StatCard label="Service providers" value={summary.providers} tone="blue" icon="users" sub={`${summary.verified} verified`} />
        <StatCard label="Available now" value={summary.available} tone="violet" icon="check" sub={`${summary.onLeave} on leave`} />
        <StatCard label="Daily help" value={summary.dailyHelp} tone="amber" icon="clock" sub="Open to daily help" />
      </div>

      <Card
        title="Service categories"
        subtitle="Pick a category to see the providers listed under it."
        action={
          canManage && (
            <Button variant="outline" size="sm" icon="plus" onClick={() => setAdding(true)}>
              Add category
            </Button>
          )
        }
      >
        <div className="service-grid">
          <button
            type="button"
            className={`service-tile ${category === "All" ? "active" : ""}`}
            onClick={() => setCategory("All")}
          >
            <span className="service-icon"><Icon name="overview" size={20} /></span>
            <span className="service-name">All</span>
            <span className="service-count">{services.reduce((sum, s) => sum + s.jobs, 0)} jobs</span>
          </button>
          {services.map((service) => (
            <button
              key={service.id}
              type="button"
              className={`service-tile ${category === service.id ? "active" : ""}`}
              onClick={() => setCategory(service.id)}
              title={service.description}
            >
              <span className="service-icon"><Icon name={service.icon} size={20} /></span>
              <span className="service-name">{service.name}</span>
              <span className="service-count">{service.jobs} jobs</span>
            </button>
          ))}
        </div>
        {!!categories.length && (
          <div className="service-category-row">
            {categories.map((entry) => (
              <span key={entry.name} className="service-category-pill">
                {entry.name} · {entry.count}
              </span>
            ))}
          </div>
        )}
      </Card>

      {activeService && (
        <Card
          title={activeService.name}
          subtitle={activeService.description}
          action={<Badge tone="green">{categoryProviders.length} providers</Badge>}
        >
          <div className="service-detail-grid">
            <div>
              <span className="muted small">Category</span>
              <strong>{activeService.category}</strong>
            </div>
            <div>
              <span className="muted small">Jobs completed</span>
              <strong>{activeService.jobs}</strong>
            </div>
            <div>
              <span className="muted small">Available providers</span>
              <strong>{categoryProviders.filter((p) => p.status === "Available").length}</strong>
            </div>
            <div>
              <span className="muted small">Daily help</span>
              <strong>{categoryProviders.filter((p) => p.dailyHelp === "Yes").length}</strong>
            </div>
          </div>
          {canManage && (
            <Button variant="outline" size="sm" icon="plus" onClick={() => openAddProvider(activeService.id)}>
              Add provider to {activeService.name}
            </Button>
          )}
        </Card>
      )}

      <Card
        title="Service providers"
        subtitle={
          activeService
            ? `Contact details for ${activeService.name.toLowerCase()} services.`
            : "Every contact person registered with the society."
        }
        action={
          <div className="service-toolbar">
            <div className="input-icon">
              <Icon name="search" size={16} />
              <Input
                placeholder="Search service person name"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <Button variant="outline" size="sm" icon="filter" onClick={() => setShowFilters((value) => !value)}>
              Filters
            </Button>
            <Button variant="outline" size="sm" icon="download" onClick={exportRows}>
              Export
            </Button>
          </div>
        }
      >
        {showFilters && (
          <div className="toolbar toolbar-wrap service-filters">
            <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Availability">
              <option value="All">All statuses</option>
              <option value="Available">Available</option>
              <option value="On leave">On leave</option>
            </Select>
            <Select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Category">
              <option value="All">All categories</option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>{service.name}</option>
              ))}
            </Select>
            <Select value={selected} onChange={(event) => setSelected(event.target.value)} aria-label="Daily help">
              <option value="All">Daily help: any</option>
              <option value="Yes">Daily help: yes</option>
              <option value="No">Daily help: no</option>
            </Select>
            <Button variant="ghost" size="sm" onClick={() => { setStatus("All"); setSelected("All"); setQuery(""); setCategory("All"); }}>
              Reset
            </Button>
          </div>
        )}

        {loading && !data ? (
          <LoadingBlock rows={5} />
        ) : !visibleProviders.length ? (
          <EmptyState icon="search" title="No service providers found" description="Try a different category or search term." />
        ) : (
          <TableWrap>
            <table className="table service-table">
              <thead>
                <tr>
                  <th>Contact person</th>
                  <th>Service</th>
                  <th>Contact number</th>
                  <th>Status</th>
                  <th>Daily help availability</th>
                  <th>Price</th>
                  <th className="right">Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleProviders
                  .filter((provider) => selected === "All" || provider.dailyHelp === selected)
                  .map((provider) => (
                    <tr key={provider.id}>
                      <td>
                        <div className="service-person">
                          <Avatar name={provider.name} size={38} />
                          <div>
                            <strong>{provider.name}</strong>
                            <span className="muted small">
                              {provider.verified ? "Verified · " : ""}{provider.rating} rating · {provider.jobs} jobs
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>{provider.service}</td>
                      <td className="mono">{provider.phone}</td>
                      <td>
                        <button type="button" className="badge-button" onClick={() => canManage && toggleAvailability(provider)} disabled={!canManage}>
                          <Badge tone={STATUS_TONE[provider.status]}>{provider.status}</Badge>
                        </button>
                      </td>
                      <td>
                        <Badge tone={provider.dailyHelp === "Yes" ? "blue" : "gray"}>{provider.dailyHelp}</Badge>
                      </td>
                      <td>
                        <div className="service-price">
                          <strong>{provider.price ? inr(provider.price) : "Free"}</strong>
                          <span className="service-unit">{provider.priceUnit}</span>
                        </div>
                      </td>
                      <td className="right">
                        <div className="service-actions">
                          <Button variant="outline" size="sm" icon="settings" onClick={() => openEditProvider(provider)}>
                            {canManage ? "Update" : "View"}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.mode === "edit" ? "Update service provider" : "Add service provider"}
        subtitle={editing?.mode === "edit" ? editing.provider.name : "Register a contact person for a service category."}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            {editing?.mode === "edit" && canManage && (
              <Button variant="danger" onClick={() => removeProvider(editing.provider)}>Remove</Button>
            )}
            <Button onClick={saveProvider} disabled={!canManage}>{editing?.mode === "edit" ? "Save changes" : "Add provider"}</Button>
          </>
        }
      >
        <form className="form-grid" onSubmit={saveProvider}>
          <Field label="Service category">
            <Select value={providerForm.serviceId} onChange={(event) => setProviderForm({ ...providerForm, serviceId: event.target.value })} disabled={!canManage}>
              {services.map((service) => (
                <option key={service.id} value={service.id}>{service.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Contact person">
            <Input value={providerForm.name} onChange={(event) => setProviderForm({ ...providerForm, name: event.target.value })} placeholder="Full name" disabled={!canManage} />
          </Field>
          <Field label="Contact number">
            <Input value={providerForm.phone} onChange={(event) => setProviderForm({ ...providerForm, phone: event.target.value })} placeholder="+91 98220 00000" disabled={!canManage} />
          </Field>
          <Field label="Status">
            <Select value={providerForm.status} onChange={(event) => setProviderForm({ ...providerForm, status: event.target.value })} disabled={!canManage}>
              <option value="Available">Available</option>
              <option value="On leave">On leave</option>
              <option value="Inactive">Inactive</option>
            </Select>
          </Field>
          <Field label="Daily help availability">
            <Select value={providerForm.dailyHelp} onChange={(event) => setProviderForm({ ...providerForm, dailyHelp: event.target.value })} disabled={!canManage}>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </Select>
          </Field>
          <Field label="Price">
            <Input type="number" min="0" value={providerForm.price} onChange={(event) => setProviderForm({ ...providerForm, price: event.target.value })} placeholder="0" disabled={!canManage} />
          </Field>
          <Field label="Price unit">
            <Select value={providerForm.priceUnit} onChange={(event) => setProviderForm({ ...providerForm, priceUnit: event.target.value })} disabled={!canManage}>
              {PRICE_UNITS.map((unit) => (
                <option key={unit} value={unit}>{unit}</option>
              ))}
            </Select>
          </Field>
        </form>
      </Modal>

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="Add service category"
        subtitle="New categories appear on the Services board for every resident."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
            <Button onClick={saveService}>Add category</Button>
          </>
        }
      >
        <form className="form-grid" onSubmit={saveService}>
          <Field label="Service name">
            <Input value={serviceForm.name} onChange={(event) => setServiceForm({ ...serviceForm, name: event.target.value })} placeholder="e.g. Gardener" />
          </Field>
          <Field label="Category group">
            <Select value={serviceForm.category} onChange={(event) => setServiceForm({ ...serviceForm, category: event.target.value })}>
              {CATEGORIES.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </Select>
          </Field>
          <Field label="Description" className="span-2">
            <Input value={serviceForm.description} onChange={(event) => setServiceForm({ ...serviceForm, description: event.target.value })} placeholder="Short description of the service" />
          </Field>
          <Field label="Icon" className="span-2">
            <div className="service-icon-picker">
              {SERVICE_ICONS.map((icon) => (
                <button
                  key={icon}
                  type="button"
                  className={`service-icon-option ${serviceForm.icon === icon ? "active" : ""}`}
                  onClick={() => setServiceForm({ ...serviceForm, icon })}
                  aria-label={icon}
                >
                  <Icon name={icon} size={18} />
                </button>
              ))}
            </div>
          </Field>
        </form>
      </Modal>
    </div>
  );
}
