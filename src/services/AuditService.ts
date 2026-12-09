import type { ActiveDossier, HistoryEntry } from '../types/bihotz';

const HISTORY_STORAGE_KEY = 'bihotz_assistant_history_v1';
const DB_NAME = 'bihotz_local_recovery_db';
const STORE_NAME = 'pending_dossiers';

/**
 * AuditService manages minimal administrative history (strictly NO clinical data,
 * NO birth dates, NO phones, NO TIS, NO NASS) and local IndexedDB recovery for
 * interrupted dossiers so documents are never lost on refresh or errors.
 */
export class AuditService {
  static loadHistory(): HistoryEntry[] {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
    } catch {
      return [];
    }
  }

  static upsertHistoryFromDossier(dossier: ActiveDossier): HistoryEntry[] {
    const entries = this.loadHistory();
    const completedCount = Object.values(dossier.archiveResults).filter(
      (r) => r.status === 'verified' && r.integrityVerified
    ).length;

    let statusLabel: HistoryEntry['statusLabel'] = 'in_progress';
    if (dossier.state === 'COMPLETED') {
      statusLabel = 'completed';
    } else if (dossier.incidents.length > 0 || dossier.signatureStatus === 'issue') {
      statusLabel = 'incident';
    } else if (dossier.state === 'SIGNATURE_MANAGEMENT') {
      statusLabel = 'pending_signature';
    }

    const entry: HistoryEntry = {
      id: dossier.id,
      expedienteNumber: dossier.expedienteNumber,
      date: dossier.createdAt,
      updatedAt: new Date().toISOString(),
      // Minimal privacy-respecting administrative reference only
      cicReference: dossier.confirmedCic || dossier.extraction?.cic || 'Sin CIC',
      patientInitials: this.computeInitials(
        dossier.confirmedNombreApellidos || dossier.extraction?.nombreApellidos || ''
      ),
      state: dossier.state,
      statusLabel,
      destinationsCompleted: completedCount,
      destinationsTotal: 3,
      hasIncidents: dossier.incidents.length > 0,
      incidentSummary: dossier.incidents[dossier.incidents.length - 1],
      isDemoMode: dossier.isDemoMode,
      canResume: dossier.state !== 'COMPLETED' && dossier.state !== 'IDLE',
    };

    const next = [entry, ...entries.filter((e) => e.id !== entry.id)].slice(0, 60);
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage limits gracefully
    }
    return next;
  }

  static removeHistoryEntry(id: string): HistoryEntry[] {
    const next = this.loadHistory().filter((e) => e.id !== id);
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
    void this.deleteRecoverableDossier(id);
    return next;
  }

  static computeInitials(fullName: string): string {
    const parts = fullName
      .trim()
      .split(/\s+/)
      .filter((p) => p.length > 0);
    if (parts.length === 0) return '—';
    return parts
      .slice(0, 4)
      .map((p) => `${p[0].toUpperCase()}.`)
      .join(' ');
  }

  /**
   * Saves an active dossier locally in IndexedDB (including PDF Uint8Array bytes)
   * so an operator can pause during signature wait and resume safely later.
   */
  static async saveRecoverableDossier(dossier: ActiveDossier): Promise<void> {
    if (dossier.state === 'COMPLETED' || dossier.state === 'IDLE') {
      await this.deleteRecoverableDossier(dossier.id);
      return;
    }

    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(dossier);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Non-fatal if browser restricts IndexedDB in private window
    }
  }

  static async loadRecoverableDossier(id: string): Promise<ActiveDossier | null> {
    try {
      const db = await this.openDb();
      return await new Promise<ActiveDossier | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(id);
        req.onsuccess = () => resolve((req.result as ActiveDossier) ?? null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  static async loadLatestPendingDossier(): Promise<ActiveDossier | null> {
    try {
      const db = await this.openDb();
      const all = await new Promise<ActiveDossier[]>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => resolve((req.result as ActiveDossier[]) ?? []);
        req.onerror = () => reject(req.error);
      });
      if (!all.length) return null;
      all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return all[0];
    } catch {
      return null;
    }
  }

  static async deleteRecoverableDossier(id: string): Promise<void> {
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore
    }
  }

  private static openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
}
