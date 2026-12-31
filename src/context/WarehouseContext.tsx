import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  formatDateKey,
  googleProvider,
  handleFirestoreError,
  makeSafeId,
  testConnection,
} from '../lib/firebase';
import { encryptText } from '../lib/encryption';
import {
  UIPreferences,
  applyUIPrefs,
  loadUIPrefs,
  playAlertTone,
  saveUIPrefs,
} from '../lib/theme';
import type {
  ActivationCode,
  ApiKeyRecord,
  ApiRequestLog,
  ApiScope,
  AppNotification,
  BackupSnapshot,
  Invoice,
  InvoiceItem,
  InvoiceType,
  Movement,
  NavSection,
  NotificationSeverity,
  NotificationType,
  PaymentMethod,
  PermissionAction,
  Product,
  SupportTicket,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UserProfile,
  UserRole,
  WebhookConfig,
  WebhookEvent,
  WorkspaceSettings,
} from '../types';
import {
  DEFAULT_ROLE_PERMISSIONS,
  canPerformAction,
  getEffectivePermissions,
  sanitizeActionPermissions,
  sanitizePermissions,
} from '../lib/permissions';
import {
  generatePlaintextApiKey,
  generateWebhookSecret,
  parseAllowedOriginsInput,
  sha256Hex,
} from '../lib/apiClient';

export interface ToastMessage {
  id: string;
  title: string;
  message: string;
  severity: NotificationSeverity;
}

const DEFAULT_SETTINGS: WorkspaceSettings = {
  businessName: 'RaHaF_Soft',
  businessPhone: '',
  businessAddress: '',
  currency: 'ج.م',
  taxRate: 0,
  defaultMinStock: 5,
  invoiceFooter: 'شكراً لتعاملكم معنا — تسليم البضاعة وفق سياسة الاستبدال والاسترجاع.',
  printerPaper: '80mm',
  autoBackupMinutes: 30,
};

interface WarehouseContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  authError: string;
  cloudConnected: boolean;
  previewActivationGate: boolean;
  setPreviewActivationGate: (v: boolean) => void;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;

  role: UserRole;
  isAdmin: boolean;
  isManager: boolean;
  isCashierOrAbove: boolean;
  isActiveMember: boolean;
  workspaceId: string;

  products: Product[];
  invoices: Invoice[];
  movements: Movement[];
  notifications: AppNotification[];
  backups: BackupSnapshot[];
  teamUsers: UserProfile[];
  activationCodes: ActivationCode[];
  supportTickets: SupportTicket[];
  settings: WorkspaceSettings;
  lowStockProducts: Product[];
  unreadCount: number;
  openTicketsCount: number;
  pendingUsersCount: number;
  loadingData: boolean;

  prefs: UIPreferences;
  updatePrefs: (patch: Partial<UIPreferences>) => void;

  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (title: string, message: string, severity?: NotificationSeverity) => void;

  saveProduct: (
    data: Omit<Product, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  deleteProduct: (productId: string) => Promise<void>;
  adjustProductStock: (product: Product, deltaQty: number, note: string) => Promise<void>;
  createInvoice: (input: {
    type: InvoiceType;
    customerName: string;
    customerContact: string;
    items: Array<{ productId: string; quantity: number; unitPrice: number }>;
    discount: number;
    taxRate: number;
    paymentMethod: PaymentMethod;
    notes: string;
  }) => Promise<Invoice>;
  cancelInvoice: (invoice: Invoice) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  sendBroadcastNotification: (
    title: string,
    message: string,
    severity: NotificationSeverity
  ) => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  createCloudBackup: (kind: 'auto' | 'manual', label?: string) => Promise<void>;
  restoreFromBackupPayload: (payloadStr: string) => Promise<number>;
  permissions: NavSection[];
  hasPermission: (section: NavSection) => boolean;
  canAction: (section: NavSection, action: PermissionAction) => boolean;
  updateUserAccess: (
    uid: string,
    patch: {
      role: UserRole;
      active: boolean;
      permissions?: NavSection[];
      actionPermissions?: string[];
    }
  ) => Promise<void>;
  generateActivationCode: (
    label: string,
    role: Exclude<UserRole, 'admin'>,
    permissions?: NavSection[],
    isolationMode?: 'new_client' | 'same_workspace',
    actionPermissions?: string[]
  ) => Promise<{ code: string; workspaceId: string }>;
  deleteActivationCode: (code: string) => Promise<void>;
  redeemActivationCode: (rawCode: string) => Promise<void>;
  updateOwnDisplayName: (displayName: string) => Promise<void>;
  createSupportTicket: (input: {
    subject: string;
    category: TicketCategory;
    priority: TicketPriority;
    message: string;
  }) => Promise<void>;
  replySupportTicket: (ticketId: string, status: TicketStatus, reply: string) => Promise<void>;
  saveSettings: (next: Omit<WorkspaceSettings, 'updatedBy' | 'updatedAt'>) => Promise<void>;
  seedSampleData: () => Promise<void>;

  apiKeys: ApiKeyRecord[];
  webhooks: WebhookConfig[];
  apiLogs: ApiRequestLog[];
  apiKeyUsage: Record<string, { requestsCount: number; lastUsedAt: string }>;
  apiGatewayOnline: boolean;
  apiLastSyncAt: string;
  apiPendingCount: number;
  createApiKey: (input: {
    label: string;
    scopes: ApiScope[];
    allowedOriginsText: string;
    rateLimitPerMin: number;
  }) => Promise<{ rawKey: string; record: ApiKeyRecord }>;
  toggleApiKey: (keyId: string, active: boolean) => Promise<void>;
  deleteApiKey: (keyId: string) => Promise<void>;
  createWebhook: (input: {
    label: string;
    url: string;
    events: WebhookEvent[];
  }) => Promise<WebhookConfig>;
  toggleWebhook: (webhookId: string, active: boolean) => Promise<void>;
  deleteWebhook: (webhookId: string) => Promise<void>;
  testWebhook: (hook: WebhookConfig) => Promise<{ ok: boolean; status: number; error?: string }>;
  syncApiGatewayNow: () => Promise<void>;
}

const WarehouseContext = createContext<WarehouseContextValue | null>(null);

function tsMillis(t?: Timestamp | null): number {
  if (!t) return 0;
  if (typeof t.toMillis === 'function') return t.toMillis();
  return 0;
}

