import React, { useEffect, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { api, getApiErrorMessage } from "../../services/api";
import { Organization } from "../../types";
import { LoadingState } from "../../components/ui/LoadingState";

export const OrganizationSettingsPage: React.FC = () => {
  const { can, refreshProfile } = useAuth();
  const { pushToast } = useToast();

  const [org, setOrg] = useState<Organization | null>(null);
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [size, setSize] = useState("");
  const [website, setWebsite] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get<Organization>("/organizations/current")
      .then((res) => {
        setOrg(res.data);
        setName(res.data.name);
        setIndustry(res.data.industry || "");
        setSize(res.data.size || "");
        setWebsite(res.data.website || "");
        setTimezone(res.data.timezone);
      })
      .catch((err) => pushToast("Failed to load settings", "error", getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [pushToast]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.patch<Organization>("/organizations/current", {
        name,
        industry: industry || null,
        size: size || null,
        website: website || null,
        timezone,
      });
      setOrg(res.data);
      await refreshProfile();
      pushToast("Organization settings updated", "success");
    } catch (err) {
      pushToast("Update failed", "error", getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading || !org) return <LoadingState />;

  const editable = can("org:update");

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Organization Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Workspace slug: <code className="font-mono">{org.slug}</code>
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div>
          <label className="mb-1 block text-xs font-medium">Organization Name</label>
          <input
            required
            disabled={!editable}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Industry</label>
            <input
              disabled={!editable}
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Company Size</label>
            <input
              disabled={!editable}
              value={size}
              onChange={(e) => setSize(e.target.value)}
              placeholder="50-200"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Website</label>
            <input
              disabled={!editable}
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Timezone</label>
            <input
              disabled={!editable}
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>
        {editable && (
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Organization"}
            </button>
          </div>
        )}
      </form>
    </div>
  );
};
