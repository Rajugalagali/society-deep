import { useMemo, useState } from "react";
import { apiSend } from "../api";
import { fmtDate, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, Select, useToast,
} from "../components/UI";

const emptyForm = { name: "", description: "", status: "Active" };

export default function ExpenseCategories() {
  const { role } = useRole();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const { data, loading, reload } = useFetch("/api/expense-categories");

  const categories = data?.categories || [];
  const summary = data?.summary || { total: 0, active: 0, inactive: 0, used: 0, expenses: 0 };
  const canManage = ["admin", "chairman", "accountant"].includes(role.key);

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    return categories.filter((category) => {
      const matchStatus = status === "All" || category.status === status;
      const matchSearch =
        !search || `${category.name} ${category.description}`.toLowerCase().includes(search);
      return matchStatus && matchSearch;
    });
  }, [categories, query, status]);

  const openCreate = () => {
    setForm(emptyForm);
    setCreating(true);
  };

  const openEdit = (category) => {
    setForm({
      name: category.name,
      description: category.description || "",
      status: category.status,
    });
    setEditing(category);
  };

  const closeForm = () => {
    setCreating(false);
    setEditing(null);
    setForm(emptyForm);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) return toast("Category name is required", "error");
    try {
      if (editing) {
        await apiSend(`/api/expense-categories/${editing.id}`, form, "PATCH");
        toast(`${form.name.trim()} updated`);
      } else {
        await apiSend("/api/expense-categories", form);
        toast(`${form.name.trim()} added`);
      }
      closeForm();
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const remove = async () => {
    try {
      await apiSend(`/api/expense-categories/${confirming.id}`, null, "DELETE");
      toast(`${confirming.name} removed`);
      setConfirming(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
      setConfirming(null);
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Society finance"
        title="Expense categories"
        description="Manage categories for organizing your society's expenses."
      >
        {canManage && <Button icon="plus" onClick={openCreate}>Add category</Button>}
      </PageHeader>

      <Card
        title="All categories"
        subtitle={`${summary.total} categories · ${summary.used} used by ${summary.expenses} expense${summary.expenses === 1 ? "" : "s"}`}
        action={
          <div className="category-filters">
            <label className="search-inline">
              <Icon name="search" size={15} />
              <input
                className="search-input"
                placeholder="Search categories"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className="category-filter">
              <option value="All">All statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </Select>
          </div>
        }
        bodyClass="flush"
      >
        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={6} /></div>
        ) : !visible.length ? (
          <EmptyState
            icon="folder"
            title="No categories here"
            description={categories.length ? "Try a different search or status filter." : "Add a category to start organizing expenses."}
          />
        ) : (
          <div className="table-wrap">
            <table className="table table-hover category-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Status</th>
                  <th className="center">Expenses</th>
                  <th>Created</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((category) => (
                  <tr key={category.id}>
                    <td>
                      <div className="category-name-cell">
                        <span className="category-icon">
                          <Icon name="folder" size={16} />
                        </span>
                        <strong>{category.name}</strong>
                      </div>
                    </td>
                    <td className="muted">{category.description || "—"}</td>
                    <td>
                      <Badge tone={category.status === "Active" ? "green" : "gray"} dot>
                        {category.status}
                      </Badge>
                    </td>
                    <td className="center">
                      <span className="category-count">
                        <Icon name="receipt" size={13} />
                        {category.expenses}
                      </span>
                    </td>
                    <td className="muted nowrap">{fmtDate(category.createdAt)}</td>
                    <td className="right">
                      {canManage ? (
                        <div className="row-actions">
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => openEdit(category)}
                            aria-label={`Edit ${category.name}`}
                            title="Edit category"
                          >
                            <Icon name="edit" size={16} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn danger"
                            onClick={() => setConfirming(category)}
                            aria-label={`Remove ${category.name}`}
                            title="Remove category"
                          >
                            <Icon name="trash" size={16} />
                          </button>
                        </div>
                      ) : (
                        <span className="muted small">—</span>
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
        onClose={closeForm}
        title={editing ? "Edit category" : "Add category"}
        subtitle={editing ? "Update how this category is labelled and used." : "Create a category for organizing society expenses."}
        footer={
          <>
            <Button variant="ghost" onClick={closeForm}>Cancel</Button>
            <Button type="submit" form="category-form">{editing ? "Save changes" : "Add category"}</Button>
          </>
        }
      >
        <form id="category-form" className="form-grid" onSubmit={submit}>
          <Field label="Category name *" className="span-2">
            <Input
              placeholder="e.g., Administrative"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              autoFocus
              required
            />
          </Field>
          <Field label="Description" hint="Helps the team pick the right category when raising an expense." className="span-2">
            <textarea
              className="input textarea"
              rows="3"
              placeholder="What kind of expenses belong here?"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          {editing && (
            <Field label="Status" hint="Inactive categories stay on existing expenses but are hidden when raising new ones.">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </Select>
            </Field>
          )}
        </form>
      </Modal>

      <Modal
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Remove category"
        subtitle="This cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="dark" onClick={remove}>Remove category</Button>
          </>
        }
      >
        {confirming && (
          <p className="confirm-copy">
            Remove <strong>{confirming.name}</strong>?
            {confirming.expenses > 0 ? (
              <> It is currently used by <strong>{confirming.expenses}</strong> expense{confirming.expenses === 1 ? "" : "s"}, so you will need to reassign them first.</>
            ) : (
              <> No expenses use this category, so it can be removed safely.</>
            )}
          </p>
        )}
      </Modal>
    </div>
  );
}
