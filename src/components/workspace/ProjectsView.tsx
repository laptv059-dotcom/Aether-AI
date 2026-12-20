import { useState } from 'react';
import { FolderKanban, MessageSquarePlus, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { AccentColor, Chat, Project, WorkspaceFile } from '../../types/aether.ts';
import { LIMITS, validateProjectInput } from '../../utils/validation.ts';

interface ProjectsViewProps {
  projects: Project[];
  chats: Chat[];
  files: WorkspaceFile[];
  onCreateProject: (data: {
    name: string;
    description: string;
    systemInstruction: string;
    accentColor: AccentColor;
  }) => void;
  onUpdateProject: (project: Project) => void;
  onDeleteProject: (projectId: string) => void;
  onStartProjectChat: (projectId: string) => void;
}

const ACCENT_OPTIONS: Array<{ id: AccentColor; label: string; dot: string }> = [
  { id: 'blue', label: 'Cobalt', dot: 'bg-blue-600' },
  { id: 'slate', label: 'Slate', dot: 'bg-zinc-600' },
  { id: 'emerald', label: 'Forest', dot: 'bg-emerald-600' },
  { id: 'amber', label: 'Amber', dot: 'bg-amber-600' },
  { id: 'rose', label: 'Rose', dot: 'bg-rose-600' },
];

export function ProjectsView({
  projects,
  chats,
  files,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onStartProjectChat,
}: ProjectsViewProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [systemInstruction, setSystemInstruction] = useState('');
  const [accentColor, setAccentColor] = useState<AccentColor>('blue');
  const [error, setError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setSystemInstruction('');
    setAccentColor('blue');
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (project: Project) => {
    setEditing(project);
    setName(project.name);
    setDescription(project.description);
    setSystemInstruction(project.systemInstruction);
    setAccentColor(project.accentColor);
    setError(null);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateProjectInput(name, description, systemInstruction);
    if (validationError) {
      setError(validationError);
      return;
    }

    if (editing) {
      onUpdateProject({
        ...editing,
        name: name.trim(),
        description: description.trim(),
        systemInstruction: systemInstruction.trim(),
        accentColor,
        updatedAt: new Date().toISOString(),
      });
    } else {
      onCreateProject({
        name: name.trim(),
        description: description.trim(),
        systemInstruction: systemInstruction.trim(),
        accentColor,
      });
    }
    setFormOpen(false);
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-8 lg:px-10">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200/80 pb-6 dark:border-zinc-800/80">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white">
              Projects
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Group conversations, reference files, and shared system instructions.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <Plus className="h-4 w-4" />
            New Project
          </button>
        </div>

        {/* Inline create/edit form */}
        {formOpen && (
          <form
            onSubmit={handleSubmit}
            className="mt-6 rounded-xl border border-zinc-200 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-[#12151B]"
          >
            <div className="flex items-center justify-between pb-4">
              <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-100">
                {editing ? 'Edit project' : 'Create project'}
              </h2>
              <button
                type="button"
                aria-label="Close project form"
                onClick={() => setFormOpen(false)}
                className="rounded p-1 text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="proj-name" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Name
                </label>
                <input
                  id="proj-name"
                  type="text"
                  required
                  maxLength={LIMITS.PROJECT_NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Security Architecture"
                  className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0D10] dark:text-zinc-100"
                />
              </div>

              <div>
                <label htmlFor="proj-color" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Marker color
                </label>
                <select
                  id="proj-color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value as AccentColor)}
                  className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0D10] dark:text-zinc-100"
                >
                  {ACCENT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="proj-desc" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Description
              </label>
              <input
                id="proj-desc"
                type="text"
                maxLength={LIMITS.PROJECT_DESC_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief summary of this workspace's scope"
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0D10] dark:text-zinc-100"
              />
            </div>

            <div className="mt-4">
              <label htmlFor="proj-inst" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                System instruction
              </label>
              <textarea
                id="proj-inst"
                rows={3}
                maxLength={LIMITS.PROJECT_INSTRUCTION_MAX}
                value={systemInstruction}
                onChange={(e) => setSystemInstruction(e.target.value)}
                placeholder="Guide tone, constraints, and standards for every chat in this project…"
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0D10] dark:text-zinc-100"
              />
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg border border-zinc-200 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                {editing ? 'Save changes' : 'Create project'}
              </button>
            </div>
          </form>
        )}

        {/* Projects grid */}
        {projects.length === 0 ? (
          <div className="mt-12 rounded-xl border border-dashed border-zinc-300 px-6 py-16 text-center dark:border-zinc-800">
            <FolderKanban className="mx-auto h-6 w-6 text-zinc-400" />
            <h2 className="mt-3 text-sm font-semibold text-zinc-950 dark:text-zinc-100">
              No projects yet
            </h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Create your first knowledge workspace to keep instructions and files organized.
            </p>
            <button
              type="button"
              onClick={openCreate}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
            >
              <Plus className="h-4 w-4" />
              Create first project
            </button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            {projects.map((project) => {
              const chatCount = chats.filter((c) => c.projectId === project.id).length;
              const fileCount = files.filter((f) => f.projectId === project.id).length;
              const accent = ACCENT_OPTIONS.find((a) => a.id === project.accentColor)?.dot ?? 'bg-blue-600';

              return (
                <article
                  key={project.id}
                  className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#12151B] dark:hover:border-zinc-700"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className={`h-2 w-2 shrink-0 rounded-[2px] ${accent}`} aria-hidden="true" />
                        <h2 className="font-display text-[15px] font-semibold tracking-[-0.015em] text-zinc-950 dark:text-zinc-100">
                          {project.name}
                        </h2>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Edit ${project.name}`}
                          onClick={() => openEdit(project)}
                          className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${project.name}`}
                          onClick={() => onDeleteProject(project.id)}
                          className="rounded p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {project.description && (
                      <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {project.description}
                      </p>
                    )}

                    {project.systemInstruction && (
                      <div className="mt-3 rounded-lg bg-zinc-50 px-3 py-2 dark:bg-[#0D1014]">
                        <p className="line-clamp-2 font-mono text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                          {project.systemInstruction}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800">
                    <span className="text-zinc-500 tabular-nums dark:text-zinc-400">
                      {chatCount} {chatCount === 1 ? 'chat' : 'chats'} · {fileCount}{' '}
                      {fileCount === 1 ? 'file' : 'files'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onStartProjectChat(project.id)}
                      className="inline-flex items-center gap-1.5 font-medium text-zinc-900 transition-colors hover:text-blue-600 dark:text-zinc-200 dark:hover:text-blue-400"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      New chat
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
