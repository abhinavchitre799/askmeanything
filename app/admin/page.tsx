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
import { isUsedUp, useAccount } from "@/components/admin/AccountContext";
import { UsageSummary } from "@/components/admin/UsageSummary";
import { WebsiteSetup } from "@/components/admin/WebsiteSetup";

type Website = {
  id: string;
  name: string;
  domain: string | null;
};

export default function WebsitesPage() {
  const { projectId, setProjectId } = useSelectedProject();
  const { account, refreshAccount } = useAccount();

  const [websites, setWebsites] = useState<Website[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [url, setUrl] = useState("");
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Id of the website whose Delete button is "armed". Deleting is irreversible
  // and breaks any widget already embedded on a live site, so it takes two
  // deliberate clicks rather than one.
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Website whose domain is being edited, and the text typed so far.
  const [editing, setEditing] = useState<{ id: string; domain: string } | null>(
    null
  );
  const [savingDomain, setSavingDomain] = useState(false);
  const [domainError, setDomainError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = (await api.get("/api/projects")) as Website[];
      setWebsites(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selected =
    websites.find((w) => w.id === projectId) ?? websites[0] ?? null;

  // Other pages use the shared selection, so keep it on what's shown here.
  useEffect(() => {
    if (selected && selected.id !== projectId) setProjectId(selected.id);
  }, [selected, projectId, setProjectId]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    setAdding(true);
    try {
      const added = (await api.post("/api/websites", {
        url: url.trim(),
      })) as Website;
      setUrl("");
      await load();
      setProjectId(added.id);
      await refreshAccount();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to add");
    } finally {
      setAdding(false);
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

  async function handleDelete(p: Website) {
    setFormError(null);
    setFormSuccess(null);
    setDeletingId(p.id);
    try {
      await api.del(`/api/projects/${p.id}`);
      // Drop the selection if we just deleted the active website, otherwise
      // the rest of the admin keeps pointing at an id that no longer exists.
      if (projectId === p.id) setProjectId(null);
      setFormSuccess(`Deleted ${p.name}.`);
      await load();
      await refreshAccount();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to delete");
    } finally {
      setDeletingId(null);
      setConfirmingId(null);
    }
  }

  const atLimit = account !== null && isUsedUp(account.websites);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Websites</h1>

      {!atLimit && (
        <Card>
          <form onSubmit={handleAdd}>
            <label
              htmlFor="website"
              className="block text-lg font-semibold text-gray-900"
            >
              Add your website
            </label>
            <p className="mt-1 text-sm text-gray-600">
              We&apos;ll read its pages, then give you the code for your chat.
            </p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <Input
                id="website"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="example.com"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                required
              />
              <Button
                type="submit"
                disabled={adding || !account?.verified}
                className="shrink-0"
              >
                {adding ? "Checking…" : "Add website"}
              </Button>
            </div>
          </form>
        </Card>
      )}
      {formError && <StatusMessage kind="error">{formError}</StatusMessage>}
      {formSuccess && (
        <StatusMessage kind="success">{formSuccess}</StatusMessage>
      )}

      {selected && (
        <WebsiteSetup
          key={selected.id}
          projectId={selected.id}
          name={selected.name}
        />
      )}

      <UsageSummary />

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-gray-900">Your websites</h2>

        {loadError && <StatusMessage kind="error">{loadError}</StatusMessage>}
        {loading && websites.length === 0 && (
          <p className="text-sm text-gray-500">Loading…</p>
        )}
        {!loading && !loadError && websites.length === 0 && (
          <p className="text-sm text-gray-500">
            None yet. Add your first one above.
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {websites.map((p) => {
            const isSelected = p.id === selected?.id;
            return (
              <Card
                key={p.id}
                className={
                  isSelected ? "ring-2 ring-indigo-500" : "hover:border-gray-300"
                }
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-gray-900">
                      {p.name}
                    </h3>
                    <p className="truncate text-sm text-gray-500">
                      {p.domain
                        ? `Chat allowed on ${p.domain}`
                        : "Chat allowed on any website"}
                    </p>
                  </div>
                  {isSelected && (
                    <span className="shrink-0 rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
                      Showing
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

                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    variant={isSelected ? "secondary" : "primary"}
                    onClick={() => setProjectId(p.id)}
                    disabled={isSelected}
                  >
                    {isSelected ? "Showing" : "Show"}
                  </Button>
                  <Link
                    href="/admin/sources"
                    onClick={() => setProjectId(p.id)}
                  >
                    <Button variant="ghost">Knowledge base</Button>
                  </Link>
                  <Link
                    href="/admin/conversations"
                    onClick={() => setProjectId(p.id)}
                  >
                    <Button variant="ghost">Conversations</Button>
                  </Link>
                  <Link href="/admin/leads" onClick={() => setProjectId(p.id)}>
                    <Button variant="ghost">Leads</Button>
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
                    Deletes this website&apos;s content, conversations and leads. The chat box will stop working on any site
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
