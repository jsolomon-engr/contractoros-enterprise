"use client";

import { useEffect, useState } from "react";
import type { Module } from "@/lib/records";

type RecordRow = Record<string, any>;

const labels: Record<string, string> = {
  employeeNo: "Employee Number",
  vendorId: "Vendor ID",
  clientId: "Client ID",
  clientName: "Client Name",
  reorderLevel: "Reorder Level",
  number: "Reference Number",
  currency: "Currency",
  total: "Total Amount",
  amount: "Amount",
  salary: "Salary",
  budget: "Budget",
  sku: "SKU",
  email: "Email Address",
  name: "Name",
  position: "Job Position",
  department: "Department"
};

const descriptions: Record<string, string> = {
  employees: "Manage employee information and workforce records.",
  clients: "Maintain your customer and client directory.",
  vendors: "Manage supplier and vendor information.",
  projects: "Organize project records and budgets.",
  leads: "Track sales opportunities and prospective customers.",
  expenses: "Record and review company expenses.",
  inventory: "Manage inventory items and stock information.",
  quotes: "Create and manage customer quotations.",
  invoices: "Manage customer invoice records.",
  purchaseOrders: "Create and track supplier purchase orders."
};

function labelFor(key: string) {
  return labels[key] ||
    key.replace(/([A-Z])/g, " $1")
       .replace(/^./, c => c.toUpperCase());
}

export default function RecordWorkbench({
  module,
  definition
}: {
  module: Module;
  definition: {
    title: string;
    fields: Record<string, string>;
  };
}) {
  const [rows, setRows] = useState<RecordRow[]>([]);
  const [form, setForm] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const fields = Object.entries(definition.fields);

  async function refresh(p = page) {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/records/${module}?page=${p}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (response.ok) {
        setRows(Array.isArray(data.rows) ? data.rows : []);
      } else {
        setError(
          typeof data.error === "string"
            ? data.error
            : "Unable to load records."
        );
      }
    } catch {
      setError("Network error. Please retry.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    void refresh(1);
  }, [module]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const payload = Object.fromEntries(
        fields.map(([key, type]) => [
          key,
          type === "number"
            ? Number(form[key] || 0)
            : form[key] || ""
        ])
      );

      const response = await fetch(`/api/records/${module}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        setForm({});
        setPage(1);
        await refresh(1);
      } else {
        const data = await response.json();
        setError(
          typeof data.error === "string"
            ? data.error
            : JSON.stringify(data.error)
        );
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cos-workbench">
      <header className="cos-workbench-heading">
        <div>
          <p className="cos-eyebrow">WORKSPACE / {definition.title.toUpperCase()}</p>
          <h1>{definition.title}</h1>
          <p>{descriptions[module] || "Manage company records."}</p>
        </div>

        <span className="cos-workbench-chip">
          Company Workspace
        </span>
      </header>

      {error && (
        <div className="cos-workbench-error" role="alert">
          {error}
        </div>
      )}

      <div className="cos-workbench-grid">
        <section className="cos-workbench-panel">
          <div className="cos-panel-heading">
            <div>
              <span className="cos-panel-kicker">CREATE</span>
              <h2>New {definition.title.replace(/s$/, "")}</h2>
              <p>Complete the details below to add a record.</p>
            </div>
          </div>

          <form onSubmit={submit} className="cos-record-form">
            {fields.map(([key, type]) => {
              const optional = key === "email" || key === "currency";

              return (
                <label key={key} className="cos-field">
                  <span>
                    {labelFor(key)}
                    {optional && <small>Optional</small>}
                  </span>

                  <input
                    type={
                      type === "number"
                        ? "number"
                        : key === "email"
                          ? "email"
                          : "text"
                    }
                    step={type === "number" ? "0.01" : undefined}
                    min={type === "number" ? "0" : undefined}
                    required={!optional}
                    placeholder={
                      key === "currency"
                        ? "Uses company currency if blank"
                        : `Enter ${labelFor(key).toLowerCase()}`
                    }
                    value={form[key] || ""}
                    onChange={event =>
                      setForm(previous => ({
                        ...previous,
                        [key]: event.target.value
                      }))
                    }
                  />
                </label>
              );
            })}

            <button
              type="submit"
              disabled={busy}
              className="cos-primary-action"
            >
              {busy ? "Saving record..." : "Create Record"}
            </button>
          </form>
        </section>

        <section className="cos-workbench-panel cos-records-panel">
          <div className="cos-panel-heading">
            <div>
              <span className="cos-panel-kicker">DIRECTORY</span>
              <h2>Records</h2>
              <p>Browse your company's existing records.</p>
            </div>

            <span className="cos-record-count">
              {rows.length} shown
            </span>
          </div>

          {loading ? (
            <div className="cos-empty-state" role="status">
              Loading records...
            </div>
          ) : rows.length === 0 ? (
            <div className="cos-empty-state">
              <strong>No records yet</strong>
              <p>New records will appear here once created.</p>
            </div>
          ) : (
            <>
              <div className="cos-desktop-records">
                <table>
                  <thead>
                    <tr>
                      <th>ID</th>
                      {fields.map(([key]) => (
                        <th key={key}>{labelFor(key)}</th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {rows.map(row => (
                      <tr key={row.id}>
                        <td>{String(row.id).slice(0, 8)}</td>
                        {fields.map(([key]) => (
                          <td key={key}>
                            {String(row[key] ?? "")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="cos-mobile-records">
                {rows.map(row => (
                  <article className="cos-record-card" key={row.id}>
                    <div className="cos-record-card-title">
                      <strong>
                        {String(
                          row.name ||
                          row.number ||
                          row.code ||
                          row.title ||
                          row.id
                        )}
                      </strong>
                      <span>
                        #{String(row.id).slice(0, 8)}
                      </span>
                    </div>

                    <dl>
                      {fields.map(([key]) => (
                        <div key={key}>
                          <dt>{labelFor(key)}</dt>
                          <dd>{String(row[key] ?? "—")}</dd>
                        </div>
                      ))}
                    </dl>
                  </article>
                ))}
              </div>
            </>
          )}

          <div className="cos-pagination">
            <button
              type="button"
              disabled={page === 1 || loading}
              onClick={() => {
                setPage(page - 1);
                void refresh(page - 1);
              }}
            >
              Previous
            </button>

            <span>Page {page}</span>

            <button
              type="button"
              disabled={rows.length < 20 || loading}
              onClick={() => {
                setPage(page + 1);
                void refresh(page + 1);
              }}
            >
              Next
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
