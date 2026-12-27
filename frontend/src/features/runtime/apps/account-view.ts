/* wandori.os — Account App View
 * Vista reactiva de Cuenta para el runtime del OS.
 * AuthService es la única frontera HTTP; authStore es la única fuente de
 * verdad de sesión. La vista no crea router ni estado paralelo.
 * [297A-13] Incluye login en dos pasos (TOTP), registro verificado con
 * verificación "dev" (buzón mockeado) y el panel de seguridad de MFA. */

import { ArrowLeft, KeyRound, LogIn, LogOut, Mail, ShieldCheck, UserPlus, UserRound, type IconNode } from 'lucide';
import { crearIcono as createElement } from '../../../components/ui/icons/crear-icono';
import { AuthService, DevMailService } from '../../../services';
import { authStore, type AuthState } from '../../../store';
import { createInput } from '../../../components/ui/input';
import { showToast } from '../../../components/ui/toast';
import { safeClick, safeRun } from '../../../utils/safe-async';
import { createEl } from '../../../utils/dom';
import { createPreferencesPanel } from '../sync/preferences-panel';
import { createSecurityPanel } from './security-panel';
import { createLicensingPanel } from './licensing-panel';
import type { MountedView, RenderContext } from '../../../core/lifecycle';
import { marcarEstiloVst } from '../../../core/vst';

function icon(iconNode: IconNode): HTMLElement {
  return createEl('span', { className: 'account-app__icon' }, createElement(iconNode));
}

function createActionButton(
  label: string,
  iconNode: IconNode,
  onClick: () => void,
  ariaLabel: string,
): HTMLButtonElement {
  const button = createEl('button', {
    type: 'button',
    // [018A-65] boton-con-icono: receta compartida que centra icono+texto en
    // botones OS (la superficie .desktop-window .boton rompería el flex).
    className: 'boton boton-con-icono account-app__action',
    ariaLabel,
  }, icon(iconNode), createEl('span', { textContent: label }));
  button.addEventListener('click', () => onClick());
  return button;
}

/* Cuentas dev reales provisionadas en la BD de dev (glory_backend_wandorius
 * en la 66): la sesion la emite el servidor via AuthService.login, con el rol
 * leido de BD por /auth/me. Nada simulado. Solo visible en DEV. */
/* Contraseñas fuera del repo: llegan por entorno Vite desde la config local
 * de sentinela del proyecto (VITE_DEV_*_PASSWORD en ~/.config/sentinela). */
const DEV_ADMIN = { email: 'admin-dev@wandori.dev', password: import.meta.env.VITE_DEV_ADMIN_PASSWORD ?? '' };
const DEV_USUARIO = { email: 'usuario-dev@wandori.dev', password: import.meta.env.VITE_DEV_USUARIO_PASSWORD ?? '' };

async function switchDevAccount(cuenta: { email: string; password: string }): Promise<void> {
  if (authStore.get().isAuthenticated) await AuthService.logout();
  const result = await AuthService.login(cuenta.email, cuenta.password);
  if (result.mfaRequired) throw new Error('la cuenta dev pide segundo factor');
}

/** Cambio rapido entre deslogeado/admin/usuario en dev, con sesiones reales. */
function createDevSwitcher(state: AuthState): HTMLElement | null {
  if (!import.meta.env.DEV) return null;
  const estado = state.isAuthenticated ? (state.userEmail ?? state.capability) : 'sin sesión';
  const botones = createEl('div', { className: 'cuenta-dev__botones' },
    createActionButton('salir', LogOut, () => {
      if (authStore.get().isAuthenticated) void safeRun(AuthService.logout(), 'no se pudo salir');
    }, 'Salir (deslogeado)'),
    createActionButton('admin', ShieldCheck, () => {
      void safeRun(switchDevAccount(DEV_ADMIN), 'no se pudo entrar como admin dev');
    }, 'Entrar como admin dev'),
    createActionButton('usuario', UserRound, () => {
      void safeRun(switchDevAccount(DEV_USUARIO), 'no se pudo entrar como usuario dev');
    }, 'Entrar como usuario dev'),
  );
  return createEl('div', { className: 'cuenta-dev' },
    createEl('p', { className: 'cuenta-dev__estado', textContent: `dev · ${estado}` }), botones);
}

