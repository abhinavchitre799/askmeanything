"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  api,
  Button,
  Card,
  Input,
  StatusMessage,
} from "@/components/admin/ui";
import { useSelectedProject } from "@/components/admin/ProjectContext";
import { SetupChecklist } from "@/components/admin/SetupChecklist";

type Project = {
  id: string;
  name: string;
  domain: string | null;
  createdAt: string;
  _count?: { sources: number; documents: number };
};

export default function ProjectsPage() {
  const { projectId, setProjectId } = useSelectedProject();

  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Id of the project whose Delete button is "armed". Deleting is irreversible
  // and breaks any widget already embedded on a live site, so it takes two
  // deliberate clicks rather than one.
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Project whose domain is being edited, and the text typed so far.
  const [editing, setEditing] = useState<{ id: string; domain: string } | null>(
    null
  );
  const [savingDomain, setSavingDomain] = useState(false);
  const [domainError, setDomainError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = (await api.get("/api/projects")) as Project[];
      setProjects(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    if (!name.trim()) {
      setFormError("Name is required.");
      return;
    }
    setCreating(true);
    try {
      const created = (await api.post("/api/projects", {
        name: name.trim(),
        domain: domain.trim() || undefined,
      })) as Project;
      setName("");
      setDomain("");
      setFormSuccess(`Created project "${created.name}".`);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create");
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveDomain(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setDomainError(null);
    setSavingDomain(true);
    try {
      await api.patch(`/api/projects/${editing.id}`, {
        domain: editing.domain.trim() || null,
      });
      setEditing(null);
      await load();
    } catch (err) {
      setDomainError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSavingDomain(false);
    }
  }

  async function handleDelete(p: Project) {
    setFormError(null);
    setFormSuccess(null);
    setDeletingId(p.id);
    try {
      await api.del(`/api/projects/${p.id}`);
      // Drop the selection if we just deleted the active project, otherwise
      // the rest of the admin keeps pointing at an id that no longer exists.
      if (projectId === p.id) setProjectId(null);
      setFormSuccess(`Deleted project "${p.name}".`);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to delete");
    } finally {
      setDeletingId(null);
      setConfirmingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Projects</h1>
        <p className="mt-1 text-sm text-gray-600">
          Create a project, then select one as the active project for the{" "}
          <Link href="/admin/sources" className="text-indigo-600 underline">
            Sources
          </Link>{" "}
          and{" "}
          <Link
            href="/admin/conversations"
            className="text-indigo-600 underline"
          >
            Conversations
          </Link>{" "}
          pages.
        </p>
      </div>

      {/* Create form */}
      <Card>
        <h2 className="mb-4 text-lg font-semibold text-gray-900">
          Create a project
        </h2>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Name <span className="text-red-500">*</span>
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="My Company Docs"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Domain <span className="text-gray-400">(optional)</span>
              </label>
              <Input
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="example.com"
              />
              <p className="mt-1 text-xs text-gray-500">
                The chat only works on this website and its subdomains. Leave
                blank to allow any site.
              </p>
            </div>
          </div>
          {formError && <StatusMessage kind="error">{formError}</StatusMessage>}
          {formSuccess && (
            <StatusMessage kind="success">{formSuccess}</StatusMessage>
          )}
          <Button type="submit" disabled={creating}>
            {creating ? "Creating…" : "Create project"}
          </Button>
        </form>
      </Card>

      {/* Setup progress + embed code for the active project */}
      {projectId && <SetupChecklist key={projectId} projectId={projectId} />}

      {/* List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">
            Existing projects
          </h2>
          <Button variant="secondary" onClick={load} disabled={loading}>
            {loading ? "Refreshing…" : "Refresh"}
          </Button>
        </div>

        {loadError && <StatusMessage kind="error">{loadError}</StatusMessage>}
        {loading && projects.length === 0 && (
          <p className="text-sm text-gray-500">Loading projects…</p>
        )}
        {!loading && !loadError && projects.length === 0 && (
          <p className="text-sm text-gray-500">
            No projects yet. Create one above.
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {projects.map((p) => {
            const selected = p.id === projectId;
            return (
              <Card
                key={p.id}
                className={
                  selected ? "ring-2 ring-indigo-500" : "hover:border-gray-300"
                }
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-gray-900">
                      {p.name}
                    </h3>
                    <p className="truncate text-sm text-gray-500">
                      {p.domain || "no domain"}
                    </p>
                  </div>
                  {selected && (
                    <span className="shrink-0 rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
                      Selected
                    </span>
                  )}
                </div>

                {editing?.id === p.id && (
                  <form onSubmit={handleSaveDomain} className="mt-3 space-y-2">
                    <Input
                      value={editing.domain}
                      onChange={(e) =>
                        setEditing({ id: p.id, domain: e.target.value })
                      }
                      placeholder="blank = any website"
                    />
                    {domainError && (
                      <StatusMessage kind="error">{domainError}</StatusMessage>
                    )}
                    <div className="flex gap-2">
                      <Button type="submit" disabled={savingDomain}>
                        {savingDomain ? "Saving…" : "Save domain"}
                      </Button>
                      <Button variant="ghost" onClick={() => setEditing(null)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}

                <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-600">
                  <div>
                    <span className="font-medium text-gray-900">
                      {p._count?.sources ?? 0}
                    </span>{" "}
                    sources
                  </div>
                  <div>
                    <span className="font-medium text-gray-900">
                      {p._count?.documents ?? 0}
                    </span>{" "}
                    documents
                  </div>
                  <div>
                    {new Date(p.createdAt).toLocaleDateString()}
                  </div>
                </dl>

                <p className="mt-3 truncate font-mono text-xs text-gray-400">
                  {p.id}
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    variant={selected ? "secondary" : "primary"}
                    onClick={() => setProjectId(p.id)}
                    disabled={selected}
                  >
                    {selected ? "Active" : "Select"}
                  </Button>
                  <Link href="/admin/sources">
                    <Button variant="ghost">Sources</Button>
                  </Link>
                  <Link href="/admin/conversations">
                    <Button variant="ghost">Conversations</Button>
                  </Link>

                  <Button
                    variant="ghost"
                    onClick={() => {
                      setDomainError(null);
                      setEditing({ id: p.id, domain: p.domain ?? "" });
                    }}
                  >
                    Edit domain
                  </Button>

                  {confirmingId === p.id ? (
                    <>
                      <Button
                        variant="secondary"
                        onClick={() => handleDelete(p)}
                        disabled={deletingId === p.id}
                        className="border-red-300 text-red-700 hover:bg-red-50"
                      >
                        {deletingId === p.id ? "Deleting…" : "Yes, delete"}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => setConfirmingId(null)}
                        disabled={deletingId === p.id}
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="ghost"
                      onClick={() => setConfirmingId(p.id)}
                      className="text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </Button>
                  )}
                </div>

                {confirmingId === p.id && (
                  <p className="mt-2 text-xs text-red-700">
                    Deletes this project, its sources, indexed content and
                    conversations. The chat box will stop working on any site
                    where it&apos;s already installed. This cannot be undone.
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
