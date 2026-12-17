import {
  isAdminSessionUnlocked,
  setAdminSessionUnlocked,
  verifyAdminPasscode,
} from '../config/adminAuth';

export type SimStudioTab = 'controls' | 'harness';

export interface AdminModalHandlers {
  onLaunchBuildMode: () => void;
  onOpenSimStudio: (tab: SimStudioTab) => void;
  onOpenRigInspector?: () => void;
  onToast: (message: string) => void;
  isBuildModeActive: () => boolean;
  isSimStudioOpen: () => boolean;
  isRigInspectorOpen?: () => boolean;
  /** Set true when the caller already owns the `#btn-admin` click listener (lazy-load wrapper). */
  skipAdminButtonBind?: boolean;
}

/**
 * Password-protected Admin entry point & Admin Menu Screen overlay.
 * Keeps Build/Move Mode, Cast & Guide, and Conversation Lab tucked neatly behind
 * a single top-right `Admin` button until unlocked for the current browser session.
 */
export class AdminModalController {
  private readonly adminBtn = document.getElementById('btn-admin') as HTMLButtonElement | null;
  private readonly overlay = document.getElementById('admin-overlay') as HTMLDivElement | null;
  private readonly lockView = document.getElementById('admin-lock-view') as HTMLDivElement | null;
  private readonly menuView = document.getElementById('admin-menu-view') as HTMLDivElement | null;
  private readonly form = document.getElementById('admin-password-form') as HTMLFormElement | null;
  private readonly input = document.getElementById('admin-password-input') as HTMLInputElement | null;
  private readonly toggleVisBtn = document.getElementById(
    'btn-admin-toggle-pass'
  ) as HTMLButtonElement | null;
  private readonly errorEl = document.getElementById('admin-password-error') as HTMLDivElement | null;
  private readonly buildBtn = document.getElementById('btn-admin-build') as HTMLButtonElement | null;
  private readonly simControlsBtn = document.getElementById('btn-admin-sim-controls') as HTMLButtonElement | null;
  private readonly testHarnessBtn = document.getElementById('btn-admin-test-harness') as HTMLButtonElement | null;
  private readonly rigInspectorBtn = document.getElementById('btn-admin-rig-inspector') as HTMLButtonElement | null;
  private readonly lockBtn = document.getElementById('btn-admin-lock') as HTMLButtonElement | null;
  private readonly closeBtns = document.querySelectorAll<HTMLButtonElement>('[data-admin-close]');

  private unlocked: boolean;
  private pendingAfterUnlock: (() => void) | null = null;

  constructor(private readonly handlers: AdminModalHandlers) {
    this.unlocked = isAdminSessionUnlocked();
    this.syncAdminButtonUI();
    this.bindEvents();
  }

  get isOpen(): boolean {
    return Boolean(this.overlay && !this.overlay.classList.contains('hidden'));
  }

  get isUnlocked(): boolean {
    return this.unlocked;
  }

  private syncAdminButtonUI(): void {
    if (!this.adminBtn) return;
    const buildActive = this.handlers.isBuildModeActive();
    const studioActive = this.handlers.isSimStudioOpen();
    const inspectorActive = Boolean(this.handlers.isRigInspectorOpen?.());
    this.adminBtn.classList.toggle('active', buildActive || studioActive || inspectorActive);
    this.adminBtn.classList.toggle('unlocked', this.unlocked);
    this.adminBtn.textContent = buildActive
      ? '🛠️ Admin (Build ON)'
      : inspectorActive
        ? '🎬 Admin (Inspector ON)'
        : studioActive
          ? '🎛️ Admin (Studio ON)'
          : this.unlocked
            ? '🔓 Admin'
            : '🔐 Admin';
    if (this.buildBtn) {
      const sub = this.buildBtn.querySelector('.admin-option-badge');
      if (sub) {
        sub.textContent = buildActive ? 'Active — Click to Exit' : 'Live 3D Mode';
      }
      this.buildBtn.classList.toggle('active-card', buildActive);
    }
    this.simControlsBtn?.classList.toggle('active-card', studioActive);
    this.testHarnessBtn?.classList.toggle('active-card', studioActive);
    this.rigInspectorBtn?.classList.toggle('active-card', inspectorActive);
  }