type GuestMode = 'login' | 'register' | 'recover' | 'totp';

interface GuestState {
  mode: GuestMode;
  mfaChallenge: string | null;
  stopped: boolean;
}

interface GuestCopy {
  title: string;
  message: string;
  submit: string;
  aria: string;
  icon: IconNode;
}

interface GuestFields {
  elements: HTMLElement[];
  emailInput: HTMLInputElement | null;
  passwordInput: HTMLInputElement | null;
  confirmationInput: HTMLInputElement | null;
  codeInput: HTMLInputElement | null;
}

interface GuestValues {
  email: string;
  password: string;
  confirmation: string;
  code: string;
}

interface GuestContext {
  container: HTMLElement;
  state: GuestState;
  renderMode: () => void;
}

const GUEST_COPY: Record<GuestMode, GuestCopy> = {
  login: {
    title: 'cuenta',
    message: 'inicia sesión para sincronizar tu organización y preferencias.',
    submit: 'entrar',
    aria: 'Iniciar sesión',
    icon: LogIn,
  },
  register: {
    title: 'crear cuenta',
    message: 'solicita una cuenta. el acceso se activa después de verificar el correo.',
    submit: 'registrar',
    aria: 'Crear cuenta',
    icon: UserPlus,
  },
  recover: {
    title: 'recuperar acceso',
    message: 'recibe instrucciones si existe una cuenta con ese correo.',
    submit: 'solicitar recuperación',
    aria: 'Solicitar recuperación',
    icon: Mail,
  },
  totp: {
    title: 'código de verificación',
    message: 'esta cuenta usa segundo factor. introduce el código de 6 dígitos de tu app autenticadora.',
    submit: 'verificar',
    aria: 'Verificar código de segundo factor',
    icon: KeyRound,
  },
};

/** [297A-13] En desarrollo el enlace de verificación llega al buzón mockeado
 *  (GET /api/dev/mail); en producción solo existe el correo real. */
async function devVerificationFor(email: string): Promise<string | null> {
  const link = await DevMailService.latestVerificationLink(email);
  if (!link) return null;
  try {
    return new URL(link).searchParams.get('token');
  } catch (error) {
    console.warn('[cuenta] enlace de verificación inválido', error);
    return null;
  }
}

function buildGuestFields(mode: GuestMode): GuestFields {
  /* Etiquetas de campo presentes en el DOM y asociadas al input por for/id;
   * account.css las oculta visualmente sin sacarlas del arbol accesible. */
  const emailField = createInput({ label: 'email', type: 'email', placeholder: 'Email', required: true });
  const emailInput = emailField.querySelector<HTMLInputElement>('input');
  const fields: HTMLElement[] = mode === 'totp' ? [] : [emailField];
  let passwordInput: HTMLInputElement | null = null;
  let confirmationInput: HTMLInputElement | null = null;
  let codeInput: HTMLInputElement | null = null;
  if (mode === 'totp') {
    const codeField = createInput({ label: 'código', type: 'text', placeholder: '000000', required: true });
    codeInput = codeField.querySelector<HTMLInputElement>('input');
    fields.push(codeField);
  }
  if (mode === 'login' || mode === 'register') {
    const passwordField = createInput({ label: 'password', type: 'password', placeholder: 'Password', required: true });
    passwordInput = passwordField.querySelector<HTMLInputElement>('input');
    fields.push(passwordField);
  }
  if (mode === 'register') {
    const confirmationField = createInput({ label: 'confirmar password', type: 'password', placeholder: 'Confirmar password', required: true });
    confirmationInput = confirmationField.querySelector<HTMLInputElement>('input');
    fields.push(confirmationField);
  }
  return { elements: fields, emailInput, passwordInput, confirmationInput, codeInput };
}

