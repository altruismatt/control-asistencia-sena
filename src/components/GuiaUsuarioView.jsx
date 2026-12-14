import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  FileSpreadsheet,
  FileText,
  FileUp,
  Landmark,
  ListChecks,
  Lock,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { normalizeSearchText } from '../utils/dateUtils.js';
import { buildSectionsForRole, ROLE_LABELS } from '../utils/guideContent.js';

const SECTION_ICONS = {
  lock: Lock,
  eye: Eye,
  list: ListChecks,
  landmark: Landmark,
  fileUp: FileUp,
  fileText: FileText,
  sliders: SlidersHorizontal,
  spreadsheet: FileSpreadsheet,
  shield: ShieldCheck,
};

export default function GuiaUsuarioView({
  effectiveRole,
  onBack,
  backLabel = 'Volver',
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedIds, setExpandedIds] = useState(() => {
    const initial = buildSectionsForRole(effectiveRole).map((s) => s.id);
    return new Set(initial);
  });

  const roleMeta = ROLE_LABELS[effectiveRole] || ROLE_LABELS.visitante;
  const allSections = useMemo(
    () => buildSectionsForRole(effectiveRole),
    [effectiveRole]
  );

  const filteredSections = useMemo(() => {
    const q = normalizeSearchText(searchTerm);
    if (!q) return allSections;
    return allSections.filter((sec) => {
      const haystack = [sec.title, sec.lead, ...sec.steps, ...sec.tips].join(' ');
      return normalizeSearchText(haystack).includes(q);
    });
  }, [allSections, searchTerm]);

  const toggleSection = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => setExpandedIds(new Set(allSections.map((s) => s.id)));
  const collapseAll = () => setExpandedIds(new Set());

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {/* Cabecera de la guía según rol */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
              <BookOpen className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-950 sm:text-xl">
                  Manual y Guía de Uso
                </h2>
                <span
                  className={`inline-flex rounded-md border px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeClass}`}
                >
                  Rol: {roleMeta.title}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
                {roleMeta.summary}
              </p>
            </div>
          </div>

          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
              {backLabel}
            </button>
          )}
        </div>

        {/* Resumen de permisos y restricciones del rol */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 md:grid-cols-2">
          <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/40 p-3.5">
            <h3 className="text-xs font-bold tracking-wider text-emerald-950 uppercase">
              Lo que puedes hacer con tu rol
            </h3>
            <ul className="mt-2 space-y-1.5">
              {roleMeta.permissions.map((perm) => (
                <li key={perm} className="flex items-start gap-2 text-xs text-slate-800">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" strokeWidth={2.25} />
                  <span>{perm}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <h3 className="text-xs font-bold tracking-wider text-slate-700 uppercase">
              Alcance y restricciones
            </h3>
            <ul className="mt-2 space-y-1.5">
              {roleMeta.restrictions.map((rest) => (
                <li key={rest} className="flex items-start gap-2 text-xs text-slate-600">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={1.75} />
                  <span>{rest}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Buscador dentro de la guía */}
      <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar en la guía (ej. PDF, Excel, retirar, permisos...)"
            className="min-h-[40px] w-full rounded-lg bg-slate-50 py-1.5 pr-9 pl-9 text-sm text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-700/20"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Limpiar búsqueda en la guía"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={expandAll}
            className="min-h-[38px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:flex-none"
          >
            Expandir todo
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="min-h-[38px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:flex-none"
          >
            Contraer
          </button>
        </div>
      </div>

      {/* Secciones detalladas */}
      {filteredSections.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-slate-800">
            No encontramos temas que coincidan con &ldquo;{searchTerm}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => setSearchTerm('')}
            className="mt-3 min-h-[38px] rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white"
          >
            Mostrar toda la guía
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSections.map((section) => {
            const Icon = SECTION_ICONS[section.iconName] || BookOpen;
            const isExpanded = Boolean(searchTerm.trim()) || expandedIds.has(section.id);
            return (
              <article
                key={section.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <button
                  type="button"
                  onClick={() => toggleSection(section.id)}
                  aria-expanded={isExpanded}
                  className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-slate-50/70 sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                      <Icon className="h-4 w-4" strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-950 sm:text-base">
                        {section.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">{section.lead}</p>
                    </div>
                  </div>
                  {isExpanded ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" strokeWidth={1.75} />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" strokeWidth={1.75} />
                  )}
                </button>

                {isExpanded && (
                  <div className="space-y-3 border-t border-slate-100 px-4 pt-3 pb-4 sm:px-5">
                    <ol className="list-decimal space-y-2 pl-5 text-xs leading-relaxed text-slate-700 sm:text-sm">
                      {section.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>

                    {section.tips.length > 0 && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                        <strong className="text-slate-900">Nota:</strong> {section.tips.join(' ')}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
