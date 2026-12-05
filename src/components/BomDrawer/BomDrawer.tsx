import { useMemo } from 'react';
import { CheckCircle2, Download, FileText, X } from 'lucide-react';
import { exportBomToCsv, exportBomToMarkdown, generateBom } from '../../domain/bom';
import type { BuildStatus } from '../../domain/types';
import { useProjectStore } from '../../store/useProjectStore';
import { useUiStore } from '../../store/useUiStore';

function triggerTextDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const CATEGORY_LABELS: Record<string, { label: string; badge: string }> = {
  plate: { label: 'Plate', badge: 'bg-sky-950 text-sky-300 ring-sky-500/40' },
  'wall-mount': { label: 'Wall Mount', badge: 'bg-indigo-950 text-indigo-300 ring-indigo-500/40' },
  hardware: { label: 'Inferred HW', badge: 'bg-purple-950 text-purple-300 ring-purple-500/40' },
  component: { label: 'Part', badge: 'bg-emerald-950 text-emerald-300 ring-emerald-500/40' },
  custom: { label: 'Custom STL', badge: 'bg-amber-950 text-amber-300 ring-amber-500/40' },
};

export function BomDrawer() {
  const doc = useProjectStore((s) => s.present);
  const assignItemsBuildStatus = useProjectStore((s) => s.assignItemsBuildStatus);

  const bomOpen = useUiStore((s) => s.bomOpen);
  const setBomOpen = useUiStore((s) => s.setBomOpen);
  const bomStatusFilter = useUiStore((s) => s.bomStatusFilter);
  const setBomStatusFilter = useUiStore((s) => s.setBomStatusFilter);
  const bomLayerFilter = useUiStore((s) => s.bomLayerFilter);
  const setBomLayerFilter = useUiStore((s) => s.setBomLayerFilter);
  const showToast = useUiStore((s) => s.showToast);

  const items = useMemo(
    () =>
      generateBom(doc, {
        statusFilter: bomStatusFilter,
        layerIds: bomLayerFilter.length > 0 ? bomLayerFilter : null,
      }),
    [doc, bomStatusFilter, bomLayerFilter]
  );

  if (!bomOpen) return null;

  const totalPieces = items.reduce((sum, i) => sum + i.quantity, 0);

  const toggleLayerFilter = (layerId: string) => {
    if (bomLayerFilter.includes(layerId)) {
      setBomLayerFilter(bomLayerFilter.filter((id) => id !== layerId));
    } else {
      setBomLayerFilter([...bomLayerFilter, layerId]);
    }
  };

  return (
    <div className="flex h-72 shrink-0 flex-col border-t border-slate-700 bg-slate-950 text-xs text-slate-200 shadow-2xl">
      {/* Header & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold text-white">
            Bill of Materials{' '}
            <span className="font-mono text-sky-400">({totalPieces} pcs)</span>
          </h3>

          {/* Status Filter Pills */}
          <div className="flex rounded-md bg-slate-900 p-0.5 ring-1 ring-slate-800">
            {(
              [
                ['all', 'All'],
                ['planned', 'Remaining to Print'],
                ['printed', 'Printed'],
                ['mounted', 'Mounted'],
              ] as ['all' | BuildStatus, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setBomStatusFilter(val)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${
                  bomStatusFilter === val
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Layer Filter Pills */}
          <div className="flex items-center gap-1">
            {doc.layers.map((l) => {
              const active = bomLayerFilter.includes(l.id);
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => toggleLayerFilter(l.id)}
                  className={`rounded px-2 py-0.5 text-[11px] ring-1 transition ${
                    active
                      ? 'bg-slate-700 text-sky-200 ring-sky-500/60'
                      : 'bg-slate-900 text-slate-400 ring-slate-800 hover:text-slate-200'
                  }`}
                >
                  {l.name}
                </button>
              );
            })}
            {bomLayerFilter.length > 0 && (
              <button
                type="button"
                onClick={() => setBomLayerFilter([])}
                className="text-[10px] text-sky-400 hover:underline"
              >
                All Layers
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const csv = exportBomToCsv(items);
              triggerTextDownload(csv, `${doc.name || 'multibuild'}-bom.csv`, 'text/csv;charset=utf-8');
              showToast('Downloaded BOM CSV');
            }}
            className="flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 font-medium text-slate-200 hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              const md = exportBomToMarkdown(items, doc.name);
              triggerTextDownload(md, `${doc.name || 'multibuild'}-bom.md`, 'text/markdown;charset=utf-8');
              showToast('Downloaded BOM Markdown');
            }}
            className="flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 font-medium text-slate-200 hover:bg-slate-700"
          >
            <FileText className="h-3.5 w-3.5" /> Export Markdown
          </button>
          <button
            type="button"
            onClick={() => setBomOpen(false)}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        {items.length === 0 ? (
          <div className="flex h-full items-center justify-center text-slate-500">
            No parts match the current BOM filter.
          </div>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 bg-slate-900 text-[11px] text-slate-400">
              <tr>
                <th className="px-3 py-1.5 font-medium">Type</th>
                <th className="px-3 py-1.5 font-medium">Item</th>
                <th className="px-3 py-1.5 font-medium">Specs / Role</th>
                <th className="px-3 py-1.5 font-medium">Filament</th>
                <th className="px-3 py-1.5 text-right font-medium">Qty</th>
                <th className="px-3 py-1.5 text-right font-medium">Check-Off Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {items.map((item) => {
                const cat = CATEGORY_LABELS[item.category] ?? CATEGORY_LABELS.component;
                const canCheckOff = item.entityIds.length > 0;
                const allMounted = canCheckOff && item.statuses.mounted === item.quantity;
                const allPrinted = canCheckOff && item.statuses.printed === item.quantity;

                return (
                  <tr key={item.key} className="hover:bg-slate-900/60">
                    <td className="px-3 py-1.5">
                      <span
                        className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ${cat.badge}`}
                      >
                        {cat.label}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 font-medium text-slate-100">{item.name}</td>
                    <td className="px-3 py-1.5 text-slate-400">{item.detail}</td>
                    <td className="px-3 py-1.5">
                      {item.colorHex ? (
                        <span className="flex items-center gap-1.5">
                          <span
                            className="h-3 w-3 rounded-full ring-1 ring-slate-600"
                            style={{ backgroundColor: item.colorHex }}
                          />
                          <span className="text-slate-300">{item.colorName}</span>
                        </span>
                      ) : (
                        <span className="text-slate-500">{item.colorName}</span>
                      )}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono font-semibold text-sky-300">
                      {item.quantity}
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      {canCheckOff ? (
                        <div className="inline-flex items-center gap-1">
                          {(['planned', 'printed', 'mounted'] as BuildStatus[]).map((st) => {
                            const isActive =
                              (st === 'mounted' && allMounted) ||
                              (st === 'printed' && allPrinted) ||
                              (st === 'planned' && item.statuses.planned === item.quantity);
                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() => assignItemsBuildStatus(item.entityIds, st)}
                                className={`rounded px-1.5 py-0.5 text-[10px] capitalize ring-1 transition ${
                                  isActive
                                    ? st === 'mounted'
                                      ? 'bg-emerald-600 text-white ring-emerald-500'
                                      : st === 'printed'
                                        ? 'bg-amber-600 text-white ring-amber-500'
                                        : 'bg-sky-600 text-white ring-sky-500'
                                    : 'bg-slate-900 text-slate-400 ring-slate-700 hover:text-slate-200'
                                }`}
                              >
                                {st}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                          <CheckCircle2 className="h-3 w-3" /> Auto-inferred
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