function readGuestValues(fields: GuestFields): GuestValues {
  return {
    email: fields.emailInput?.value.trim() ?? '',
    password: fields.passwordInput?.value ?? '',
    confirmation: fields.confirmationInput?.value ?? '',
    code: fields.codeInput?.value.trim() ?? '',
  };
}

function showGuestFeedback(feedback: HTMLElement, text: string): void {
  feedback.textContent = text;
  feedback.hidden = false;
}

function validateGuestValues(state: GuestState, values: GuestValues, feedback: HTMLElement): boolean {
  if (state.mode === 'totp') {
    if (values.code.length === 6) return true;
    showGuestFeedback(feedback, 'el código tiene 6 dígitos');
    return false;
  }
  if (!values.email || (state.mode !== 'recover' && !values.password)
    || (state.mode === 'register' && !values.confirmation)) {
    showGuestFeedback(feedback, 'completa todos los campos');
    return false;
  }
  if (state.mode === 'register' && values.password !== values.confirmation) {
    showGuestFeedback(feedback, 'las contraseñas no coinciden');
    return false;
  }
  return true;
}

function setSubmitReady(submit: HTMLButtonElement, labelText: string): void {
  submit.disabled = false;
  const label = submit.querySelector('span:last-child');
  if (label) label.textContent = labelText;
}

function beginSubmitBusy(submit: HTMLButtonElement): void {
  submit.disabled = true;
  const label = submit.querySelector('span:last-child');
  if (label) label.textContent = 'procesando…';
}

async function completeTotpSubmit(
  ctx: GuestContext,
  values: GuestValues,
  feedback: HTMLElement,
  submit: HTMLButtonElement,
  copy: GuestCopy,
): Promise<void> {
  const result = ctx.state.mfaChallenge
    ? await safeRun(AuthService.verifyMfa(ctx.state.mfaChallenge, values.code), 'código inválido')
    : { ok: false as const, error: new Error('reto de sesión expirado') };
  setSubmitReady(submit, copy.submit);
  if (!result.ok) {
    showGuestFeedback(feedback, 'código inválido o reto expirado; vuelve a entrar');
    ctx.state.mfaChallenge = null;
    return;
  }
  showGuestFeedback(feedback, 'sesión iniciada');
  showToast('sesión iniciada');
}

function completeLoginSubmit(ctx: GuestContext, value: unknown, feedback: HTMLElement): void {
  /* [297A-13] Segundo factor: el login no emite sesión; pasamos al paso
   * de código con el reto devuelto por el backend. */
  const loginResult = value as { mfaRequired: boolean; challenge: string | null };
  if (loginResult.mfaRequired && loginResult.challenge) {
    ctx.state.mfaChallenge = loginResult.challenge;
    ctx.state.mode = 'totp';
    ctx.renderMode();
    return;
  }
  showGuestFeedback(feedback, 'sesión iniciada');
  showToast('sesión iniciada');
}

async function completeRegisterSubmit(ctx: GuestContext, email: string, feedback: HTMLElement): Promise<void> {
  showGuestFeedback(feedback, 'solicitud recibida; revisa tu correo para activar la cuenta');
  /* [297A-13] En desarrollo, la verificación se puede completar desde el
   * buzón mockeado sin depender de un proveedor real. */
  const token = await devVerificationFor(email);
  if (ctx.state.stopped || !token) return;
  const verify = await safeRun(AuthService.verifyEmail(token), 'no se pudo verificar el correo');
  if (!ctx.state.stopped && verify.ok) {
    showGuestFeedback(feedback, 'cuenta verificada en modo desarrollo; ya puedes entrar');
  }
}