  refreshBuildModeState(): void {
    this.syncAdminButtonUI();
  }

  /**
   * Opens the Admin Menu directly if already unlocked for this tab session,
   * or prompts for the Admin passcode first (optionally running `afterUnlock` right away!).
   */
  open(afterUnlock?: () => void): void {
    if (!this.overlay) return;
    if (this.unlocked) {
      if (afterUnlock) {
        afterUnlock();
        this.syncAdminButtonUI();
        return;
      }
      this.showMenuView();
      this.overlay.classList.remove('hidden');
      this.syncAdminButtonUI();
      return;
    }

    this.pendingAfterUnlock = afterUnlock ?? null;
    this.showLockView();
    this.overlay.classList.remove('hidden');
    window.setTimeout(() => this.input?.focus(), 20);
  }

  close(): void {
    if (!this.overlay) return;
    this.overlay.classList.add('hidden');
    this.pendingAfterUnlock = null;
    this.clearError();
    if (this.input) {
      this.input.value = '';
      this.input.type = 'password';
    }
    if (this.toggleVisBtn) {
      this.toggleVisBtn.textContent = '👁️';
    }
  }

  lock(): void {
    this.unlocked = false;
    setAdminSessionUnlocked(false);
    this.close();
    this.syncAdminButtonUI();
    this.handlers.onToast('🔒 Admin menu locked.');
  }

  private showLockView(): void {
    this.lockView?.classList.remove('hidden');
    this.menuView?.classList.add('hidden');
    this.clearError();
    if (this.input) this.input.value = '';
  }

  private showMenuView(): void {
    this.lockView?.classList.add('hidden');
    this.menuView?.classList.remove('hidden');
    this.syncAdminButtonUI();
  }

  private clearError(): void {
    if (this.errorEl) {
      this.errorEl.textContent = '';
      this.errorEl.classList.add('hidden');
    }
  }

  private showError(msg: string): void {
    if (!this.errorEl) return;
    this.errorEl.textContent = msg;
    this.errorEl.classList.remove('hidden');
    this.lockView?.classList.remove('shake');
    void this.lockView?.offsetWidth;
    this.lockView?.classList.add('shake');
  }

  private bindEvents(): void {
    if (!this.handlers.skipAdminButtonBind) {
      this.adminBtn?.addEventListener('click', () => this.open());
    }

    this.overlay?.addEventListener('click', (e) => {
      if (e.target === this.overlay) {
        this.close();
      }
    });

    this.closeBtns.forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });

    this.toggleVisBtn?.addEventListener('click', () => {
      if (!this.input || !this.toggleVisBtn) return;
      const show = this.input.type === 'password';
      this.input.type = show ? 'text' : 'password';
      this.toggleVisBtn.textContent = show ? '🙈' : '👁️';
      this.input.focus();
    });

    this.form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const entered = this.input?.value ?? '';
      const ok = await verifyAdminPasscode(entered);
      if (!ok) {
        this.showError('❌ Incorrect Admin passcode — please try again.');
        this.input?.select();
        return;
      }

      this.unlocked = true;
      setAdminSessionUnlocked(true);
      this.clearError();
      if (this.input) this.input.value = '';
      this.syncAdminButtonUI();

      const pending = this.pendingAfterUnlock;
      this.pendingAfterUnlock = null;
      if (pending) {
        this.close();
        pending();
        this.syncAdminButtonUI();
      } else {
        this.showMenuView();
        this.handlers.onToast('🔓 Admin unlocked for this session!');
      }
    });

    this.buildBtn?.addEventListener('click', () => {
      this.close();
      this.handlers.onLaunchBuildMode();
      this.syncAdminButtonUI();
    });

    this.simControlsBtn?.addEventListener('click', () => {
      this.close();
      this.handlers.onOpenSimStudio('controls');
      this.syncAdminButtonUI();
    });

    this.testHarnessBtn?.addEventListener('click', () => {
      this.close();
      this.handlers.onOpenSimStudio('harness');
      this.syncAdminButtonUI();
    });

    this.rigInspectorBtn?.addEventListener('click', () => {
      this.close();
      this.handlers.onOpenRigInspector?.();
      this.syncAdminButtonUI();
    });

    this.lockBtn?.addEventListener('click', () => this.lock());
  }
}
