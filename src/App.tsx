import { useEffect } from 'react';
import { BomDrawer } from './components/BomDrawer/BomDrawer';
import { RightInspector } from './components/Inspector/RightInspector';
import { MeshImportModal } from './components/Modals/MeshImportModal';
import { LeftSidebar } from './components/Sidebar/LeftSidebar';
import { TopToolbar } from './components/Toolbar/TopToolbar';
import { ViewportCanvas } from './components/Viewport/ViewportCanvas';
import { createDebouncedAutoSaver, loadActiveProject, saveActiveProject } from './storage/db';
import { useProjectStore } from './store/useProjectStore';
import { useUiStore } from './store/useUiStore';

export default function App() {
  const toastMessage = useUiStore((s) => s.toastMessage);
  const showToast = useUiStore((s) => s.showToast);

  // Hydrate persisted project from IndexedDB on startup & attach debounced 400 ms auto-save
  useEffect(() => {
    let active = true;
    const saver = createDebouncedAutoSaver(saveActiveProject, 400);

    void (async () => {
      try {
        const saved = await loadActiveProject();
        if (saved && active) {
          useProjectStore.getState().loadDocument(saved);
          const firstLayer = saved.layers[saved.layers.length - 1]?.id;
          if (firstLayer) {
            useUiStore.getState().setActiveLayerId(firstLayer);
          }
        }
      } catch {
        // Fallback silently to default project if IndexedDB is unavailable
      }
    })();

    const unsubscribe = useProjectStore.subscribe((state, prev) => {
      if (state.present !== prev.present) {
        saver.schedule(state.present);
      }
    });

    const onBeforeUnload = () => {
      void saver.flush();
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      active = false;
      unsubscribe();
      saver.cancel();
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);

  // Global keyboard shortcuts: Undo, Redo, Delete, Rotate, Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inInput) return;

      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          useProjectStore.getState().redo();
        } else {
          useProjectStore.getState().undo();
        }
        return;
      }
      if (meta && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        useProjectStore.getState().redo();
        return;
      }

      if (e.key === 'Escape') {
        useUiStore.getState().setActiveTool('select');
        useUiStore.getState().clearSelection();
        return;
      }

      if (e.key.toLowerCase() === 'r') {
        const { selectedIds, selectedEntityKind } = useUiStore.getState();
        if (selectedEntityKind === 'component' && selectedIds.length === 1) {
          useProjectStore.getState().rotateComponent(selectedIds[0]);
        }
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        const { selectedIds, selectedEntityKind, clearSelection } = useUiStore.getState();
        if (selectedIds.length === 0) return;
        e.preventDefault();
        const store = useProjectStore.getState();
        if (selectedEntityKind === 'obstacle') {
          selectedIds.forEach((id) => store.deleteObstacle(id));
        } else if (selectedEntityKind === 'reference') {
          selectedIds.forEach((id) => store.deleteReferenceObject(id));
        } else {
          store.deletePlates(selectedIds);
          store.deleteComponents(selectedIds);
        }
        clearSelection();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Auto-dismiss toast notifications
  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => showToast(null), 3200);
    return () => clearTimeout(t);
  }, [toastMessage, showToast]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      <TopToolbar />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <LeftSidebar />

        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="relative min-h-0 flex-1">
            <ViewportCanvas />
          </div>
          <BomDrawer />
        </main>

        <RightInspector />
      </div>

      <MeshImportModal />

      {toastMessage && (
        <div className="pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-slate-900/95 px-4 py-2 text-xs font-medium text-sky-200 shadow-xl ring-1 ring-sky-500/50">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