function clampStr(val: string, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

function clampNum(val: number, min = 0, max = 100000000): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function createCodeString(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = (len: number) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `MKH-${seg(4)}-${seg(4)}`;
}

const wsCol = (wsId: string, name: string) => collection(db, 'workspaces', wsId, name);
const wsDoc = (wsId: string, name: string, id: string) => doc(db, 'workspaces', wsId, name, id);

function makeWorkspaceId(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const arr = new Uint8Array(10);
  crypto.getRandomValues(arr);
  return 'ws_' + Array.from(arr, (b) => chars[b % chars.length]).join('');
}

export const WarehouseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [loadingData, setLoadingData] = useState(false);
  const [previewActivationGate, setPreviewActivationGate] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [backups, setBackups] = useState<BackupSnapshot[]>([]);
  const [teamUsers, setTeamUsers] = useState<UserProfile[]>([]);
  const [activationCodes, setActivationCodes] = useState<ActivationCode[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [settings, setSettings] = useState<WorkspaceSettings>(DEFAULT_SETTINGS);
  const [apiKeys, setApiKeys] = useState<ApiKeyRecord[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookConfig[]>([]);
  const [apiLogs, setApiLogs] = useState<ApiRequestLog[]>([]);
  const [apiKeyUsage, setApiKeyUsage] = useState<Record<string, { requestsCount: number; lastUsedAt: string }>>({});
  const [apiGatewayOnline, setApiGatewayOnline] = useState(false);
  const [apiLastSyncAt, setApiLastSyncAt] = useState('');
  const [apiPendingCount, setApiPendingCount] = useState(0);
  const processedActionIdsRef = useRef<Set<string>>(new Set());
  const syncingRef = useRef(false);

  const [prefs, setPrefs] = useState<UIPreferences>(() => {
    const loaded = loadUIPrefs();
    applyUIPrefs(loaded);
    return loaded;
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const seenNotifIds = useRef<Set<string>>(new Set());
  const notifBooted = useRef(false);
  const seenTicketIds = useRef<Set<string>>(new Set());
  const ticketBooted = useRef(false);
  const seenPendingUserIds = useRef<Set<string>>(new Set());
  const usersBooted = useRef(false);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const pushToast = useCallback(
    (title: string, message: string, severity: NotificationSeverity = 'info') => {
      const id = makeSafeId('toast');
      setToasts((prev) => [{ id, title, message, severity }, ...prev].slice(0, 4));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const updatePrefs = useCallback((patch: Partial<UIPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveUIPrefs(next);
      return next;
    });
  }, []);

  useEffect(() => {
    applyUIPrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    testConnection();
  }, []);

  // Auth listener + profile bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthError('');
      setPreviewActivationGate(false);
      if (!u) {
        setProfile(null);
        setProducts([]);
        setInvoices([]);
        setMovements([]);
        setNotifications([]);
        setBackups([]);
        setTeamUsers([]);
        setActivationCodes([]);
        setSupportTickets([]);
        setAuthReady(true);
        notifBooted.current = false;
        seenNotifIds.current.clear();
        return;
      }

      if (!u.emailVerified) {
        setProfile(null);
        setAuthError('يرجى التحقق من بريدك الإلكتروني أولاً للوصول إلى النظام.');
        setAuthReady(true);
        return;
      }

      try {
        const userRef = doc(db, 'users', u.uid);
        const snap = await getDoc(userRef);
        const isBootAdmin = u.email === BOOTSTRAP_ADMIN_EMAIL;
        if (!snap.exists()) {
          const initial: UserProfile = {
            uid: u.uid,
            displayName: clampStr(u.displayName || u.email?.split('@')[0] || 'مستخدم', 120),
            role: isBootAdmin ? 'admin' : 'viewer',
            active: isBootAdmin,
            activationCode: '',
            workspaceId: isBootAdmin ? 'main' : '',
          };
          await setDoc(userRef, {
            uid: initial.uid,
            displayName: initial.displayName,
            role: initial.role,
            active: initial.active,
            activationCode: '',
            workspaceId: initial.workspaceId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'users', u.uid, 'private', 'info'), {
            uid: u.uid,
            email: clampStr(u.email || '', 180),
            updatedAt: serverTimestamp(),
          });
          setProfile(initial);
        } else {
          const data = snap.data() as UserProfile;
          if (isBootAdmin && !data.workspaceId) {
            try {
              await updateDoc(userRef, {
                workspaceId: 'main',
                updatedAt: serverTimestamp(),
              });
              data.workspaceId = 'main';
            } catch {
              data.workspaceId = 'main';
            }
          }
          try {
            const privRef = doc(db, 'users', u.uid, 'private', 'info');
            const privSnap = await getDoc(privRef);
            if (!privSnap.exists() && u.email) {
              await setDoc(privRef, {
                uid: u.uid,
                email: clampStr(u.email, 180),
                updatedAt: serverTimestamp(),
              });
            }
          } catch {
            // non-fatal
          }
          setProfile({
            uid: data.uid,
            displayName: data.displayName,
            role: isBootAdmin ? 'admin' : data.role,
            active: isBootAdmin ? true : data.active,
            activationCode: data.activationCode || '',
            workspaceId: isBootAdmin ? (data.workspaceId || 'main') : (data.workspaceId || ''),
            managerId: data.managerId,
            permissions: data.permissions,
            actionPermissions: data.actionPermissions,
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          });
        }
      } catch (err) {
        console.error(err);
        setAuthError('تعذر تحميل ملف المستخدم. يرجى المحاولة مرة أخرى.');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const role: UserRole = useMemo(() => {
    if (user?.email === BOOTSTRAP_ADMIN_EMAIL && user.emailVerified) return 'admin';
    return profile?.role ?? 'viewer';
  }, [user, profile]);

  const isAdmin = role === 'admin' && Boolean(profile?.active || user?.email === BOOTSTRAP_ADMIN_EMAIL);
  const isManager = isAdmin || (role === 'manager' && Boolean(profile?.active));
  const isCashierOrAbove = isManager || (role === 'cashier' && Boolean(profile?.active));
  const isActiveMember = isAdmin || Boolean(profile?.active);
  const workspaceId = useMemo(() => {
    if (user?.email === BOOTSTRAP_ADMIN_EMAIL && user.emailVerified) {
      return profile?.workspaceId || 'main';
    }
    return profile?.workspaceId || '';
  }, [user, profile?.workspaceId]);
  const cloudConnected = Boolean(user && user.emailVerified && isActiveMember && workspaceId);

  // Live profile updates for role/activation changes
  useEffect(() => {
    if (!authReady || !user?.uid || !user.emailVerified) return;
    const unsub = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          const isBootAdmin = user.email === BOOTSTRAP_ADMIN_EMAIL;
          setProfile({
            uid: data.uid,
            displayName: data.displayName,
            role: isBootAdmin ? 'admin' : data.role,
            active: isBootAdmin ? true : data.active,
            activationCode: data.activationCode || '',
            workspaceId: isBootAdmin ? (data.workspaceId || 'main') : (data.workspaceId || ''),
            managerId: data.managerId,
            permissions: data.permissions,
            actionPermissions: data.actionPermissions,
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          });
        }
      },
      (error) => console.error('Profile listener error', error)
    );
    return unsub;
  }, [authReady, user?.uid, user?.email, user?.emailVerified]);

  // Core business data real-time subscriptions (strictly scoped to workspaces/{workspaceId})
  useEffect(() => {
    if (!authReady || !user?.uid || !isActiveMember || !workspaceId) {
      setProducts([]);
      setInvoices([]);
      setMovements([]);
      setNotifications([]);
      setBackups([]);
      setApiKeys([]);
      setWebhooks([]);
      setApiLogs([]);
      setApiKeyUsage({});
      setApiGatewayOnline(false);
      setApiLastSyncAt('');
      setApiPendingCount(0);
      setSettings(DEFAULT_SETTINGS);
      setLoadingData(false);
      return;
    }

    setLoadingData(true);
    const unsubs: Array<() => void> = [];
    const basePath = `workspaces/${workspaceId}`;

    const pq = query(wsCol(workspaceId, 'products'), where('quantity', '>=', 0), limit(300));
    unsubs.push(
      onSnapshot(
        pq,
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
            .sort((a, b) => tsMillis(b.updatedAt) - tsMillis(a.updatedAt));
          setProducts(list);
          setLoadingData(false);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `${basePath}/products`)
      )
    );

    const iq = query(
      wsCol(workspaceId, 'invoices'),
      where('status', 'in', ['completed', 'cancelled']),
      limit(250)
    );
    unsubs.push(
      onSnapshot(
        iq,
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Invoice, 'id'>) }))
            .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
          setInvoices(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `${basePath}/invoices`)
      )
    );

    const mq = query(wsCol(workspaceId, 'movements'), where('quantity', '>', 0), limit(300));
    unsubs.push(
      onSnapshot(
        mq,
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Movement, 'id'>) }))
            .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
          setMovements(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `${basePath}/movements`)
      )
    );

    const nq = query(
      wsCol(workspaceId, 'notifications'),
      where('type', 'in', ['sale', 'low_stock', 'out_of_stock', 'backup', 'broadcast', 'system']),
      limit(100)
    );
    unsubs.push(
      onSnapshot(
        nq,
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
            .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
          setNotifications(list);

          if (!notifBooted.current) {
            list.forEach((n) => seenNotifIds.current.add(n.id));
            notifBooted.current = true;
          } else {
            list.forEach((n) => {
              if (!seenNotifIds.current.has(n.id)) {
                seenNotifIds.current.add(n.id);
                if (!n.read) {
                  pushToast(n.title, n.message, n.severity);
                  if (prefs.soundAlerts) {
                    playAlertTone(n.type === 'sale' ? 'sale' : 'warning');
                  }
                  if (
                    prefs.browserNotifications &&
                    typeof Notification !== 'undefined' &&
                    Notification.permission === 'granted'
                  ) {
                    try {
                      new Notification(n.title, { body: n.message, icon: '/pwa-192x192.png' });
                    } catch {
                      // ignore
                    }
                  }
                }
              }
            });
          }
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `${basePath}/notifications`)
      )
    );

    unsubs.push(
      onSnapshot(wsDoc(workspaceId, 'settings', 'workspace'), (snap) => {
        if (snap.exists()) {
          setSettings({ ...DEFAULT_SETTINGS, ...(snap.data() as WorkspaceSettings) });
        } else {
          setSettings(DEFAULT_SETTINGS);
        }
      })
    );

    if (isManager) {
      const bq = query(wsCol(workspaceId, 'backups'), where('kind', 'in', ['auto', 'manual']), limit(40));
      unsubs.push(
        onSnapshot(
          bq,
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<BackupSnapshot, 'id'>) }))
              .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
            setBackups(list);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, `${basePath}/backups`)
        )
      );

      unsubs.push(
        onSnapshot(
          query(wsCol(workspaceId, 'apiKeys'), limit(50)),
          (snap) => {
            const list = snap.docs
              .map((d) => ({ ...(d.data() as ApiKeyRecord), id: d.id }))
              .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
            setApiKeys(list);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, `${basePath}/apiKeys`)
        )
      );

      unsubs.push(
        onSnapshot(
          query(wsCol(workspaceId, 'webhooks'), limit(20)),
          (snap) => {
            const list = snap.docs
              .map((d) => ({ ...(d.data() as WebhookConfig), id: d.id }))
              .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
            setWebhooks(list);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, `${basePath}/webhooks`)
        )
      );
    }

    if (isAdmin || isManager) {
      const uq = isAdmin
        ? query(collection(db, 'users'), limit(100))
        : query(
            collection(db, 'users'),
            where('managerId', '==', user.uid),
            where('workspaceId', '==', workspaceId),
            limit(100)
          );
      unsubs.push(
        onSnapshot(
          uq,
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as UserProfile)
              .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || '', 'ar'));
            setTeamUsers(list);

            if (isAdmin) {
              if (!usersBooted.current) {
                list.forEach((u) => {
                  if (!u.active) seenPendingUserIds.current.add(u.uid);
                });
                usersBooted.current = true;
              } else {
                list.forEach((u) => {
                  if (!u.active && !seenPendingUserIds.current.has(u.uid)) {
                    seenPendingUserIds.current.add(u.uid);
                    const title = 'عميل جديد بانتظار التفعيل';
                    const message = `سجّل ${u.displayName || 'عميل جديد'} الدخول وبانتظار كود التفعيل.`;
                    pushToast(title, message, 'warning');
                    if (prefsRef.current.soundAlerts) {
                      playAlertTone('warning');
                    }
                    if (
                      prefsRef.current.browserNotifications &&
                      typeof Notification !== 'undefined' &&
                      Notification.permission === 'granted'
                    ) {
                      try {
                        new Notification(title, { body: message, icon: '/pwa-192x192.png' });
                      } catch {
                        // Ignore notification errors
                      }
                    }
                  }
                });
              }
            }
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'users')
        )
      );
      const cq = isAdmin
        ? query(collection(db, 'activationCodes'), limit(100))
        : query(collection(db, 'activationCodes'), where('createdBy', '==', user.uid), limit(100));
      unsubs.push(
        onSnapshot(
          cq,
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as ActivationCode)
              .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
            setActivationCodes(list);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'activationCodes')
        )
      );
    }

    return () => unsubs.forEach((fn) => fn());
  }, [authReady, user?.uid, isActiveMember, isManager, isAdmin, workspaceId, prefs.soundAlerts, prefs.browserNotifications, pushToast]);

  useEffect(() => {
    ticketBooted.current = false;
    seenTicketIds.current.clear();
    usersBooted.current = false;
    seenPendingUserIds.current.clear();
  }, [user?.uid]);

  useEffect(() => {
    if (!authReady || !user?.uid || !user.emailVerified) return;
    const tq = isAdmin
      ? query(collection(db, 'supportTickets'), limit(100))
      : query(collection(db, 'supportTickets'), where('ownerId', '==', user.uid), limit(50));
    const unsub = onSnapshot(
      tq,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
          .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
        setSupportTickets(list);

        if (isAdmin) {
          if (!ticketBooted.current) {
            list.forEach((t) => seenTicketIds.current.add(t.id));
            ticketBooted.current = true;
          } else {
            list.forEach((t) => {
              if (!seenTicketIds.current.has(t.id)) {
                seenTicketIds.current.add(t.id);
                if (t.status !== 'resolved') {
                  const isActivationReq = t.subject.includes('كود تفعيل');
                  const title = isActivationReq
                    ? 'طلب كود تفعيل جديد'
                    : 'تذكرة دعم فني جديدة';
                  const message = `${t.ownerName}: ${t.subject}`;
                  pushToast(title, message, isActivationReq ? 'warning' : 'info');
                  if (prefsRef.current.soundAlerts) {
                    playAlertTone('warning');
                  }
                  if (
                    prefsRef.current.browserNotifications &&
                    typeof Notification !== 'undefined' &&
                    Notification.permission === 'granted'
                  ) {
                    try {
                      new Notification(title, { body: message, icon: '/pwa-192x192.png' });
                    } catch {
                      // Ignore notification errors
                    }
                  }
                }
              }
            });
          }
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'supportTickets')
    );
    return unsub;
  }, [authReady, user?.uid, user?.emailVerified, isAdmin, pushToast]);

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.quantity <= p.minStock).sort((a, b) => a.quantity - b.quantity),
    [products]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const openTicketsCount = useMemo(
    () => (isAdmin ? supportTickets.filter((t) => t.status !== 'resolved').length : 0),
    [isAdmin, supportTickets]
  );

  const pendingUsersCount = useMemo(
    () => (isAdmin ? teamUsers.filter((u) => !u.active).length : 0),
    [isAdmin, teamUsers]
  );

  const permissions = useMemo(
    () => getEffectivePermissions(role, profile?.permissions),
    [role, profile?.permissions]
  );

  const hasPermission = useCallback(
    (section: NavSection) => {
      if (isAdmin) return true;
      return permissions.includes(section);
    },
    [isAdmin, permissions]
  );

  const canAction = useCallback(
    (section: NavSection, action: PermissionAction) =>
      canPerformAction(role, permissions, profile?.actionPermissions, section, action),
    [role, permissions, profile?.actionPermissions]
  );

  const signInWithGoogle = useCallback(async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error(err);
      setAuthError('تم إلغاء تسجيل الدخول أو حدث خطأ في الاتصال بحساب جوجل.');
    }
  }, []);

  const logout = useCallback(async () => {
    setPreviewActivationGate(false);
    await signOut(auth);
  }, []);

  const generateActivationCode = useCallback(
    async (
      label: string,
      targetRole: Exclude<UserRole, 'admin'>,
      customPermissions?: NavSection[],
      isolationMode?: 'new_client' | 'same_workspace',
      customActionPermissions?: string[]
    ): Promise<{ code: string; workspaceId: string }> => {
      if (!user || (!isAdmin && !isManager)) throw new Error('غير مصرح');
      const safeRole: Exclude<UserRole, 'admin'> = isAdmin
        ? targetRole
        : targetRole === 'viewer'
        ? 'viewer'
        : 'cashier';
      const allowManagerOnly = isAdmin && safeRole === 'manager';
      const safePerms = sanitizePermissions(
        customPermissions && customPermissions.length > 0
          ? customPermissions
          : DEFAULT_ROLE_PERMISSIONS[safeRole],
        allowManagerOnly
      );
      const safeActionPerms = Array.isArray(customActionPermissions)
        ? sanitizeActionPermissions(customActionPermissions, safePerms, allowManagerOnly)
        : undefined;
      const targetWorkspaceId = isAdmin
        ? isolationMode === 'same_workspace'
          ? workspaceId || 'main'
          : makeWorkspaceId()
        : workspaceId;
      if (!targetWorkspaceId) {
        throw new Error('لم يتم تحديد مساحة بيانات للعميل.');
      }
      const code = createCodeString();
      const docPayload: Record<string, unknown> = {
        code,
        label: clampStr(label || 'مستخدم جديد', 120),
        role: safeRole,
        workspaceId: targetWorkspaceId,
        permissions: safePerms,
        used: false,
        usedBy: '',
        usedByName: '',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safeActionPerms && safeActionPerms.length > 0) {
        docPayload.actionPermissions = safeActionPerms;
      }
      try {
        await setDoc(doc(db, 'activationCodes', code), docPayload);
        pushToast('تم إنشاء الكود', `كود التفعيل: ${code}`, 'success');
        return { code, workspaceId: targetWorkspaceId };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `activationCodes/${code}`);
      }
    },
    [user, isAdmin, isManager, workspaceId, pushToast]
  );

  const deleteActivationCode = useCallback(
    async (code: string) => {
      try {
        await deleteDoc(doc(db, 'activationCodes', code));
        pushToast('تم الحذف', `تم إلغاء كود التفعيل ${code}`, 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `activationCodes/${code}`);
      }
    },
    [pushToast]
  );

  const redeemActivationCode = useCallback(
    async (rawCode: string) => {
      if (!user) throw new Error('يرجى تسجيل الدخول أولاً');
      const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9\-]/g, '');
      if (code.length < 6 || code.length > 32) {
        throw new Error('صيغة كود التفعيل غير صحيحة.');
      }

      if (previewActivationGate && isAdmin) {
        // Preview verification for admin testing the client screen
        const codeSnap = await getDoc(doc(db, 'activationCodes', code));
        if (!codeSnap.exists()) {
          throw new Error(`كود التفعيل غير صحيح. تواصل مع ${BOOTSTRAP_ADMIN_EMAIL}`);
        }
        setPreviewActivationGate(false);
        pushToast('تم التحقق بنجاح', 'تم قبول كود التفعيل وإلغاء وضع المعاينة.', 'success');
        return;
      }

      const codeRef = doc(db, 'activationCodes', code);
      let codeSnap;
      try {
        codeSnap = await getDoc(codeRef);
      } catch {
        throw new Error(`كود التفعيل غير صالح أو مستخدم بالفعل. تواصل مع ${BOOTSTRAP_ADMIN_EMAIL}`);
      }

      if (!codeSnap.exists()) {
        throw new Error(`كود التفعيل غير موجود. تواصل مع ${BOOTSTRAP_ADMIN_EMAIL}`);
      }
      const codeData = codeSnap.data() as ActivationCode;
      if (codeData.used) {
        throw new Error('تم استخدام كود التفعيل هذا من قبل.');
      }

      const batch = writeBatch(db);
      batch.update(codeRef, {
        used: true,
        usedBy: user.uid,
        usedByName: clampStr(profile?.displayName || user.displayName || 'عميل', 120),
        updatedAt: serverTimestamp(),
      });
      const userUpdate: Record<string, unknown> = {
        active: true,
        role: codeData.role,
        activationCode: code,
        workspaceId: codeData.workspaceId || `ws_${user.uid}`,
        managerId: codeData.createdBy,
        updatedAt: serverTimestamp(),
      };
      if (Array.isArray(codeData.permissions)) {
        userUpdate.permissions = codeData.permissions;
      }
      if (Array.isArray(codeData.actionPermissions)) {
        userUpdate.actionPermissions = codeData.actionPermissions;
      }
      batch.update(doc(db, 'users', user.uid), userUpdate);

      try {
        await batch.commit();
        pushToast('تم التفعيل بنجاح', 'أهلاً بك! تم تفعيل حسابك بالكامل.', 'success');
      } catch {
        throw new Error('تعذر تفعيل الحساب بهذا الكود. يرجى التأكد من صحته أو التواصل مع الإدارة.');
      }
    },
    [user, profile, previewActivationGate, isAdmin, pushToast]
  );

  const saveProduct = useCallback(
    async (
      data: Omit<Product, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ): Promise<string> => {
      if (!user || !workspaceId) throw new Error('غير مصرح');
      const id = existingId || makeSafeId('prd');
      const ref = wsDoc(workspaceId, 'products', id);
      const cleanVariants = Array.isArray(data.variants)
        ? data.variants
            .slice(0, 50)
            .filter((v) => v && (String(v.color || '').trim() || String(v.size || '').trim()))
            .map((v, idx) => ({
              id: /^[a-zA-Z0-9_\-]+$/.test(String(v.id || '')) ? String(v.id) : makeSafeId(`var${idx}`),
              color: clampStr(String(v.color || ''), 40),
              size: clampStr(String(v.size || ''), 40),
              quantity: clampNum(v.quantity, 0, 10000000),
              price: clampNum(v.price, 0, 100000000),
              barcode: clampStr(String(v.barcode || ''), 64),
              sku: clampStr(String(v.sku || ''), 64),
            }))
        : undefined;
      const payload: Omit<Product, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
        name: clampStr(data.name, 160),
        sku: clampStr(data.sku || id.toUpperCase(), 64),
        barcode: clampStr(data.barcode, 64),
        category: clampStr(data.category || 'عام', 80),
        unit: clampStr(data.unit || 'قطعة', 40),
        buyPrice: clampNum(data.buyPrice),
        sellPrice: clampNum(data.sellPrice),
        quantity: clampNum(data.quantity),
        minStock: clampNum(data.minStock, 0, 10000000),
        supplier: clampStr(data.supplier, 120),
        notes: clampStr(data.notes, 1000),
        ...(cleanVariants !== undefined ? { variants: cleanVariants } : {}),
      };

      try {
        if (existingId) {
          await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
          pushToast('تم التحديث', `تم تحديث بيانات الصنف: ${payload.name}`, 'success');
        } else {
          await setDoc(ref, {
            ...payload,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (payload.quantity <= payload.minStock) {
            await setDoc(wsDoc(workspaceId, 'notifications', makeSafeId('ntf')), {
              title: payload.quantity === 0 ? 'نفاد مخزون صنف' : 'تنبيه قرب نفاذ المخزون',
              message: `الصنف "${payload.name}" برصيد ${payload.quantity} ${payload.unit} (الحد الأدنى ${payload.minStock}).`,
              type: payload.quantity === 0 ? 'out_of_stock' : 'low_stock',
              severity: payload.quantity === 0 ? 'critical' : 'warning',
              productId: id,
              invoiceId: '',
              read: false,
              ownerId: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          pushToast('تمت الإضافة', `تم تسجيل الصنف "${payload.name}" بنجاح.`, 'success');
        }
        return id;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `workspaces/${workspaceId}/products/${id}`);
      }
    },
    [user, workspaceId, pushToast]
  );

  const deleteProduct = useCallback(
    async (productId: string) => {
      if (!workspaceId) return;
      try {
        await deleteDoc(wsDoc(workspaceId, 'products', productId));
        pushToast('تم الحذف', 'تم حذف الصنف من المخزن.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/products/${productId}`);
      }
    },
    [workspaceId, pushToast]
  );

  const adjustProductStock = useCallback(
    async (product: Product, deltaQty: number, note: string) => {
      if (!user || !workspaceId || !deltaQty) return;
      const newQty = Math.max(0, product.quantity + deltaQty);
      const actualDelta = Math.abs(newQty - product.quantity);
      if (actualDelta <= 0) return;
      const batch = writeBatch(db);
      batch.update(wsDoc(workspaceId, 'products', product.id), {
        quantity: newQty,
        updatedAt: serverTimestamp(),
      });
      batch.set(wsDoc(workspaceId, 'movements', makeSafeId('mov')), {
        productId: product.id,
        productName: clampStr(product.name, 160),
        barcode: clampStr(product.barcode, 64),
        type: deltaQty > 0 ? 'adjustment_in' : 'adjustment_out',
        quantity: actualDelta,
        previousQty: product.quantity,
        newQty,
        unitCost: clampNum(product.buyPrice),
        unitPrice: clampNum(product.sellPrice),
        totalValue: Number((actualDelta * product.buyPrice).toFixed(2)),
        invoiceId: '',
        note: clampStr(note || (deltaQty > 0 ? 'إضافة يدوية / باركود' : 'صرف يدوي / باركود'), 500),
        dateKey: formatDateKey(),
        ownerId: user.uid,
        createdByName: clampStr(profile?.displayName || user.displayName || 'مستخدم', 120),
        createdAt: serverTimestamp(),
      });
      if (newQty <= product.minStock) {
        batch.set(wsDoc(workspaceId, 'notifications', makeSafeId('ntf')), {
          title: newQty === 0 ? 'نفاد مخزون صنف' : 'تنبيه قرب نفاذ المخزون',
          message: `الصنف "${product.name}" وصل إلى ${newQty} ${product.unit} (الحد الأدنى ${product.minStock}).`,
          type: newQty === 0 ? 'out_of_stock' : 'low_stock',
          severity: newQty === 0 ? 'critical' : 'warning',
          productId: product.id,
          invoiceId: '',
          read: false,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
        pushToast(
          deltaQty > 0 ? 'تم توريد الكمية' : 'تم صرف الكمية',
          `${product.name}: الرصيد الجديد ${newQty} ${product.unit}`,
          'success'
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/products/${product.id}`);
      }
    },
    [user, workspaceId, profile, pushToast]
  );

  const createInvoice = useCallback(
    async (input: {
      type: InvoiceType;
      customerName: string;
      customerContact: string;
      items: Array<{ productId: string; quantity: number; unitPrice: number }>;
      discount: number;
      taxRate: number;
      paymentMethod: PaymentMethod;
      notes: string;
    }): Promise<Invoice> => {
      if (!user || !workspaceId) throw new Error('غير مصرح');
      if (!input.items.length) throw new Error('أضف صنفاً واحداً على الأقل');

      const productMap = new Map(products.map((p) => [p.id, p]));
      const invoiceItems: InvoiceItem[] = [];
      let subtotal = 0;
      let totalCost = 0;

      for (const row of input.items) {
        const prod = productMap.get(row.productId);
        if (!prod) throw new Error('أحد الأصناف غير موجود');
        const qty = clampNum(row.quantity, 0.01, 1000000);
        if (input.type === 'sale' && qty > prod.quantity) {
          throw new Error(`الكمية المتاحة من "${prod.name}" هي ${prod.quantity} فقط.`);
        }
        const price = clampNum(row.unitPrice);
        const lineTotal = Number((qty * price).toFixed(2));
        subtotal += lineTotal;
        totalCost += qty * prod.buyPrice;
        invoiceItems.push({
          productId: prod.id,
          name: clampStr(prod.name, 160),
          barcode: clampStr(prod.barcode, 64),
          quantity: qty,
          unitPrice: price,
          buyPrice: prod.buyPrice,
          lineTotal,
        });
      }

      const discount = clampNum(input.discount, 0, subtotal);
      const afterDiscount = Math.max(0, subtotal - discount);
      const tax = Number(((afterDiscount * clampNum(input.taxRate, 0, 100)) / 100).toFixed(2));
      const total = Number((afterDiscount + tax).toFixed(2));
      const profit = input.type === 'sale' ? Number((afterDiscount - totalCost).toFixed(2)) : 0;

      const encryptedContact = input.customerContact.trim()
        ? clampStr(await encryptText(input.customerContact.trim()), 2000)
        : '';

      const invId = makeSafeId(input.type === 'sale' ? 'inv' : 'pur');
      const invoiceNumber = `${input.type === 'sale' ? 'INV' : 'PUR'}-${String(Date.now()).slice(-6)}`;
      const dateKey = formatDateKey();
      const createdByName = clampStr(profile?.displayName || user.displayName || 'مستخدم', 120);

      const batch = writeBatch(db);
      const invoiceData = {
        invoiceNumber,
        type: input.type,
        customerName: clampStr(input.customerName || (input.type === 'sale' ? 'عميل نقدي' : 'مورد عام'), 160),
        encryptedContact,
        items: invoiceItems.slice(0, 50),
        subtotal: Number(subtotal.toFixed(2)),
        discount: Number(discount.toFixed(2)),
        tax,
        total,
        profit,
        paymentMethod: input.paymentMethod,
        status: 'completed' as const,
        notes: clampStr(input.notes, 500),
        dateKey,
        ownerId: user.uid,
        createdByName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      batch.set(wsDoc(workspaceId, 'invoices', invId), invoiceData);

      for (const item of invoiceItems.slice(0, 50)) {
        const prod = productMap.get(item.productId)!;
        const newQty =
          input.type === 'sale'
            ? Math.max(0, Number((prod.quantity - item.quantity).toFixed(3)))
            : Number((prod.quantity + item.quantity).toFixed(3));
        batch.update(wsDoc(workspaceId, 'products', prod.id), { quantity: newQty, updatedAt: serverTimestamp() });
        batch.set(wsDoc(workspaceId, 'movements', makeSafeId('mov')), {
          productId: prod.id,
          productName: item.name,
          barcode: item.barcode,
          type: input.type,
          quantity: item.quantity,
          previousQty: prod.quantity,
          newQty,
          unitCost: prod.buyPrice,
          unitPrice: item.unitPrice,
          totalValue: item.lineTotal,
          invoiceId: invId,
          note: clampStr(`فاتورة ${invoiceNumber}`, 500),
          dateKey,
          ownerId: user.uid,
          createdByName,
          createdAt: serverTimestamp(),
        });
        if (input.type === 'sale' && newQty <= prod.minStock) {
          batch.set(wsDoc(workspaceId, 'notifications', makeSafeId('ntf')), {
            title: newQty === 0 ? 'نفاد مخزون صنف' : 'تنبيه قرب نفاذ المخزون',
            message: `الصنف "${prod.name}" وصل إلى ${newQty} ${prod.unit} بعد الفاتورة ${invoiceNumber}.`,
            type: newQty === 0 ? 'out_of_stock' : 'low_stock',
            severity: newQty === 0 ? 'critical' : 'warning',
            productId: prod.id,
            invoiceId: invId,
            read: false,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (input.type === 'sale') {
        batch.set(wsDoc(workspaceId, 'notifications', makeSafeId('ntf')), {
          title: 'عملية بيع جديدة',
          message: `فاتورة ${invoiceNumber} بقيمة ${total.toLocaleString('en-US')} ${settings.currency} — ${invoiceData.customerName}`,
          type: 'sale',
          severity: 'success',
          productId: '',
          invoiceId: invId,
          read: false,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
        return {
          id: invId,
          ...invoiceData,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/invoices/${invId}`);
      }
    },
    [user, workspaceId, profile, products, settings.currency]
  );

  const cancelInvoice = useCallback(
    async (invoice: Invoice) => {
      if (!user || !workspaceId || invoice.status === 'cancelled') return;
      const productMap = new Map(products.map((p) => [p.id, p]));
      const batch = writeBatch(db);
      batch.update(wsDoc(workspaceId, 'invoices', invoice.id), { status: 'cancelled', updatedAt: serverTimestamp() });
      for (const item of invoice.items) {
        const prod = productMap.get(item.productId);
        if (!prod) continue;
        const newQty =
          invoice.type === 'sale' ? prod.quantity + item.quantity : Math.max(0, prod.quantity - item.quantity);
        batch.update(wsDoc(workspaceId, 'products', prod.id), { quantity: newQty, updatedAt: serverTimestamp() });
        batch.set(wsDoc(workspaceId, 'movements', makeSafeId('mov')), {
          productId: prod.id,
          productName: item.name,
          barcode: item.barcode,
          type: invoice.type === 'sale' ? 'adjustment_in' : 'adjustment_out',
          quantity: item.quantity,
          previousQty: prod.quantity,
          newQty,
          unitCost: prod.buyPrice,
          unitPrice: item.unitPrice,
          totalValue: item.lineTotal,
          invoiceId: invoice.id,
          note: `عكس وإلغاء الفاتورة ${invoice.invoiceNumber}`,
          dateKey: formatDateKey(),
          ownerId: user.uid,
          createdByName: clampStr(profile?.displayName || 'مستخدم', 120),
          createdAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
        pushToast('تم الإلغاء', `تم إلغاء الفاتورة ${invoice.invoiceNumber} واستعادة الكميات.`, 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/invoices/${invoice.id}`);
      }
    },
    [user, workspaceId, profile, products, pushToast]
  );

  const markNotificationRead = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await updateDoc(wsDoc(workspaceId, 'notifications', id), { read: true, updatedAt: serverTimestamp() });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/notifications/${id}`);
    }
  }, [workspaceId]);

  const markAllNotificationsRead = useCallback(async () => {
    if (!workspaceId) return;
    const unread = notifications.filter((n) => !n.read);
    if (!unread.length) return;
    const batch = writeBatch(db);
    unread.slice(0, 50).forEach((n) => {
      batch.update(wsDoc(workspaceId, 'notifications', n.id), { read: true, updatedAt: serverTimestamp() });
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/notifications`);
    }
  }, [workspaceId, notifications]);

  const sendBroadcastNotification = useCallback(
    async (title: string, message: string, severity: NotificationSeverity) => {
      if (!user || !workspaceId) return;
      const nid = makeSafeId('ntf');
      try {
        await setDoc(wsDoc(workspaceId, 'notifications', nid), {
          title: clampStr(title, 140),
          message: clampStr(message, 500),
          type: 'broadcast' as NotificationType,
          severity,
          productId: '',
          invoiceId: '',
          read: false,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('تم الإرسال', 'تم إرسال الإشعار الفوري لكافة الأجهزة المتصلة.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/notifications/${nid}`);
      }
    },
    [user, workspaceId, pushToast]
  );

  const deleteNotification = useCallback(async (id: string) => {
    if (!workspaceId) return;
    try {
      await deleteDoc(wsDoc(workspaceId, 'notifications', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/notifications/${id}`);
    }
  }, [workspaceId]);

  const createCloudBackup = useCallback(
    async (kind: 'auto' | 'manual', label?: string) => {
      if (!user || !isManager || !workspaceId) return;
      const rawJson = JSON.stringify({
        version: 1,
        workspaceId,
        exportedAt: new Date().toISOString(),
        products: products.map((p) => ({
          id: p.id,
          name: p.name,
          sku: p.sku,
          barcode: p.barcode,
          category: p.category,
          unit: p.unit,
          buyPrice: p.buyPrice,
          sellPrice: p.sellPrice,
          quantity: p.quantity,
          minStock: p.minStock,
          supplier: p.supplier,
          notes: p.notes,
        })),
        settings,
      });
      let payload = await encryptText(rawJson);
      let encrypted = true;
      if (payload.length > 240000) {
        payload = '';
        encrypted = false;
      }
      const id = makeSafeId('bkp');
      try {
        await setDoc(wsDoc(workspaceId, 'backups', id), {
          label: clampStr(
            label ||
              (kind === 'auto'
                ? `نسخة تلقائية ${new Date().toLocaleDateString('ar-EG')}`
                : `نسخة يدوية ${new Date().toLocaleString('ar-EG')}`),
            140
          ),
          kind,
          productsCount: products.length,
          invoicesCount: invoices.length,
          movementsCount: movements.length,
          encrypted,
          payload,
          ownerId: user.uid,
          createdByName: clampStr(profile?.displayName || 'مستخدم', 120),
          createdAt: serverTimestamp(),
        });
        if (kind === 'manual') {
          pushToast('تم النسخ الاحتياطي', 'تم حفظ نسخة احتياطية سحابية مشفرة بنجاح.', 'success');
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/backups/${id}`);
      }
    },
    [user, isManager, workspaceId, profile, products, invoices.length, movements.length, settings, pushToast]
  );

  const restoreFromBackupPayload = useCallback(
    async (payloadStr: string): Promise<number> => {
      if (!user || !isManager || !workspaceId) throw new Error('صلاحية غير كافية للاستعادة');
      const parsed = JSON.parse(payloadStr) as { products?: Array<Partial<Product> & { id?: string }> };
      if (!Array.isArray(parsed.products)) throw new Error('صيغة ملف النسخة غير صالحة');
      let restored = 0;
      const batch = writeBatch(db);
      for (const p of parsed.products.slice(0, 100)) {
        if (!p.name) continue;
        const pid = p.id && /^[a-zA-Z0-9_\-]+$/.test(p.id) ? p.id : makeSafeId('prd');
        batch.set(wsDoc(workspaceId, 'products', pid), {
          name: clampStr(p.name, 160),
          sku: clampStr(p.sku || pid.toUpperCase(), 64),
          barcode: clampStr(p.barcode || '', 64),
          category: clampStr(p.category || 'عام', 80),
          unit: clampStr(p.unit || 'قطعة', 40),
          buyPrice: clampNum(p.buyPrice ?? 0),
          sellPrice: clampNum(p.sellPrice ?? 0),
          quantity: clampNum(p.quantity ?? 0),
          minStock: clampNum(p.minStock ?? 5),
          supplier: clampStr(p.supplier || '', 120),
          notes: clampStr(p.notes || '', 1000),
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        restored++;
      }
      await batch.commit();
      pushToast('تمت الاستعادة', `تمت استعادة ${restored} صنف بنجاح.`, 'success');
      return restored;
    },
    [user, isManager, workspaceId, pushToast]
  );

  useEffect(() => {
    if (!isManager || !workspaceId || !settings.autoBackupMinutes || settings.autoBackupMinutes <= 0) return;
    if (products.length === 0) return;
    const ms = Math.max(10, settings.autoBackupMinutes) * 60 * 1000;
    const lastKey = `makhzani_last_auto_bkp_${workspaceId}`;
    const timer = setInterval(() => {
      const last = Number(localStorage.getItem(lastKey) || 0);
      if (Date.now() - last >= ms) {
        localStorage.setItem(lastKey, String(Date.now()));
        createCloudBackup('auto').catch(() => {});
      }
    }, 60 * 1000);
    return () => clearInterval(timer);
  }, [isManager, workspaceId, settings.autoBackupMinutes, products.length, createCloudBackup]);

  const updateUserAccess = useCallback(
    async (
      uid: string,
      patch: {
        role: UserRole;
        active: boolean;
        permissions?: NavSection[];
        actionPermissions?: string[];
      }
    ) => {
      if (!isAdmin && !isManager) return;
      const safeRole: UserRole = isAdmin
        ? patch.role
        : patch.role === 'viewer'
        ? 'viewer'
        : 'cashier';
      const allowManagerOnly = isAdmin && (safeRole === 'admin' || safeRole === 'manager');
      const payload: Record<string, unknown> = {
        role: safeRole,
        active: patch.active,
        updatedAt: serverTimestamp(),
      };
      if (patch.permissions) {
        const cleanSections = sanitizePermissions(patch.permissions, allowManagerOnly);
        payload.permissions = cleanSections;
        if (Array.isArray(patch.actionPermissions)) {
          payload.actionPermissions = sanitizeActionPermissions(
            patch.actionPermissions,
            cleanSections,
            allowManagerOnly
          );
        }
      }
      try {
        await updateDoc(doc(db, 'users', uid), payload);
        pushToast('تم تحديث الصلاحيات', 'تم تعديل دور وصلاحيات المستخدم بنجاح.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [isAdmin, isManager, pushToast]
  );

  const updateOwnDisplayName = useCallback(
    async (displayName: string) => {
      if (!user) return;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          displayName: clampStr(displayName, 120),
          updatedAt: serverTimestamp(),
        });
        pushToast('تم الحفظ', 'تم تحديث الاسم المعروض بنجاح.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [user, pushToast]
  );

  const createSupportTicket = useCallback(
    async (input: {
      subject: string;
      category: TicketCategory;
      priority: TicketPriority;
      message: string;
    }) => {
      if (!user) return;
      const id = makeSafeId('tkt');
      try {
        await setDoc(doc(db, 'supportTickets', id), {
          subject: clampStr(input.subject, 160),
          category: input.category,
          priority: input.priority,
          message: clampStr(input.message, 2000),
          status: 'open',
          reply: '',
          ownerId: user.uid,
          ownerName: clampStr(profile?.displayName || user.displayName || 'مستخدم', 120),
          workspaceId: clampStr(workspaceId || '', 64),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('تم إرسال الطلب', 'تم تسجيل تذكرة الدعم الفني بنجاح.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `supportTickets/${id}`);
      }
    },
    [user, profile, workspaceId, pushToast]
  );

  const replySupportTicket = useCallback(
    async (ticketId: string, status: TicketStatus, reply: string) => {
      try {
        await updateDoc(doc(db, 'supportTickets', ticketId), {
          status,
          reply: clampStr(reply, 2000),
          updatedAt: serverTimestamp(),
        });
        pushToast('تم تحديث التذكرة', 'تم حفظ الرد وحالة تذكرة الدعم الفني.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${ticketId}`);
      }
    },
    [pushToast]
  );

  const saveSettings = useCallback(
    async (next: Omit<WorkspaceSettings, 'updatedBy' | 'updatedAt'>) => {
      if (!user || !workspaceId) return;
      try {
        await setDoc(wsDoc(workspaceId, 'settings', 'workspace'), {
          businessName: clampStr(next.businessName, 120),
          businessPhone: clampStr(next.businessPhone, 40),
          businessAddress: clampStr(next.businessAddress, 240),
          currency: clampStr(next.currency, 16),
          taxRate: clampNum(next.taxRate, 0, 100),
          defaultMinStock: clampNum(next.defaultMinStock, 0, 100000),
          invoiceFooter: clampStr(next.invoiceFooter, 240),
          printerPaper: next.printerPaper,
          autoBackupMinutes: clampNum(next.autoBackupMinutes, 0, 1440),
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
        pushToast('تم حفظ الإعدادات', 'تم تحديث إعدادات المخزن والطابعة على كافة الأجهزة.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/settings/workspace`);
      }
    },
    [user, workspaceId, pushToast]
  );

  const seedSampleData = useCallback(async () => {
    if (!user || !isManager || !workspaceId) return;
    const samples = [
      { id: 'prd_sample_1', name: 'شاشة عرض LED 24 بوصة', sku: 'SCR-24', barcode: '6221000100011', category: 'إلكترونيات', unit: 'جهاز', buyPrice: 2800, sellPrice: 3650, quantity: 14, minStock: 5, supplier: 'شركة النور للتوزيع', notes: 'ضمان سنتين شامل' },
      { id: 'prd_sample_2', name: 'لوحة مفاتيح ميكانيكية لاسلكية', sku: 'KBD-09', barcode: '6221000100028', category: 'إكسسوارات', unit: 'قطعة', buyPrice: 650, sellPrice: 920, quantity: 3, minStock: 6, supplier: 'التقنية الحديثة', notes: 'قرب النفاذ — يفضل إعادة الطلب' },
      { id: 'prd_sample_3', name: 'فأرة لاسلكية احترافية', sku: 'MSE-42', barcode: '6221000100035', category: 'إكسسوارات', unit: 'قطعة', buyPrice: 240, sellPrice: 380, quantity: 28, minStock: 8, supplier: 'التقنية الحديثة', notes: 'متوفرة باللون الأسود' },
      { id: 'prd_sample_4', name: 'طابعة حرارية للفواتير 80mm', sku: 'PRN-80', barcode: '6221000100042', category: 'معدات نقاط بيع', unit: 'جهاز', buyPrice: 1750, sellPrice: 2400, quantity: 2, minStock: 4, supplier: 'الرواد للأنظمة', notes: 'تدعم USB والشبكة' },
      { id: 'prd_sample_5', name: 'قارئ باركود ليزر USB', sku: 'SCN-11', barcode: '6221000100059', category: 'معدات نقاط بيع', unit: 'جهاز', buyPrice: 480, sellPrice: 750, quantity: 11, minStock: 5, supplier: 'الرواد للأنظمة', notes: 'قراءة سريعة 1D/2D' },
      { id: 'prd_sample_6', name: 'رول ورق حراري 80مم (كرتونة)', sku: 'PAP-80', barcode: '6221000100066', category: 'مستلزمات', unit: 'كرتونة', buyPrice: 420, sellPrice: 590, quantity: 0, minStock: 5, supplier: 'المتحدة للورق', notes: 'نفذ المخزون — طلب عاجل' },
    ];
    const batch = writeBatch(db);
    samples.forEach((s) => {
      batch.set(wsDoc(workspaceId, 'products', s.id), {
        ...s,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    batch.set(wsDoc(workspaceId, 'notifications', makeSafeId('ntf')), {
      title: 'تنبيهات المخزون النشطة',
      message: 'يوجد أصناف وصلت إلى الحد الأدنى أو نفذت بالفعل وتحتاج لإعادة توريد.',
      type: 'low_stock',
      severity: 'warning',
      productId: 'prd_sample_2',
      invoiceId: '',
      read: false,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
      pushToast('تم تحميل البيانات', 'تم إضافة 6 أصناف تجريبية مع باركود جاهز للاختبار.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/products`);
    }
  }, [user, isManager, workspaceId, pushToast]);

  // ---------- API Integration CRUD & Live Gateway Sync ----------
  const createApiKey = useCallback(
    async (input: {
      label: string;
      scopes: ApiScope[];
      allowedOriginsText: string;
      rateLimitPerMin: number;
    }): Promise<{ rawKey: string; record: ApiKeyRecord }> => {
      if (!user || !isManager || !workspaceId) throw new Error('غير مصرح');
      const { rawKey, prefix } = generatePlaintextApiKey();
      const keyHash = await sha256Hex(rawKey);
      const id = makeSafeId('key');
      const allowedOrigins = parseAllowedOriginsInput(input.allowedOriginsText);
      const scopes = Array.from(new Set(input.scopes)).slice(0, 5);
      if (scopes.length === 0) throw new Error('يرجى اختيار صلاحية واحدة على الأقل للمفتاح.');
      const rateLimitPerMin = clampNum(input.rateLimitPerMin, 10, 300);
      const label = clampStr(input.label, 120) || 'موقع خارجي';

      try {
        await setDoc(wsDoc(workspaceId, 'apiKeys', id), {
          id,
          label,
          prefix,
          keyHash,
          scopes,
          allowedOrigins,
          rateLimitPerMin,
          active: true,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('تم إنشاء مفتاح API', 'انسخ المفتاح الآن — لن يظهر كاملاً مرة أخرى.', 'success');
        return {
          rawKey,
          record: {
            id,
            label,
            prefix,
            keyHash,
            scopes,
            allowedOrigins,
            rateLimitPerMin,
            active: true,
            ownerId: user.uid,
          },
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/apiKeys/${id}`);
        throw err;
      }
    },
    [user, isManager, workspaceId, pushToast]
  );

  const toggleApiKey = useCallback(
    async (keyId: string, active: boolean) => {
      if (!user || !isManager || !workspaceId) return;
      try {
        await updateDoc(wsDoc(workspaceId, 'apiKeys', keyId), {
          active,
          updatedAt: serverTimestamp(),
        });
        pushToast(active ? 'تم تفعيل المفتاح' : 'تم إيقاف المفتاح', active ? 'أصبح المفتاح جاهزاً للعمل.' : 'تم تعطيل المفتاح فوراً.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/apiKeys/${keyId}`);
      }
    },
    [user, isManager, workspaceId, pushToast]
  );

  const deleteApiKey = useCallback(
    async (keyId: string) => {
      if (!user || !isManager || !workspaceId) return;
      try {
        await deleteDoc(wsDoc(workspaceId, 'apiKeys', keyId));
        pushToast('تم حذف المفتاح', 'تم إلغاء مفتاح API بشكل نهائي.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/apiKeys/${keyId}`);
      }
    },
    [user, isManager, workspaceId, pushToast]
  );

  const createWebhook = useCallback(
    async (input: { label: string; url: string; events: WebhookEvent[] }): Promise<WebhookConfig> => {
      if (!user || !isManager || !workspaceId) throw new Error('غير مصرح');
      const cleanUrl = clampStr(input.url, 500);
      if (!/^https?:\/\/.+/.test(cleanUrl)) {
        throw new Error('يجب أن يبدأ الرابط بـ https:// أو http://');
      }
      const events = Array.from(new Set(input.events)).slice(0, 4);
      if (events.length === 0) throw new Error('اختر حدثاً واحداً على الأقل.');
      const id = makeSafeId('whk');
      const label = clampStr(input.label, 120) || 'رابط إشعار خارجي';
      const signingSecret = generateWebhookSecret();
      try {
        await setDoc(wsDoc(workspaceId, 'webhooks', id), {
          id,
          label,
          url: cleanUrl,
          signingSecret,
          events,
          active: true,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('تم إضافة Webhook', 'سيتم إرسال إشعارات موقّعة تلقائياً لهذا الرابط.', 'success');
        return {
          id,
          label,
          url: cleanUrl,
          signingSecret,
          events,
          active: true,
          ownerId: user.uid,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/webhooks/${id}`);
        throw err;
      }
    },
    [user, isManager, workspaceId, pushToast]
  );

  const toggleWebhook = useCallback(
    async (webhookId: string, active: boolean) => {
      if (!user || !isManager || !workspaceId) return;
      try {
        await updateDoc(wsDoc(workspaceId, 'webhooks', webhookId), {
          active,
          updatedAt: serverTimestamp(),
        });
        pushToast(active ? 'تم تفعيل Webhook' : 'تم إيقاف Webhook', '', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/webhooks/${webhookId}`);
      }
    },
    [user, isManager, workspaceId, pushToast]
  );

  const deleteWebhook = useCallback(
    async (webhookId: string) => {
      if (!user || !isManager || !workspaceId) return;
      try {
        await deleteDoc(wsDoc(workspaceId, 'webhooks', webhookId));
        pushToast('تم حذف Webhook', 'تم إزالة الرابط من مساحتك.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/webhooks/${webhookId}`);
      }
    },
    [user, isManager, workspaceId, pushToast]
  );

  const testWebhook = useCallback(
    async (hook: WebhookConfig): Promise<{ ok: boolean; status: number; error?: string }> => {
      if (!user) return { ok: false, status: 0, error: 'يجب تسجيل الدخول أولاً.' };
      try {
        const token = await user.getIdToken();
        const resp = await fetch('/api/internal/webhook/test', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            label: hook.label,
            url: hook.url,
            signingSecret: hook.signingSecret,
          }),
        });
        const data = (await resp.json()) as { ok?: boolean; status?: number; error?: string };
        return {
          ok: Boolean(data.ok),
          status: Number(data.status || resp.status),
          error: data.error,
        };
      } catch (err) {
        return {
          ok: false,
          status: 0,
          error: err instanceof Error ? err.message : 'تعذر الوصول للرابط.',
        };
      }
    },
    [user]
  );

  const syncDataRef = useRef({
    apiKeys,
    webhooks,
    products,
    invoices,
    settings,
    saveProduct,
    adjustProductStock,
    createInvoice,
  });
  syncDataRef.current = {
    apiKeys,
    webhooks,
    products,
    invoices,
    settings,
    saveProduct,
    adjustProductStock,
    createInvoice,
  };

  const syncApiGatewayNow = useCallback(async () => {
    if (!user || !isManager || !workspaceId || syncingRef.current) return;
    syncingRef.current = true;
    try {
      const token = await user.getIdToken();
      const snap = syncDataRef.current;
      const resp = await fetch('/api/internal/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          keys: snap.apiKeys.map((k) => ({
            id: k.id,
            label: k.label,
            prefix: k.prefix,
            keyHash: k.keyHash,
            scopes: k.scopes,
            allowedOrigins: k.allowedOrigins || [],
            rateLimitPerMin: k.rateLimitPerMin || 60,
            active: k.active,
          })),
          webhooks: snap.webhooks.map((w) => ({
            id: w.id,
            label: w.label,
            url: w.url,
            signingSecret: w.signingSecret,
            events: w.events,
            active: w.active,
          })),
          products: snap.products.map((p) => ({
            id: p.id,
            name: p.name,
            sku: p.sku,
            barcode: p.barcode,
            category: p.category,
            unit: p.unit,
            buyPrice: p.buyPrice,
            sellPrice: p.sellPrice,
            quantity: p.quantity,
            minStock: p.minStock,
            supplier: p.supplier,
            notes: p.notes,
            updatedAt: p.updatedAt?.toDate ? p.updatedAt.toDate().toISOString() : undefined,
          })),
          invoices: snap.invoices.map((inv) => ({
            id: inv.id,
            invoiceNumber: inv.invoiceNumber,
            type: inv.type,
            customerName: inv.customerName,
            items: inv.items.map((it) => ({
              productId: it.productId,
              name: it.name,
              barcode: it.barcode,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              lineTotal: it.lineTotal,
            })),
            subtotal: inv.subtotal,
            discount: inv.discount,
            tax: inv.tax,
            total: inv.total,
            paymentMethod: inv.paymentMethod,
            status: inv.status,
            dateKey: inv.dateKey,
            notes: inv.notes,
            createdAt: inv.createdAt?.toDate ? inv.createdAt.toDate().toISOString() : undefined,
          })),
          settings: {
            businessName: snap.settings.businessName,
            businessPhone: snap.settings.businessPhone,
            businessAddress: snap.settings.businessAddress,
            currency: snap.settings.currency,
            taxRate: snap.settings.taxRate,
          },
        }),
      });

      if (!resp.ok) {
        setApiGatewayOnline(false);
        return;
      }

      const data = (await resp.json()) as {
        ok?: boolean;
        lastSyncAt?: string;
        logs?: ApiRequestLog[];
        usageByKey?: Record<string, { requestsCount: number; lastUsedAt: string }>;
        pendingActions?: Array<{
          actionId: string;
          kind: 'create_order' | 'create_product' | 'adjust_stock';
          keyLabel: string;
          payload: Record<string, unknown>;
        }>;
      };

      setApiGatewayOnline(Boolean(data.ok));
      if (data.lastSyncAt) setApiLastSyncAt(data.lastSyncAt);
      if (Array.isArray(data.logs)) setApiLogs(data.logs);
      if (data.usageByKey) setApiKeyUsage(data.usageByKey);

      const pending = Array.isArray(data.pendingActions) ? data.pendingActions : [];
      setApiPendingCount(pending.length);

      const ackedIds: string[] = [];
      for (const act of pending) {
        if (processedActionIdsRef.current.has(act.actionId)) {
          ackedIds.push(act.actionId);
          continue;
        }
        try {
          if (act.kind === 'create_product') {
            const p = act.payload;
            await snap.saveProduct({
              name: String(p.name || ''),
              sku: String(p.sku || ''),
              barcode: String(p.barcode || ''),
              category: String(p.category || 'عام'),
              unit: String(p.unit || 'قطعة'),
              buyPrice: Number(p.buyPrice || 0),
              sellPrice: Number(p.sellPrice || 0),
              quantity: Number(p.quantity || 0),
              minStock: Number(p.minStock || 5),
              supplier: String(p.supplier || ''),
              notes: String(p.notes || ''),
            });
            processedActionIdsRef.current.add(act.actionId);
            ackedIds.push(act.actionId);
          } else if (act.kind === 'adjust_stock') {
            const p = act.payload;
            const prod = snap.products.find((item) => item.id === p.productId);
            if (prod) {
              await snap.adjustProductStock(prod, Number(p.deltaQty || 0), String(p.note || 'API'));
            }
            processedActionIdsRef.current.add(act.actionId);
            ackedIds.push(act.actionId);
          } else if (act.kind === 'create_order') {
            const p = act.payload;
            const items = Array.isArray(p.items)
              ? (p.items as Array<{ productId: string; quantity: number; unitPrice: number }>)
              : [];
            if (items.length > 0) {
              await snap.createInvoice({
                type: 'sale',
                customerName: String(p.customerName || 'عميل خارجي'),
                customerContact: String(p.customerContact || ''),
                items,
                discount: Number(p.discount || 0),
                taxRate: Number(p.taxRate || 0),
                paymentMethod: (p.paymentMethod as PaymentMethod) || 'transfer',
                notes: String(p.notes || `طلب خارجي (${act.keyLabel})`),
              });
              if (prefsRef.current.soundAlerts) {
                playAlertTone('sale');
              }
            }
            processedActionIdsRef.current.add(act.actionId);
            ackedIds.push(act.actionId);
          }
        } catch (err) {
          console.error('Failed to commit queued API action:', act.actionId, err);
        }
      }

      if (ackedIds.length > 0) {
        await fetch('/api/internal/ack', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ actionIds: ackedIds }),
        });
        setApiPendingCount(Math.max(0, pending.length - ackedIds.length));
      }
    } catch {
      setApiGatewayOnline(false);
    } finally {
      syncingRef.current = false;
    }
  }, [user, isManager, workspaceId]);

  // Debounced auto-sync to API gateway whenever manager's workspace data changes
  useEffect(() => {
    if (!authReady || !user || !isManager || !workspaceId) return;
    if (apiKeys.length === 0 && webhooks.length === 0) return;
    const timer = window.setTimeout(() => {
      void syncApiGatewayNow();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [authReady, user, isManager, workspaceId, apiKeys, webhooks, products, invoices, settings, syncApiGatewayNow]);

  // Pull queued external orders/stock changes periodically when API keys are active
  useEffect(() => {
    if (!authReady || !user || !isManager || !workspaceId) return;
    if (apiKeys.every((k) => !k.active)) return;
    const interval = window.setInterval(() => {
      void syncApiGatewayNow();
    }, 12_000);
    return () => window.clearInterval(interval);
  }, [authReady, user, isManager, workspaceId, apiKeys, syncApiGatewayNow]);

  const value: WarehouseContextValue = {
    user,
    profile,
    authReady,
    authError,
    cloudConnected,
    previewActivationGate,
    setPreviewActivationGate,
    signInWithGoogle,
    logout,
    role,
    isAdmin,
    isManager,
    isCashierOrAbove,
    isActiveMember,
    workspaceId,
    products,
    invoices,
    movements,
    notifications,
    backups,
    teamUsers,
    activationCodes,
    supportTickets,
    settings,
    lowStockProducts,
    unreadCount,
    openTicketsCount,
    pendingUsersCount,
    loadingData,
    prefs,
    updatePrefs,
    toasts,
    dismissToast,
    pushToast,
    saveProduct,
    deleteProduct,
    adjustProductStock,
    createInvoice,
    cancelInvoice,
    markNotificationRead,
    markAllNotificationsRead,
    sendBroadcastNotification,
    deleteNotification,
    createCloudBackup,
    restoreFromBackupPayload,
    permissions,
    hasPermission,
    canAction,
    updateUserAccess,
    generateActivationCode,
    deleteActivationCode,
    redeemActivationCode,
    updateOwnDisplayName,
    createSupportTicket,
    replySupportTicket,
    saveSettings,
    seedSampleData,
    apiKeys,
    webhooks,
    apiLogs,
    apiKeyUsage,
    apiGatewayOnline,
    apiLastSyncAt,
    apiPendingCount,
    createApiKey,
    toggleApiKey,
    deleteApiKey,
    createWebhook,
    toggleWebhook,
    deleteWebhook,
    testWebhook,
    syncApiGatewayNow,
  };

  return <WarehouseContext.Provider value={value}>{children}</WarehouseContext.Provider>;
};

export function useWarehouse() {
  const ctx = useContext(WarehouseContext);
  if (!ctx) throw new Error('useWarehouse must be used within WarehouseProvider');
  return ctx;
}