async function handleGuestSubmit(
  ctx: GuestContext,
  fields: GuestFields,
  feedback: HTMLElement,
  submit: HTMLButtonElement,
  copy: GuestCopy,
): Promise<void> {
  const mode = ctx.state.mode;
  const values = readGuestValues(fields);
  feedback.hidden = true;
  if (!validateGuestValues(ctx.state, values, feedback)) return;
  beginSubmitBusy(submit);
  if (mode === 'totp') {
    await completeTotpSubmit(ctx, values, feedback, submit, copy);
    return;
  }
  const result = mode === 'login'
    ? await safeRun(AuthService.login(values.email, values.password), 'credenciales incorrectas')
    : mode === 'register'
      ? await safeRun(AuthService.register(values.email, values.password), 'no se pudo solicitar el registro')
      : await safeRun(AuthService.requestPasswordReset(values.email), 'no se pudo solicitar la recuperación');
  setSubmitReady(submit, copy.submit);
  if (!result.ok) {
    showGuestFeedback(feedback, mode === 'login' ? 'no se pudo iniciar sesión' : 'la solicitud no pudo completarse');
    return;
  }
  if (mode === 'login') {
    completeLoginSubmit(ctx, result.value, feedback);
    return;
  }
  if (mode === 'register') {
    await completeRegisterSubmit(ctx, values.email, feedback);
    return;
  }
  showGuestFeedback(feedback, 'si el correo existe, recibirás instrucciones');
}

function createGuestActions(ctx: GuestContext): HTMLElement {
  const actions = createEl('div', { className: 'account-app__actions' });
  const mode = ctx.state.mode;
  if (mode === 'totp') {
    actions.appendChild(createActionButton('volver a entrar', ArrowLeft, () => {
      ctx.state.mode = 'login';
      ctx.state.mfaChallenge = null;
      ctx.renderMode();
    }, 'Volver a iniciar sesión'));
  } else if (mode !== 'login') {
    actions.appendChild(createActionButton('volver a entrar', ArrowLeft, () => {
      ctx.state.mode = 'login';
      ctx.renderMode();
    }, 'Volver a iniciar sesión'));
  } else {
    actions.append(
      createActionButton('crear cuenta', UserPlus, () => { ctx.state.mode = 'register'; ctx.renderMode(); }, 'Crear cuenta'),
      createActionButton('recuperar acceso', KeyRound, () => { ctx.state.mode = 'recover'; ctx.renderMode(); }, 'Recuperar acceso'),
    );
  }
  return actions;
}

function renderGuestMode(ctx: GuestContext): void {
  const { state, container } = ctx;
  container.replaceChildren();
  const copy = GUEST_COPY[state.mode];
  /* Sin textos de cabecera sobre el formulario (pedido de la usuaria). */
  const fields = buildGuestFields(state.mode);
  const feedback = createEl('p', {
    className: 'account-app__feedback',
    role: 'status',
    textContent: '',
  });
  feedback.hidden = true;
  const submit = createEl('button', {
    type: 'button',
    className: 'boton boton-con-icono account-app__submit',
    ariaLabel: copy.aria,
  }, icon(copy.icon), createEl('span', { textContent: copy.submit }));
  submit.addEventListener('click', safeClick(async () => {
    await handleGuestSubmit(ctx, fields, feedback, submit, copy);
  }));
  const form = createEl('div', {
    className: 'account-app__form',
    role: 'form',
    ariaLabel: copy.aria,
  }, ...fields.elements, feedback, submit);
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') submit.click();
  });
  container.append(form, createGuestActions(ctx));
}

function renderGuest(container: HTMLElement): void {
  const state: GuestState = { mode: 'login', mfaChallenge: null, stopped: false };
  const ctx: GuestContext = {
    container,
    state,
    renderMode: () => { renderGuestMode(ctx); },
  };
  renderGuestMode(ctx);
}

