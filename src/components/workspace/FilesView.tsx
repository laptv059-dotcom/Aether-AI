import { useRef, useState } from 'react';
import { FileText, MessageSquarePlus, Search, Trash2, Upload, X } from 'lucide-react';
import type { Project, WorkspaceFile } from '../../types/aether.ts';
import { extractFileExcerpt } from '../../utils/fileParser.ts';
import { LIMITS, clampText, filterByQuery, formatBytes } from '../../utils/validation.ts';

interface FilesViewProps {
  files: WorkspaceFile[];
  projects: Project[];
  onAddFile: (data: {
    name: string;
    mimeType: string;
    sizeBytes: number;
    excerpt: string;
    projectId: string;
  }) => void;
  onDeleteFile: (fileId: string) => void;
  onUseFileInChat: (fileId: string) => void;
}

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export function FilesView({
  files,
  projects,
  onAddFile,
  onDeleteFile,
  onUseFileInChat,
}: FilesViewProps) {
  const [search, setSearch] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<WorkspaceFile | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const visibleFiles = filterByQuery(files, search, (f) => `${f.name} ${f.mimeType}`);

  const processFile = async (file: File) => {
    setError(null);
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(`"${file.name}" exceeds the 10 MB upload limit.`);
      return;
    }

    let excerpt = '';
    try {
      excerpt = await extractFileExcerpt(file);
    } catch {
      setError(`Could not read contents of "${file.name}".`);
      return;
    }

    onAddFile({
      name: clampText(file.name, LIMITS.FILE_NAME_MAX),
      mimeType: file.type || (file.name.endsWith('.pdf') ? 'application/pdf' : 'text/plain'),
      sizeBytes: file.size,
      excerpt,
      projectId: selectedProjectId,
    });
  };

  const handleFileInput = async (list: FileList | null) => {
    if (!list) return;
    for (const file of Array.from(list).slice(0, 5)) {
      await processFile(file);
    }
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-8 lg:px-10">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200/80 pb-6 dark:border-zinc-800/80">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white">
              Files
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Store reference documents and attach them directly into your conversations.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Assign uploaded files to project"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#12151B] dark:text-zinc-300"
            >
              <option value="">No project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Upload className="h-4 w-4" />
              Upload
            </button>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".txt,.md,.json,.csv,.ts,.tsx,.js,.jsx,.py,.html,.css,.yml,.yaml,.sql,.pdf"
              className="hidden"
              onChange={(e) => handleFileInput(e.target.files)}
            />
          </div>
        </div>

        {/* Drag and drop zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            void handleFileInput(e.dataTransfer.files);
          }}
          className={`mt-6 rounded-xl border border-dashed px-6 py-8 text-center transition-colors ${
            dragActive
              ? 'border-blue-600 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-950/20'
              : 'border-zinc-300 bg-[#F7F7F8]/60 dark:border-zinc-800 dark:bg-[#0D1014]'
          }`}
        >
          <Upload className="mx-auto h-5 w-5 text-zinc-400" />
          <p className="mt-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Drop Markdown, text, CSV, JSON, or source files here
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Up to 10 MB per file · First 32 KB of text indexed for prompt context
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {/* Filter bar */}
        <div className="mt-6 flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-[#12151B]">
          <Search className="h-4 w-4 text-zinc-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search workspace files…"
            aria-label="Search workspace files"
            className="w-full bg-transparent text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100"
          />
        </div>

        {/* File list table */}
        {visibleFiles.length === 0 ? (
          <div className="mt-8 py-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
            {search ? 'No files match your search.' : 'No files uploaded yet.'}
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <tr>
                  <th className="py-2.5 pr-4">Name</th>
                  <th className="hidden px-4 py-2.5 sm:table-cell">Project</th>
                  <th className="px-4 py-2.5 text-right">Size</th>
                  <th className="py-2.5 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
                {visibleFiles.map((file) => {
                  const projectName =
                    projects.find((p) => p.id === file.projectId)?.name ?? 'Unassigned';
                  return (
                    <tr
                      key={file.id}
                      className="transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setPreviewFile(file)}
                          className="inline-flex items-center gap-2 font-mono text-xs font-medium text-zinc-950 hover:text-blue-600 dark:text-zinc-100 dark:hover:text-blue-400"
                        >
                          <FileText className="h-4 w-4 shrink-0 text-zinc-400" />
                          <span className="truncate max-w-[200px] sm:max-w-[260px]">
                            {file.name}
                          </span>
                        </button>
                      </td>
                      <td className="hidden px-4 py-3 text-xs text-zinc-600 sm:table-cell dark:text-zinc-400">
                        {projectName}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                        {formatBytes(file.sizeBytes)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onUseFileInChat(file.id)}
                            aria-label={`Use ${file.name} in chat`}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40"
                          >
                            <MessageSquarePlus className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Use</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteFile(file.id)}
                            aria-label={`Delete ${file.name}`}
                            className="rounded p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* File excerpt preview modal */}
        {previewFile && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Preview ${previewFile.name}`}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 px-4 backdrop-blur-[2px]"
            onMouseDown={() => setPreviewFile(null)}
          >
            <div
              className="flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-[#12151B]"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
                <div className="min-w-0">
                  <div className="truncate font-mono text-sm font-medium text-zinc-950 dark:text-zinc-100">
                    {previewFile.name}
                  </div>
                  <div className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                    {formatBytes(previewFile.sizeBytes)} · {previewFile.mimeType}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close file preview"
                  onClick={() => setPreviewFile(null)}
                  className="rounded p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <pre className="flex-1 overflow-auto bg-zinc-50 p-5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-zinc-800 dark:bg-[#0B0D10] dark:text-zinc-200">
                {previewFile.excerpt || 'No text excerpt available.'}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
