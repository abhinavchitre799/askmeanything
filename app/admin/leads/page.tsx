"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, Button, Card, Input, StatusMessage } from "@/components/admin/ui";
import { useSelectedProject } from "@/components/admin/ProjectContext";

type Lead = {
  id: string;
  conversationId: string;
  question: string;
  createdAt: string;
  /** Past the plan's allowance: no email or name until they upgrade. */
  hidden: boolean;
  email: string | null;
  name: string | null;
};

type LeadsData = {
  enabled: boolean;
  leadEmail: string | null;
  recipient: string | null;
  emailsWork: boolean;
  leads: Lead[];
};

const message = (err: unknown) =>
  err instanceof Error ? err.message : "Something went wrong.";

export default function LeadsPage() {
  const { projectId } = useSelectedProject();
  if (!projectId) {
    return (
      <Card>
        <h1 className="text-xl font-bold text-gray-900">Leads</h1>
        <p className="mt-2 text-sm text-gray-600">
          No website selected. Please{" "}
          <Link href="/admin" className="text-indigo-600 underline">
            add or pick one on the Websites page
          </Link>{" "}
          first.
        </p>
      </Card>
    );
  }
  return <WebsiteLeads key={projectId} projectId={projectId} />;
}

function WebsiteLeads({ projectId }: { projectId: string }) {
  const [data, setData] = useState<LeadsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(
        await api.get(
          `/api/admin/leads?projectId=${encodeURIComponent(projectId)}`
        )
      );
    } catch (err) {
      setError(message(err));
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleDelete(id: string) {
    try {
      await api.del(`/api/admin/leads/${id}`);
      await load();
    } catch (err) {
      setError(message(err));
    } finally {
      setConfirmingId(null);
    }
  }

  const hiddenCount = data?.leads.filter((l) => l.hidden).length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Leads</h1>
          <p className="mt-1 text-sm text-gray-600">
            Visitors who left their email in your chat.
          </p>
        </div>
        <Button variant="secondary" onClick={load}>
          Refresh
        </Button>
      </div>

      {error && <StatusMessage kind="error">{error}</StatusMessage>}
      {!data && !error && <p className="text-sm text-gray-500">Loading…</p>}

      {hiddenCount > 0 && (
        <StatusMessage kind="info">
          {hiddenCount === 1 ? "1 lead is" : `${hiddenCount} leads are`} waiting
          with contact details hidden, because you&apos;ve used your plan&apos;s
          leads.{" "}
          <Link href="/admin/billing" className="font-medium underline">
            Upgrade to see them
          </Link>
          .
        </StatusMessage>
      )}

      {data && data.leads.length === 0 && (
        <p className="text-sm text-gray-500">
          {data.enabled
            ? "None yet. When the chat can’t answer, or someone asks for a demo, a price or a person, it offers to take their email."
            : "None yet. Your chat isn’t asking for emails; you can change that below."}
        </p>
      )}

      {data && data.leads.length > 0 && (
        <Card>
          <ul className="-my-4 divide-y divide-gray-200">
            {data.leads.map((lead) => (
              <li
                key={lead.id}
                className="flex flex-wrap items-start justify-between gap-3 py-4"
              >
                <div className="min-w-0 flex-1 basis-64">
                  {lead.hidden ? (
                    <p className="font-medium text-gray-500">
                      Contact details hidden
                    </p>
                  ) : (
                    <p className="break-words font-medium text-gray-900">
                      {lead.name && `${lead.name}, `}
                      <a
                        href={`mailto:${lead.email}`}
                        className="text-indigo-600 hover:underline"
                      >
                        {lead.email}
                      </a>
                    </p>
                  )}
                  <p className="mt-1 line-clamp-3 break-words text-sm text-gray-700">
                    Asked: {lead.question}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    {new Date(lead.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/admin/conversations?open=${lead.conversationId}`}>
                    <Button variant="ghost">See conversation</Button>
                  </Link>
                  {confirmingId === lead.id ? (
                    <>
                      <Button
                        variant="secondary"
                        onClick={() => handleDelete(lead.id)}
                        className="border-red-300 text-red-700 hover:bg-red-50"
                      >
                        Yes, delete
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => setConfirmingId(null)}
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="ghost"
                      onClick={() => setConfirmingId(lead.id)}
                      className="text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {data && <LeadSettings projectId={projectId} data={data} onSaved={load} />}
    </div>
  );
}

function LeadSettings({
  projectId,
  data,
  onSaved,
}: {
  projectId: string;
  data: LeadsData;
  onSaved: () => Promise<void>;
}) {
  const [enabled, setEnabled] = useState(data.enabled);
  const [email, setEmail] = useState(data.leadEmail ?? data.recipient ?? "");
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setResult(null);
    try {
      await api.patch(`/api/projects/${projectId}`, {
        leadsEnabled: enabled,
        leadEmail: email.trim() || null,
      });
      await onSaved();
      setResult({ ok: true, text: "Saved." });
    } catch (err) {
      setResult({ ok: false, text: message(err).replace(/^leadEmail: /, "") });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <h2 className="text-lg font-semibold text-gray-900">Settings</h2>
      <form onSubmit={handleSave} className="mt-3 space-y-4">
        <label className="flex items-start gap-2 text-sm text-gray-900">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="mt-0.5 h-4 w-4"
          />
          Offer visitors a form to leave their email
        </label>
        <div>
          <label
            htmlFor="lead-email"
            className="block text-sm font-medium text-gray-900"
          >
            Send new leads to
          </label>
          <Input
            id="lead-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 max-w-md"
          />
          <p className="mt-1 text-sm text-gray-600">
            {data.emailsWork
              ? "Leave it blank to use your account’s email."
              : "Email alerts aren’t available yet, so check this page for new leads. We’ll use this address once they are."}
          </p>
        </div>
        {result && (
          <StatusMessage kind={result.ok ? "success" : "error"}>
            {result.text}
          </StatusMessage>
        )}
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </form>
    </Card>
  );
}