function renderAuthenticated(container: HTMLElement, state: AuthState): void {
  /* Como el formulario de inicio de sesion: sin textos de arriba. */
  const status = createEl('p', {
    className: 'account-app__status',
    role: 'status',
  }, icon(state.capability === 'admin' ? ShieldCheck : UserRound), createEl('span', {
    textContent: state.capability === 'admin' ? 'sesión activa · admin' : 'sesión activa',
  }));
  const actions = createEl('div', { className: 'account-app__actions' });
  actions.appendChild(createActionButton('cerrar sesión', LogOut, () => {
    void safeRun(AuthService.logout(), 'no se pudo cerrar sesión');
  }, 'Cerrar sesión'));
  container.append(status, actions);
}

function renderView(container: HTMLElement, state: AuthState): void {
  container.replaceChildren();
  if (state.isAuthenticated) renderAuthenticated(container, state);
  else renderGuest(container);
}

interface AccountMount {
  readonly element: HTMLElement;
  readonly destroy: () => void;
}

interface Panel {
  readonly element: HTMLElement;
  readonly destroy: () => void;
}

function mount(): AccountMount {
  const container = createEl('section', {
    className: 'account-app',
    ariaLabel: 'Cuenta',
  });
  let stopped = false;
  let preferencesPanel: Panel | null = null;
  let securityPanel: Panel | null = null;
  let licensingPanel: Panel | null = null;
  const render = (state: AuthState): void => {
    if (stopped) return;
    preferencesPanel?.destroy();
    securityPanel?.destroy();
    licensingPanel?.destroy();
    preferencesPanel = null;
    securityPanel = null;
    licensingPanel = null;
    renderView(container, state);
    container.classList.toggle('account-app--sesion', state.isAuthenticated);
    const devSwitcher = createDevSwitcher(state);
    if (devSwitcher) container.append(devSwitcher);
    /* [297A-26] Las preferencias (tema + resolución de conflicto) viven dentro
     * de la ventana Cuenta como panel embebido, no como modal global del
     * sistema. El panel siempre muestra la preferencia; si el conflicto sigue
     * pendiente al reabrir la ventana, reaparece. */
    if (state.isAuthenticated) {
      preferencesPanel = createPreferencesPanel();
      container.append(preferencesPanel.element);
      /* [297A-13] MFA TOTP: alta/verificación desde la propia app Cuenta. */
      securityPanel = createSecurityPanel();
      container.append(securityPanel.element);
      /* [UNIF-2026-12-24] Suscripcion/dispositivos/descargas VST en Cuenta. */
      licensingPanel = createLicensingPanel();
      container.append(licensingPanel.element);
    }
  };
  const stop = authStore.subscribe(render);
  const cleanup = (): void => {
    if (stopped) return;
    stopped = true;
    stop();
    preferencesPanel?.destroy();
    securityPanel?.destroy();
    licensingPanel?.destroy();
    preferencesPanel = null;
    securityPanel = null;
    licensingPanel = null;
  };
  return { element: container, destroy: cleanup };
}

/** Crea el elemento y garantiza el cleanup cuando se aborta la señal del
 * contexto (contrato común de vistas montadas por el router). */
function mountWithLifecycle(ctx: RenderContext): AccountMount {
  const view = mount();
  const onAbort = (): void => { view.destroy(); };
  if (ctx.signal.aborted) onAbort();
  else ctx.signal.addEventListener('abort', onAbort, { once: true });
  return {
    element: view.element,
    destroy: () => {
      ctx.signal.removeEventListener('abort', onAbort);
      view.destroy();
    },
  };
}

/** Crear el elemento para el fallback de ruta legacy `/login` y páginas
 * standalone: fuera de una ventana el shell no aplica el scope VST, así que
 * la vista lo marca en su raíz. El cleanup queda atado a ctx.signal. */
export function createAccountView(ctx: RenderContext): HTMLElement {
  return marcarEstiloVst(mountWithLifecycle(ctx).element);
}

/** Contrato MountedView usado por AppRegistry: el shell aplica el scope VST
 * (AppDefinition.estilo = 'vst') y llama a destroy al cerrar la ventana. */
export function mountAccountView(ctx: RenderContext): MountedView {
  return mountWithLifecycle(ctx);
}
