"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Archive, FolderKanban, LoaderCircle, Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { requestErrorMessage } from "@/lib/errors";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export type SocialAccountOption = { id: string; platform: string; display_name: string; username: string | null; avatar_url: string | null };
export type ProjectView = { id: string; name: string; slug: string; description: string; color: string; timezone: string; status: "active" | "archived"; created_at: string; project_social_accounts: { social_account_id: string }[] };

const timezones = ["UTC", "Asia/Kolkata", "Europe/London", "America/New_York", "America/Los_Angeles"];
const colors = ["#4a6883", "#41695c", "#80602f", "#7a5a78", "#8f5a50", "#5b6b7a"];

export function ProjectManager({ projects, accounts, enabled }: { projects: ProjectView[]; accounts: SocialAccountOption[]; enabled: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<ProjectView | null | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [nameInvalid, setNameInvalid] = useState(false);
  const [archiving, setArchiving] = useState("");
  const activeProjects = useMemo(() => projects.filter((project) => project.status === "active"), [projects]);
  const archivedProjects = useMemo(() => projects.filter((project) => project.status === "archived"), [projects]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      name: String(form.get("name") ?? "").trim(),
      description: String(form.get("description") ?? "").trim(),
      color: String(form.get("color") ?? colors[0]),
      timezone: String(form.get("timezone") ?? "UTC"),
      socialAccountIds: form.getAll("socialAccountIds").map(String),
      status: editing?.status ?? "active",
    };
    if (!payload.name) { setNameInvalid(true); return toast.error("Enter a project name."); }
    if (projects.some((project) => project.id !== editing?.id && project.name.toLowerCase() === payload.name.toLowerCase())) {
      setNameInvalid(true);
      return toast.error(`A project named "${payload.name}" already exists.`);
    }
    setNameInvalid(false);
    setPending(true);
    try {
      const response = await fetch(editing ? `/api/projects/${editing.id}` : "/api/projects", { method: editing ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not save the project.");
      toast.success(editing ? `${payload.name} updated.` : `${payload.name} created.`);
      setEditing(undefined);
      router.refresh();
    } catch (error) {
      toast.error(requestErrorMessage(error, "Could not save the project."));
    } finally {
      setPending(false);
    }
  }

  async function archive(project: ProjectView) {
    setArchiving(project.id);
    try {
      const response = await fetch(`/api/projects/${project.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: project.name, description: project.description, color: project.color, timezone: project.timezone, socialAccountIds: project.project_social_accounts.map((item) => item.social_account_id), status: "archived" }) });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not archive the project.");
      toast.success(`${project.name} archived. Its posts are kept.`);
      router.refresh();
    } catch (error) {
      toast.error(requestErrorMessage(error, "Could not archive the project."));
    } finally {
      setArchiving("");
    }
  }

  function confirmArchive(project: ProjectView) {
    toast.warning(`Archive ${project.name}?`, {
      id: `archive-${project.id}`,
      description: "Existing posts are kept. Scheduled posts in this project will not publish.",
      duration: 10_000,
      action: { label: "Archive", onClick: () => void archive(project) },
      cancel: { label: "Keep", onClick: () => undefined },
    });
  }

  function openEditor(project: ProjectView | null) {
    if (!enabled) return toast.error("Sign in and finish the database setup before managing projects.");
    setEditing(project);
    setNameInvalid(false);
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted">{activeProjects.length} active{archivedProjects.length ? ` · ${archivedProjects.length} archived` : ""}</span>
        <Button size="sm" onClick={() => openEditor(null)}><Plus className="size-4" />New project</Button>
      </div>
      <div className="table-wrap">
        <table className="data-table min-w-[720px]">
          <thead><tr><th scope="col">Project</th><th scope="col" className="num">Accounts</th><th scope="col">Timezone</th><th scope="col">Created</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {[...activeProjects, ...archivedProjects].map((project) => {
              const archived = project.status === "archived";
              return <tr key={project.id} className={archived ? "text-muted" : undefined}>
                <th scope="row">
                  <div className="flex items-center gap-3">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: project.color }} aria-hidden />
                    <div className="min-w-0"><p className={`truncate font-medium ${archived ? "" : "text-ink"}`}>{project.name}</p>{project.description && <p className="max-w-md truncate text-xs text-muted">{project.description}</p>}</div>
                  </div>
                </th>
                <td className="num">{project.project_social_accounts.length}</td>
                <td>{project.timezone}</td>
                <td><time dateTime={project.created_at}>{project.created_at.slice(0, 10)}</time></td>
                <td>{archived ? <span className="badge">Archived</span> : <span className="badge bg-emerald-50 text-emerald-800">Active</span>}</td>
                <td className="text-right">{!archived && <div className="inline-flex gap-1">
                  <button onClick={() => openEditor(project)} className="grid size-8 place-items-center rounded-lg text-faint hover:bg-raised hover:text-secondary" aria-label={`Edit ${project.name}`} title="Edit"><Pencil className="size-4" /></button>
                  <button onClick={() => confirmArchive(project)} disabled={archiving === project.id} className="grid size-8 place-items-center rounded-lg text-faint hover:bg-amber-50 hover:text-amber-700 disabled:opacity-50" aria-label={`Archive ${project.name}`} title="Archive">{archiving === project.id ? <LoaderCircle className="size-4 animate-spin" /> : <Archive className="size-4" />}</button>
                </div>}</td>
              </tr>;
            })}
            {projects.length === 0 && <tr><td colSpan={6} className="py-12 text-center"><FolderKanban className="mx-auto size-6 text-faint" aria-hidden /><p className="mt-2 font-medium text-ink">Create your first project</p><p className="mt-1 text-sm text-muted">Group connected accounts, content and analytics by brand or client.</p></td></tr>}
          </tbody>
        </table>
      </div>

      {editing !== undefined && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="project-dialog-title"><form onSubmit={save} noValidate className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-panel p-5 shadow-2xl sm:p-6"><div className="flex items-start justify-between"><div><p className="eyebrow">Workspace project</p><h2 id="project-dialog-title" className="mt-1 text-xl font-bold text-ink">{editing ? "Edit project" : "New project"}</h2></div><button type="button" onClick={() => setEditing(undefined)} disabled={pending} className="grid size-9 place-items-center rounded-lg text-faint hover:bg-raised" aria-label="Close"><X className="size-5" /></button></div><div className="mt-5 space-y-4"><label className="block text-sm font-semibold text-secondary">Name<input name="name" defaultValue={editing?.name} maxLength={100} aria-invalid={nameInvalid || undefined} autoFocus className="mt-2 h-11 w-full rounded-lg border border-line bg-canvas px-3 text-sm outline-none focus:border-brand-500 aria-invalid:border-rose-500" /></label><label className="block text-sm font-semibold text-secondary">Description<textarea name="description" defaultValue={editing?.description} maxLength={500} rows={3} className="mt-2 w-full resize-none rounded-lg border border-line p-3 text-sm has-checked:border-brand-500 has-checked:bg-brand-50 outline-none focus:border-brand-500" /></label><div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-semibold text-secondary">Timezone<select name="timezone" defaultValue={editing?.timezone ?? "UTC"} className="mt-2 h-11 w-full rounded-lg border border-line bg-canvas px-3 text-sm">{timezones.map((timezone) => <option key={timezone}>{timezone}</option>)}</select></label><fieldset><legend className="text-sm font-semibold text-secondary">Color</legend><div className="mt-3 flex flex-wrap gap-2">{(editing?.color && !colors.includes(editing.color) ? [...colors, editing.color] : colors).map((color) => <label key={color} className="cursor-pointer"><input type="radio" name="color" aria-label={`Project color ${color}`} value={color} defaultChecked={(editing?.color ?? colors[0]) === color} className="peer sr-only" /><span className="block size-7 rounded-full ring-offset-2 ring-offset-panel peer-checked:ring-2 peer-checked:ring-brand-300 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-300" style={{ backgroundColor: color }} /></label>)}</div></fieldset></div><fieldset><legend className="text-sm font-semibold text-secondary">Connected accounts</legend><div className="mt-2 grid gap-2 sm:grid-cols-2">{accounts.length ? accounts.map((account) => <label key={account.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-line p-3 text-sm"><input type="checkbox" name="socialAccountIds" value={account.id} defaultChecked={editing?.project_social_accounts.some((item) => item.social_account_id === account.id)} className="size-4 accent-brand-600" /><span className="min-w-0"><span className="block truncate font-semibold text-secondary">{account.display_name}</span><span className="block capitalize text-faint">{account.platform}</span></span></label>) : <p className="col-span-2 rounded-lg bg-canvas p-3 text-sm text-muted">Connect a social account before assigning it to this project.</p>}</div></fieldset></div><div className="mt-6 flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setEditing(undefined)} disabled={pending}>Cancel</Button><Button type="submit" loading={pending}>{editing ? "Save changes" : "Create project"}</Button></div></form></div>}
    </>
  );
}
